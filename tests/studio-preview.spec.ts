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

test("Sprint 4: preços por porte, pacotes, Pix do sinal, reserva vinculada e impressão PDF na prévia", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "Chrome", "Os navegadores compartilham os registros fictícios da prévia.");
  test.setTimeout(90_000);

  await page.goto("/app");
  const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
  await menu.getByRole("link", { name: "Configurações", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/settings\/workspace\?organization=/);
  await expect(page.getByRole("heading", { name: "Configurações", exact: true })).toBeVisible();
  const organization = new URL(page.url()).searchParams.get("organization");
  expect(organization).toBeTruthy();

  // Configurar pacote com preços por porte e box dedicado
  const services = page.getByRole("region", { name: "Serviços e preços base" });
  await services.getByRole("button", { name: "Novo serviço" }).click();
  const serviceForm = services.locator("form");
  await serviceForm.getByLabel("Nome do serviço").fill("Combo Sprint 4");
  await serviceForm.getByLabel("Duração", { exact: true }).fill("3");
  await serviceForm.getByLabel("Unidade de duração").selectOption("hours");
  await serviceForm.getByLabel("Preço base em reais").fill("1850,00");
  await serviceForm.getByLabel("Preço Hatch (opcional)").fill("1750,00");
  await serviceForm.getByLabel("Preço Sedan (opcional)").fill("1950,00");
  await serviceForm.getByLabel("Preço SUV (opcional)").fill("2250,00");
  await serviceForm.getByLabel("Preço Picape (opcional)").fill("2550,00");
  await serviceForm.getByLabel("Este cadastro é um pacote/combo").check();
  await serviceForm.getByLabel("Itens do pacote / combo (opcional)").fill("Lavagem + Polimento + Vitrificação 9H");
  await serviceForm.getByRole("button", { name: "Salvar serviço" }).click();
  const comboRow = services.getByRole("listitem").filter({ hasText: "Combo Sprint 4" });
  await expect(comboRow).toBeVisible();
  await expect(comboRow).toContainText(/Hatch R\$\s*1\.750,00 · Sedan R\$\s*1\.950,00 · SUV R\$\s*2\.250,00 · Picape R\$\s*2\.550,00/);

  const boxes = page.getByRole("region", { name: "Boxes disponíveis" });
  await boxes.getByRole("button", { name: "Novo box" }).click();
  await boxes.getByLabel("Nome do box").fill("Box Sprint 4 Preview");
  await boxes.getByRole("button", { name: "Salvar box" }).click();
  await expect(boxes.getByRole("button", { name: "Editar Box Sprint 4 Preview" })).toBeVisible();

  // Configurar chave Pix do sinal opcional
  const pixRegion = page.getByRole("region", { name: "Chave Pix do sinal" });
  await pixRegion.getByLabel("Chave Pix do sinal (opcional)").fill("pix-prime@saints.example");
  await pixRegion.getByRole("button", { name: "Salvar chave Pix" }).click();
  await expect(pixRegion.getByRole("status")).toHaveText("Chave Pix do sinal salva.");

  // Criar orçamento selecionando porte do veículo e pacote
  await menu.getByRole("link", { name: "Orçamentos", exact: true }).click();
  await page.getByRole("link", { name: "Novo orçamento", exact: true }).click();
  await page.getByLabel("Buscar cliente").fill("ABC-4D21");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const customers = page.getByRole("combobox", { name: "Cliente", exact: true });
  await expect(customers.getByRole("option", { name: /Rafael Mendes/ })).toBeAttached();
  const rafaelOption = await customers.locator("option", { hasText: "Rafael Mendes" }).getAttribute("value");
  await customers.selectOption(rafaelOption!);

  await page.getByLabel("Título do orçamento").fill("Orçamento Combo SUV Sprint 4");
  const maintenance = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(
    new Date(Date.now() + 30 * 86_400_000),
  );
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  await page.getByLabel("Validade", { exact: true }).fill(maintenance);
  await page.getByLabel("Porte do veículo (opcional)").selectOption("suv");
  await page.getByRole("combobox", { name: "Serviço", exact: true }).selectOption({ label: "Combo Sprint 4" });
  await expect(page.getByLabel("Valor unitário em reais")).toHaveValue("2250,00");
  await expect(page.getByRole("textbox", { name: "Descrição", exact: true })).toHaveValue("Lavagem + Polimento + Vitrificação 9H");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByRole("heading", { name: "Orçamento Combo SUV Sprint 4" })).toBeVisible();
  await expect(page.locator(".quote-total")).toContainText("2.250,00");
  const detailUrl = page.url();

  const share = page.getByRole("region", { name: "Compartilhar orçamento" });
  await share.getByRole("button", { name: "Copiar link" }).click();
  const publicLink = await share.getByLabel("Link individual").inputValue();

  const clientContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const client = await clientContext.newPage();
  try {
    await client.goto(publicLink);
    await expect(client.getByRole("heading", { name: "Orçamento", exact: true })).toBeVisible();
    expect(await client.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await client.getByRole("button", { name: "Aprovar orçamento" }).press("Enter");
    await expect(client.getByRole("status")).toContainText("Sua aprovação foi registrada.");

    const pixCard = client.getByRole("region", { name: "Pix para pagamento do sinal" });
    await expect(pixCard).toContainText("pix-prime@saints.example");
    await pixCard.getByRole("button", { name: "Copiar Pix" }).click();
    await expect(pixCard.getByRole("button", { name: "Pix copiado" })).toBeVisible();
    expect(await client.evaluate(() => navigator.clipboard.readText())).toBe("pix-prime@saints.example");
    await expect(client.getByRole("button", { name: "Baixar / Imprimir comprovante (PDF)" })).toBeVisible();

    // Vincular reserva de box ao orçamento aprovado e confirmar na visão interna e pública
    await page.reload();
    await page.getByRole("link", { name: "Reservar box" }).click();
    const dialog = page.getByRole("dialog", { name: "Nova reserva no box" });
    await dialog.locator("#res-box").selectOption({ label: "Box Sprint 4 Preview" });
    await dialog.locator("#res-start-date").fill(today);
    await dialog.locator("#res-start-time").fill("14:00");
    await dialog.getByRole("button", { name: "Criar reserva" }).click();
    await expect(dialog).toBeHidden();
    await page.locator(".agenda-detail-panel").getByRole("button", { name: "Confirmar reserva no box" }).click();
    await expect(page.getByRole("status")).toContainText("Reserva confirmada no box.");

    await page.goto(detailUrl);
    await expect(page.getByRole("region", { name: "Reserva vinculada" })).toContainText("Box Sprint 4 Preview");
    await expect(page.getByRole("region", { name: "Reserva vinculada" })).toContainText("Confirmada");
    await expect(page.getByRole("region", { name: "Pix para pagamento do sinal" })).toContainText("pix-prime@saints.example");

    await client.reload();
    await expect(client.getByRole("region", { name: "Reserva vinculada" })).toContainText("Box Sprint 4 Preview");
    await expect(client.getByRole("region", { name: "Reserva vinculada" })).toContainText("Confirmada");
    await expect(client.getByRole("region", { name: "Pix para pagamento do sinal" })).toContainText("pix-prime@saints.example");

    // Verificar impressão/PDF em modo print no link público e no detalhe interno
    await client.emulateMedia({ media: "print" });
    const publicPrint = await client.evaluate(() => {
      const bodyStyle = getComputedStyle(document.body);
      const sheetStyle = getComputedStyle(document.querySelector(".quote-sheet")!);
      const receiptStyle = getComputedStyle(document.querySelector(".quote-pix-card")!);
      const printHeader = document.querySelector(".quote-print-only")!;
      const hidden = [...document.querySelectorAll(".quote-print-hidden")];
      return {
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
        sheetBg: sheetStyle.backgroundColor,
        receiptBg: receiptStyle.backgroundColor,
        itemsPColor: getComputedStyle(document.querySelector(".quote-items p")!).color,
        headingSpanColor: getComputedStyle(document.querySelector(".quote-heading > span")!).color,
        printHeaderVisible: getComputedStyle(printHeader).display !== "none",
        printHeaderText: printHeader.textContent ?? "",
        allHiddenGone: hidden.every(el => getComputedStyle(el).display === "none"),
        mainText: document.querySelector("main")?.textContent ?? "",
      };
    });
    expect(publicPrint.bodyBg).toBe("rgb(255, 255, 255)");
    expect(publicPrint.bodyColor).toBe("rgb(17, 17, 17)");
    expect(publicPrint.sheetBg).toBe("rgb(255, 255, 255)");
    expect(publicPrint.receiptBg).toBe("rgb(255, 255, 255)");
    expect(publicPrint.itemsPColor).toBe("rgb(63, 63, 70)");
    expect(publicPrint.headingSpanColor).toBe("rgb(63, 63, 70)");
    expect(publicPrint.printHeaderVisible).toBe(true);
    expect(publicPrint.printHeaderText).toContain("Comprovante de Orçamento Aprovado");
    expect(publicPrint.allHiddenGone).toBe(true);
    expect(publicPrint.mainText).toContain("2.250,00");
    expect(publicPrint.mainText).toContain("pix-prime@saints.example");
    expect(publicPrint.mainText).toContain("Box Sprint 4 Preview");

    await page.emulateMedia({ media: "print" });
    const internalPrint = await page.evaluate(() => ({
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      itemsPColor: getComputedStyle(document.querySelector(".quote-items p")!).color,
      headingSpanColor: getComputedStyle(document.querySelector(".quote-heading > span")!).color,
      sidebarDisplay: getComputedStyle(document.querySelector(".workspace > aside")!).display,
      headerDisplay: getComputedStyle(document.querySelector(".workspace-body > header")!).display,
      allHiddenGone: [...document.querySelectorAll(".quote-print-hidden")].every(el => getComputedStyle(el).display === "none"),
    }));
    expect(internalPrint.bodyBg).toBe("rgb(255, 255, 255)");
    expect(internalPrint.bodyColor).toBe("rgb(17, 17, 17)");
    expect(internalPrint.itemsPColor).toBe("rgb(63, 63, 70)");
    expect(internalPrint.headingSpanColor).toBe("rgb(63, 63, 70)");
    expect(internalPrint.sidebarDisplay).toBe("none");
    expect(internalPrint.headerDisplay).toBe("none");
    expect(internalPrint.allHiddenGone).toBe(true);

    // Isolamento de estúdio e bloqueio de mutação cross-origin
    const foreignOrg = "00000000-0000-4000-8000-000000000999";
    expect((await page.request.get(`/api/v1/organizations/${foreignOrg}/settings/catalog`)).status()).toBe(404);
    expect((await page.request.get(`/api/v1/organizations/${foreignOrg}/studio-profile`)).status()).toBe(404);
    expect((await page.request.patch(`/api/v1/organizations/${organization}/studio-profile`, {
      headers: { Origin: "https://unrelated.example" },
      data: { pixKey: "cross-origin@saints.example" },
    })).status()).toBe(403);
    expect((await page.request.post(`/api/v1/organizations/${organization}/settings/catalog`, {
      headers: { Origin: "https://unrelated.example" },
      data: { action: "save_box", value: { name: "Inválido", description: "", display_order: 99 } },
    })).status()).toBe(403);
  } finally {
    await clientContext.close();
  }
});

