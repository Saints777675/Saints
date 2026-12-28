import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) test(`Home livre e botão Entrar levando direto ao painel em ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");

  const hero = page.locator(".landing-hero.home-scene-hero");
  await expect(hero).toBeVisible();
  await expect(hero.locator(".hero-spark")).toHaveCount(0);
  await expect(hero.locator(".home-orbital-stage")).toBeVisible();
  await expect(hero.locator(".home-orbital-sphere")).toBeVisible();
  await expect(hero.locator(".home-kinetic-wordmark")).toBeVisible();
  await expect(hero.getByRole("heading", { name: /Simplifique o trabalho.*Multiplique o potencial/ })).toBeVisible();
  await expect(hero.getByRole("link", { name: /^Entrar$/ })).toHaveAttribute("href", "/app");
  await expect(hero).toContainText("plataforma de gestão com IA para negócios de serviços");
  await expect(page.locator('a[href="/login"], a[href="/register"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Criar conta$/i })).toHaveCount(0);

  // Sem parte empresarial e sem mensagem de piloto na Home
  await expect(page.getByText(/Prestadores de serviços/i)).toHaveCount(0);
  await expect(page.getByText(/Processos administrativos/i)).toHaveCount(0);
  await expect(page.getByText(/Automações/i)).toHaveCount(0);
  await expect(page.getByText(/\bPiloto\b/i)).toHaveCount(0);

  const studioPreview = page.getByRole("region", { name: "Operação do estúdio em um só painel" });
  await expect(studioPreview).toBeVisible();
  await expect(studioPreview).toContainText("dados fictícios");
  await expect(studioPreview.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
  await expect(studioPreview.getByRole("heading", { name: "Agenda por box", exact: true })).toBeVisible();
  await expect(studioPreview.getByRole("heading", { name: "Aprovação no celular", exact: true })).toBeVisible();

  const studioCta = studioPreview.getByRole("link", { name: "Conhecer Estética Automotiva" });
  await expect(studioCta).toHaveAttribute("href", "/estetica-automotiva");
  const studioCtaBox = await studioCta.boundingBox();
  expect(studioCtaBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(studioCtaBox?.width ?? 0).toBeGreaterThanOrEqual(44);

  const previewEnterCta = studioPreview.getByRole("link", { name: /^Entrar$/ });
  await expect(previewEnterCta).toHaveAttribute("href", "/app");
  const previewEnterBox = await previewEnterCta.boundingBox();
  expect(previewEnterBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(previewEnterBox?.width ?? 0).toBeGreaterThanOrEqual(44);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const nav = width === 390
    ? page.getByRole("navigation", { name: "Navegação móvel" })
    : page.getByRole("navigation", { name: "Navegação principal" });
  if (width === 390) await page.getByLabel("Menu de navegação").click();
  await nav.getByText("Soluções", { exact: true }).click();
  await nav.getByRole("link", { name: "Estética Automotiva", exact: true }).click();

  await expect(page).toHaveURL(/\/estetica-automotiva$/);
  const segmentHero = page.locator(".landing-hero.segment-hero");
  await expect(segmentHero.getByRole("heading", { name: "Saints para Estética Automotiva" })).toBeVisible();
  await expect(segmentHero.getByRole("link", { name: /^Entrar$/ })).toHaveAttribute("href", "/app");

  // Demonstração interativa e blocos atuais (após commits 730cef4–c2946bf)
  await expect(page.getByRole("heading", { name: "Rápido. Organizado. No celular." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recursos para seu estúdio" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Do orçamento ao retorno de manutenção" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "A plataforma operacional da Saints para estúdios automotivos" })).toBeVisible();

  const problems = page.getByRole("region", { name: "O que a Saints resolve no seu estúdio" });
  await expect(problems.getByRole("heading", { name: "O que a Saints resolve no seu estúdio" })).toBeVisible();
  await expect(problems.locator("article")).toHaveCount(3);
  await expect(problems.getByRole("heading", { name: "Orçamentos organizados" })).toBeVisible();
  await expect(problems.getByRole("heading", { name: "Agenda sem sobreposição" })).toBeVisible();
  await expect(problems.getByRole("heading", { name: "Controle do pátio e dos retornos" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Tudo o que você encontra no painel" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cada pessoa tem acesso ao que precisa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Como funciona na estética automotiva" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /A Saints no seu negócio de estética automotiva/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Perguntas.*frequentes/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Pronto para levar sua estética.*automotiva a outro nível\?/ })).toBeVisible();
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
