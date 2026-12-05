import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { test } from "../fixtures/csp";
import { initial } from "../../src/features/crm/templates";
import type { CommercialCommand, CommercialView, DocumentSnapshot } from "../../src/features/commercial/contracts";

const leadId = "88986310-57dc-419d-b5e9-81323fc3aa31";
const pipelineId = "88986310-57dc-419d-b5e9-81323fc3aa32";
const dealId = "88986310-57dc-419d-b5e9-81323fc3aa33";
const contactId = "88986310-57dc-419d-b5e9-81323fc3aa34";
const documentId = "88986310-57dc-419d-b5e9-81323fc3aa35";
const leadName = "Beatriz da Floricultura Aurora";
const documentTitle = "Proposta de site para Floricultura Aurora";
const date = "2026-12-04T15:00:00Z";

test("agência cadastra lead, move negociação por teclado e aprova proposta no workspace", async ({page,request}, info) => {
  const email = "agencia-comercial@saints.example";
  const password = `${randomUUID()}-Aa1!`;
  await page.setViewportSize({width:390,height:844});
  await page.goto("/register");
  await page.getByLabel("Tipo de conta").selectOption("PF");
  await page.getByLabel("Nome completo").fill("Pessoa da Agência Exemplo");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha",{exact:true}).fill(password);
  await page.getByLabel("Confirme sua senha").fill(password);
  await page.getByRole("checkbox",{name:/Aceito os Termos de Uso/}).check();
  await page.getByRole("button",{name:"Criar conta"}).click();
  await expect(page).toHaveURL(/\/verify-email$/);
  const confirmation = await request.get("http://127.0.0.1:3182/test/latest-email",{params:{address:email}});
  expect(confirmation.ok()).toBeTruthy();
  const {hash,type} = await confirmation.json();
  expect(type).toBe("signup");
  await page.goto(`/auth/confirm?${new URLSearchParams({token_hash:hash,type})}`);
  await page.getByLabel("Nome do seu espaço").fill("Agência Exemplo");
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);

  const spaces = await page.request.get("/api/v1/organizations");
  expect(spaces.ok()).toBeTruthy();
  const memberships = await spaces.json() as {data:{id:string;role:string}[]};
  const organization = memberships.data.find(item=>item.role==="owner")!.id;
  const commands:CommercialCommand[] = [];
  const pipelines = [{id:pipelineId,name:"Vendas de sites",configuration:{...initial,stages:["Novo lead","Qualificação","Fechado"]},revision:1}];
  let lead:Extract<CommercialCommand,{action:"save_lead"}>["lead"]|undefined;
  let deal = false;
  let stage = "Novo lead";
  let revision = 1;
  let snapshot:DocumentSnapshot|undefined;
  let approved = false;

  // Auth and rendering use Saints. The browser intercepts only the commercial API;
  // the database suites cover the corresponding authorization and writes.
  await page.route(`**/api/v1/organizations/${organization}/commercial**`, async route => {
    const routed = route.request();
    if (routed.method() === "POST") {
      const command = routed.postDataJSON() as CommercialCommand;
      commands.push(command);
      switch(command.action) {
        case "save_lead":
          lead = command.lead;
          return route.fulfill({json:{data:{id:leadId}}});
        case "convert_lead":
          deal = true;
          stage = command.stage;
          return route.fulfill({json:{data:{id:dealId}}});
        case "move_deal":
          stage = command.stage;
          revision++;
          return route.fulfill({json:{data:{id:dealId}}});
        case "save_document":
          snapshot = {...command.content,client_name:leadName,logo:""};
          return route.fulfill({json:{data:{id:documentId}}});
        case "approve_document":
          approved = true;
          stage = "Fechado";
          revision++;
          return route.fulfill({json:{data:{id:contactId}}});
        default:
          return route.fulfill({status:400,json:{error:{code:"invalid"}}});
      }
    }
    expect(routed.method()).toBe("PUT");
    const {view,id} = routed.postDataJSON() as {view:CommercialView;id?:string};
    const negotiation = {id:dealId,title:leadName,crm_id:pipelineId,revision,stage,outcome:approved?"won":"open",contact:leadName,
      contact_id:contactId,owner_id:null,amount_cents:null,expected_close:null,next_contact:null,next_action:"",loss_reason:"",
      notes:"",tags:[],custom_fields:{},favorite:false,archived_at:null};
    const contact = {id:contactId,name:leadName,email:lead?.email??"",phone:"",company_id:null,customer_at:approved?date:null,
      favorite:false,archived_at:null,notes:""};
    const document = {id:documentId,title:snapshot?.title,kind:"proposal",current_version:1,approved_version:approved?1:null,
      contact_id:contactId,opportunity_id:dealId,commercial_document_versions:[{version:1,snapshot,created_at:date}]};
    const rows = {
      leads:lead?[{...lead,id:leadId,revision:1,favorite:false,archived_at:null}]:[],
      opportunities:deal?[negotiation]:[],contacts:deal?[contact]:[],proposals:snapshot?[document]:[],documents:snapshot?[document]:[],
      activities:[],"follow-ups":[],
    }[view].filter(row=>!id||row.id===id);
    return route.fulfill({json:{data:{rows,more:false,pipelines,contacts:deal?[contact]:[],companies:[],members:[],templates:[],views:[],
      weights:{fit:25,need:25,information:10,relationship:15,interest:25},deals:deal?[negotiation]:[],entries:[],
      relatedDeals:deal&&view!=="opportunities"?[negotiation]:[],relatedDocuments:snapshot&&view!=="proposals"?[document]:[],relatedContacts:[],
    }}});
  });

  await page.goto(`/app/sales/leads?organization=${organization}&novo=1`);
  await expect(page.getByRole("heading",{name:"Leads",exact:true})).toBeVisible();
  await page.getByLabel("Nome do lead").fill(leadName);
  await page.getByLabel("E-mail").fill("beatriz@floricultura.example");
  await page.getByLabel("Empresa",{exact:true}).fill("Floricultura Aurora");
  await page.getByRole("button",{name:"Salvar lead"}).click();
  await expect(page.getByRole("region",{name:"Perfil do lead"}).getByRole("heading",{name:leadName})).toBeVisible();

  await page.getByText("Criar negociação a partir do lead",{exact:true}).click();
  await page.getByRole("button",{name:"Confirmar conversão"}).click();
  await expect(page.getByRole("heading",{name:leadName})).toBeVisible();
  const sales = page.getByRole("navigation",{name:"Áreas comerciais"});
  await sales.getByRole("link",{name:"Negociações",exact:true}).click();
  await page.getByRole("checkbox", { name: `Selecionar ${leadName}` }).check();
  await page.getByText("Ações em lote · 1 selecionadas", { exact: true }).click();
  const bulkConfirmation = page.getByRole("checkbox", { name: "Aplicar a ação às 1 negociações selecionadas." });
  await bulkConfirmation.check();
  await page.getByRole("combobox", { name: "Ação", exact: true }).selectOption("restore");
  await expect(bulkConfirmation).not.toBeChecked();

  const selector = page.getByLabel(`Etapa de ${leadName}`);
  await expect(selector).toHaveValue("Novo lead");
  await selector.focus();
  await selector.press("ArrowDown");
  await expect(selector).toHaveValue("Qualificação");
  await expect(page.getByText("Etapa atualizada.")).toBeVisible();
  await page.getByRole("link",{name:leadName,exact:true}).click();

  await page.getByRole("link",{name:"Preparar proposta",exact:true}).click();
  await expect(page.getByRole("combobox",{name:"Negociação",exact:true})).toHaveValue(dealId);
  await page.getByLabel("Título",{exact:true}).fill(documentTitle);
  await page.getByLabel("Nome da empresa emissora").fill("Agência Exemplo");
  await page.getByLabel("Valor em reais", { exact: true }).fill("1490,00");
  await page.getByRole("combobox", { name: "Usar um template", exact: true }).selectOption("sites");
  await expect(page.getByLabel("Título", { exact: true })).toHaveValue(documentTitle);
  await expect(page.getByLabel("Nome da empresa emissora")).toHaveValue("Agência Exemplo");
  await expect(page.getByLabel("Valor em reais", { exact: true })).toHaveValue("1490,00");
  await expect(page.getByRole("textbox", { name: "Escopo", exact: true })).toHaveValue(/publicação do site/);
  await page.getByRole("textbox",{name:"Escopo",exact:true}).fill("Criação do site da loja.");
  await page.getByRole("textbox",{name:"Itens",exact:true}).fill("Páginas e catálogo básico.");
  await page.getByLabel("Validade").fill("2027-01-15");
  await page.getByRole("textbox",{name:"Condições",exact:true}).fill("Duas revisões de conteúdo.");
  await page.getByRole("button",{name:"Revisar documento"}).click();
  const preview = page.getByRole("region",{name:"Prévia do documento"});
  await expect(preview).toBeFocused();
  await expect(preview).toContainText("1.490,00");
  expect(commands.map(command=>command.action)).toEqual(["save_lead","convert_lead","move_deal"]);
  await preview.getByRole("button",{name:"Salvar documento"}).click();
  await expect(page.getByText("Em revisão",{exact:true})).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Baixar PDF"}).click()]);
  expect(download.suggestedFilename()).toMatch(/-v1\.pdf$/i);
  const generatedPdf = await readFile((await download.path())!);
  expect(generatedPdf.subarray(0,5).toString("ascii")).toBe("%PDF-");

  await page.getByRole("button",{name:"Registrar aprovação"}).click();
  expect(commands.map(command=>command.action)).toEqual(["save_lead","convert_lead","move_deal","save_document"]);
  await page.getByRole("region",{name:"Confirmar aprovação"}).getByRole("button",{name:"Confirmar aprovação"}).click();
  await expect(page.getByText("Versão atual aprovada",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Abrir perfil do cliente"}).click();
  await expect(page.getByRole("heading",{name:leadName})).toBeVisible();
  await expect(page.getByText("Cliente",{exact:true})).toBeVisible();
  await expect(page.getByRole("region",{name:"Registros relacionados"}).getByRole("link",{name:documentTitle})).toBeVisible();
  expect(commands).toMatchObject([
    {action:"save_lead",lead:{name:leadName,email:"beatriz@floricultura.example"}},
    {action:"convert_lead",id:leadId,funnel:pipelineId,stage:"Novo lead"},
    {action:"move_deal",id:dealId,revision:1,stage:"Qualificação"},
    {action:"save_document",deal:dealId,kind:"proposal",content:{title:documentTitle,amount_cents:149000}},
    {action:"approve_document",document:documentId,expected:1},
  ]);
  for (const width of [390,768,1440]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    if (width!==768) await page.screenshot({path:info.outputPath(`commercial-customer-${width}.png`)});
  }
});
