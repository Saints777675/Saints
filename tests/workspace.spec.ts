import { expect,test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { workspaceDate } from "../src/features/crm/follow-ups";

test("demonstração conecta oportunidade e retorno no celular, tablet e desktop",async({page},info)=>{
  for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:850});
    await page.goto("/demo/crm/new");
    await page.getByLabel("Nome do CRM").fill("Serviços de manutenção");
    await page.getByRole("button",{name:"Gerar prévia"}).click();
    await page.getByRole("button",{name:"Confirmar CRM"}).click();
    const create=page.getByRole("button",{name:"Nova oportunidade"});
    await create.focus();
    await page.keyboard.press("Enter");
    await page.getByLabel("Título",{exact:true}).fill("Orçamento para manutenção");
    await page.getByLabel("Contato",{exact:true}).fill("Rafa Exemplo");
    await page.getByLabel("Etapa",{exact:true}).selectOption("1");
    await page.getByLabel("Próximo retorno").fill(workspaceDate());
    await page.getByRole("button",{name:"Salvar oportunidade"}).click();
    await page.goto("/demo");
    await expect(page.locator(".workspace-connection")).toHaveCount(0);
    const shortcut = page.getByRole("region",{name:"Primeiros passos"}).getByRole("link",{name:"Criar CRM"});
    await expect(shortcut).toHaveCSS("text-decoration-line","none");
    await shortcut.focus();
    await expect(shortcut).toBeFocused();
    const group=page.getByRole("heading",{name:"Retornos de hoje"}).locator("..");
    await group.getByRole("link",{name:"Orçamento para manutenção"}).click();
    await expect(page.getByRole("heading",{name:"Orçamento para manutenção"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(width===390 && info.project.name==="Chrome"){
      expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
      await page.screenshot({path:info.outputPath("crm-piloto-390.png")});
    }
  }
});

test("rotas privadas exigem sessão e cadastro apresenta PF/PJ",async({page,request})=>{
 await page.goto("/app/crm");
 await expect(page).toHaveURL(/\/login$/);
 await expect(page.getByRole("button",{name:"Entrar",exact:true})).toBeDisabled();
 const response=await request.get("/app/crm",{maxRedirects:0});
 expect(response.status()).toBe(307);
 expect(response.headers()["cache-control"]).toContain("no-store");
 await page.getByRole("link",{name:"Criar conta"}).click();
 await expect(page.getByLabel("Nome completo")).toBeVisible();
 await page.getByText("Tipo de conta e dados da empresa",{exact:true}).click();
 await page.getByLabel("Tipo de conta").selectOption("PJ");
 await expect(page.getByLabel("Nome do responsável")).toBeVisible();
 await expect(page.getByLabel("CNPJ (opcional)")).toBeVisible();
 await expect(page.locator('a[href^="/demo"]')).toHaveCount(0);
});

test("CRM gera prévia, salva oportunidade e altera etapa",async({page})=>{
 await page.goto("/demo/crm");
 await page.getByText("Descrever CRM em linguagem natural",{exact:true}).click();
 await page.getByLabel("O que você quer organizar?").fill("Preciso de um CRM para uma imobiliária");
 await page.getByRole("button",{name:"Sugerir configuração"}).click();
 await expect(page.getByRole("heading",{name:"Prévia de CRM imobiliário"})).toBeVisible();
 await page.getByRole("button",{name:"Confirmar CRM"}).click();
 await page.getByRole("button",{name:"Nova oportunidade"}).click();
 await page.getByLabel("Título",{exact:true}).fill("Visita de exemplo");
 await page.getByLabel("Contato",{exact:true}).fill("Rafa");
 await page.getByRole("button",{name:"Salvar oportunidade"}).click();
 await page.getByLabel("Etapa de Visita de exemplo").selectOption("2");
 await expect(page.getByRole("status")).toContainText("Etapa atualizada.");
 await page.getByRole("button",{name:"Reiniciar demonstração"}).click();
 await expect(page.getByRole("heading",{name:"CRM comercial"})).toBeVisible();
});

test("assistente e operações usam dados de exemplo",async({page,baseURL})=>{
 const external:string[]=[];
 page.on("request",request=>{
  if(new URL(request.url()).origin!==baseURL) external.push(request.url());
 });
 await page.goto("/demo/assistant");
 await page.getByRole("button",{name:"Como criar um CRM?"}).click();
 await expect(page.getByRole("log")).toContainText("escolha um template");
 await page.getByRole("button",{name:"Limpar conversa"}).click();
 await expect(page.getByRole("log")).toContainText("Escolha uma pergunta");
 await page.goto("/demo/automations");
 await page.getByRole("button",{name:"Executar simulação"}).click();
 await expect(page.getByRole("status")).toContainText("Resultado local.");
 await page.goto("/demo/support");
 await page.getByRole("button",{name:"Simular transferência"}).click();
 await expect(page.getByRole("status")).toContainText("apenas na simulação");
 await page.goto("/demo/sales");
 await page.getByRole("checkbox",{name:"Revisar a solicitação"}).check();
 await expect(page.getByRole("status")).toContainText("1 acompanhamento concluído");
 await page.goto("/demo/administration");
 await page.getByLabel("Título do documento").fill("Prazo de exemplo");
 await page.getByRole("button",{name:"Simular classificação"}).click();
 await expect(page.getByRole("status")).toContainText("Prazos");
  await page.goto("/demo/feedback");
  await page.getByRole("textbox",{ name: "Comentário", exact: true }).fill("Exemplo para testar a prévia de feedback.");
  await page.getByRole("button",{name:"Pré-visualizar comentário"}).click();
  await expect(page.getByRole("heading",{name:"Prévia demonstrativa"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Enviar feedback"})).toHaveCount(0);
 expect(external).toEqual([]);
});

test("políticas públicas, consentimento e acessibilidade do workspace",async({page,request},info)=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
 await page.reload();
 await expect(page.getByRole("button",{name:"Rejeitar opcionais"})).toHaveCount(0);
 await page.getByRole("link",{name:"Cookies",exact:true}).click();
 await expect(page).toHaveURL(/\/cookies$/);
 const manage = page.getByRole("main").getByRole("button",{name:"Gerenciar cookies"});
 await manage.click();
 await page.getByRole("checkbox",{name:"Medição de uso"}).check();
 await page.getByRole("button",{name:"Salvar preferências"}).click();
 await expect(page.getByRole("status")).toContainText("Preferências salvas");
 await manage.click();
 await page.getByRole("button",{name:"Revogar opcionais"}).click();
  for(const route of ["/platform","/solutions","/features","/how-it-works","/help","/terms","/privacy","/refund-policy","/acceptable-use","/security","/pricing","/robots.txt","/sitemap.xml","/llms.txt","/llms-full.txt"]){
  expect((await request.get(route)).status()).toBe(200);
 }
 await page.setViewportSize({width:390,height:844});
 await page.goto("/demo");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 if(info.project.name==="Chrome") expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});

test("workspace reflow em celular, tablet e monitor ultrawide", async ({ page }) => {
  for (const width of [320, 768, 1440, 2560]) {
    await page.setViewportSize({ width, height: 850 });
    for (const route of ["/demo/crm", "/demo/settings", "/pricing"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }

  await page.setViewportSize({ width: 320, height: 360 });
  await page.goto("/demo/crm");
  const menu = page.locator(".workspace-mobile-menu summary");
  await menu.focus();
  await page.keyboard.press("Enter");
  const mobileNav = page.getByRole("navigation", { name: "Workspace móvel" });
  await expect(mobileNav).toBeVisible();
  const box = await mobileNav.boundingBox();
  expect(box?.height).toBeLessThan(245);
  await mobileNav.getByRole("link", { name: "Ajuda" }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(mobileNav).toBeHidden();
  await expect(page.getByRole("region", { name: "Contatos e empresas" })).toHaveAttribute("tabindex", "0");
});
