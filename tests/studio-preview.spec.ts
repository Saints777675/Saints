import { expect, test } from "@playwright/test";

test("prévia carrega os seis módulos e pesquisa clientes pela placa", async ({ page, baseURL }) => {
  await page.goto("/app");
  const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
  await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Veículos por box" })).toBeVisible();

  await menu.getByRole("link", { name: "Agenda", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible();
  const week = page.getByRole("button", { name: "Semana", exact: true });
  await week.click();
  await expect(week).toHaveAttribute("aria-pressed", "true");

  await menu.getByRole("link", { name: "Orçamentos", exact: true }).click();
  await expect(page.getByRole("region", { name: "Lista de orçamentos" }).getByRole("link").first()).toBeVisible();

  const listing = page.waitForResponse(response =>
    new URL(response.url()).pathname.endsWith("/commercial") && response.request().method() === "PUT",
  );
  await menu.getByRole("link", { name: "Clientes e veículos" }).click();
  const response = await listing;
  expect(response.status()).toBe(200);
  await expect(page.getByRole("link", { name: "Rafael Mendes" })).toBeVisible();
  const query = page.getByRole("textbox", { name: "Buscar por nome, WhatsApp ou placa" });
  for (const term of ["Rafael Mendes", "(27) 99799-5181", "27997995181", "ABC-4D21", "ABC4D21"]) {
    await query.fill(term);
    const search = page.waitForResponse(result =>
      new URL(result.url()).pathname.endsWith("/commercial") &&
      result.request().method() === "PUT" && result.request().postDataJSON()?.q === term,
    );
    await query.press("Enter");
    expect((await search).status()).toBe(200);
    await expect(page.getByRole("link", { name: "Bruno Almeida" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Rafael Mendes" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Rafael Mendes" }).click();
  await expect(page.getByRole("region", { name: "Veículos", exact: true })).toContainText("ABC4D21");
  const crossOrigin = await page.request.put(response.url(), {
    headers: { Origin: "https://unrelated.example" }, data: { view: "contacts" },
  });
  expect(crossOrigin.status()).toBe(403);
  expect(new URL(response.url()).origin).toBe(baseURL);

  await menu.getByRole("link", { name: "Configurações", exact: true }).click();
  await expect(page.getByRole("region", { name: "Serviços e preços base" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Boxes disponíveis" })).toBeVisible();

  await menu.getByRole("link", { name: "Saints IA", exact: true }).click();
  for (const name of ["WhatsApp", "Criar foto e vídeo", "Auditoria", "Conversa e comandos"]) {
    const tab = page.getByRole("tab", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }
  await page.getByRole("textbox", { name: "Pedido para a Saints IA" }).fill("Conferir agenda de hoje");
  const operation = page.waitForResponse(result => result.request().method() === "POST" &&
    /\/organizations\/[^/]+\/assistant$/.test(new URL(result.url()).pathname));
  await page.getByRole("button", { name: "Executar", exact: true }).click();
  expect((await operation).status()).toBe(200);
  await expect(page.getByText("Resposta pronta.", { exact: true })).toBeVisible();
});

test("jornada automotiva do cliente à entrega e ao retorno", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "Chrome", "Os navegadores compartilham os registros fictícios da prévia.");
  test.setTimeout(60_000);
  await page.goto("/app");
  const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
  await page.getByRole("button", { name: "Registrar chegada", exact: true }).click();
  await expect(page.getByRole("button", { name: "Iniciar execução", exact: true })).toBeVisible();

  await menu.getByRole("link", { name: "Clientes e veículos" }).click();
  await page.getByText("Novo cliente", { exact: true }).click();
  await page.getByLabel("Nome do cliente").fill("Cliente de teste fictício");
  await page.getByLabel("WhatsApp", { exact: true }).fill("(27) 99999-1234");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(page.getByRole("heading", { name: "Cliente de teste fictício" })).toBeVisible();
  const contactUrl = page.url();
  const vehicles = page.getByRole("region", { name: "Veículos", exact: true });
  await vehicles.getByText("Vincular veículo", { exact: true }).press("Enter");
  await vehicles.getByLabel("Marca").fill("Fiat");
  await vehicles.getByLabel("Modelo").fill("Uno");
  await vehicles.getByLabel("Placa").fill("TST1A23");
  await vehicles.getByRole("button", { name: "Salvar veículo" }).click();
  await expect(vehicles.getByText("Fiat Uno", { exact: true })).toBeVisible();
  await vehicles.getByLabel("Marca").fill("Fiat");
  await vehicles.getByLabel("Modelo").fill("Uno duplicado");
  await vehicles.getByLabel("Placa").fill("tst-1a23");
  await vehicles.getByRole("button", { name: "Salvar veículo" }).click();
  await expect(vehicles.getByRole("alert")).toContainText("Esta placa já está vinculada");

  await menu.getByRole("link", { name: "Configurações", exact: true }).click();
  const boxes = page.getByRole("region", { name: "Boxes disponíveis" });
  await boxes.getByRole("button", { name: "Novo box" }).click();
  await boxes.getByLabel("Nome do box").fill("Box de teste fictício");
  await boxes.getByRole("button", { name: "Salvar box" }).click();
  await expect(boxes.getByRole("button", { name: "Editar Box de teste fictício" })).toBeVisible();

  await menu.getByRole("link", { name: "Orçamentos", exact: true }).click();
  await page.getByRole("link", { name: "Novo orçamento", exact: true }).click();
  await page.getByLabel("Buscar cliente").fill("TST-1A23");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("combobox", { name: "Cliente", exact: true }).selectOption(new URL(contactUrl).searchParams.get("id")!);
  await page.getByLabel("Título do orçamento").fill("Orçamento da jornada fictícia");
  await page.getByRole("combobox", { name: "Serviço", exact: true }).selectOption({ label: "Lavagem Detalhada" });
  const localDate = (date: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(date);
  const today = localDate(new Date());
  const maintenance = localDate(new Date(Date.now() + 30 * 86400_000));
  await page.getByLabel("Validade", { exact: true }).fill(maintenance);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByRole("heading", { name: "Orçamento da jornada fictícia" })).toBeVisible();
  const share = page.getByRole("region", { name: "Compartilhar orçamento" });
  await share.getByRole("button", { name: "Copiar link" }).click();
  const link = await share.getByLabel("Link individual").inputValue();
  const client = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await client.goto(link);
    await expect(client.getByRole("heading", { name: "Orçamento", exact: true })).toBeVisible();
    await expect(client.locator(".quote-total")).toContainText("280,00");
    expect(await client.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await client.getByRole("button", { name: "Aprovar orçamento" }).press("Enter");
    await expect(client.getByRole("status")).toContainText("Sua aprovação foi registrada.");
    const decision = new URL(link);
    decision.pathname = decision.pathname.replace("/o/", "/api/v1/public/quotes/") + "/decision";
    const repeat = await client.request.post(decision.href, {
      headers: { Origin: decision.origin }, data: { decision: "declined" },
    });
    expect(repeat.status()).toBe(409);
  } finally {
    await client.close();
  }

  await page.reload();
  await page.getByRole("link", { name: "Reservar box" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova reserva no box" });
  await dialog.locator("#res-box").selectOption({ label: "Box de teste fictício" });
  await dialog.locator("#res-start-date").fill(today);
  await dialog.locator("#res-start-time").fill("09:00");
  await dialog.getByRole("button", { name: "Criar reserva" }).click();
  const detail = page.locator(".agenda-detail-panel");
  await detail.getByRole("button", { name: "Confirmar reserva no box" }).click();
  await expect(page.getByRole("status")).toContainText("Reserva confirmada no box.");
  const slot = page.getByRole("button", { name: /Fiat Uno · TST1A23/ }).filter({ visible: true }).first();
  await expect(slot).toBeVisible();
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  if (new Date(today + "T12:00:00Z").getUTCDay() === 0) {
    await page.locator(".agenda-toolbar").getByRole("checkbox").check();
  }
  await expect(slot).toBeVisible();

  await menu.getByRole("link", { name: "Hoje", exact: true }).click();
  const card = page.locator("article.today-box-card", { hasText: "Box de teste fictício" });
  for (const name of ["Registrar chegada", "Iniciar execução", "Marcar pronto para entrega", "Registrar entrega"]) {
    await card.getByRole("button", { name, exact: true }).click();
  }
  const delivery = page.locator("section.today-delivery-bar");
  await delivery.locator('input[name="next_maintenance_on"]').fill(maintenance);
  await delivery.getByRole("button", { name: "Concluir entrega e salvar retorno manual" }).click();
  await expect(page.locator("#lista-retorno-manual")).toContainText("Cliente de teste fictício");
  await page.goto(contactUrl);
  await expect(page.getByRole("region", { name: "Veículos", exact: true })).toContainText("Lavagem Detalhada");

  const organization = new URL(contactUrl).searchParams.get("organization");
  expect(organization).toBeTruthy();
  const readPrice = async () => {
    const result = await page.request.get(`/api/v1/organizations/${organization}/settings/catalog`);
    expect(result.ok()).toBe(true);
    const { data } = await result.json();
    return data.services.find((service: { name: string }) => service.name === "Lavagem Detalhada")?.base_price_cents;
  };
  expect(await readPrice()).toBe(28000);
  await menu.getByRole("link", { name: "Saints IA", exact: true }).click();
  await page.getByLabel("Pedido para a Saints IA").fill("Alterar preço de Lavagem Detalhada para R$ 300,00");
  await page.getByRole("button", { name: "Executar", exact: true }).click();
  const proposal = page.locator("section.saints-ai-proposal").first();
  await expect(proposal).toContainText("R$ 280,00");
  await expect(proposal).toContainText("R$ 300,00");
  expect(await readPrice()).toBe(28000);
  await proposal.getByRole("button", { name: "Confirmar ação" }).click();
  await expect.poll(readPrice).toBe(30000);
});
