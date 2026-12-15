import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { test } from "../fixtures/csp";
import AxeBuilder from "@axe-core/playwright";
import { addCalendarDays, workspaceDate } from "../../src/features/crm/follow-ups";

const pass = "Exemplo-42!";
const newPass = "Teste-43!";
const exposedPassword = "Vazada-42!";

async function link(request: APIRequestContext, email: string, expected: string) {
  const response = await request.get("http://127.0.0.1:3182/test/latest-email", { params: { address: email } });
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data?.type).toBe(expected);
  return "/auth/confirm?" + new URLSearchParams({ token_hash: data.hash, type: data.type });
}

async function register(page: Page, email: string, type: "PF" | "PJ", name: string, immediate = false) {
  await page.goto("/register");
  if (type === "PJ") {
    await page.getByText("Tipo de conta e dados da empresa",{exact:true}).click();
    await page.getByLabel("Tipo de conta").selectOption(type);
  }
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
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  await expect(page.locator(".workspace-body header")).toContainText(name);
}

async function login(page: Page, email: string, password: string, remember = false) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  if (remember) await page.getByLabel("Manter conectado neste navegador").check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

for (const width of [390,768,1440]) {
  test(`orçamento, retornos e proposta sobrevivem ao login em ${width} px`,async({page,browser,request,baseURL},info)=>{
    const email=`essential-dia2-${width}@saints.example`;
    const title="Instalação de ventilador";
    const contact="Lia Fictícia";
    const proposal="Proposta de instalação";
    const today=workspaceDate();
    const viewport={width,height:900};
    const fits=async(target:Page)=>expect.poll(()=>target.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.setViewportSize(viewport);
    await register(page,email,"PF","Lia Exemplo");
    await page.goto(await link(request,email,"signup"));
    await createWorkspace(page,"Empresa Fictícia");
    const {org}=await (await request.post("http://127.0.0.1:3182/test/dashboard",{data:{email}})).json();
    const funnel="/app/sales/opportunities?"+new URLSearchParams({organization:org});

    await page.goto(funnel);
    await expect(page.getByText("Ainda não há orçamentos neste espaço. Ex.: Instalação de ventilador.")).toBeVisible();
    const start=page.getByRole("button",{name:"Novo orçamento",exact:true});
    await start.focus();
    await page.keyboard.press("Enter");
    const form=page.getByRole("group",{name:"Novo pedido de orçamento"});
    await expect(form.getByText("Ex.: Instalação de ventilador.")).toBeVisible();
    await form.getByLabel("Serviço solicitado").fill(title);
    await form.getByLabel("Contato do orçamento").fill(contact);
    await form.getByRole("button",{name:"Salvar orçamento"}).click();
    const saved=page.getByRole("link",{name:"Abrir orçamento",exact:true});
    await expect(saved).toBeVisible();
    const detail=await saved.getAttribute("href");
    expect(detail).toBeTruthy();
    await fits(page);

    await saved.click();
    const order=page.getByRole("article").filter({has:page.getByRole("heading",{name:title,exact:true})});
    for (const date of [today,addCalendarDays(today,1)]) {
      await order.getByRole("button",{name:"Reagendar",exact:true}).click();
      await order.getByLabel("Nova data do retorno").fill(date);
      await order.getByRole("button",{name:"Confirmar nova data"}).click();
      await expect(order.getByText("Histórico e próximo retorno atualizados.")).toBeVisible();
    }
    await fits(page);

    await page.goto(funnel);
    const board=page.getByRole("region",{name:"Quadro de negociações"});
    const card=board.getByRole("article").filter({has:page.getByRole("link",{name:title,exact:true})});
    await expect(card).toContainText(contact);
    await expect(card).toContainText(addCalendarDays(today,1).split("-").reverse().join("/"));
    const position=card.getByRole("combobox",{name:"Etapa de "+title,exact:true});
    await position.focus();
    expect(await position.evaluate(control=>control.matches(":focus-visible")&&control.getBoundingClientRect().height>=44)).toBe(true);
    if (width===390) {
      const endpoint=`/api/v1/organizations/${org}/commercial`;
      const headers={Origin:baseURL??""};
      const id=new URL(detail!,baseURL).searchParams.get("opportunity");
      const current=await page.request.put(endpoint,{headers,data:{view:"opportunities",id}});
      expect(current.ok()).toBe(true);
      const {data:{rows:[{revision}]}}=await current.json();
      const concurrent=await page.request.post(endpoint,{headers,data:{action:"move_deal",id,revision,stage:"Em conversa"}});
      expect(concurrent.ok()).toBe(true);
      const rejected=page.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==="POST");
      await position.press("ArrowDown");
      expect((await rejected).status()).toBe(409);
      await expect(page.getByRole("alert").filter({hasText:"foi alterado"})).toBeVisible();
      await expect(position).toHaveValue("Novo");
      await page.reload();
      await expect(position).toHaveValue("Em conversa");
      await position.focus();
    }
    await position.press("ArrowDown");
    const quote=board.getByRole("region",{name:"Em Orçamento",exact:true});
    await expect(quote.getByRole("link",{name:title,exact:true})).toBeVisible();
    await expect(position).toBeFocused();
    await fits(page);
    expect((await new AxeBuilder({page}).include(".commercial-content").analyze()).violations).toEqual([]);
    await card.screenshot({path:info.outputPath(`orcamento-${width}.png`)});

    if (width<1000) await card.getByRole("link",{name:"Preparar proposta de "+title}).click();
    else {
      await card.getByRole("link",{name:title,exact:true}).click();
      await page.getByRole("link",{name:"Preparar proposta",exact:true}).click();
    }
    await expect(page.getByLabel("Nome do destinatário")).toHaveValue(contact);
    await page.getByLabel("Título",{exact:true}).fill(proposal);
    await page.getByLabel("Escopo",{exact:true}).fill("Instalar e testar o equipamento.");
    await page.getByLabel("Itens",{exact:true}).fill("Instalação e teste.");
    await page.getByLabel("Condições",{exact:true}).fill("Pagamento após a instalação.");
    await page.getByLabel("Validade",{exact:true}).fill(addCalendarDays(today,10));
    await page.getByLabel("Valor em reais",{exact:true}).fill("185,50");
    await page.getByRole("button",{name:"Revisar documento"}).click();
    const preview=page.getByRole("region",{name:"Prévia do documento"});
    await expect(preview).toContainText("185,50");
    await fits(page);
    await preview.getByRole("button",{name:"Salvar documento",exact:true}).click();
    await expect(page.getByRole("heading",{name:proposal,exact:true,level:2})).toBeVisible();

    const next=await browser.newContext({baseURL,viewport,hasTouch:width===390});
    try {
      const returning=await next.newPage();
      await login(returning,email,pass);
      await expect(returning).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
      await returning.goto(detail!);
      const linked=returning.getByRole("link",{name:proposal,exact:true});
      await expect(linked).toHaveAttribute("href",/\/app\/sales\/proposals\?/u);
      if (width===390) await linked.tap();
      else await linked.click();
      await expect(returning.getByRole("heading",{name:proposal,exact:true,level:2})).toBeVisible();
      const download=returning.waitForEvent("download");
      await returning.getByRole("button",{name:"Baixar PDF"}).click();
      const pdf=await readFile((await (await download).path())!,"ascii");
      expect(pdf.startsWith("%PDF-")).toBe(true);
      expect(pdf).toMatch(/\(Proposta de instala[^\r\n]*\) Tj/u);
      expect(pdf).toMatch(/185,50[^\r\n]*\) Tj/u);
      await fits(returning);
    } finally {
      await next.close();
    }
  });
}

