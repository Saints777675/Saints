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
  await page.getByRole("textbox", { name: "Buscar por nome, WhatsApp ou placa" }).fill("ABC-4D21");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("link", { name: "Bruno Almeida" })).toHaveCount(0);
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

test("prévia salva cliente e box, registra atendimento e aceita orçamento público", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "Chrome", "Os navegadores compartilham os registros fictícios da prévia.");
  await page.goto("/app");
  const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
  await page.getByRole("button", { name: "Registrar chegada", exact: true }).click();
  await expect(page.getByRole("button", { name: "Iniciar execução", exact: true })).toBeVisible();

  await menu.getByRole("link", { name: "Clientes e veículos" }).click();
  await page.getByText("Novo cliente", { exact: true }).click();
  await page.getByLabel("Nome do cliente").fill("Cliente de teste fictício");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(page.getByRole("heading", { name: "Cliente de teste fictício" })).toBeVisible();

  await menu.getByRole("link", { name: "Configurações", exact: true }).click();
  const boxes = page.getByRole("region", { name: "Boxes disponíveis" });
  await boxes.getByRole("button", { name: "Novo box" }).click();
  await boxes.getByLabel("Nome do box").fill("Box de teste fictício");
  await boxes.getByRole("button", { name: "Salvar box" }).click();
  await expect(boxes.getByRole("button", { name: "Editar Box de teste fictício" })).toBeVisible();

  await menu.getByRole("link", { name: "Orçamentos", exact: true }).click();
  await page.getByRole("link", { name: "Manutenção de Vitrificação · Jeep Compass" }).click();
  const share = page.getByRole("region", { name: "Compartilhar orçamento" });
  await share.getByRole("button", { name: "Copiar link" }).click();
  const link = await share.getByLabel("Link individual").inputValue();
  const client = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await client.goto(link);
    await expect(client.getByRole("heading", { name: "Orçamento", exact: true })).toBeVisible();
    await client.getByRole("button", { name: "Aprovar orçamento" }).click();
    await expect(client.getByRole("status")).toContainText("Sua aprovação foi registrada.");
  } finally {
    await client.close();
  }
});
