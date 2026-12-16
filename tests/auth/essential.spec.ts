import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { defaultWeights } from "../../src/features/commercial/contracts";

const provider="http://127.0.0.1:3182";
const essentialEntries=["Hoje","Funil","Propostas","Saints IA","Minha Empresa"];
const columns=["Novo Contato","Em Orçamento","Fechado / Agendado","Retornar Depois"];

async function openWorkspace(page:Page,request:APIRequestContext,prefix:string) {
  const email=[prefix,randomUUID()].join("")+"@saints.example";
  const signup=await request.post(provider+"/auth/v1/signup",{data:{email,password:randomUUID()+"-Aa1!",data:{full_name:"Pessoa de teste"}}});
  expect(signup.ok()).toBeTruthy();
  const emailResponse=await request.get(provider+"/test/latest-email",{params:{address:email}});
  const {hash,type}=await emailResponse.json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  await page.getByLabel("Nome do seu espaço").fill("Empresa Exemplo");
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  if (prefix==="pro-") await page.route("**/api/v1/organizations/*/commercial",route=>route.fulfill({json:{data:{
    rows:[],pipelines:[],weights:defaultWeights,members:[],views:[],contacts:[],companies:[],templates:[],deals:[],relatedDeals:[],relatedDocuments:[],relatedContacts:[],more:false,
  }}}));
}

for (const width of [390,1440]) {
  test("Essencial em "+width+" px mostra cinco links, quadro fixo e atalhos de Hoje",async ({page,request})=>{
    await page.setViewportSize({width,height:900});
    await openWorkspace(page,request,width===390?"essential-legacy-":"essential-");
    if (width===390) await page.getByText("Menu do seu espaço",{exact:true}).filter({visible:true}).click();
    const nav=page.getByRole("navigation",{name:width===390?"Workspace móvel":"Workspace",exact:true});
    await expect(nav.getByRole("link")).toHaveText(essentialEntries);
    await expect(nav.getByRole("link",{name:"Hoje",exact:true})).toHaveAttribute("aria-current","page");
    if (width===390) {
      await nav.getByRole("link",{name:"Hoje",exact:true}).focus();
      await page.keyboard.press("Escape");
      await expect(nav).toBeHidden();
    }
    const main=page.getByRole("main");
<<<<<<< HEAD
    await expect(main.getByRole("link",{name:"Atendimento",exact:true})).toHaveAttribute("href", /^\/app\/support\?organization=/);
    for (const name of ["Retornos de hoje e atrasados","Orçamentos em aberto"]) {
      await expect(main.getByRole("link",{name:new RegExp(name)})).toContainText("0");
    }
    await main.getByRole("link",{name:/Retornos de hoje e atrasados/}).click();
    await expect(page).toHaveURL(/#agenda$/);
    await expect(main.getByRole("heading",{name:"Retornos de hoje"})).toBeVisible();
    await main.getByRole("link",{name:/Orçamentos em aberto/}).click();
    await expect(main.getByRole("heading",{name:"Orçamentos em aberto",exact:true})).toBeVisible();
=======
    for (const name of ["Leads/Pedidos hoje","Retornos pendentes","Propostas na semana"]) {
      await expect(main.getByRole("link",{name:new RegExp(name)})).toContainText("0");
    }
    await main.getByRole("link",{name:/Retornos pendentes/}).click();
    await expect(page).toHaveURL(/#agenda$/);
    await expect(main.getByRole("heading",{name:"Retornos de hoje"})).toBeVisible();
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    await main.getByRole("link",{name:"Novo lead",exact:true}).click();
    await expect(main.getByRole("heading",{name:"Leads",exact:true})).toBeVisible();
    await expect(page.getByRole("navigation",{name:"Caminho"})).toContainText("Leads");
    await expect(main.getByLabel("Nome do lead")).toBeVisible();
    await expect(main.getByText("Importar leads por CSV")).toHaveCount(0);
    await page.goBack();
<<<<<<< HEAD
    await page.goBack();
    await main.getByRole("link",{name:/Salvar a primeira proposta revisada/}).click();
=======
    await main.getByRole("link",{name:/Propostas na semana/}).click();
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    await expect(main.getByRole("heading",{name:"Propostas",exact:true})).toBeVisible();
    if (width===390) await page.getByText("Menu do seu espaço",{exact:true}).filter({visible:true}).click();
    await nav.getByRole("link",{name:"Funil",exact:true}).click();
    const board=main.getByRole("region",{name:"Quadro de negociações"});
    await expect(board.getByRole("heading",{level:3})).toHaveText(columns);
    await expect(main.getByRole("navigation",{name:"Áreas comerciais"})).toHaveCount(0);
    await expect(main.getByText("Configurar funis",{exact:true})).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    if (width===390) await page.getByText("Menu do seu espaço",{exact:true}).filter({visible:true}).click();
    await nav.getByRole("link",{name:"Minha Empresa",exact:true}).click();
    await expect(main.getByRole("heading",{name:"Minha Empresa",exact:true})).toBeVisible();
    await main.getByLabel("Horário de atendimento").fill("Segunda a sexta, das 9h às 18h");
    await main.getByLabel("Serviços e preços").fill("Revisão de projeto — R$ 200");
    await main.getByLabel("Formas de pagamento aceitas").fill("Pix ou cartão");
    await main.getByRole("button",{name:"Salvar dados da empresa"}).click();
    await expect(main.getByRole("status")).toHaveText("Dados da empresa salvos.");
    await page.reload();
    await expect(main.getByLabel("Formas de pagamento aceitas")).toHaveValue("Pix ou cartão");
  });
}

for (const width of [390,1440]) {
  test("Pro em "+width+" px mantém recursos avançados e oculta as simulações",async ({page,request})=>{
    await page.setViewportSize({width,height:900});
    await openWorkspace(page,request,"pro-");
    if (width===390) await page.getByText("Menu do seu espaço",{exact:true}).filter({visible:true}).click();
    const nav=page.getByRole("navigation",{name:width===390?"Workspace móvel":"Workspace",exact:true});
    await nav.getByText("Mais ferramentas",{exact:true}).click();
    await expect(nav.getByRole("link",{name:"Planos",exact:true})).toBeVisible();
<<<<<<< HEAD
    await expect(nav.getByRole("link",{name:"Atendimento",exact:true})).toHaveAttribute("href", /^\/app\/support\?organization=/);
    for (const label of ["Automações","Administração"]) await expect(nav.getByRole("link",{name:label,exact:true})).toHaveCount(0);
=======
    for (const label of ["Automações","Atendimento","Administração"]) await expect(nav.getByRole("link",{name:label,exact:true})).toHaveCount(0);
>>>>>>> 71727aca6a0933c66e0afa33964c0a2e57b3e398
    await nav.getByRole("link",{name:"Vendas",exact:true}).click();
    await expect(page.getByRole("navigation",{name:"Áreas comerciais"}).getByRole("link")).toHaveCount(7);
    await expect(page.getByText("Importar leads por CSV",{exact:true})).toBeVisible();
    await page.getByRole("navigation",{name:"Áreas comerciais"}).getByRole("link",{name:"Negociações",exact:true}).click();
    await expect(page.getByText("Configurar funis",{exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Exportar CSV"})).toBeVisible();
  });
}
