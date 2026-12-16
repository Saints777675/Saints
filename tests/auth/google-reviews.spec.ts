import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = "http://127.0.0.1:3182";
const officialReviewUrl = "https://g.page/r/OficinaPiloto123/review";

async function createCompany(page: Page, request: APIRequestContext, prefix: string, name: string) {
  const email = `${prefix}-${randomUUID()}@saints.example`;
  const signup = await request.post(`${provider}/auth/v1/signup`, {
    data: { email, password: `${randomUUID()}-Aa1!`, data: { full_name: "Pessoa Responsável" } },
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation = await request.get(`${provider}/test/latest-email`, { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);

  const seed = await request.post(`${provider}/test/seed-reviews`, { data: { email } });
  expect(seed.ok()).toBeTruthy();
  const seeded = await seed.json() as {
    org: string;
    crmId: string;
    contact1: string;
    contact2: string;
    deal1: string;
    deal2: string;
    deal3: string;
    deal4: string;
  };
  return { ...seeded, email };
}

test("configura link oficial, envia convite sem duplicar, testa feedback paralelo, falha/retry e isolamento", async ({
  page,
  browser,
  request,
  baseURL,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  const orgA = await createCompany(page, request, "pro-reviews-a", "Oficina Piloto");

  // 1. Configurar link oficial em Minha Empresa e recusar domínio inválido
  await page.goto("/app/settings/workspace?" + new URLSearchParams({ organization: orgA.org }));
  const businessSection = page.getByRole("region", { name: "Dados do negócio" });

  await businessSection.getByLabel("Link oficial de avaliação no Google").fill("https://evil.example/avaliar");
  await businessSection.getByLabel("Ativar convites de avaliação após atendimento ganho").check();
  await businessSection.getByRole("button", { name: "Salvar dados da empresa" }).click();
  await expect(businessSection.getByRole("status")).toContainText("Informe um link oficial do Google");

  await businessSection.getByLabel("Link oficial de avaliação no Google").fill(officialReviewUrl);
  await businessSection.getByRole("button", { name: "Salvar dados da empresa" }).click();
  await expect(businessSection.getByRole("status")).toHaveText("Dados da empresa salvos.");

  // 2. Abrir negociação ganha, conferir texto neutro, simular falha e tentar novamente sem duplicar
  await page.goto(`/app/sales/opportunities?${new URLSearchParams({ organization: orgA.org, id: orgA.deal1 })}`);
  const inviteBox = page.getByRole("region", { name: "Convite de avaliação no Google" });
  await expect(inviteBox).toContainText(officialReviewUrl);
  const previewTextarea = inviteBox.getByLabel("Prévia do convite neutro");
  await expect(previewTextarea).toHaveValue(/Obrigado por escolher Oficina Piloto/);
  await expect(previewTextarea).not.toHaveValue(/5 estrelas|desconto|brinde|sorteio/i);

  await inviteBox.getByRole("button", { name: "Preparar convite" }).press("Enter");
  await expect(inviteBox.getByText(/Estado atual:/)).toContainText("Pendente");
  await inviteBox.getByRole("button", { name: "Simular falha de envio" }).click();
  await expect(inviteBox.getByText(/Estado atual:/)).toContainText("Falhou");

  await inviteBox.getByRole("button", { name: "Tentar novamente (simulado)" }).click();
  await expect(inviteBox.getByText(/Estado atual:/)).toContainText("Enviado");

  // 3. Mesmo contato em outro atendimento respeita o intervalo mínimo
  await page.goto(`/app/sales/opportunities?${new URLSearchParams({ organization: orgA.org, id: orgA.deal2 })}`);
  const inviteBox2 = page.getByRole("region", { name: "Convite de avaliação no Google" });
  await inviteBox2.getByRole("button", { name: "Preparar convite" }).click();
  await expect(inviteBox2.getByRole("status")).toBeVisible();
  await expect(inviteBox2.getByText(/Estado atual:/)).toHaveCount(0);

  const endpoint = `/api/v1/organizations/${orgA.org}/reviews`;
  const post = (data: object) => page.request.post(endpoint, { headers: { Origin: baseURL! }, data });
  const operatorContext = await browser.newContext({ baseURL });
  try {
    const operatorPage = await operatorContext.newPage();
    const operator = await createCompany(operatorPage, request, "pro-reviews-operator", "Equipe de teste");
    const membership = await request.post(`${provider}/test/seed-reviews`, {
      data: { email: orgA.email, collaboratorEmail: operator.email },
    });
    expect(membership.status()).toBe(204);
    const createManual = (session: APIRequestContext) => session.post(endpoint, {
      headers: { Origin: baseURL! },
      data: { action: "prepare", crmId: orgA.crmId, opportunityId: orgA.deal4, idempotencyKey: randomUUID() },
    });
    const preparations = await Promise.all([createManual(page.request), createManual(operatorPage.request)]);
    expect(preparations.every(response => response.ok())).toBe(true);
    const [first, duplicate] = await Promise.all(preparations.map(response => response.json()));
    expect(first.data.invite.id).toBe(duplicate.data.invite.id);
  } finally {
    await operatorContext.close();
  }

  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { value: async () => { throw new Error("Cópia indisponível no teste"); } });
  });
  await page.goto(`/app/sales/opportunities?${new URLSearchParams({ organization: orgA.org, id: orgA.deal4 })}`);
  const manualBox = page.getByRole("region", { name: "Convite de avaliação no Google" });
  const confirm = manualBox.getByRole("button", { name: "Confirmar envio manual" });
  await expect(confirm).toBeDisabled();
  await manualBox.getByRole("button", { name: "Copiar texto" }).press("Enter");
  await expect(manualBox.getByRole("status")).toContainText("texto selecionado");
  await expect(manualBox.getByLabel("Texto pronto do convite")).toBeFocused();
  await expect(manualBox.getByText(/Estado atual:/)).toContainText("Pendente");
  await manualBox.getByRole("checkbox", { name: /contato autorizou/ }).press("Space");
  await confirm.press("Enter");
  await expect(manualBox.getByRole("status")).toContainText("Envio manual confirmado");
  await expect(manualBox.getByText(/Estado atual:/)).toContainText("Enviado");

  // 4. Abrir página paralela de feedback como visitante anônimo (sem cookies de sessão) e verificar clique + feedback privado
  await page.goto(`/app/sales/opportunities?${new URLSearchParams({ organization: orgA.org, id: orgA.deal1 })}`);
  const inviteLink = await inviteBox.getByRole("link", { name: "Abrir página do convite" }).getAttribute("href");
  expect(inviteLink).toMatch(/^\/r\/[a-f0-9]{32,64}\/feedback$/);

  const guestContext = await browser.newContext({ baseURL });
  const guestPage = await guestContext.newPage();
  try {
    await guestPage.goto(inviteLink!);
    await expect(guestPage.getByRole("link", { name: "Avaliar no Google" })).toBeVisible();

    await guestPage.getByRole("textbox", { name: "Comentário" }).fill("Fui bem atendido, mas a espera na recepção pode ser menor.");
    await guestPage.getByRole("button", { name: "Enviar comentário privado" }).click();
    await expect(guestPage.getByRole("status")).toContainText("Comentário privado enviado");
    expect((await new AxeBuilder({ page: guestPage }).analyze()).violations).toEqual([]);
    // Mesmo após enviar feedback privado, o link para o Google permanece disponível
    const googleHref = await guestPage.getByRole("link", { name: "Avaliar no Google" }).getAttribute("href");
    expect(googleHref).toMatch(/^\/r\/[a-f0-9]{32,64}$/);

    const redirectResponse = await guestContext.request.get(googleHref!, { maxRedirects: 0 });
    expect(redirectResponse.status()).toBe(302);
    expect(redirectResponse.headers()["location"]).toBe(officialReviewUrl);
    expect(redirectResponse.headers()["set-cookie"]).toBeUndefined();
    expect(redirectResponse.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  } finally {
    await guestContext.close();
  }

  // 5. Conferir métricas, histórico (apenas 1 convite para deal1) e registro semanal em Minha Empresa + responsividade/Axe
  await page.goto("/app/settings/workspace?" + new URLSearchParams({ organization: orgA.org }));
  const panel = page.getByRole("region", { name: "Motor de avaliações no Google" });
  await expect(panel).toContainText("Cliques no link0");
  await expect(panel).toContainText("Envios manuais confirmados1");
  await expect(panel).toContainText("Envios simulados 1 · Cliques de teste 1.");
  await expect(panel).toContainText("Feedbacks privados1");

  await panel.getByText("Registrar total semanal de avaliações públicas").click();
  await panel.getByLabel("Total de avaliações públicas no Google").fill("18");
  await panel.getByRole("button", { name: "Salvar total semanal" }).click();
  await expect(panel).toContainText("18 avaliações públicas");

  await panel.getByText(/Feedbacks privados recebidos/).click();
  await expect(panel).toContainText("espera na recepção pode ser menor");

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include(".reviews-panel").analyze()).violations).toEqual([]);
    await panel.screenshot({ path: info.outputPath(`reviews-panel-${width}.png`) });
  }

  // 6. Opt-out e exclusão do histórico do contato em Contatos
  const pendingWithOptOut = await post({
    action: "prepare", crmId: orgA.crmId, opportunityId: orgA.deal3, idempotencyKey: randomUUID(),
  });
  expect(pendingWithOptOut.ok()).toBe(true);
  const { data: { invite: blockedInvite } } = await pendingWithOptOut.json();
  await page.goto(`/app/sales/contacts?${new URLSearchParams({ organization: orgA.org, id: orgA.contact2 })}`);
  await page.getByText(/Avaliações no Google/).click();
  await page.getByRole("button", { name: "Marcar opt-out de avaliações" }).click();
  await expect(page.getByText("Não receber convites de avaliação")).toBeVisible();

  await page.goto(`/app/sales/opportunities?${new URLSearchParams({ organization: orgA.org, id: orgA.deal3 })}`);
  await expect(page.getByText("Este contato solicitou não receber convites de avaliação.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar envio manual" })).toHaveCount(0);
  const blocked = await post({ action: "confirm_manual_send", inviteId: blockedInvite.id, permissionConfirmed: true });
  expect(blocked.status()).toBe(400);

  await page.goto(`/app/sales/contacts?${new URLSearchParams({ organization: orgA.org, id: orgA.contact1 })}`);
  await page.getByText(/Avaliações no Google/).click();
  await page.getByLabel(/Confirmar exclusão do histórico/).check();
  await page.getByRole("button", { name: "Excluir histórico de avaliações" }).click();
  await expect(page.getByText("Avaliações no Google (0)")).toBeVisible();

  // 7. Isolamento entre organizações: Organização B não vê nem acessa dados da Organização A
  const otherContext = await browser.newContext({ baseURL });
  const otherPage = await otherContext.newPage();
  try {
    const orgB = await createCompany(otherPage, request, "pro-reviews-b", "Estúdio Isolado");
    const leakRead = await otherPage.request.get(`/api/v1/organizations/${orgA.org}/reviews`);
    expect(leakRead.status()).toBe(404);
    const ownRead = await otherPage.request.get(`/api/v1/organizations/${orgB.org}/reviews`);
    expect(ownRead.ok()).toBeTruthy();
    const ownPayload = await ownRead.json();
    expect(ownPayload.data.invites).toEqual([]);
    expect(ownPayload.data.privateFeedbacks).toEqual([]);
  } finally {
    await otherContext.close();
  }
});