test("Hoje guia do primeiro orçamento à proposta revisada com progresso por organização",async({page,browser,request,baseURL},info)=>{
  test.setTimeout(100_000);
  const owner="essential-day1-owner@saints.example";
  const viewer="essential-day1-viewer@saints.example";
  const title="Reparo de exemplo";
  const day=workspaceDate();
  const fixture="http://127.0.0.1:3182/test/dashboard";
  await page.setViewportSize({width:390,height:844});
  await register(page,owner,"PF","Lia Exemplo");
  await page.goto(await link(request,owner,"signup"));
  await createWorkspace(page,"Oficina Exemplo");
  const scope=await request.post(fixture,{data:{email:owner}});
  expect(scope.ok()).toBeTruthy();
  const {org}=await scope.json();
  const todayPath="/app?"+new URLSearchParams({organization:org});
  const steps=page.locator("details.workspace-first-steps");
  const metric=page.getByRole("link",{name:/Retornos de hoje e atrasados/});
  await expect(steps.getByRole("link",{name:/Pendente/})).toHaveCount(3);
  await page.getByRole("button",{name:"Novo orçamento",exact:true}).click();
  const form=page.getByRole("group",{name:"Novo pedido de orçamento"});
  await form.getByLabel("Serviço solicitado").fill(title);
  await form.getByLabel("Contato do orçamento").fill("Lia Fictícia");
  await form.getByLabel("Etapa da negociação").selectOption("Em conversa");
  await form.getByRole("button",{name:"Salvar orçamento"}).click();
  const saved=page.getByRole("link",{name:"Abrir orçamento"});
  await expect(saved).toBeVisible();
  const opportunityId=new URL(await saved.getAttribute("href")??"",baseURL).searchParams.get("opportunity");

  await page.goto(todayPath);
  await expect(steps.getByRole("link",{name:"Criar um orçamento. Concluído"})).toBeVisible();
  await expect(steps.getByRole("link",{name:/Pendente/})).toHaveCount(2);
  await page.getByRole("link",{name:/Orçamentos em aberto/}).click();
  await expect(page).toHaveURL(/status=open/u);
  await expect(page.getByRole("heading",{name:"Orçamentos em aberto",exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:title,exact:true})).toBeVisible();
  await page.goto(todayPath);
  await steps.getByRole("link",{name:"Agendar o próximo retorno. Pendente"}).click();
  const order=page.getByRole("article").filter({has:page.getByRole("heading",{name:title})});
  await expect(order.getByText(/Em conversa/u).first()).toBeVisible();
  await order.getByRole("button",{name:"Reagendar",exact:true}).click();
  await order.getByLabel("Nova data do retorno").fill(day);
  await order.getByRole("button",{name:"Confirmar nova data"}).click();
  await expect(order.getByText("Histórico e próximo retorno atualizados.")).toBeVisible();

  const seeded=await request.post(fixture,{data:{email:owner,opportunityId,date:day}});
  expect(seeded.ok()).toBeTruthy();
  await page.goto(todayPath);
  await expect(steps.getByRole("link",{name:"Agendar o próximo retorno. Concluído"})).toBeVisible();
  await expect(metric).toHaveText(/Retornos de hoje e atrasados\s*2/u);
  await metric.click();
  expect(new URL(page.url()).searchParams.get("organization")).toBe(org);
  await expect(page.getByRole("link",{name:"Lead sem orçamento",exact:true})).toHaveAttribute("href",/\/app\/sales\/leads\?/u);
  await expect(page.getByRole("link",{name:"Lead convertido",exact:true})).toHaveCount(0);
  await page.getByRole("link",{name:/Salvar a primeira proposta revisada/}).click();
  await expect(page.getByRole("combobox",{name:"Negociação",exact:true})).toHaveValue(opportunityId??"");
  await page.getByLabel("Título",{exact:true}).fill("Proposta de reparo");
  await page.getByLabel("Escopo",{exact:true}).fill("Reparar o equipamento.");
  await page.getByLabel("Itens",{exact:true}).fill("Inspeção e serviço.");
  await page.getByLabel("Condições",{exact:true}).fill("Pagamento após conclusão.");
  await page.getByLabel("Validade",{exact:true}).fill(addCalendarDays(day,10));
  await page.getByLabel("Valor em reais",{exact:true}).fill("185,00");
  await page.getByRole("button",{name:"Revisar documento"}).click();
  const preview=page.getByRole("region",{name:"Prévia do documento"});
  await expect(preview).toBeVisible();
  const look=await page.context().newPage();
  try {
    await look.goto(todayPath);
    await expect(look.getByRole("link",{name:"Salvar a primeira proposta revisada. Pendente"})).toBeVisible();
  } finally {await look.close();}
  await preview.getByRole("button",{name:"Salvar documento",exact:true}).click();
  await expect(page).toHaveURL(/\/app\/sales\/proposals\?.*\bid=/u);
  await expect(page.getByRole("heading",{name:"Proposta de reparo",exact:true,level:2})).toBeVisible();
  const proposalId=new URL(page.url()).searchParams.get("id");
  expect(proposalId).toBeTruthy();

  await page.goto(todayPath);
  await expect(steps).not.toHaveAttribute("open","");
  const summary=steps.getByText("Primeiros passos concluídos",{exact:true});
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(steps.getByRole("link",{name:/Concluído/})).toHaveCount(3);
  await expect(steps.getByRole("link",{name:"Salvar a primeira proposta revisada. Concluído"})).toHaveAttribute("href",/\/app\/sales\/proposals\?.*id=/u);
  for (const width of [390,768,1440]) {
    await page.setViewportSize({width,height:850});
    await summary.focus();
    await page.keyboard.press("Tab");
    const first=steps.getByRole("link",{name:"Criar um orçamento. Concluído"});
    await expect(first).toBeFocused();
    expect(await first.evaluate(node=>node.matches(":focus-visible")&&node.getBoundingClientRect().height>=44)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({page}).include("#workspace-content").analyze()).violations).toEqual([]);
    await steps.screenshot({path:info.outputPath("primeiros-passos-"+width+".png")});
  }

  const next=await browser.newContext({baseURL});
  try {
    const returning=await next.newPage();
    await login(returning,owner,pass);
    await expect(returning).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
    await expect(returning.getByText("Primeiros passos concluídos",{exact:true})).toBeVisible();
    await returning.getByRole("button",{name:"Sair da conta",exact:true}).click();
    await expect(returning).toHaveURL(/\/login$/u);
    await register(returning,viewer,"PF","Conta de consulta");
    await returning.goto(await link(request,viewer,"signup"));
    await createWorkspace(returning,"Empresa Separada");
    const own=await request.post(fixture,{data:{email:viewer,failure:true}});
    const second=await own.json();
    const access=await request.post(fixture,{data:{email:owner,viewerEmail:viewer}});
    expect(access.ok()).toBeTruthy();
    await returning.goto("/app?"+new URLSearchParams({organization:second.org}));
    await expect(returning.getByRole("link",{name:/Retornos de hoje e atrasados Indisponível/u})).toBeVisible();
    await expect(returning.getByRole("link",{name:/Orçamentos em aberto 0/u})).toBeVisible();
    const ownFunnel="/app/sales/opportunities?"+new URLSearchParams({organization:second.org});
    await returning.goto(ownFunnel);
    await expect(returning.getByText(/Ainda não há orçamentos neste espaço/u)).toBeVisible();
    await expect(returning.getByRole("link",{name:title,exact:true})).toHaveCount(0);
    const otherData=await returning.request.put(`/api/v1/organizations/${second.org}/commercial`,{
      headers:{Origin:baseURL??""},data:{view:"opportunities",id:opportunityId},
    });
    expect(otherData.status()).toBe(404);
    const otherProposal=await returning.request.put(`/api/v1/organizations/${second.org}/commercial?deal=${opportunityId}`,{
      headers:{Origin:baseURL??""},data:{view:"proposals",id:proposalId},
    });
    expect(otherProposal.status()).toBe(404);
    await returning.goto(todayPath);
    await expect(returning.getByRole("button",{name:"Novo orçamento",exact:true})).toHaveCount(0);
    await expect(returning.getByRole("link",{name:/Orçamentos em aberto 1/u})).toBeVisible();
    await returning.getByText("Primeiros passos concluídos",{exact:true}).click();
    await expect(returning.getByRole("link",{name:"Ver propostas. Concluído"})).toBeVisible();
    await returning.goto("/app/sales/opportunities?"+new URLSearchParams({organization:org}));
    await expect(returning.getByRole("link",{name:title,exact:true})).toBeVisible();
    await expect(returning.getByRole("combobox",{name:"Etapa de "+title,exact:true})).toHaveCount(0);
  } finally {await next.close();}
});

