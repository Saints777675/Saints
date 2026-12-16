import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const fixture = "http://127.0.0.1:3182";
const origin = "http://127.0.0.1:3183";
const expectedLink = "https://wa.me/5511999990000?text=Ol%C3%A1%2C%20quero%20um%20or%C3%A7amento.";

async function workspace(page: Page, request: APIRequestContext, width: number, seed = false) {
  const email = "essential-capture-" + randomUUID() + "@example.test";
  const signup = await request.post(fixture + "/auth/v1/signup", {
    data: { email, password: randomUUID(), data: { full_name: "Pessoa fictícia" } },
  });
  expect(signup.ok()).toBe(true);
  const confirmation = await request.get(fixture + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill("Empresa fictícia " + width);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
  const memberships = await page.request.get("/api/v1/organizations");
  expect(memberships.ok()).toBe(true);
  const { data: [{ id: org }] } = await memberships.json();
  if (seed) expect((await request.post(fixture + "/test/seed-capture-prospect", { data: { email } })).ok()).toBe(true);
  return { org, settings: "/app/settings/workspace?" + new URLSearchParams({ organization: org }) };
}

test("smoke da origem local e do endereço público desconhecido", () => {
  console.log(execSync("pnpm smoke:preview " + origin, { encoding: "utf8" }));
});

for (const width of [390, 768, 1440]) {
  test(`Página Expressa aprova, publica, mede e retira em ${width} px`, async ({ page, request, browser }) => {
    await page.setViewportSize({ width, height: 900 });
    const site = await workspace(page, request, width, width === 390);
    await page.goto(site.settings);
    const profile = page.getByRole("region", { name: "Dados do negócio" });
    const panel = page.getByRole("region", { name: "Página Expressa" });
    await expect(panel.getByText("Rascunho", { exact: true })).toBeVisible();
    if (width === 390) {
      await profile.getByLabel("Selecione a prévia").selectOption({ label: "Empresa revisada" });
      await profile.getByRole("button", { name: "Importar da prévia do prospect" }).click();
      await expect(profile.getByLabel("Nome do negócio")).toHaveValue("Empresa revisada");
      await expect(profile.getByLabel("Endereço ou localização")).toHaveValue("");
    }
    await profile.getByLabel("Nome do negócio").fill("Oficina Oficina " + width);
    await profile.getByLabel("Serviços e preços").fill("Revisão e manutenção de exemplo.");
    await profile.getByLabel("Formas de pagamento aceitas").fill("Informação privada de teste");
    await profile.getByLabel("Endereço ou localização").fill("Rua de Exemplo, 10");
    await profile.getByRole("button", { name: "Salvar dados da empresa" }).press("Enter");
    await expect(profile.getByText("Dados da empresa salvos.", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Aprovar dados da página" }).press("Enter");
    await expect(panel.getByRole("button", { name: "Publicar página" })).toBeDisabled();

    await profile.getByLabel("Mensagem inicial do WhatsApp").fill("Olá, quero um orçamento.");
    if (width === 390) {
      await profile.getByLabel("Número de WhatsApp").fill("11999990000");
      await profile.getByRole("button", { name: "Salvar dados da empresa" }).press("Enter");
      await expect(profile.getByText("Informe o WhatsApp com +, código do país e número.")).toBeVisible();
      await expect(profile.getByLabel("Número de WhatsApp")).toHaveValue("11999990000");
      await expect(profile.getByLabel("Mensagem inicial do WhatsApp")).toHaveValue("Olá, quero um orçamento.");
      await expect(profile.getByLabel("Formas de pagamento aceitas")).toHaveValue("Informação privada de teste");
    }
    await profile.getByLabel("Número de WhatsApp").fill("+55 (11) 99999-0000");
    await profile.getByRole("button", { name: "Salvar dados da empresa" }).press("Enter");
    await expect(panel.getByRole("button", { name: "Aprovar dados da página" })).toBeEnabled();
    await panel.getByRole("link", { name: "Visualizar prévia privada" }).press("Enter");
    const privatePath = new URL(page.url()).pathname + new URL(page.url()).search;
    await expect(page.getByText(/Prévia privada dos dados salvos/u)).toBeVisible();
    await expect(page.getByRole("link", { name: "Conversar no WhatsApp" })).toHaveAttribute("href", expectedLink);
    await expect(page.getByRole("heading", { name: "Horários", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Voltar para Minha Empresa" }).click();

    await panel.getByRole("button", { name: "Aprovar dados da página" }).press("Enter");
    await expect(panel.getByText("Aprovada", { exact: true })).toBeVisible();
    await expect(panel.getByText("Estado da página")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("link", { name: "Visualizar prévia privada" })).toBeFocused();
    await panel.getByRole("button", { name: "Publicar página" }).press("Enter");
    const published = panel.getByRole("link", { name: "Abrir página pública" });
    await expect(published).toHaveAttribute("href", /^\/p\/p-[a-f0-9]{24}$/u);
    await expect(panel.getByText("Estado da página")).toBeFocused();
    const path = (await published.getAttribute("href"))!;
    const events = "/api/v1/capture/" + path.split("/").at(-1) + "/events";

    const publicContext = await browser.newContext({ baseURL: origin, viewport: { width, height: 900 } });
    try {
      await publicContext.route("https://wa.me/**", route => route.fulfill({ body: "Destino de teste", status: 200 }));
      const visitor = await publicContext.newPage();
      const counted = visitor.waitForResponse(response => response.url().endsWith(events) && response.request().postDataJSON().kind === "visit");
      const response = await visitor.goto(path);
      expect(response?.status()).toBe(200);
      expect(await response?.headerValue("cache-control")).toContain("no-store");
      expect(await response?.headerValue("x-robots-tag")).toMatch(/noindex/u);
      expect(await response?.headerValue("content-security-policy")).toMatch(/script-src 'self' 'nonce-[^']+'/u);
      expect(await response?.headerValue("set-cookie")).toBeNull();
      expect(await response?.headerValue("referrer-policy")).toBe("no-referrer");
      await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
      expect((await counted).ok()).toBe(true);
      await expect(visitor.getByRole("heading", { name: "Oficina Oficina " + width })).toBeVisible();
      await expect(visitor.getByText("Informação privada de teste")).toHaveCount(0);
      const contact = visitor.getByRole("link", { name: "Conversar no WhatsApp" });
      await expect(contact).toHaveAttribute("href", expectedLink);
      await visitor.keyboard.press("Tab");
      await visitor.keyboard.press("Tab");
      await expect(contact).toBeFocused();
      expect(await contact.evaluate(element => element.matches(":focus-visible") && element.getBoundingClientRect().height >= 44)).toBe(true);
      expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);
      const lab = await visitor.evaluate(() => {
        const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
        return {
          documentBytes: navigation.encodedBodySize,
          transferBytes: navigation.transferSize + resources.reduce((sum, resource) => sum + resource.transferSize, 0),
          readyMs: Math.round(navigation.domContentLoadedEventEnd),
        };
      });
      console.log("Laboratório " + width + " px " + JSON.stringify(lab));
      const clicked = visitor.waitForResponse(item => item.url().endsWith(events) && item.request().postDataJSON().kind === "whatsapp_click");
      const popup = visitor.waitForEvent("popup");
      await visitor.keyboard.press("Enter");
      expect((await clicked).ok()).toBe(true);
      const destination = await popup;
      await destination.waitForLoadState();
      expect(destination.url()).toBe(expectedLink);
      await destination.close();
      expect(await publicContext.cookies()).toEqual([]);
      expect((await request.post(origin + events, { headers: { Origin: "https://example.test" }, data: { kind: "visit" } })).status()).toBe(403);
      expect((await request.post(origin + events, { headers: { Origin: origin, "User-Agent": "PreviewBot" }, data: { kind: "visit" } })).ok()).toBe(true);
      await page.reload();
      await expect(panel.locator("dd")).toHaveText(["1", "1"]);
      if (width === 390) {
        const middleClicked = visitor.waitForResponse(item => item.url().endsWith(events) && item.request().postDataJSON().kind === "whatsapp_click");
        await contact.click({ button: "middle" });
        expect((await middleClicked).ok()).toBe(true);
        await page.reload();
        await expect(panel.locator("dd")).toHaveText(["1", "2"]);
      }

      await profile.getByLabel("Serviços e preços").fill("Alteração em rascunho");
      await profile.getByRole("button", { name: "Salvar dados da empresa" }).press("Enter");
      await expect(panel.getByText(/Há alterações em Minha Empresa/u)).toBeVisible();
      expect(await (await request.get(origin + path)).text()).not.toContain("Alteração em rascunho");
      if (width === 390) {
        expect(await (await request.get(origin + "/sitemap.xml")).text()).not.toContain(path);
        const other = await publicContext.newPage();
        await other.goto(privatePath);
        await expect(other).toHaveURL(/\/login(?:\?|$)/u);
        await workspace(other, request, 391);
        expect((await other.goto(site.settings))?.status()).toBe(404);
        expect((await other.goto(privatePath))?.status()).toBe(404);
      }
      await panel.getByRole("button", { name: "Retirar do ar" }).press("Enter");
      await expect(panel.getByText("Retirada", { exact: true })).toBeVisible();
      await expect(panel.getByText("Estado da página")).toBeFocused();
      const gone = await visitor.reload();
      expect(gone?.status()).toBe(404);
      expect(await gone?.headerValue("cache-control")).toContain("no-store");
      await expect(visitor.getByRole("heading", { name: "Oficina Oficina " + width })).toHaveCount(0);
      expect((await request.post(origin + events, { headers: { Origin: origin, "User-Agent": "Browser de teste" }, data: { kind: "visit" } })).status()).toBe(404);
      await panel.getByRole("button", { name: "Aprovar dados da página" }).press("Enter");
      await panel.getByRole("button", { name: "Publicar página" }).press("Enter");
      await expect(published).toHaveAttribute("href", path);
      expect(await (await request.get(origin + path)).text()).toContain("Alteração em rascunho");
    } finally {
      await publicContext.close();
    }
  });
}
