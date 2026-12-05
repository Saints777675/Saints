import { expect } from "@playwright/test";
import { test } from "../fixtures/csp";
import AxeBuilder from "@axe-core/playwright";
import { addCalendarDays, workspaceDate } from "../../src/features/crm/follow-ups";

test("abre o chat, recebe uma resposta, reabre e apaga o histórico em uma sessão autenticada", async ({ page }, info) => {
  const json = process.env.SAINTS_AI_TRANSPORT === "json";
  const poll = process.env.SAINTS_AI_TRANSPORT === "poll";
  const temporary = process.env.SAINTS_AI_TEST_TEMPORARY === "1";
  const endpoint = "/api/v1/assistant/gemini/ai/chat";
  const stop = page.getByRole("button", { name: json ? "Parar de esperar" : "Interromper", exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Continuar com Google" }).click();
  await page.getByLabel("Nome do seu espaço").fill("Ateliê de exemplo");
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page.getByRole("heading", { name: "Seu primeiro orçamento" })).toBeVisible();
  await page.goto("/app/assistant");
  await expect(page.getByRole("heading", { name: "Saints IA", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "O que você quer resolver hoje?" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("saints-ia-inicio-390.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: info.outputPath("saints-ia-inicio-1440.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("main")).not.toContainText(/gemini/i);
  const wrongOrigin = await page.request.post(endpoint, { headers: { Origin: "https://other.example" }, data: {} });
  expect(wrongOrigin.status()).toBe(403);
  if (json || poll) expect((await page.request.post(endpoint + "/stream")).status()).toBe(404);
  await expect(page.getByText(/Ao enviar, um serviço externo/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Autorizo/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Novo chat" })).toBeEnabled();
  await page.getByRole("button", { name: "Histórico", exact: true }).click();
  const starters = page.locator(".saints-chat-starters");
  await expect(starters.getByRole("link", { name: /^(Ver agenda|Abrir orçamentos|Ajuda)$/ })).toHaveCount(0);
  await expect(page.getByText(/^(As conversas|Os projetos) ficam nesta aba/)).toHaveCount(0);
  const assistance = page.getByRole("combobox", { name: "Assistência", exact: true });
  const effort = page.getByRole("combobox", { name: "Esforço", exact: true });
  await expect(assistance).toBeVisible();
  await expect(effort).toBeVisible();
  if (!temporary) {
    await page.getByText("Privacidade e histórico", { exact: true }).click();
    await page.getByLabel("Salvar novas conversas").check();
    await expect(page.getByLabel("Usar mensagens recentes como contexto")).toBeEnabled();
    await page.getByText("Personalização e memórias", { exact: true }).click();
    await page.getByLabel("Perfil de assistência").selectOption("analyst");
    await page.getByLabel("Usar memórias salvas").check();
    await page.getByRole("button", { name: "Salvar preferências" }).click();
    await expect(page.getByText("Preferências salvas.")).toBeVisible();
    await page.getByRole("button", { name: "Abrir memórias" }).click();
    await page.getByLabel("Nova memória").fill("Use resumos semanais em tópicos.");
    await page.getByRole("button", { name: "Guardar memória" }).click();
    await expect(page.getByRole("list", { name: "Memórias salvas" })).toContainText("Use resumos semanais em tópicos.");
    await page.getByText("Personalização e memórias", { exact: true }).click();
  }
  await page.getByRole("button", { name: "Novo projeto" }).click();
  await page.getByLabel("Nome do projeto").fill("Astronomia");
  await page.getByRole("button", { name: "Criar projeto" }).click();
  const suggestion = "Como organizo meus retornos de hoje?";
  const question = "Por que vemos diferentes fases da Lua?";
  const explanation = "Vemos partes diferentes da metade iluminada da Lua";
  await assistance.selectOption("strategist");
  await page.getByRole("button", { name: "Planejar retornos" }).click();
  const composer = page.getByLabel("Sua mensagem");
  await expect(composer).toHaveValue(suggestion);
  await composer.fill("   ");
  await composer.press("Enter");
  await expect(composer).toHaveValue("   ");
  await composer.fill(question);
  await composer.press("End");
  await composer.press("Shift+Enter");
  await expect(composer).toHaveValue(question + "\n");
  await composer.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(page.locator(".saints-chat-turn.user")).toHaveCount(0);
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === (poll ? endpoint + "/progressive" : json ? endpoint : endpoint + "/stream"));
  await composer.press("Enter");
  await expect(stop).toBeVisible();
  const response = await pending;
  expect(response.ok()).toBeTruthy();
  expect(response.request().postDataJSON()).toMatchObject({ message: question, mode: "strategist" });
  expect(await response.headerValue("content-type")).toContain(json || poll ? "application/json" : "text/event-stream");
  if (poll) await expect(page.locator(".saints-chat-turn.assistant strong").last()).toHaveText("Fases da Lua");
  await expect(page.getByText(temporary ? "Resposta pronta." : "Resposta gravada no histórico.", { exact: true })).toBeVisible();
  await expect(page.locator(".saints-chat-messages")).toContainText(explanation);
  await expect(page.locator(".saints-chat-turn.assistant strong").last()).toHaveText("Fases da Lua");
  await expect(page.getByRole("button", { name: "Copiar resposta" })).toBeVisible();
  if (!temporary) {
    await page.getByRole("button", { name: "Útil", exact: true }).click();
    await expect(page.getByText("Avaliação salva.")).toBeVisible();
    await page.getByRole("button", { name: "Gerar outra resposta", exact: true }).click();
    await expect(page.locator(".saints-chat-turn.assistant")).toHaveCount(2);
    await expect(page.getByText("Resposta gravada no histórico.", { exact: true })).toBeVisible();
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    const assistanceBox = await assistance.boundingBox();
    const effortBox = await effort.boundingBox();
    expect(assistanceBox?.y).toBe(effortBox?.y);
    if (width === 390 || width === 1440) await page.screenshot({ path: info.outputPath(`saints-ia-${width}.png`), fullPage: true });
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const blocked = "Posso incluir teste@example.com?";
  await page.getByLabel("Sua mensagem").fill(blocked);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Retire senhas" })).toBeVisible();
  await expect(page.getByLabel("Sua mensagem")).toHaveValue(blocked);
  await expect(page.locator(".saints-chat-turn.user").getByText(blocked, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Novo chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "O que você quer resolver hoje?" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Astronomia", exact: true }).click();
  await page.getByLabel("Buscar no histórico").fill("Lua");
  const history = page.getByRole("region", { name: "Conversas" });
  const savedConversation = history.getByRole("button", { name: question, exact: true });
  await savedConversation.click();
  await expect(page.locator(".saints-chat-messages")).toContainText(explanation);
  if (!temporary) await expect(page.getByRole("button", { name: "Útil", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Limpar conversa" }).click();
  await page.getByRole("button", { name: "Limpar e excluir" }).click();
  await expect(page.getByRole("heading", { name: "O que você quer resolver hoje?", exact: true })).toBeVisible();
  await expect(page.locator(".saints-chat-turn")).toHaveCount(0);
  await expect(savedConversation).toHaveCount(0);
  await page.getByLabel("Sua mensagem").fill("Como acompanho um retorno?");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await stop.click();
  await expect(page.getByRole("status").filter({ hasText: json ? "Espera interrompida." : "Resposta interrompida." })).toBeVisible();

  if (temporary) {
    await page.goto("/app");
    await page.getByRole("button", { name: "Novo orçamento" }).click();
    const form = page.getByRole("group", { name: "Novo pedido de orçamento" });
    await form.getByLabel("Serviço solicitado").fill("Instalar luminária");
    await form.getByLabel("Contato do orçamento").fill("Cliente fictício");
    await form.getByRole("button", { name: "Salvar orçamento" }).click();
    await expect(page.getByText("Orçamento salvo no seu espaço.")).toBeVisible();
    await page.goto("/app/assistant");
    await page.getByText("Ações da Saints", { exact: true }).click();
    const select = page.getByLabel("Orçamento para alterar");
    const option = await select.locator("option").filter({ hasText: "Instalar luminária" }).getAttribute("value");
    expect(option).toBeTruthy();
    await select.selectOption(option!);
    await page.getByRole("button", { name: "Revisar ações do orçamento" }).click();
    const controls = page.getByRole("region", {name:"Ações do orçamento selecionado"});
    await controls.getByRole("button", { name: "Reagendar", exact: true }).click();
    await controls.getByLabel("Nova data do retorno").fill(addCalendarDays(workspaceDate(), 1));
    await controls.getByRole("button", { name: "Confirmar nova data" }).click();
    await expect(controls.getByText("Histórico e próximo retorno atualizados.")).toBeVisible();
  }
});

test("a importação da aba mostra contagens e pede confirmação", async ({page}) => {
  await page.setViewportSize({width:1440,height:844});
  await page.goto("/login");
  await page.getByRole("button",{name:"Continuar com Google"}).click();
  await page.waitForURL(/\/(onboarding|app)$/);
  const setup = page.getByLabel("Nome do seu espaço");
  if (new URL(page.url()).pathname === "/onboarding") {
    await setup.fill("Workspace de importação");
    await page.getByRole("button",{name:"Criar meu espaço"}).click();
  }
  let ready = false;
  let confirmed = false;
  const project = "59000000-0000-4000-8000-000000000001";
  const temporary = "59000000-0000-4000-8000-000000000002";
  await page.route("**/api/v1/assistant/projects", async route => {
    if (route.request().method()==="GET") {
      await route.fulfill(ready ? {json:{data:[]}} : {status:503,json:{error:{message:"Sem sincronização"}}});
      return;
    }
    const input=route.request().postDataJSON();
    expect(input.projects).toEqual([{id:project,title:"Projeto de exemplo"}]);
    expect(input.links).toEqual([]);
    expect(input.chats).toBeUndefined();
    confirmed ||= input.confirm;
    await route.fulfill({json:{data:{projects:1,links:0,existing:0,conflicts:0}}});
  });
  await page.goto("/app/assistant");
  await page.getByRole("button",{name:"Novo projeto"}).click();
  await page.getByLabel("Nome do projeto").fill("Projeto de exemplo");
  await page.getByRole("button",{name:"Criar projeto"}).click();
  await expect(page.getByRole("button",{name:"Projeto de exemplo"})).toBeVisible();
  await page.evaluate(({project,temporary}) => {
    const key = Object.keys(sessionStorage).find(value=>value.startsWith("saints-chat-session:"))!;
    sessionStorage.setItem(key,JSON.stringify({projects:[{id:project,title:"Projeto de exemplo"}],
      chats:[{id:temporary,title:"Chat temporário",turns:[]}],membership:{[temporary]:project}}));
  },{project,temporary});
  ready=true;
  await page.reload();
  await page.getByRole("button",{name:"Prévia da importação desta aba"}).click();
  await expect(page.getByRole("status").filter({hasText:"Projetos novos: 1"})).toBeVisible();
  expect(confirmed).toBe(false);
  await page.getByRole("button",{name:"Confirmar importação"}).click();
  await expect(page.getByRole("status").filter({hasText:"Projetos importados: 1"})).toBeVisible();
  expect(confirmed).toBe(true);
  await expect(page.getByRole("button",{name:"Chat temporário"})).toBeVisible();
});