test("Command, criação rápida, notificações e preferências respeitam o workspace ativo", async ({page,request,browser,baseURL},info)=>{
  test.setTimeout(90_000);
  const email="fundacao@saints.example";
  await register(page,email,"PF","Joana Exemplo");
  await page.goto(await link(request,email,"signup"));
  await page.getByRole("button",{name:"Configurar depois"}).click();
  await expect(page).toHaveURL(/\/app#primeiro-orcamento$/);
  const {data:spaces}=await (await page.request.get("/api/v1/organizations")).json();
  const own=spaces.find((item:{role:string})=>item.role==="owner").id;
  const reading=spaces.find((item:{role:string})=>item.role==="viewer").id;
  await page.getByRole("button",{name:"Buscar no espaço"}).focus();
  await page.keyboard.press("Control+k");
  const command=page.getByRole("dialog",{name:"Saints Command"});
  await expect(command.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(command.getByRole("link",{name:"Hoje",exact:true})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Buscar no espaço"})).toBeFocused();

  await page.getByRole("button",{name:"Criar registro"}).click();
  await page.getByRole("dialog",{name:"Criar registro"}).getByRole("button",{name:"Novo orçamento"}).click();
  await expect(page).toHaveURL(/novo=1#novo-orcamento$/);
  const form=page.getByRole("group",{name:"Novo pedido de orçamento"});
  await form.getByLabel("Serviço solicitado").fill("Instalação elétrica");
  await form.getByLabel("Contato do orçamento").fill("João Exemplo");
  await form.getByRole("button",{name:"Salvar orçamento"}).click();
  await expect(page.getByText("Orçamento salvo no seu espaço.")).toBeVisible();
  await page.getByRole("button",{name:"Buscar no espaço"}).click();
  await command.getByRole("searchbox").fill("eletrica");
  const match=command.getByRole("link",{name:/Instalação elétrica/});
  await expect(match).toBeVisible();
  await match.click();
  const opportunity=page.locator(".sa-deal").filter({hasText:"Instalação elétrica"});
  await expect(opportunity).toBeVisible();
  await opportunity.getByRole("button",{name:"Reagendar",exact:true}).click();
  await opportunity.getByLabel("Nova data do retorno").fill(workspaceDate());
  await opportunity.getByRole("button",{name:"Confirmar nova data"}).click();
  await expect(opportunity.getByText("Histórico e próximo retorno atualizados.")).toBeVisible();

  await page.getByRole("button",{name:"Notificações",exact:true}).click();
  const inbox=page.getByRole("dialog",{name:"Notificações"});
  await expect(inbox.getByRole("link",{name:/Retorno reagendado/})).toBeVisible();
  await inbox.getByRole("button",{name:"Marcar todas como lidas"}).click();
  await inbox.getByLabel("Exibir").selectOption("unread");
  await expect(inbox.getByText("Nenhuma notificação neste filtro.")).toBeVisible();
  await inbox.getByRole("button",{name:"Fechar painel"}).click();

  await page.getByRole("button",{name:"Preferências do espaço"}).click();
  const prefs=page.getByRole("dialog",{name:"Preferências do espaço"});
  await prefs.getByRole("button",{name:"Favoritar Orçamentos"}).click();
  await expect(prefs.getByRole("button",{name:"Favoritar Orçamentos"})).toHaveAttribute("aria-pressed","true");
  await page.reload();
  await page.getByRole("button",{name:"Buscar no espaço"}).click();
  await expect(command.getByRole("region",{name:"Favoritos"}).getByRole("link",{name:"Orçamentos"})).toBeVisible();
  for(const width of [390,768,1440]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    if(width!==768)await page.screenshot({path:info.outputPath(`command-${width}.png`)});
  }
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");

  await page.getByLabel("Workspace ativo").selectOption(reading);
  await expect(page).toHaveURL(new RegExp(reading));
  await expect(page.getByRole("button",{name:"Criar registro"})).toHaveCount(0);
  await page.goto("/app");
  await expect(page.getByLabel("Workspace ativo")).toHaveValue(reading);
  const search=(id:string)=>({url:`/api/v1/organizations/${id}/workspace`,options:{headers:{origin:baseURL!},data:{term:"eletrica",kind:"all",page:0}}});
  const allowed=search(reading);
  const empty=await page.request.post(allowed.url,allowed.options);
  expect((await empty.json()).data.items).toEqual([]);
  const separate=await browser.newContext({baseURL});
  try {
    const other=await separate.newPage();
    await register(other,"outra-fundacao@saints.example","PF","Outra pessoa");
    await other.goto(await link(request,"outra-fundacao@saints.example","signup"));
    await createWorkspace(other,"Outro espaço");
    const protectedRequest=search(own);
    const forbidden=await other.request.post(protectedRequest.url,protectedRequest.options);
    expect(forbidden.status()).toBe(404);
  } finally {await separate.close();}
});

test("permite conferir a senha sem enviar os formulários", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/login");
  const password = page.getByLabel("Senha", { exact: true });
  const show = page.getByRole("button", { name: "Mostrar senha", exact: true });
  const hide = page.getByRole("button", { name: "Ocultar senha", exact: true });
  await expect(password).toHaveAttribute("type", "password");
  await password.fill(pass);
  await password.press("Tab");
  await expect(show).toBeFocused();
  await show.press("Enter");
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue(pass);
  await expect(hide).toBeFocused();
  await hide.press("Space");
  await expect(password).toHaveAttribute("type", "password");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/register");
  const confirmation = page.getByLabel("Confirme sua senha", { exact: true });
  await expect(password).toHaveAttribute("type", "password");
  await expect(confirmation).toHaveAttribute("type", "password");
  await confirmation.fill(newPass);
  await page.getByRole("button", { name: "Mostrar confirmação de senha" }).click();
  await expect(confirmation).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveValue(newPass);
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Ocultar confirmação de senha" }).click();
  await expect(confirmation).toHaveAttribute("type", "password");
  await expect(confirmation).toHaveValue(newPass);
  await expect(page).toHaveURL(/\/register$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("cadastro aceita senhas de 6 a 12 caracteres e aguarda confirmação",async ({page,request})=>{
  for (const [size,password,valid] of [[5,"Ab!45",false],[13,"Ab!4567890123",false],[6,"Ab!456",true],[12,"Ab!456789012",true]] as const) {
    const email="limite-"+size+"@saints.example";
    await page.goto("/register");
    const field=page.getByLabel("Senha",{exact:true});
    const confirm=page.getByLabel("Confirme sua senha");
    await expect(field).toHaveAttribute("minlength","6");
    await expect(field).toHaveAttribute("maxlength","12");
    await expect(confirm).toHaveAttribute("maxlength","12");
    await page.getByLabel("Nome completo").fill("Pessoa de teste");
    await page.getByLabel("E-mail").fill(email);
    await page.locator("form.sa-form").evaluate(form=>{(form as HTMLFormElement).noValidate=true;});
    if (!valid) {
      await field.evaluate(input=>input.removeAttribute("maxlength"));
      await confirm.evaluate(input=>input.removeAttribute("maxlength"));
    }
    await field.fill(password);
    await confirm.fill(password);
    await page.getByRole("checkbox",{name:/Aceito os Termos de Uso/}).check();
    await page.getByRole("button",{name:"Criar conta"}).click();
    if (valid) {
      await expect(page).toHaveURL(/\/verify-email$/);
      expect(await link(request,email,"signup")).toContain("/auth/confirm?");
    } else {
      await expect(page.getByRole("status")).toContainText("Use de 6 a 12 caracteres");
      const messages=await request.get("http://127.0.0.1:3182/test/latest-email",{params:{address:email}});
      expect(await messages.json()).toBeNull();
    }
  }
});

test("impede cadastro com senha vazada e com verificação indisponível", async ({ page, request }) => {
  const email = "senha-vazada@saints.example";
  await page.goto("/register");
  for (const [password, status] of [[exposedPassword, /senha apareceu em vazamentos/],
    ["Falha-42!", /Não foi possível verificar a segurança da senha/]] as const) {
    await page.getByLabel("Nome completo").fill("Pessoa fictícia");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByLabel("Confirme sua senha").fill(password);
    await page.getByRole("checkbox", { name: /Aceito os Termos de Uso/ }).check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("status")).toContainText(status);
    await expect(page).toHaveURL(/\/register$/);
  }
  const mail = await request.get("http://127.0.0.1:3182/test/latest-email", { params: { address: email } });
  expect(await mail.json()).toBeNull();
});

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
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Feedback registrado no seu workspace.");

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
  await page.getByLabel("Senha", { exact: true }).fill(exposedPassword);
  await page.getByLabel("Confirme sua senha").fill(exposedPassword);
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByRole("status")).toContainText("Essa senha apareceu em vazamentos de dados.");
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
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/Modelo salvo no seu espaço/);
  const { data: { models: [model], hasMore } } = await (await page.request.get(endpoint)).json();
  expect(model.revision).toBe(1);
  expect(hasMore).toBe(false);
  expect((await page.request.get(endpoint + "?page=0")).status()).toBe(400);
  expect((await (await page.request.get(endpoint + "?page=2")).json()).data.models).toEqual([]);

  await page.getByRole("link", { name: "Abrir modelo salvo" }).click();
  await expect(page.getByRole("heading", { name: model.name })).toBeVisible();
  await expect(page.getByRole("button",{name:"Nova oportunidade",exact:true})).toHaveCount(0);
  await page.getByLabel("Serviço solicitado", {exact:true}).fill("Orçamento de manutenção");
  await page.getByLabel("Contato do orçamento", {exact:true}).fill("Rafa Exemplo");
  await page.getByRole("button", {name:"Salvar orçamento"}).click();
  await expect(page.getByRole("heading", {name:"Orçamento de manutenção"})).toBeVisible();
  await page.goto("/app");
  await page.getByRole("link", {name:"Orçamento de manutenção"}).click();
  await expect(page.getByRole("textbox", {name:"Serviço solicitado",exact:true}).last()).toBeVisible();
  await page.getByLabel("Próximo retorno").last().fill("2000-01-01");
  await page.getByRole("button", {name:"Salvar alterações",exact:true}).last().click();
  await expect(page.getByText(/01\/01\/2000/)).toBeVisible();
  await page.goto("/app");
  const late=page.getByRole("heading",{name:"Atrasados",exact:true}).locator("..");
  await expect(late.getByRole("link",{name:"Orçamento de manutenção"})).toBeVisible();
  const fresh=await browser.newContext({baseURL});
  try {
    const reopened=await fresh.newPage();
    await login(reopened,email,pass);
    await expect(reopened.getByRole("link",{name:"Orçamento de manutenção"})).toBeVisible();
  } finally { await fresh.close(); }
  await late.getByRole("link",{name:"Orçamento de manutenção"}).click();
  await expect(page).toHaveURL(/\/app\/crm\/[^/?#]+\?/);
  await page.getByRole("button",{name:"Reagendar",exact:true}).click();
  await page.getByLabel("Nova data do retorno").fill("2099-01-01");
  await page.getByLabel("Nota opcional").fill("Cliente pediu novo contato.");
  await page.getByRole("button",{name:"Confirmar nova data"}).click();
  await page.getByText("Histórico de retornos",{exact:true}).click();
  await expect(page.getByText("Cliente pediu novo contato.")).toBeVisible();
  const prepareLink=page.getByRole("link",{name:"Preparar proposta com IA"});
  const assistantUrl=await prepareLink.getAttribute("href");
  expect(assistantUrl).toBeTruthy();
  await page.getByText("Cadastrar orçamento",{exact:true}).click();
  const secondOrder=page.getByRole("group",{name:"Novo pedido de orçamento"});
  await secondOrder.getByLabel("Serviço solicitado").fill("Pedido de pintura");
  await secondOrder.getByLabel("Contato do orçamento").fill("Cliente de exemplo");
  await secondOrder.getByRole("button",{name:"Salvar orçamento"}).click();
  await expect(page.getByRole("heading",{name:"Pedido de pintura"})).toBeVisible();
  await page.goto(assistantUrl!);
  await expect(page.getByLabel("Pedido de orçamento").locator("option:checked")).toContainText("Orçamento de manutenção");
  const picker=page.getByRole("combobox",{name:"Pedido de orçamento",exact:true});
  const maintenance=await picker.inputValue();
  await page.getByRole("button",{name:"Preparar rascunho"}).click();
  await expect(page.getByLabel("Título da proposta")).toHaveValue("Orçamento de manutenção");
  await picker.selectOption({label:"Pedido de pintura · Workspace de Diego"});
  await expect(page.getByRole("button",{name:"Salvar proposta"})).toHaveCount(0);
  await page.getByRole("button",{name:"Preparar rascunho"}).click();
  await expect(page.getByLabel("Título da proposta")).toHaveValue("Pedido de pintura");
  await picker.selectOption(maintenance);
  await page.getByRole("button",{name:"Preparar rascunho"}).click();
  await page.getByLabel("Itens da proposta").fill("Uma revisão preventiva");
  await page.getByLabel("Valor total em reais").fill("300,50");
  await page.getByLabel("Validade").fill("2099-01-05");
  await page.getByRole("textbox",{name:"Condições",exact:true}).fill("Prazo após aprovação do orçamento.");
  await page.getByRole("checkbox",{name:"Revisei os itens, o valor e as condições."}).check();
  await page.getByLabel("Valor total em reais").fill("310,50");
  await expect(page.getByRole("checkbox",{name:/Revisei os itens/})).not.toBeChecked();
  await page.getByRole("checkbox",{name:/Revisei os itens/}).check();
  await page.getByRole("button",{name:"Salvar proposta"}).click();
  await page.getByRole("link",{name:"Ver proposta no orçamento"}).click();
  await expect(page.getByText("Uma revisão preventiva",{exact:true})).toBeVisible();
  const revisit=await browser.newContext({baseURL});
  try{
    const crm=await revisit.newPage();
    await login(crm,email,pass);
    await expect(crm).toHaveURL(/\/app(?:#.*)?$/);
    await crm.goto(page.url());
    await expect(crm.getByText("Uma revisão preventiva",{exact:true})).toBeVisible();
    await expect(crm.getByText(/310,50/)).toBeVisible();
  }finally{await revisit.close();}
  await page.goto("/app");
  await expect(page.getByRole("link",{name:"Orçamento de manutenção"})).toHaveCount(0);
  await page.goto(`/app/crm/${model.id}?organization=${organization}`);
  const navigation = page.getByRole("navigation", { name: "Seções do modelo" });
  await navigation.getByRole("link", { name: "Contatos" }).click();
  await expect(page.getByRole("heading", { name: "Contatos" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({hasText:"Rafa Exemplo"})).toBeVisible();
  await navigation.getByRole("link", { name: "Configurar etapas" }).click();
  await page.getByLabel("Nome do modelo").fill("CRM revisado");
  await page.getByRole("button", { name: "Atualizar modelo" }).click();
  await expect(page.getByRole("heading", { name: "CRM revisado" })).toBeVisible();
  const stale = await page.request.patch(endpoint + "/" + model.id, {
    headers, data: { revision: model.revision, configuration: model.configuration },
  });
  expect(stale.status()).toBe(409);

  await page.getByRole("button", { name: "Excluir modelo", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar exclusão do modelo" }).click();
  await expect(page.getByText("Este espaço ainda não tem modelos salvos.")).toBeVisible();
  const answer = await page.request.post("/api/v1/assistant/chat", { headers, data: { question: "Como crio um CRM?" } });
  expect(answer.ok()).toBeTruthy();
  expect((await answer.json()).data.answer).toMatch(/CRM/i);
  await page.goto("/app/assistant");
  await page.getByLabel("Sua pergunta").fill("Tenho um cliente esperando o orçamento do ventilador. O que faço?");
  await page.getByRole("button",{name:"Enviar",exact:true}).click();
  const conversation=page.getByRole("log");
  await expect(conversation).toContainText("procure o pedido do cliente");
  await expect(conversation.getByRole("link",{name:"Abrir orçamentos"})).toHaveAttribute("href","/app/crm");
});

test("encaminha ao primeiro orçamento e sincroniza a agenda após reagendar", async ({page, browser, request, baseURL},info)=>{
  test.setTimeout(90_000);
  const email="primeiro-orcamento@saints.example";
  await page.setViewportSize({width:390,height:844});
  await register(page,email,"PF","Marina Exemplo");
  await page.goto(await link(request,email,"signup"));
  await createWorkspace(page,"Espaço da Marina");
  const first=page.getByRole("button",{name:"Novo orçamento"});
  await page.screenshot({path:info.outputPath("painel-vazio-390.png")});
  await first.focus();
  await expect(first).toBeFocused();
  const second=await page.context().newPage();
  try{
    await second.goto("/app");
    await Promise.all([page.keyboard.press("Enter"),second.getByRole("button",{name:"Novo orçamento"}).click()]);
    await expect(page).toHaveURL(/novo=1#novo-orcamento$/);
    await expect(second).toHaveURL(page.url());
  }finally{await second.close();}

  const org=new URL(page.url()).searchParams.get("organization");
  const {data:{models}}=await (await page.request.get(`/api/v1/organizations/${org}/crm`)).json();
  expect(models).toHaveLength(1);
  expect(models[0].configuration.segment).toBe("Serviços");
  const form=page.getByRole("group",{name:"Novo pedido de orçamento"});
  const today=workspaceDate();
  const tomorrow=addCalendarDays(today,1);
  await form.getByLabel("Serviço solicitado").fill("   ");
  await form.getByLabel("Contato do orçamento").fill("Beatriz Exemplo");
  await form.getByLabel("Próximo retorno").fill(today);
  await form.getByRole("button",{name:"Salvar orçamento"}).click();
  await expect(page.getByText("Confira o serviço, o contato, a etapa e a data.")).toBeVisible();
  await expect(form.getByLabel("Contato do orçamento")).toHaveValue("Beatriz Exemplo");
  await expect(form.getByLabel("Próximo retorno")).toHaveValue(today);
  await form.getByLabel("Serviço solicitado").fill("Instalar ventilador");
  await form.getByLabel("Etapa da negociação").selectOption("Em conversa");
  await form.getByRole("button",{name:"Salvar orçamento"}).click();
  await expect(page.getByText("Orçamento salvo no seu espaço.")).toBeVisible();
  await page.getByText("Cadastrar orçamento",{exact:true}).click();
  await expect(page.getByRole("link",{name:"Abrir orçamento"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Ver agenda",exact:true})).toBeVisible();

  const next=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const session=await next.newPage();
    await login(session,email,pass);
    const agenda=session.getByRole("region",{name:"Agenda de retornos"});
    const due=agenda.getByRole("heading",{name:"Hoje",exact:true}).locator("..");
    await due.getByRole("button",{name:"Reagendar",exact:true}).click();
    await session.getByLabel("Nota opcional").fill("Beatriz pediu retorno amanhã.");
    await session.getByLabel("Nova data do retorno").fill(tomorrow);
    await session.getByRole("button",{name:"Confirmar nova data"}).click();
    await agenda.getByRole("heading",{name:"Próximos 7 dias"}).locator("..").getByRole("link",{name:"Instalar ventilador"}).click();
    const edit=session.getByRole("group",{name:"Editar orçamento"});
    await expect(edit.getByLabel("Próximo retorno")).toHaveValue(tomorrow);
    await edit.getByLabel("Etapa da negociação").selectOption("Proposta");
    await edit.getByRole("button",{name:"Salvar alterações",exact:true}).click();
    await expect(edit.getByLabel("Próximo retorno")).toHaveValue(tomorrow);
    await session.getByText("Histórico de retornos",{exact:true}).click();
    await expect(session.getByText("Beatriz pediu retorno amanhã.")).toBeVisible();
    const privateUrl=session.url();
    await session.goto("/app");
    await expect(agenda.getByRole("heading",{name:"Próximos 7 dias"}).locator("..").getByRole("link",{name:"Instalar ventilador"})).toBeVisible();
    for(const width of [390,768,1440]){
      await session.setViewportSize({width,height:844});
      expect(await session.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
      if(width!==768) await session.screenshot({path:info.outputPath(`primeiro-orcamento-${width}.png`)});
    }
    expect((await new AxeBuilder({page:session}).analyze()).violations).toEqual([]);
    await session.getByRole("link",{name:"Ver orçamentos",exact:true}).click();
    await expect(session.getByRole("region",{name:"Pedidos recentes"}).getByRole("link",{name:"Instalar ventilador"})).toBeVisible();
    const stranger=await browser.newContext({baseURL});
    try{
      const other=await stranger.newPage();
      const address="outro-espaco-orcamento@saints.example";
      await register(other,address,"PF","Outro Espaço");
      await other.goto(await link(request,address,"signup"));
      await createWorkspace(other,"Espaço separado");
      await expect(other.getByRole("link",{name:"Instalar ventilador"})).toHaveCount(0);
      expect((await other.goto(privateUrl))?.status()).toBe(404);
      const target=new URL(privateUrl).searchParams.get("opportunity");
      expect(target).toBeTruthy();
      await other.goto(`/app/assistant?offer=${org}:${models[0].id}:${target}#oferta`);
      await expect(other.getByText("Este pedido está indisponível no seu espaço.")).toBeVisible();
      await expect(other.getByText("Instalar ventilador",{exact:true})).toHaveCount(0);
      await expect(other.getByRole("button",{name:"Salvar proposta"})).toHaveCount(0);
    }finally{await stranger.close();}
  }finally{await next.close();}
});
