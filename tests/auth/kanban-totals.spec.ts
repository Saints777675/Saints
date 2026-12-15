import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const fixture="http://127.0.0.1:3182";
const title="Revisão principal";

async function openKanban(page:Page,request:APIRequestContext,plan:"essential"|"pro",secondFunnel=false) {
  const email=plan+"-kanban-"+randomUUID()+"@saints.example";
  const signup=await request.post(fixture+"/auth/v1/signup",{
    data:{email,password:randomUUID()+"-Aa1!",data:{full_name:"Pessoa de teste"}},
  });
  expect(signup.ok()).toBeTruthy();
  const confirmation=await request.get(fixture+"/test/latest-email",{params:{address:email}});
  const {hash,type}=await confirmation.json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  await page.getByLabel("Nome do seu espaço").fill("Oficina de exemplo");
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/u);
  const seed=await request.post(fixture+"/test/seed-kanban",{data:{email,secondFunnel}});
  expect(seed.ok()).toBeTruthy();
  const {org}=await seed.json();
  await page.goto("/app/sales/opportunities?"+new URLSearchParams({organization:org}));
  return page.getByRole("region",{name:"Quadro de negociações"});
}

test("Essencial edita, move e confirma valores no Kanban paginado",async({page,request},info)=>{
  await page.setViewportSize({width:1440,height:1000});
  const board=await openKanban(page,request,"essential");
  const quote=board.getByRole("region",{name:"Em Orçamento",exact:true});
  const closed=board.getByRole("region",{name:"Fechado / Agendado",exact:true});
  const fresh=board.getByRole("region",{name:"Novo Contato",exact:true});
  const card=board.getByRole("article").filter({has:page.getByRole("link",{name:title,exact:true})});
  const edit=card.getByRole("button",{name:"Editar valor de "+title});
  await expect(quote.getByText(/Total estimado/u)).toContainText(/R\$\s260,00/u);
  await expect(page.getByRole("navigation",{name:"Paginação comercial"})).toBeVisible();
  await expect(fresh.getByText(title,{exact:true})).toBeVisible();
  await edit.focus();
  expect(await edit.evaluate(element=>element.matches(":focus-visible"))).toBe(true);
  await page.keyboard.press("Enter");
  const input=card.getByRole("textbox",{name:"Valor em reais"});
  await expect(input).toBeFocused();
  await input.fill("1.490,25");
  await card.getByRole("button",{name:"Salvar valor",exact:true}).click();
  await expect(card.getByText(/R\$\s1\.490,25/u)).toBeVisible();
  await expect(edit).toBeFocused();

  const position=card.getByRole("combobox",{name:"Etapa de "+title});
  await position.focus();
  await position.press("ArrowDown");
  await expect(quote.getByText(title,{exact:true})).toBeVisible();
  await expect(quote.getByText(/Total estimado/u)).toContainText(/R\$\s1\.750,25/u);
  await card.dragTo(closed,{targetPosition:{x:30,y:22}});
  await expect(closed.getByText(title,{exact:true})).toBeVisible();
  await expect(card.getByText("Valor pendente de confirmação")).toBeVisible();
  await expect(closed.getByText(/Total confirmado/u)).toContainText(/R\$\s0,00/u);
  await expect(quote.getByText(/Total estimado/u)).toContainText(/R\$\s260,00/u);
  await expect(page.getByText(/0 de 1 cards fechados/u)).toBeVisible();
  await card.getByRole("button",{name:"Confirmar valor de "+title}).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("1490,25");
  await card.getByRole("button",{name:"Confirmar valor",exact:true}).click();
  await expect(closed.getByText(/Total confirmado/u)).toContainText(/R\$\s1\.490,25/u);
  await expect(card.getByText("Valor pendente de confirmação")).toHaveCount(0);
  await expect(page.getByText(/1 de 1 cards fechados.*100%/u)).toBeVisible();

  for (const width of [390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    await card.getByRole("link",{name:title,exact:true}).focus();
    await page.keyboard.press("Tab");
    await expect(edit).toBeFocused();
    expect(await edit.evaluate(element=>element.matches(":focus-visible"))).toBe(true);
    expect(await edit.evaluate(element=>element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({page}).include(".commercial-board").analyze()).violations).toEqual([]);
    await closed.screenshot({path:info.outputPath("kanban-fechado-"+width+".png")});
  }
  await page.reload();
  await expect(closed.getByText(/Total confirmado/u)).toContainText(/R\$\s1\.490,25/u);
  await page.getByRole("combobox",{name:"Etapa",exact:true}).selectOption({label:"Fechado / Agendado"});
  await expect(board.getByRole("article")).toHaveCount(1);
  await expect(closed.getByRole("link",{name:title,exact:true})).toBeVisible();
  await expect(closed.getByText(/Total confirmado/u)).toContainText(/R\$\s1\.490,25/u);
});

test("Pro mostra os valores nas colunas equivalentes com os filtros atuais",async({page,request})=>{
  const board=await openKanban(page,request,"pro");
  await expect(board.getByRole("region",{name:"Orçamento",exact:true}).getByText(/Total estimado/u)).toContainText(/R\$\s260,00/u);
  await expect(board.getByRole("region",{name:"Agendado",exact:true}).getByText(/Total confirmado/u)).toContainText(/R\$\s0,00/u);
  const deal=board.getByRole("article").filter({has:page.getByRole("link",{name:title,exact:true})});
  await deal.getByRole("button",{name:"Editar valor de "+title}).click();
  await deal.getByRole("textbox",{name:"Valor em reais"}).fill("0");
  await deal.getByRole("button",{name:"Salvar valor",exact:true}).click();
  await expect(deal.getByText(/R\$\s0,00/u)).toBeVisible();
  await page.getByRole("textbox",{name:"Pesquisar pelo nome",exact:true}).fill(title);
  await page.getByRole("button",{name:"Aplicar filtros"}).click();
  await expect(board.getByRole("article")).toHaveCount(1);
  await expect(board.getByRole("region",{name:"Orçamento",exact:true}).getByText(/Total estimado/u)).toContainText(/R\$\s0,00/u);
});

for (const plan of ["essential","pro"] as const) {
  test(`filtros do ${plan} acompanham o funil selecionado e limpam o resultado vazio`,async({page,request})=>{
    await page.setViewportSize({width:768,height:900});
    const board=await openKanban(page,request,plan,true);
    const funnel=page.getByRole("combobox",{name:"Funil",exact:true});
    const stage=page.getByRole("combobox",{name:"Etapa",exact:true});
    const inspection=board.getByRole("link",{name:"Vistoria em andamento",exact:true});
    await funnel.selectOption({label:"Vistorias"});
    await expect(inspection).toBeVisible();
    const options=plan==="essential"?["Todas","Novo Contato","Em Orçamento","Fechado / Agendado","Retornar Depois"]
      :["Todas","Vistoria técnica","Proposta, revisão"];
    await expect(stage.getByRole("option")).toHaveText(options);
    await stage.selectOption({label:options[2]});
    await expect(board.getByRole("article")).toHaveCount(1);
    await expect(inspection).toBeVisible();
    await stage.selectOption({label:options[1]});
    await expect(page.getByText("Nenhum orçamento com os filtros atuais.")).toBeVisible();
    await expect(page.getByRole("button",{name:"Novo orçamento",exact:true})).toHaveCount(0);
    await page.getByRole("button",{name:"Limpar filtros",exact:true}).click();
    await expect(page.getByRole("textbox",{name:"Pesquisar pelo nome"})).toBeFocused();
    await expect(board.getByRole("link",{name:title,exact:true})).toBeVisible();
    await funnel.selectOption({label:"Vistorias"});
    await stage.selectOption({label:options[2]});
    await funnel.selectOption({label:"Oficina"});
    await expect(stage).toHaveValue("");
    await expect(inspection).toHaveCount(0);
    await expect(board.getByRole("link",{name:title,exact:true})).toBeVisible();
    if (plan==="pro") {
      await expect(stage.getByRole("option")).toHaveText(["Todas","Novo","Orçamento","Agendado","Retornar"]);
      const tools=page.getByText("Configurar funis",{exact:true});
      const boardBox=await board.boundingBox();
      const toolsBox=await tools.boundingBox();
      expect(boardBox!.y).toBeLessThan(toolsBox!.y);
      for (const width of [390,768]) {
        await page.setViewportSize({width,height:900});
        await page.getByRole("button",{name:"Tabela",exact:true}).click();
        const table=page.getByRole("region",{name:"Tabela de Novo",exact:true});
        await expect(table.getByRole("rowheader",{name:/Revisão principal/u})).toBeVisible();
        await expect(table.getByRole("columnheader",{name:"Próximo retorno"})).toBeAttached();
        expect(await table.evaluate(node=>node.scrollWidth<=node.clientWidth&&document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        expect((await new AxeBuilder({page}).include(".commercial-table").analyze()).violations).toEqual([]);
      }
    }
  });
}
