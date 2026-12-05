import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { SupportInbox } from "../../src/features/operations/support-contract";
import { supportTestProvider as provider, supportTestSite as site } from "../fixtures/support-origin";

const pix = "Pode me enviar a chave Pix para pagar?";
const service = "Revisão de bicicleta — R$ 185";
const path = (organization: string) => "/api/v1/organizations/" + organization + "/support";
const headers = { Origin: site };

async function company(page: Page, fixture: APIRequestContext, name: string, person: string) {
  const email = "essential-support-" + randomUUID() + "@saints.example";
  const signup = await fixture.post(provider + "/auth/v1/signup", {
    data: { email, password: randomUUID() + "-Aa1!", data: { full_name: person } },
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation = await fixture.get(provider + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
  const organizations = await page.request.get("/api/v1/organizations");
  expect(organizations.ok()).toBeTruthy();
  const { data: [{ id }] } = await organizations.json();
  return { email, id: id as string };
}

async function saveProfile(page: Page, organization: string) {
  await page.goto("/app/settings/workspace?" + new URLSearchParams({ organization }));
  const section = page.getByRole("region", { name: "Dados do negócio" });
  await section.getByLabel("Horário de atendimento").fill("Terça a sábado, das 10h às 19h");
  await section.getByLabel("Serviços e preços").fill(service);
  await section.getByRole("button", { name: "Salvar dados da empresa" }).click();
  await expect(section.getByRole("status")).toHaveText("Dados da empresa salvos.");
}

async function simulate(
  page: Page, organization: string, text: string,
  options: { conversationId?: string; eventId?: string; failAlert?: boolean } = {},
) {
  const response = await page.request.post(path(organization) + "/simulate", {
    headers, data: { eventId: randomUUID(), text, ...options },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { data } = await response.json();
  return data.conversationId as string;
}

async function conversation(page: Page, organization: string, conversationId: string) {
  const response = await page.request.get(path(organization), { params: { conversationId } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { data }: { data: SupportInbox } = await response.json();
  expect(data.selected).not.toBeNull();
  return data.selected!;
}

async function openConversation(page: Page, organization: string, conversationId: string) {
  await page.goto("/app/support?" + new URLSearchParams({ organization, conversationId }));
  await expect(page.getByRole("heading", { name: "Atendimento", exact: true })).toBeVisible();
}

test("Pix coloca lead quente na fila, deduplica alerta falho e mantém atendimento humano até a devolução", async ({ page, request }, info) => {
  const organization = await company(page, request, "Oficina Modelo", "Maria Exemplo");
  await saveProfile(page, organization.id);
  const eventId = randomUUID();
  const conversationId = await simulate(page, organization.id, pix, { eventId, failAlert: true });
  expect(await simulate(page, organization.id, pix, { eventId })).toBe(conversationId);
  const pending = await conversation(page, organization.id, conversationId);
  expect(pending).toMatchObject({
    state: "waiting_human", hotLead: true, assigneeName: null,
    episode: { reason: "purchase_intent", alertStatus: "failed", claimedAt: null },
    messages: [{ role: "customer", body: pix }],
  });
  const whileWaiting = "Vocês aceitam pagamento no cartão também?";
  await simulate(page, organization.id, whileWaiting, { conversationId });
  expect((await conversation(page, organization.id, conversationId)).messages.map(message => message.role)).toEqual(["customer", "customer"]);

  await openConversation(page, organization.id, conversationId);
  await expect(page.getByText("Lead quente", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Intenção de compra", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Falha ao avisar/i).first()).toBeVisible();
  await page.reload();
  const assume = page.getByRole("button", { name: "Assumir conversa" });
  await expect(assume).toBeVisible();
  await assume.focus();
  await expect(assume).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Maria Exemplo/i).last()).toBeVisible();
  const owned = await conversation(page, organization.id, conversationId);
  expect(owned.state).toBe("human");
  expect(owned.assigneeName).toBe("Maria Exemplo");
  expect(owned.episode?.id).toBe(pending.episode?.id);
  expect(owned.episode?.queuedAt).toBe(pending.episode?.queuedAt);
  expect(new Date(owned.episode!.claimedAt!).getTime()).toBeGreaterThanOrEqual(new Date(owned.episode!.queuedAt).getTime());

  await simulate(page, organization.id, "Qual o horário de sábado?", { conversationId });
  expect((await conversation(page, organization.id, conversationId)).messages.map(message => message.role)).toEqual(["customer", "customer", "customer"]);
  await page.reload();
  const draft = page.getByRole("textbox", { name: "Mensagem para o cliente" });
  const send = page.getByRole("button", { name: "Enviar mensagem simulada" });
  await draft.fill("Vou conferir a agenda e já retorno.");
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await draft.focus();
    for (let step = 0; step < 6; step++) await page.keyboard.press("Tab");
    await expect(send).toBeFocused();
    expect(await send.evaluate(element => element.matches(":focus-visible"))).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("#workspace-content").analyze()).violations).toEqual([]);
    await page.screenshot({ path: info.outputPath("atendimento-" + width + ".png") });
  }
  await page.keyboard.press("Enter");
  await expect(page.getByText("Vou conferir a agenda e já retorno.", { exact: true })).toBeVisible();
  expect((await conversation(page, organization.id, conversationId)).messages.at(-1)?.role).toBe("human");

  const release = page.getByRole("button", { name: "Devolver à IA" });
  await release.click();
  await expect(page.getByText("IA ativa", { exact: true }).first()).toBeVisible();
  const released = await conversation(page, organization.id, conversationId);
  expect(released.episode?.closedAt).toBeTruthy();
  expect(released.episode?.claimedAt).toBe(owned.episode?.claimedAt);
  expect(released.messages.filter(message => message.role === "assistant")).toHaveLength(0);

  await simulate(page, organization.id, "Qual o horário de atendimento agora?", { conversationId });
  const resumed = await conversation(page, organization.id, conversationId);
  expect(resumed.state).toBe("ai");
  expect(resumed.messages.filter(message => message.role === "assistant")).toEqual([
    expect.objectContaining({ body: expect.stringContaining("Terça a sábado, das 10h às 19h") }),
  ]);
  const audit = await request.get(provider + "/test/support-audit", { params: { email: organization.email } });
  expect(await audit.json()).toEqual({ episodes: 1, ai_messages: 1 });
});

test("difere dúvida fora do escopo de pedido explícito e protege a fila por sessão e organização", async ({ page, browser, request }) => {
  const own = await company(page, request, "Empresa da sessão", "Ana Exemplo");
  await saveProfile(page, own.id);
  const outOfScope = await simulate(page, own.id, "Qual é a capital da Islândia?");
  const human = await simulate(page, own.id, "Quero falar com um atendente");
  expect(await conversation(page, own.id, outOfScope)).toMatchObject({
    hotLead: false, state: "waiting_human", episode: { reason: "out_of_scope", alertStatus: "delivered" },
    messages: [{ role: "customer" }],
  });
  expect(await conversation(page, own.id, human)).toMatchObject({
    hotLead: false, state: "waiting_human", episode: { reason: "human_requested" },
  });
  await page.goto("/app?" + new URLSearchParams({ organization: own.id }));
  await expect(page.getByRole("link", { name: "Atendimento · 2 conversas para assumir" })).toHaveAttribute(
    "href", "/app/support?" + new URLSearchParams({ organization: own.id }),
  );
  await openConversation(page, own.id, outOfScope);
  await expect(page.getByText("Dúvida fora do escopo", { exact: true }).first()).toBeVisible();

  const action = { action: "assume", conversationId: outOfScope, revision: 2 };
  const body = { eventId: randomUUID(), text: pix };
  expect((await request.post(path(own.id) + "/simulate", { headers, data: body })).status()).toBe(401);
  expect((await page.request.post(path(own.id) + "/simulate", { headers: { Origin: "https://origem.example" }, data: body })).status()).toBe(403);
  const otherPage = await browser.newPage({ baseURL: site });
  try {
    const other = await company(otherPage, request, "Empresa isolada", "Pessoa visitante");
    expect((await otherPage.request.get(path(own.id), { params: { conversationId: outOfScope } })).status()).toBe(404);
    expect((await otherPage.request.get(path(other.id), { params: { conversationId: outOfScope } })).status()).toBe(404);
    expect((await otherPage.request.post(path(own.id), { headers, data: action })).status()).toBe(404);
    expect((await otherPage.request.post(path(own.id) + "/simulate", { headers, data: body })).status()).toBe(404);
    const grant = await request.post(provider + "/test/support-viewer", { data: { ownerEmail: own.email, viewerEmail: other.email } });
    expect(grant.status()).toBe(204);
    expect((await otherPage.request.get(path(own.id), { params: { conversationId: outOfScope } })).status()).toBe(200);
    expect((await otherPage.request.post(path(own.id), { headers, data: action })).status()).toBe(403);
    expect((await otherPage.request.post(path(own.id) + "/simulate", { headers, data: body })).status()).toBe(403);
    await openConversation(otherPage, own.id, outOfScope);
    await expect(otherPage.getByRole("button", { name: "Assumir conversa" })).toHaveCount(0);
    await expect(otherPage.getByRole("button", { name: "Simular mensagem" })).toHaveCount(0);
  } finally {
    await otherPage.close();
  }
});

test("encaminha pedidos de ajuda humana e confirmações de agenda em linguagem comum", async ({ page, request }) => {
  const organization = await company(page, request, "Ateliê de teste", "Lia Exemplo");
  await saveProfile(page, organization.id);
  const cases = [
    ["Preciso de ajuda humana.", "human_requested", "Solicitou atendimento humano", false],
    ["Prefiro atendimento humano.", "human_requested", "Solicitou atendimento humano", false],
    ["Não quero pagar agora, mas quero falar com um atendente.", "human_requested", "Solicitou atendimento humano", false],
    ["Fechado, pode agendar para terça às 14h.", "purchase_intent", "Intenção de compra", true],
  ] as const;
  for (const [text, reason, label, hotLead] of cases) {
    const id = await simulate(page, organization.id, text);
    expect(await conversation(page, organization.id, id)).toMatchObject({
      state: "waiting_human", hotLead, assigneeName: null,
      episode: { reason, alertStatus: "delivered" },
      messages: [{ role: "customer", body: text }],
    });
    await openConversation(page, organization.id, id);
    const detail = page.getByRole("region", { name: "Conversa", exact: true });
    await expect(detail.getByText(label, { exact: true })).toBeVisible();
    await expect(detail.getByText("A IA está pausada nesta conversa.")).toBeVisible();
  }
});

test("respostas rápidas consultam o perfil atual, preservam o rascunho e exigem envio explícito", async ({ page, request }, info) => {
  const organization = await company(page, request, "Oficina Exemplo", "Lia Exemplo");
  await saveProfile(page, organization.id);
  const id = await simulate(page, organization.id, pix);
  await openConversation(page, organization.id, id);
  const shortcuts = page.getByRole("group", {name:"Respostas rápidas"});
  const assume = page.getByRole("button", {name:"Assumir conversa"});
  await expect(assume).toBeVisible();
  await expect(shortcuts).toHaveCount(0);
  const pending = await conversation(page, organization.id, id);
  expect((await page.request.post(path(organization.id) + "/quick-reply", {
    headers, data:{conversationId:id, revision:pending.revision, shortcut:"pix", draftLength:0},
  })).status()).toBe(403);
  await assume.click();

  const editor = page.getByRole("textbox", {name:"Mensagem para o cliente"});
  const pixShortcut = shortcuts.getByRole("button", {name:"Pix",exact:true});
  const audit = async () => {
    const response = await request.get(provider + "/test/support-quick-reply-audit", {params:{email:organization.email}});
    expect(response.ok()).toBeTruthy();
    return await response.json();
  };
  const before = await audit();
  await pixShortcut.click();
  await expect(page.getByText("Preencha Pix em Minha Empresa para usar este atalho.")).toBeVisible();
  await expect(editor).toHaveValue("");
  expect(await audit()).toEqual(before);

  const settings = await page.context().newPage();
  try {
    await settings.goto("/app/settings/workspace?" + new URLSearchParams({organization:organization.id}));
    const form = settings.getByRole("region", {name:"Dados do negócio"});
    await form.getByLabel("Chave Pix").fill("chave inválida");
    await form.getByLabel("Localização ou endereço").fill("Rua Exemplo, 321");
    await form.getByLabel("Serviços e preços").fill("Revisão completa — R$ 290");
    await form.getByLabel("Instruções ou link de agendamento").fill("https://agenda.oficina.example/");
    await form.getByRole("button", {name:"Salvar dados da empresa"}).click();
    await expect(form.getByRole("status")).toContainText("Confira o formato da chave Pix");
    await expect(form.getByLabel("Localização ou endereço")).toHaveValue("Rua Exemplo, 321");
    await form.getByLabel("Chave Pix").fill("pagamentos@oficina.example");
    await form.getByRole("button", {name:"Salvar dados da empresa"}).click();
    await expect(form.getByRole("status")).toContainText("Dados da empresa salvos.");
  } finally {
    await settings.close();
  }

  await editor.fill("x".repeat(2000));
  await pixShortcut.click();
  await expect(page.getByText(/ultrapassa o limite do rascunho/u)).toBeVisible();
  await expect(editor).toHaveValue("x".repeat(2000));
  expect(await audit()).toEqual(before);

  const cases = [
    ["Pix", "Chave Pix: pagamentos@oficina.example"],
    ["Localização", "Localização: Rua Exemplo, 321"],
    ["Serviços e preços", "Revisão completa — R$ 290"],
    ["Agendamento", "Agendamento: https://agenda.oficina.example/"],
  ] as const;
  for (const [name, suggestion] of cases) {
    await editor.fill("Olá!");
    await shortcuts.getByRole("button", {name,exact:true}).click();
    await expect(editor).toHaveValue("Olá!\n\n" + suggestion);
    await expect(editor).toBeFocused();
    expect((await audit()).messages).toBe(before.messages);
  }
  expect((await audit()).uses).toBe(4);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({width, height:900});
    await editor.focus();
    await page.keyboard.press("Tab");
    await expect(pixShortcut).toBeFocused();
    expect(await pixShortcut.evaluate(element=>element.matches(":focus-visible"))).toBe(true);
    const sizes = await shortcuts.getByRole("button").evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().height));
    expect(sizes.every(height=>height>=44)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({page}).include(".support-quick-replies").analyze()).violations).toEqual([]);
    await shortcuts.screenshot({path:info.outputPath(`atalhos-${width}.png`)});
  }
  await page.keyboard.press("Enter");
  await expect(editor).toHaveValue(/pagamentos@oficina\.example/u);
  expect((await audit()).uses).toBe(4);
  expect((await audit()).messages).toBe(before.messages);
  const edited = "Pode agendar pelo link https://agenda.oficina.example/. Se precisar, me avise.";
  await editor.fill(edited);
  await page.getByRole("button", {name:"Enviar mensagem simulada"}).click();
  await expect(page.getByRole("list",{name:"Mensagens da conversa"}).getByText(edited,{exact:true})).toBeVisible();
  expect(await audit()).toEqual({messages:before.messages+1,uses:4});
  await page.getByRole("button", {name:"Devolver à IA"}).click();
  await expect(shortcuts).toHaveCount(0);
});
