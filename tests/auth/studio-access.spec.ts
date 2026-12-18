import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const provider = "http://127.0.0.1:3182";
const pass = "Exemplo-42!";
const base = "/api/v1/organizations";

async function account(page:Page,request:APIRequestContext,email:string,workspace?:string) {
  expect((await request.post(provider+"/auth/v1/signup",{data:{email,password:pass,data:{full_name:"Pessoa de teste"}}})).ok()).toBe(true);
  const {hash,type}=await (await request.get(provider+"/test/latest-email",{params:{address:email}})).json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  if (workspace) {
    await page.getByLabel("Nome do seu espaço").fill(workspace);
    await page.getByRole("button",{name:"Criar meu espaço"}).click();
    await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
    const body = await (await page.request.get(base)).json();
    return body.data[0].id as string;
  }
}

test("estúdio usa workspace Saints, restringe configurações e revoga o acesso na próxima requisição",async({page,browser,request,baseURL},info)=>{
  test.setTimeout(120_000);
  const prefix = randomUUID();
  const ownerEmail = `essential-${prefix}-dono@saints.example`;
  const receptionEmail = `${prefix}-recepcao@saints.example`;
  const other = await browser.newContext();
  const reception = await browser.newContext();
  const ownerB = await other.newPage();
  const desk = await reception.newPage();
  const write = (target:Page,url:string,data:unknown) => target.request.post(url,{headers:{Origin:baseURL!},data});
  const contacts = (target:Page,id:string) => target.request.put(`${base}/${id}/commercial`,{
    headers:{Origin:baseURL!},data:{view:"contacts"},
  });

  try {
    const a = (await account(page,request,ownerEmail,"Estúdio A"))!;
    const b = (await account(ownerB,request,`essential-${prefix}-outro@saints.example`,"Estúdio B"))!;
    await account(desk,request,receptionEmail);
    expect((await write(ownerB,`${base}/${b}/studio-access`,{action:"activate"})).status()).toBe(403);

    expect((await request.post(provider+"/test/saints-operator",{data:{email:ownerEmail}})).ok()).toBe(true);
    await page.goto("/app/settings/workspace");
    const staff = page.getByRole("region",{name:"Acesso da equipe Saints"});
    await staff.getByLabel("ID da organização").fill(a);
    await staff.getByRole("button",{name:"Ativar Estética Automotiva"}).click();
    await expect(staff.getByRole("status")).toContainText("Estética Automotiva ativada para Estúdio A");
    expect((await write(page,`${base}/${b}/studio-access`,{action:"activate"})).ok()).toBe(true);
    await staff.getByLabel("Motivo do acesso de suporte").fill("Conferir a configuração do estúdio");
    await staff.getByRole("button",{name:"Consultar estúdio para suporte"}).click();
    await expect(staff.getByRole("status")).toContainText("Acesso de suporte registrado para Estúdio A");
    const events = await (await request.get(provider+"/test/studio-events")).json();
    expect(events).toContainEqual(expect.objectContaining({organization_id:a,reason:"Conferir a configuração do estúdio"}));

    await page.getByRole("button",{name:"Sair da conta",exact:true}).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("E-mail").fill(ownerEmail);
    await page.getByLabel("Senha",{exact:true}).fill(pass);
    await page.getByRole("button",{name:"Entrar",exact:true}).click();
    await expect(page).toHaveURL(new RegExp("/app\\?organization="+a+"$"));
    const desktopNav = page.getByRole("navigation",{name:"Workspace",exact:true});
    await expect(desktopNav.getByRole("link")).toHaveText(["Hoje","Agenda","Orçamentos","Clientes e veículos","Configurações"]);
    await desktopNav.getByRole("link",{name:"Configurações"}).click();
    const team = page.getByRole("region",{name:"Equipe e permissões"});
    await expect(team).toBeVisible();
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const control = team.getByRole("button",{name:"Criar convite"});
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await team.screenshot({path:info.outputPath(`equipe-${width}.png`)});
      const results = await new AxeBuilder({page}).include('[aria-labelledby="studio-team-heading"]').analyze();
      expect(results.violations).toEqual([]);
    }
    await team.getByLabel("E-mail da recepção").fill(receptionEmail);
    await team.getByRole("button",{name:"Criar convite"}).click();
    const invite = await team.getByLabel("Link do convite").inputValue();
    expect(new URL(invite).hash).toMatch(/^#[0-9a-f]{64}$/);
    await desk.goto(invite);
    await desk.getByRole("button",{name:"Aceitar convite"}).click();
    await expect(desk).toHaveURL(new RegExp("/app\\?organization="+a+"$"));
    await expect(desk.locator(".workspace-body header")).toContainText("Estúdio A");
    const nav = desk.getByRole("navigation",{name:"Workspace",exact:true});
    await expect(nav.getByRole("link")).toHaveText(["Hoje","Agenda","Orçamentos","Clientes e veículos"]);
    await desk.getByRole("button",{name:"Sair da conta",exact:true}).click();
    await expect(desk).toHaveURL(/\/login$/);
    await desk.getByLabel("E-mail").fill(receptionEmail);
    await desk.getByLabel("Senha",{exact:true}).fill(pass);
    await desk.getByRole("button",{name:"Entrar",exact:true}).click();
    await expect(desk).toHaveURL(new RegExp("/app\\?organization="+a+"$"));
    expect((await desk.request.get(`${base}/${a}/workspace`)).status()).toBe(200);

    const ownTeam = `${base}/${a}/settings/team`;
    expect((await desk.request.get(ownTeam)).status()).toBe(403);
    expect((await write(desk,ownTeam,{action:"invite",email:ownerEmail})).status()).toBe(403);
    for (const path of ["/app/settings","/app/settings/profile","/app/settings/workspace","/app/settings/workspace/capture-preview"]) {
      const result = await desk.goto(path+"?organization="+a);
      expect(result?.status()).toBe(403);
      await expect(desk.getByRole("heading",{name:"Acesso restrito"})).toBeVisible();
    }
    expect((await contacts(desk,b)).status()).toBe(404);
    expect((await write(desk,`${base}/${b}/commercial`,{action:"delete_view",id:randomUUID()})).status()).toBe(404);
    expect((await ownerB.request.get(ownTeam)).status()).toBe(404);
    expect((await write(ownerB,ownTeam,{action:"invite",email:receptionEmail})).status()).toBe(404);

    await page.reload();
    await team.getByRole("button",{name:`Desativar acesso de ${receptionEmail}`}).click();
    await team.getByRole("button",{name:"Confirmar desativação"}).click();
    await expect(team.getByRole("status")).toHaveText("Acesso desativado.");
    expect((await contacts(desk,a)).status()).toBe(404);
    expect((await desk.request.get(ownTeam)).status()).toBe(404);
    await desk.goto("/app?organization="+a);
    await expect(desk.getByRole("navigation",{name:"Workspace",exact:true})).toHaveCount(0);
  } finally {
    await Promise.all([other.close(),reception.close()]);
  }
});
