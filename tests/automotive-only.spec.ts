import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) test(`Home com cadastro e login e painel de Estética Automotiva em ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");

  const hero = page.locator(".landing-hero");
  await expect(hero.getByRole("heading", { name: /Simplifique o trabalho.*Multiplique o potencial/ })).toBeVisible();
  await expect(hero.getByRole("link", { name: "Entrar",exact:true })).toHaveAttribute("href", "/login");
  await expect(hero.getByRole("link", { name: "Criar conta",exact:true })).toHaveAttribute("href", "/register");

  // Sem parte empresarial e sem mensagem de piloto na Home
  await expect(page.getByText(/Prestadores de serviços/i)).toHaveCount(0);
  await expect(page.getByText(/Processos administrativos/i)).toHaveCount(0);
  await expect(page.getByText(/Automações/i)).toHaveCount(0);
  await expect(page.getByText(/\bPiloto\b/i)).toHaveCount(0);

  const segmentSection = page.getByRole("region", { name: "Soluções por segmento" });
  await expect(segmentSection.getByText("Versão disponível")).toBeVisible();
  await expect(segmentSection.getByRole("link", { name: /Conhecer Estética Automotiva/ })).toHaveAttribute("href", "/estetica-automotiva");

  await expect(page.getByRole("heading", { name: "Como funciona na estética automotiva" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /A Saints no seu negócio de estética automotiva/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Perguntas.*frequentes/ })).toBeVisible();

  const nav = width === 390
    ? page.getByRole("navigation", { name: "Navegação móvel" })
    : page.getByRole("navigation", { name: "Navegação principal" });
  if (width === 390) await page.getByLabel("Menu de navegação").click();
  await nav.getByText("Soluções", { exact: true }).click();
  await nav.getByRole("link", { name: "Estética Automotiva", exact: true }).click();

  await expect(page).toHaveURL(/\/estetica-automotiva$/);
  await expect(page.getByRole("heading", { name: "A plataforma operacional da Saints para estúdios automotivos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "O que a Saints resolve no seu estúdio" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Do orçamento ao retorno de manutenção" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tudo o que você encontra no painel" })).toBeVisible();
  await expect(page.getByText(/\bPiloto\b/i)).toHaveCount(0);

  const footer = page.getByRole("region", { name: "Comece a organizar seu estúdio" });
  await expect(footer.getByRole("link", { name: /Entrar/ })).toHaveAttribute("href", "/login");
  await expect(footer.getByRole("link", { name: /Criar conta/ })).toHaveAttribute("href", "/register");

  const contact = await page.getByRole("link", { name: "Falar sobre meu estúdio" }).first().getAttribute("href");
  expect(new URL(contact!).searchParams.get("text")).toContain("quero saber como ela pode ajudar meu estúdio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.goto("/login");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("E-mail")).toBeVisible();

  // Rotas empresariais redirecionadas
  await page.goto("/platform");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/app/sales/opportunities");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app/crm");
  await expect(page).toHaveURL(/\/login$/);
});
