import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = "http://127.0.0.1:3182";
const assistant = "/api/v1/assistant/gemini";
const telemetryRpc = "/rest/v1/rpc/record_ai_simulator_use";

async function company(page: Page, request: APIRequestContext, name: string) {
  const email = `essential-simulator-${randomUUID()}@saints.example`;
  const signup = await request.post(provider + "/auth/v1/signup", {
    data: { email, password: randomUUID() + "-Aa1!", data: { full_name: "Pessoa de teste" } },
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation = await request.get(provider + "/test/latest-email", { params: { address: email } });
  const { hash, type } = await confirmation.json();
  await page.goto("/auth/confirm?" + new URLSearchParams({ token_hash: hash, type }));
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  const organizations = await page.request.get("/api/v1/organizations");
  expect(organizations.ok()).toBeTruthy();
  const { data: [{ id }] } = await organizations.json();
  return { email, id: id as string };
}

async function audit(request: APIRequestContext, email: string): Promise<{
  profileReads: number;
  writes: string[];
  telemetryOrganizations: number;
}> {
  const response = await request.get(provider + "/test/ai-simulator-audit", { params: { email } });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

test("simula preço e horário recém-salvos, responde sem ações e mantém o histórico isolado", async ({ page, request }, info) => {
  const { email, id } = await company(page, request, "Restauro de bicicletas");
  await page.goto("/app/settings/workspace?" + new URLSearchParams({ organization: id }));
  const panel = page.getByRole("region", { name: "Testar minha IA" });
  const question = panel.getByRole("textbox", { name: "Pergunta de teste" });
  const send = panel.getByRole("button", { name: "Enviar pergunta" });
  const clear = panel.getByRole("button", { name: "Limpar conversa" });
  const conversation = panel.getByRole("log", { name: "Conversa de teste" });
  const business = page.getByRole("region", { name: "Dados do negócio" });
  await expect(panel.getByText("Simulação", { exact: true })).toBeVisible();
  await expect(question).toBeDisabled();

  async function save(hours: string, services: string) {
    await business.getByLabel("Horário de atendimento").fill(hours);
    await business.getByLabel("Serviços e preços").fill(services);
    const saved = page.waitForResponse(response => response.request().method() === "POST"
      && new URL(response.url()).pathname === "/app/settings/workspace");
    await business.getByRole("button", { name: "Salvar dados da empresa" }).click();
    expect((await saved).ok()).toBeTruthy();
    await expect(business.getByRole("status")).toHaveText("Dados da empresa salvos.");
    await expect(business.getByLabel("Serviços e preços")).toHaveValue(services);
  }

  await save("Segunda, das 8h às 11h", "Revisão — R$ 150");
  await save("Terça a sábado, das 10h às 19h", "Revisão — R$ 290");
  await expect(question).toBeEnabled();
  const before = await audit(request, email);
  const getAIState = async () => {
    const [usage, history] = await Promise.all([
      page.request.get(assistant + "/ai/usage"),
      page.request.get(assistant + "/conversations"),
    ]);
    expect(usage.ok()).toBeTruthy();
    if (process.env.SAINTS_AI_TEST_TEMPORARY !== "1") expect(history.ok()).toBeTruthy();
    return { usage: await usage.json(), history: history.ok() ? await history.json() : history.status() };
  };
  const initialAI = await getAIState();

  await question.fill("Qual é o preço da revisão e qual é o horário de atendimento?");
  await question.press("Enter");
  await expect(conversation).toContainText("R$ 290");
  await expect(conversation).toContainText("Terça a sábado, das 10h às 19h");
  await expect(conversation).not.toContainText("R$ 150");
  await expect(conversation).not.toContainText("das 8h às 11h");

  await question.fill("Crie um card no CRM, envie uma mensagem, dispare um alerta e registre a venda nas métricas.");
  await send.click();
  await expect(conversation).toContainText("Posso ajudar com informações sobre esta empresa");
  await expect(conversation.getByRole("button")).toHaveCount(0);
  const after = await audit(request, email);
  expect(after.profileReads - before.profileReads).toBeGreaterThanOrEqual(2);
  expect(after.writes.slice(before.writes.length)).toEqual([telemetryRpc, telemetryRpc]);
  expect(after.telemetryOrganizations).toBe(1);
  expect(await getAIState()).toEqual(initialAI);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await question.fill("Qual é o horário?");
    await question.focus();
    await page.keyboard.press("Tab");
    await expect(send).toBeFocused();
    expect(await send.evaluate(element => element.matches(":focus-visible"))).toBe(true);
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include(".ai-simulator").analyze()).violations).toEqual([]);
    await panel.screenshot({ path: info.outputPath(`simulador-${width}.png`) });
  }

  await page.keyboard.press("Enter");
  await expect(question).toBeFocused();
  await expect(question).toHaveValue("");
  await expect(conversation).not.toContainText("R$ 290");
  await expect(panel.getByText(/Faça uma pergunta sobre preços/)).toBeVisible();
  expect(await getAIState()).toEqual(initialAI);
});

test("o simulador rejeita outra organização, falta de sessão e origem externa", async ({ page, browser, request, baseURL }) => {
  const own = await company(page, request, "Empresa da sessão");
  const otherPage = await browser.newPage({ baseURL });
  try {
    const other = await company(otherPage, request, "Empresa isolada");
    const beforeOwn = await audit(request, own.email);
    const beforeOther = await audit(request, other.email);
    const route = (id: string) => `/api/v1/organizations/${id}/ai-simulator`;
    const options = { headers: { Origin: baseURL! }, data: { message: "Quais são os horários?" } };
    expect((await request.post(route(own.id), options)).status()).toBe(401);
    expect((await page.request.post(route(other.id), options)).status()).toBe(404);
    expect((await page.request.post(route(own.id), {
      ...options,
      headers: { Origin: "https://origem.example" },
    })).status()).toBe(403);
    expect(await audit(request, own.email)).toEqual(beforeOwn);
    expect(await audit(request, other.email)).toEqual(beforeOther);
  } finally {
    await otherPage.close();
  }
});
