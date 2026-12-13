import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = "http://127.0.0.1:3182";
const monitor = (page: Page) => page.locator(".workspace-connection");
const monitorUrl = (id: string) => `/api/v1/organizations/${id}/connection-monitor`;

async function openWorkspace(page: Page, request: APIRequestContext, plan: "essential" | "pro") {
  const email = `${plan}-connection-${randomUUID()}@saints.example`;
  const signup = await request.post(provider + "/auth/v1/signup", {
    data: { email, password: randomUUID() + "-Aa1!", data: { full_name: "Pessoa de teste" } },
  });
  expect(signup.ok()).toBeTruthy();
  const message = await request.get(provider + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await message.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill("Empresa Teste de Conexão");
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  return email;
}

async function setConnection(
  request: APIRequestContext,
  email: string,
  status: "connected" | "disconnected" | "unknown" | "missing" | "unavailable",
  checkedAt = new Date().toISOString(),
) {
  const response = await request.post(provider + "/test/connection-monitor", { data: { email, status, checkedAt } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).organizationId as string;
}

for (const plan of ["essential", "pro"] as const) {
  test(`monitor do plano ${plan} funciona por teclado em 390, 768 e 1440 px`, async ({ page, request }, info) => {
    const email = await openWorkspace(page, request, plan);
    const checkedAt = new Date().toISOString();
    await setConnection(request, email, "disconnected", checkedAt);
    await page.reload();
    const widget = monitor(page);
    await expect(widget.getByRole("status")).toHaveText("Desconectado");
    await expect(widget.getByText("WhatsApp", { exact: true })).toBeVisible();
    await expect(widget.getByText("Simulado", { exact: true })).toBeVisible();
    await expect(widget.locator("time")).toHaveAttribute("datetime", checkedAt);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const disclosure = widget.locator("summary", { hasText: "Como reconectar" });
      await expect(disclosure).toBeVisible();
      await page.locator(".workspace .skip").focus();
      for (let step = 0; step < 45; step++) {
        await page.keyboard.press("Tab");
        if (await disclosure.evaluate(element => element === document.activeElement)) break;
      }
      await expect(disclosure).toBeFocused();
      await expect(disclosure).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
      await expect(widget.locator("details p")).toBeVisible();
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        overflow: Array.from(document.querySelectorAll("body *")).flatMap(element => {
          const rect = element.getBoundingClientRect();
          return rect.right + window.scrollX > window.innerWidth
            ? [`${element.tagName}.${element.getAttribute("class")} (${Math.round(rect.right + window.scrollX)})`]
            : [];
        }).slice(0, 12),
      }));
      expect(layout.width, `Elementos além da tela: ${layout.overflow.join(", ")}`).toBeLessThanOrEqual(width);
      expect((await new AxeBuilder({ page }).include(".workspace-connection").analyze()).violations).toEqual([]);
      await page.screenshot({ path: info.outputPath(`monitor-${plan}-${width}.png`) });
      await page.keyboard.press("Enter");
      await expect(widget.locator("details p")).toBeHidden();
      await expect(disclosure).toBeFocused();
    }
  });
}

test("consulta periódica mostra queda, indisponibilidade e reconexão sem recarregar", async ({ page, request }) => {
  const email = await openWorkspace(page, request, "essential");
  await page.clock.install();
  await page.clock.setFixedTime(new Date());
  const widget = monitor(page);
  const status = widget.getByRole("status");
  await expect(status).toHaveText("Status a confirmar");
  await expect(widget.locator("time")).toHaveCount(0);

  await setConnection(request, email, "connected");
  await page.reload();
  await expect(status).toHaveText("Conectado");
  await setConnection(request, email, "disconnected");
  await page.clock.fastForward(60_000);
  await expect(status).toHaveText("Desconectado");
  await setConnection(request, email, "unknown");
  await page.clock.fastForward(60_000);
  await expect(status).toHaveText("Status a confirmar");
  await expect(widget.getByText("Simulado", { exact: true })).toBeVisible();
  const previousCheck = new Date().toISOString();
  await setConnection(request, email, "connected", previousCheck);
  await page.clock.fastForward(60_000);
  await expect(status).toHaveText("Conectado");
  await setConnection(request, email, "unavailable");
  await page.clock.fastForward(60_000);
  await expect(status).toHaveText("Status a confirmar");
  await expect(widget.locator("time")).toHaveAttribute("datetime", previousCheck);
  await expect(widget.getByText("Simulado", { exact: true })).toBeVisible();
  await setConnection(request, email, "connected");
  await page.clock.fastForward(60_000);
  await expect(status).toHaveText("Conectado");
});

test("endpoint do monitor valida sessão, organização e status verificável", async ({ page, request, browser, baseURL }) => {
  const email = await openWorkspace(page, request, "essential");
  const checkedAt = new Date().toISOString();
  const organization = await setConnection(request, email, "connected", checkedAt);
  const own = await page.request.get(monitorUrl(organization));
  expect(own.ok()).toBeTruthy();
  expect(await own.json()).toEqual({ data: { status: "connected", checkedAt, simulated: true } });
  expect(own.headers()["cache-control"]).toBe("private, no-store");
  expect((await request.get(monitorUrl(organization))).status()).toBe(401);

  const other = await browser.newPage({ baseURL });
  try {
    const otherEmail = await openWorkspace(other, request, "essential");
    const otherOrganization = await setConnection(request, otherEmail, "disconnected");
    expect((await other.request.get(monitorUrl(otherOrganization))).ok()).toBeTruthy();
    expect((await page.request.get(monitorUrl(otherOrganization))).status()).toBe(404);
  } finally {
    await other.close();
  }

  const stale = new Date(Date.now() - 300_000).toISOString();
  await setConnection(request, email, "connected", stale);
  expect((await (await page.request.get(monitorUrl(organization))).json()).data).toMatchObject({ status: "unknown", checkedAt: stale });
  await setConnection(request, email, "missing");
  expect((await (await page.request.get(monitorUrl(organization))).json()).data).toEqual({ status: "unknown", checkedAt: null, simulated: false });
});
