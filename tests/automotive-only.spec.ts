import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) test(`Home livre e botão Entrar levando direto ao painel em ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");

  const hero = page.locator(".landing-hero");
  await expect(hero.locator(".hero-spark")).toHaveCount(0);
  await expect(hero.getByRole("heading", { name: /Simplifique o trabalho.*Multiplique o potencial/ })).toBeVisible();
  await expect(hero.getByRole("link", { name: /^Entrar$/ })).toHaveAttribute("href", "/app");
  await expect(hero.getByRole("link", { name: "Conhecer Estética Automotiva", exact: true })).toHaveAttribute("href", "/estetica-automotiva");
  await expect(page.locator('a[href="/login"], a[href="/register"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Criar conta$/i })).toHaveCount(0);

  // Sem parte empresarial e sem mensagem de piloto na Home
  await expect(page.getByText(/Prestadores de serviços/i)).toHaveCount(0);
  await expect(page.getByText(/Processos administrativos/i)).toHaveCount(0);
  await expect(page.getByText(/Automações/i)).toHaveCount(0);
  await expect(page.getByText(/\bPiloto\b/i)).toHaveCount(0);

  const segmentSection = page.getByRole("region", { name: "Soluções por segmento" });
  await expect(segmentSection.getByText("Versão disponível")).toBeVisible();
  await expect(segmentSection.getByRole("link", { name: /^Entrar$/ })).toHaveAttribute("href", "/app");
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
  await expect(page.locator('a[href="/login"], a[href="/register"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Criar conta$/i })).toHaveCount(0);

  const footer = page.getByRole("region", { name: "Comece a organizar seu estúdio" });
  await expect(footer.getByRole("link", { name: /^Entrar$/ })).toHaveAttribute("href", "/app");

  const contact = await page.getByRole("link", { name: "Falar sobre meu estúdio" }).first().getAttribute("href");
  expect(new URL(contact!).searchParams.get("text")).toContain("quero saber como ela pode ajudar meu estúdio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Clicar em Entrar leva direto ao painel sem login
  await footer.getByRole("link", { name: /^Entrar$/ }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sair" })).toHaveCount(0);

  // Qualquer rota antiga de login também redireciona direto ao painel
  await page.goto("/login");
  await expect(page).toHaveURL(/\/app$/);

  // Rotas empresariais redirecionadas
  await page.goto("/platform");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/app/sales/opportunities");
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/crm");
  await expect(page).toHaveURL(/\/app$/);
});
