import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`busca global Ctrl+K e botão Buscar no estúdio em ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();

    // Estética Automotiva expõe somente a ferramenta de busca global no cabeçalho
    const searchButton = page.getByRole("button", { name: "Buscar no espaço" });
    await expect(searchButton).toBeVisible();
    const buttonBox = await searchButton.boundingBox();
    expect(buttonBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(buttonBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole("button", { name: "Criar registro" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Notificações" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Preferências do espaço" })).toHaveCount(0);

    // Abertura pelo botão e fechamento por Escape com restauração de foco
    await searchButton.click();
    const dialog = page.getByRole("dialog", { name: "Saints Command" });
    await expect(dialog).toBeVisible();
    if (info.project.name === "Chrome") {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(searchButton).toBeFocused();

    // Abertura via atalho Ctrl+K
    await expect(async () => {
      if (!(await dialog.isVisible())) await page.keyboard.press("Control+k");
      await expect(dialog).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    const input = dialog.getByLabel("Buscar comandos e registros");
    await expect(input).toBeFocused();

    const results = dialog.getByRole("region", { name: "Resultados do workspace" });

    // Placa com hífen (ABC-4D21) e filtro por tipo
    await input.fill("ABC-4D21");
    const bmwVehicle = results.getByRole("link", { name: /^BMW 320i.*ABC4D21/ });
    await expect(bmwVehicle).toBeVisible();
    await expect(results.getByRole("link", { name: /Polimento Técnico \+ Vitrificação 9H/ })).toBeVisible();
    const resultBox = await bmwVehicle.boundingBox();
    expect(resultBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const kindSelect = dialog.getByLabel("Tipo de resultado");
    await kindSelect.selectOption("quote");
    await expect(results.getByRole("link", { name: /Polimento Técnico \+ Vitrificação 9H/ })).toBeVisible();
    await expect(bmwVehicle).toHaveCount(0);
    await kindSelect.selectOption("all");

    // Placa sem hífen (ABC4D21) + navegação integral por teclado (ArrowDown + Enter)
    await input.fill("ABC4D21");
    await expect(results.getByRole("link", { name: /^BMW 320i.*ABC4D21/ })).toBeVisible();
    await expect(results.getByRole("link", { name: /Polimento Técnico \+ Vitrificação 9H/ })).toBeVisible();
    const firstOption = results.locator("[data-command-option]").first();
    const firstOptionHref = await firstOption.getAttribute("href");
    expect(firstOptionHref).toMatch(/^\/app\/sales\/(contacts|proposals)\?/);
    await input.focus();
    await page.keyboard.press("ArrowDown");
    await expect(firstOption).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(firstOptionHref!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"));

    // Reabre por Ctrl+K para buscar cliente e navegar para Clientes e veículos
    await expect(async () => {
      if (!(await dialog.isVisible())) await page.keyboard.press("Control+k");
      await expect(dialog).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await input.fill("Camila");
    const camilaLink = results.getByRole("link", { name: /Camila Rocha/ }).first();
    await expect(camilaLink).toBeVisible();
    await camilaLink.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/app\/sales\/contacts\?organization=00000000-0000-4000-8000-000000000201&id=30000000-0000-4000-8000-000000000002/);

    // Busca de veículo e navegação
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible();
    await input.fill("Macan");
    const macanLink = results.getByRole("link", { name: /^Porsche Macan.*XYZ9K88/ });
    await expect(macanLink).toBeVisible();
    await macanLink.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/app\/sales\/contacts\?organization=00000000-0000-4000-8000-000000000201&id=30000000-0000-4000-8000-000000000002/);

    // Busca de orçamento e navegação para Orçamentos
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible();
    await input.fill("PPF Frontal");
    const ppfLink = results.getByRole("link", { name: /PPF Frontal Completo/ }).first();
    await expect(ppfLink).toBeVisible();
    await ppfLink.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/app\/sales\/proposals\?organization=00000000-0000-4000-8000-000000000201&mode=quotes&id=50000000-0000-4000-8000-000000000002/);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("busca global respeita prefers-reduced-motion e mantém zero violações Axe", async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    await page.goto("/app");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Saints Command" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Buscar comandos e registros").fill("ABC-4D21");
    await expect(dialog.getByRole("region", { name: "Resultados do workspace" }).getByRole("link", { name: /^BMW 320i.*ABC4D21/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (info.project.name === "Chrome") {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  } finally {
    await context.close();
  }
});
