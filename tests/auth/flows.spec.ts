import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const pass = "exemplo-saints-42";
const newPass = "teste-saints-43";

async function link(request: APIRequestContext, email: string, expected: string) {
  const response = await request.get("http://127.0.0.1:3182/test/latest-email", { params: { address: email } });
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data?.type).toBe(expected);
  return "/auth/confirm?" + new URLSearchParams({ token_hash: data.hash, type: data.type });
}

async function register(page: Page, email: string, type: "PF" | "PJ", name: string, immediate = false) {
  await page.goto("/register");
  await page.getByLabel("Tipo de conta").selectOption(type);
  if (type === "PJ") await page.getByLabel("Nome da empresa").fill("Empresa de laboratório");
  await page.getByLabel(type === "PJ" ? "Nome do responsável" : "Nome completo").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(pass);
  await page.getByLabel("Confirme sua senha").fill(pass);
  await page.getByRole("checkbox", {name:/Aceito os Termos de Uso/}).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(immediate ? /\/onboarding$/ : /\/verify-email$/);
}

async function createWorkspace(page: Page, name: string) {
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Nome do workspace").fill(name);
  await page.getByRole("button", { name: "Salvar e abrir workspace" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.locator(".workspace-body header")).toContainText(name);
}

async function login(page: Page, email: string, password: string, remember = false) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  if (remember) await page.getByLabel("Manter conectado neste navegador").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

test("cadastro imediato e opção de manter a sessão no navegador", async ({page, browser, request, baseURL}) => {
  const email = "cadastro-direto@saints.example";
  const toggle = (enabled: boolean) => request.post("http://127.0.0.1:3182/test/signup-auto-confirm", {data:{enabled}});
  expect((await toggle(true)).ok()).toBeTruthy();
  try {
    await register(page, email, "PF", "Rafa Exemplo", true);
    const messages = await request.get("http://127.0.0.1:3182/test/latest-email", {params:{address:email}});
    expect(await messages.json()).toBeNull();
    await createWorkspace(page, "Estúdio Exemplo");
    const session = () => page.context().cookies().then(cookies => cookies.filter(cookie => /-auth-token(\.\d+)?$/.test(cookie.name)));
    const browserCookies = await session();
    expect(browserCookies.length).toBeGreaterThan(0);
    expect(browserCookies.every(cookie => cookie.expires === -1 && cookie.httpOnly)).toBeTruthy();
    await page.goto("/app/settings");
    await page.getByRole("main").getByRole("button", {name:"Sair da conta", exact:true}).click();
    await login(page, email, pass, true);
    await expect(page).toHaveURL(/\/app$/);
    const persisted = await session();
    expect(persisted.length).toBeGreaterThan(0);
    for (const cookie of persisted) {
      expect(cookie.expires, cookie.name).toBeGreaterThan(Date.now() / 1000);
      expect(cookie.httpOnly, cookie.name).toBe(true);
    }
    const reopened = await browser.newContext({baseURL, storageState:{cookies:persisted, origins:[]}});
    try {
      const next = await reopened.newPage();
      await next.goto("/login");
      await expect(next).toHaveURL(/\/app$/);
      await expect(next.getByRole("heading", {name:"Olá, Rafa."})).toBeVisible();
      await next.setViewportSize({width:390,height:844});
      const exit = next.getByRole("banner").getByRole("button", {name:"Sair da conta", exact:true});
      await expect(exit).toBeVisible();
      expect(await next.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await exit.focus();
      await expect(exit).toBeFocused();
      await next.keyboard.press("Enter");
      await expect(next).toHaveURL(/\/login$/);
      expect((await reopened.cookies()).some(cookie => /-auth-token(\.\d+)?$/.test(cookie.name))).toBe(false);
      await next.goto("/app");
      await expect(next).toHaveURL(/\/login$/);
    } finally { await reopened.close(); }
  } finally { await toggle(false); }
});

test("cadastro PF/PJ, confirmação e sessões de workspaces independentes", async ({ page, browser, request, baseURL }) => {
  const first = "pessoa@saints.example", second = "empresa@saints.example";
  await register(page, first, "PF", "Ana Exemplo");
  await login(page, first, pass);
  await expect(page.getByRole("status")).toContainText("Não foi possível entrar");
  const firstLink = await link(request, first, "signup");
  await page.goto(firstLink);
  await expect(page.getByText("Perfil pessoal.", { exact: false })).toBeVisible();
  await createWorkspace(page, "Workspace de Ana");
  await expect(page.getByRole("heading", { name: "Olá, Ana." })).toBeVisible();
  const authCookies = (await page.context().cookies()).filter(cookie => cookie.name.includes("-auth-token"));
  expect(authCookies.length).toBeGreaterThan(0);
  expect(authCookies.every(cookie => cookie.httpOnly && cookie.sameSite === "Lax")).toBeTruthy();
  await page.goto("/app/feedback");
  await page.getByRole("textbox",{ name: "Comentário", exact: true }).fill("Feedback fictício para o teste de integração.");
  await page.getByRole("button", { name: "Enviar feedback" }).click();
  await expect(page.getByRole("status")).toHaveText("Feedback registrado no seu workspace.");

  const other = await browser.newContext({ baseURL });
  try {
    const company = await other.newPage();
    await register(company, second, "PJ", "Bruno Exemplo");
    await company.goto(await link(request, second, "signup"));
    await expect(company.getByText("Perfil empresarial.", { exact: false })).toBeVisible();
    await createWorkspace(company, "Workspace de Bruno");
    await expect(company.locator("main")).not.toContainText("Workspace de Ana");

    await page.goto("/app/settings");
    await page.getByRole("main").getByRole("button", { name: "Sair da conta", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
    await company.reload();
    await expect(company.getByRole("heading", { name: "Olá, Bruno." })).toBeVisible();
  } finally {
    await other.close();
  }
});

test("recuperação de senha aceita link único e permite novo login", async ({ page, request }) => {
  const email = "recuperacao@saints.example";
  await register(page, email, "PF", "Carla Exemplo");
  await page.goto(await link(request, email, "signup"));
  await createWorkspace(page, "Workspace de Carla");
  await page.goto("/app/settings");
  await page.getByRole("main").getByRole("button", { name: "Sair da conta", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/forgot-password");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();
  await expect(page.getByRole("status")).toContainText("Se o e-mail estiver cadastrado");
  const recovery = await link(request, email, "recovery");
  await page.goto(recovery);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("Senha", { exact: true }).fill(newPass);
  await page.getByLabel("Confirme sua senha").fill(newPass);
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto(recovery);
  await expect(page).toHaveURL(/\/forgot-password\?invalid=1$/);
  await expect(page.getByText(/expirou ou já foi utilizado/)).toBeVisible();
  await page.goto("/app/settings");
  await page.getByRole("main").getByRole("button", { name: "Sair da conta", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, email, pass);
  await expect(page.getByRole("status")).toContainText("Não foi possível entrar");
  await login(page, email, newPass);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Olá, Carla." })).toBeVisible();
});

test("confirma via PKCE e renova a sessão no proxy", async ({ page, request, baseURL }) => {
  const email = "pkce@saints.example";
  await register(page, email, "PF", "Eva Exemplo");
  const message = await request.get("http://127.0.0.1:3182/test/latest-email", { params: { address: email } });
  const { code } = await message.json();
  expect(code).toBeTruthy();
  const callback = "/auth/confirm?" + new URLSearchParams({ code });

  const outsideBrowser = await request.get(callback, { maxRedirects: 0 });
  expect(new URL(outsideBrowser.headers().location).pathname).toBe("/verify-email");
  const confirmation = await page.request.get(callback, { maxRedirects: 0 });
  expect(confirmation.headers().location).toBe(baseURL + "/onboarding");
  expect(confirmation.headers()["cache-control"]).toBe("private, no-store");
  expect(confirmation.headers()["referrer-policy"]).toBe("no-referrer");

  const cookie = async () => (await page.context().cookies()).find(item => item.name.endsWith("-auth-token"));
  const original = await cookie();
  expect(original?.httpOnly).toBe(true);
  await page.goto("/onboarding");
  await expect(page.getByText("Perfil pessoal.", { exact: false })).toBeVisible();
  const renewed = await cookie();
  expect(renewed?.httpOnly).toBe(true);
  expect(renewed?.expires).toBe(-1);
  expect(renewed?.value).not.toBe(original?.value);
  await createWorkspace(page, "Workspace de Eva");
  await expect(page.getByRole("heading", { name: "Olá, Eva." })).toBeVisible();
  const reused = await page.request.get(callback, { maxRedirects: 0 });
  expect(new URL(reused.headers().location).pathname).toBe("/verify-email");
  const revoked = await request.post("http://127.0.0.1:3182/test/revoke-sessions", { data: { email } });
  expect(revoked.status()).toBe(204);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

for(const provider of ["Google","GitHub"]){
  test("entra por "+provider+" no provedor simulado usando PKCE",async({page})=>{
    await page.goto("/login");
    if (provider==="Google") await page.getByLabel("Manter conectado neste navegador").check();
    await page.getByRole("button",{name:"Continuar com "+provider}).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByLabel("Seu nome")).toHaveValue("Prestador Exemplo");
    const cookie = (await page.context().cookies()).find(item => /-auth-token(\.0)?$/.test(item.name));
    expect(cookie?.httpOnly).toBe(true);
    if (provider==="Google") expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000);
    else expect(cookie?.expires).toBe(-1);
  });
}

test("mantém a demonstração fechada e protege a entrada de OAuth", async ({request}) => {
  for (const path of ["/demo", "/demo/crm/new", "/app"]) {
    const response = await request.get(path, {maxRedirects:0});
    expect(response.status()).toBe(307);
    expect(new URL(response.headers().location, "http://127.0.0.1:3183").pathname).toBe("/login");
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  for (const path of ["/login", "/register", "/forgot-password", "/verify-email"]) {
    const response = await request.get(path);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  }
  const social = "/auth/social/google";
  expect((await request.get(social, {maxRedirects:0})).status()).toBe(405);
  const denied = await request.post(social, {headers:{origin:"https://outro.example"},maxRedirects:0});
  expect(denied.status()).toBe(403);
  expect(denied.headers()["set-cookie"]).toBeUndefined();
});

test("salva, abre, atualiza e exclui CRM no workspace autenticado", async ({ page, browser, request, baseURL }) => {
  test.setTimeout(90_000);
  expect((await request.get("/api/v1/organizations")).status()).toBe(401);

  const email = "crm@saints.example";
  await register(page, email, "PF", "Diego Exemplo");
  await page.goto(await link(request, email, "signup"));
  await createWorkspace(page, "Workspace de Diego");

  const headers = { origin: new URL(baseURL!).origin };
  const organizations = await page.request.get("/api/v1/organizations");
  expect(organizations.ok()).toBeTruthy();
  expect(organizations.headers()["cache-control"]).toBe("private, no-store");
  const { data: [{ id: organization }] } = await organizations.json();
  const endpoint = "/api/v1/organizations/" + organization + "/crm";
  expect((await page.request.get("/api/v1/organizations/00000000-0000-4000-8000-000000000111/crm")).status()).toBe(404);
  expect((await page.request.post(endpoint, { headers: { origin: "https://outro.example" }, data: {} })).status()).toBe(403);
  expect((await page.request.post(endpoint, { headers, data: { name: "a".repeat(13_000) } })).status()).toBe(413);

  await page.goto("/app/crm/new");
  await page.getByLabel("Nome do CRM").fill("CRM de implementação");
  await page.getByRole("button", { name: "Gerar prévia" }).click();
  await page.getByRole("button", { name: "Confirmar CRM" }).click();
  await expect(page.getByRole("status")).toHaveText(/Modelo salvo no workspace/);
  const { data: { models: [model], hasMore } } = await (await page.request.get(endpoint)).json();
  expect(model.revision).toBe(1);
  expect(hasMore).toBe(false);
  expect((await page.request.get(endpoint + "?page=0")).status()).toBe(400);
  expect((await (await page.request.get(endpoint + "?page=2")).json()).data.models).toEqual([]);

  await page.getByRole("link", { name: "Abrir modelo salvo" }).click();
  await expect(page.getByRole("heading", { name: model.name })).toBeVisible();
  await page.getByLabel("Título", {exact:true}).fill("Orçamento de manutenção");
  await page.getByLabel("Contato", {exact:true}).fill("Rafa Exemplo");
  await page.getByRole("button", {name:"Salvar oportunidade"}).click();
  await expect(page.getByRole("heading", {name:"Orçamento de manutenção"})).toBeVisible();
  await page.goto("/app");
  await page.getByRole("link", {name:"Orçamento de manutenção"}).click();
  await expect(page.getByRole("textbox", {name:"Título",exact:true}).last()).toBeVisible();
  await page.getByLabel("Próximo retorno").last().fill("2000-01-01");
  await page.getByRole("button", {name:"Salvar oportunidade"}).last().click();
  await expect(page.getByText(/01\/01\/2000/)).toBeVisible();
  await page.goto("/app");
  const late=page.getByRole("heading",{name:"Retornos atrasados"}).locator("..");
  await expect(late.getByRole("link",{name:"Orçamento de manutenção"})).toBeVisible();
  const fresh=await browser.newContext({baseURL});
  try {
    const reopened=await fresh.newPage();
    await login(reopened,email,pass);
    await expect(reopened.getByRole("link",{name:"Orçamento de manutenção"})).toBeVisible();
  } finally { await fresh.close(); }
  await late.getByRole("link",{name:"Orçamento de manutenção"}).click();
  await page.getByText("Acompanhar Orçamento de manutenção",{exact:true}).click();
  await page.getByLabel("Ação de acompanhamento").selectOption("reschedule");
  await page.getByLabel("Nova data do retorno").fill("2099-01-01");
  await page.getByLabel("Nota opcional").fill("Cliente pediu novo contato.");
  await page.getByRole("button",{name:"Registrar ação"}).click();
  await page.getByText("Histórico de retornos",{exact:true}).click();
  await expect(page.getByText("Cliente pediu novo contato.")).toBeVisible();
  await page.getByRole("link",{name:"Montar oferta com Saints IA"}).click();
  await page.getByRole("button",{name:"Preparar rascunho"}).click();
  await page.getByLabel("Itens da oferta").fill("Uma revisão preventiva");
  await page.getByLabel("Valor total em reais").fill("300,50");
  await page.getByLabel("Validade").fill("2099-01-05");
  await page.getByRole("textbox",{name:"Condições",exact:true}).fill("Prazo após aprovação do orçamento.");
  await page.getByRole("checkbox",{name:"Revisei os itens, o valor e as condições."}).check();
  await page.getByRole("button",{name:"Salvar oferta no CRM"}).click();
  await page.getByRole("link",{name:"Consultar oferta no CRM"}).click();
  await expect(page.getByText("Uma revisão preventiva",{exact:true})).toBeVisible();
  await page.goto("/app");
  await expect(page.getByRole("link",{name:"Orçamento de manutenção"})).toHaveCount(0);
  await page.goto(`/app/crm/${model.id}?organization=${organization}`);
  const navigation = page.getByRole("navigation", { name: "Seções do modelo" });
  await navigation.getByRole("link", { name: "Contatos" }).click();
  await expect(page.getByRole("heading", { name: "Contatos" })).toBeVisible();
  await expect(page.getByText("Dados fictícios para explorar o modelo.")).toBeVisible();
  await navigation.getByRole("link", { name: "Configurações" }).click();
  await page.getByLabel("Nome do modelo").fill("CRM revisado");
  await page.getByRole("button", { name: "Atualizar modelo" }).click();
  await expect(page.getByRole("heading", { name: "CRM revisado" })).toBeVisible();
  const stale = await page.request.patch(endpoint + "/" + model.id, {
    headers, data: { revision: model.revision, configuration: model.configuration },
  });
  expect(stale.status()).toBe(409);

  await page.getByRole("button", { name: "Excluir modelo", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar exclusão do modelo" }).click();
  await expect(page.getByText("Este workspace ainda não tem modelos salvos.")).toBeVisible();
  const answer = await page.request.post("/api/v1/assistant/chat", { headers, data: { question: "Como crio um CRM?" } });
  expect(answer.ok()).toBeTruthy();
  expect((await answer.json()).data.answer).toMatch(/CRM/i);
});