test("Sprint 6: diagnósticos comerciais da Saints IA e rascunho de WhatsApp na prévia", async ({ page }) => {
  const externalWhatsAppRequests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("wa.me") || req.url().includes("whatsapp")) {
      externalWhatsAppRequests.push(req.url());
    }
  });

  await page.goto("/app/assistant");
  const ops = page.locator("section.saints-ai-ops").first();
  await expect(ops).toBeVisible();

  // R1: "Onde tenho janela livre esta semana?"
  const weeklyBtn = ops.getByRole("button", { name: "Onde tenho janela livre esta semana?" });
  await expect(weeklyBtn).toBeVisible();
  await weeklyBtn.click();

  const weeklyTurn = ops.locator("article.saints-ai-turn").first();
  await expect(weeklyTurn).toContainText("Janelas livres da semana");
  await expect(weeklyTurn.locator(".saints-ai-data-card").first()).toBeVisible();
  const agendaLink = weeklyTurn.locator(".saints-ai-data-card a.saints-ai-link").first();
  await expect(agendaLink).toHaveAttribute("href", /\/app\/agenda/);

  // R2: "Orçamentos sem resposta há +3 dias" + "Preparar WhatsApp"
  const staleBtn = ops.getByRole("button", { name: "Orçamentos sem resposta há +3 dias" });
  await expect(staleBtn).toBeVisible();
  await staleBtn.click();

  const staleTurn = ops.locator("article.saints-ai-turn").first();
  await expect(staleTurn).toContainText("Orçamentos sem resposta (+3 dias)");
  const marianaCard = staleTurn.locator(".saints-ai-data-card", {
    hasText: "Higienização Interna + Selante · Audi Q3",
  });
  await expect(marianaCard).toBeVisible();
  await expect(marianaCard).toContainText("Mariana Costa");
  await expect(marianaCard).toContainText("Sem resposta há 4 dias");

  const prepareBtn = marianaCard.getByRole("button", { name: /Preparar WhatsApp/ });
  await expect(prepareBtn).toBeVisible();
  await prepareBtn.click();

  const waTurn = ops.locator("article.saints-ai-turn").first();
  const waCard = waTurn.locator("section.saints-ai-whatsapp-card");
  await expect(waCard).toBeVisible();
  await expect(waCard).toContainText("Mariana Costa");
  await expect(waCard).toContainText("27999778899");
  await expect(waCard).toContainText("Nenhuma mensagem é enviada automaticamente.");

  const waTextarea = waCard.getByLabel("Mensagem editável");
  const customMessage = "Olá Mariana! Podemos agendar a higienização do Audi Q3 nesta semana?";
  await waTextarea.fill(customMessage);
  await expect(waCard.getByRole("link", { name: "Abrir no WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/5527999778899?text=${encodeURIComponent(customMessage)}`,
  );
  await expect(page).toHaveURL(/\/app\/assistant/);
  expect(externalWhatsAppRequests).toEqual([]);
});
