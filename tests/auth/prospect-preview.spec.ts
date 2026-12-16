import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { prospectPreviewUrl } from "../../src/features/commercial/prospect-preview";

const fixture = "http://127.0.0.1:3182";
const origin = "http://127.0.0.1:3183";
const simulated = process.env.SAINTS_PROSPECT_IMPORT === "simulated";
const unavailable = process.env.SAINTS_PROSPECT_IMPORT === "simulated-unavailable";

async function workspace(page: Page, request: APIRequestContext) {
  const email = "essential-prospect-" + randomUUID() + "@example.test";
  const signup = await request.post(fixture + "/auth/v1/signup", {
    data: { email, password: randomUUID(), data: { full_name: "Pessoa fictícia" } },
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation = await request.get(fixture + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill("Espaço de teste");
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
  const seeded = await request.post(fixture + "/test/seed-commercial-context", { data: { email, prospect: true } });
  expect(seeded.ok()).toBeTruthy();
  return await seeded.json() as { org: string; lead: { id: string } };
}

async function fits(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const width of [390, 768, 1440]) {
  test(`prévia privada revisada em ${width} px`, async ({ page, request, browser }) => {
    await page.setViewportSize({ width, height: 900 });
    const owner = await workspace(page, request);
    const lead = owner.lead.id;
    const endpoint = `/api/v1/organizations/${owner.org}/commercial/prospect-preview`;
    const headers = { Origin: origin };
    const path = "/app/sales/leads?" + new URLSearchParams({ organization: owner.org, id: lead });
    const previewUrl = prospectPreviewUrl(owner.org, lead);
    await page.goto(path);
    const entry = page.getByText("Criar prévia da empresa", { exact: true });
    await page.keyboard.press("Tab");
    await entry.focus();
    expect(await entry.evaluate(node => node.matches(":focus-visible"))).toBe(true);
    await entry.press("Enter");
    const link = page.getByLabel("Link do Instagram ou Google Maps");
    const create = page.getByRole("button", { name: "Criar rascunho" });
    await link.fill("https://empresa.example/perfil");
    await create.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "Use um link HTTPS" })).toBeVisible();
    await link.fill(width === 768 ? "https://maps.app.goo.gl/Local123" : "https://instagram.com/oficina.exemplo/");
    await create.press("Enter");
    await expect(page.getByText("Rascunho", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Nome da empresa", { exact: true })).toBeFocused();
    await expect(page.getByRole("link", { name: "Abrir prévia privada" })).toHaveCount(0);
    expect((await page.request.get(previewUrl)).status()).toBe(404);
    if (simulated) {
      await expect(page.getByLabel("Nome da empresa", { exact: true })).toHaveValue("Empresa fictícia do simulador");
      await expect(page.getByText("Fonte simulada", { exact: true }).first()).toBeVisible();
    } else {
      await expect(page.getByText(unavailable ? /A importação está indisponível/u : /A importação está desativada/u)).toBeVisible();
      await expect(page.getByText("Não encontrado", { exact: true })).toHaveCount(4);
    }
    await page.getByLabel("Nome da empresa", { exact: true }).fill("Oficina fictícia");
    if (!simulated) await page.getByLabel("Serviços", { exact: true }).fill("Instalação e manutenção");
    await page.getByLabel("Endereço", { exact: true }).fill("Rua de Exemplo, 10");
    if (width === 390) await page.getByLabel("Horários", { exact: true }).fill("Segunda, 9h às 17h");
    await expect(page.getByRole("button", { name: "Confirmar revisão" })).toBeDisabled();
    const confirm = page.getByRole("checkbox", { name: /Revisei os dados/u });
    await confirm.press("Space");
    await fits(page);
    expect((await new AxeBuilder({ page }).include(".commercial-prospect-preview").analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Confirmar revisão" }).press("Enter");
    const open = page.getByRole("link", { name: "Abrir prévia privada" });
    await expect(open).toBeVisible();
    await expect(open).toBeFocused();
    await expect(page.getByText(simulated ? /Preparo em .*Com dados importados/u : /Preparo em .*Manual/u)).toBeVisible();
    await page.getByRole("checkbox", { name: "Demonstração avançou para um piloto" }).press("Space");
    await expect(page.getByText("Acompanhamento salvo.", { exact: true })).toBeVisible();
    const read = await page.request.post(endpoint, { headers, data: { action: "read", lead } });
    expect(read.headers()["cache-control"]).toBe("private, no-store");
    const { data } = await read.json();
    expect(data).toMatchObject({ status: "reviewed", business_name: "Oficina fictícia", advanced_to_pilot: true });
    expect(data.sourced_fields).toEqual(simulated ? ["services"] : []);
    expect(data.preparation_seconds).toBeGreaterThanOrEqual(0);
    await open.press("Enter");
    await expect(page.getByRole("heading", { name: "Oficina fictícia", exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
    if (width !== 390) await expect(page.getByText("Não encontrado", { exact: true })).toBeVisible();
    expect(await page.getByText("Demonstração privada com dados do prospect").isVisible()).toBe(true);
    await fits(page);
    expect((await new AxeBuilder({ page }).include(".commercial-page").analyze()).violations).toEqual([]);

    const other = await browser.newContext({ baseURL: origin });
    try {
      const outsider = await other.newPage();
      const member = await workspace(outsider, request);
      for (const command of [
        { action: "read", lead }, { action: "delete", lead, id: data.id },
        { action: "review", lead, id: data.id, values: { business_name: "Outro", services: "", address: "", hours: "" } },
      ]) {
        expect((await outsider.request.post(endpoint, { headers, data: command })).status()).toBe(404);
      }
      const wrongScope = `/api/v1/organizations/${member.org}/commercial/prospect-preview`;
      expect((await outsider.request.post(wrongScope, { headers, data: { action: "delete", lead, id: data.id } })).status()).toBe(404);
      expect((await outsider.goto(previewUrl))?.status()).toBe(404);
      await expect(outsider.getByRole("heading", { name: "Oficina fictícia" })).toHaveCount(0);
    } finally { await other.close(); }
    expect((await request.get(previewUrl, { maxRedirects: 0 })).status()).toBe(307);
    await page.getByRole("link", { name: "Voltar ao lead" }).click();
    await page.getByText("Criar prévia da empresa", { exact: true }).press("Enter");
    await page.getByRole("button", { name: "Excluir prévia", exact: true }).press("Enter");
    await expect(page.getByRole("button", { name: "Confirmar exclusão" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Excluir prévia", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Confirmar exclusão" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Prévia excluída.", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Link do Instagram ou Google Maps")).toBeFocused();
    expect((await page.request.get(previewUrl)).status()).toBe(404);
  });
}
