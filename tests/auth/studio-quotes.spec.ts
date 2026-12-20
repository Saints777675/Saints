import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider=`http://127.0.0.1:${process.env.SAINTS_FIXTURE_SUPABASE_PORT??"3182"}`;
const api="/api/v1/organizations";

async function studio(page:Page,request:APIRequestContext,baseURL:string,email:string,name:string) {
  expect((await request.post(provider+"/auth/v1/signup",{data:{email,password:"Exemplo-42!",data:{full_name:"Pessoa fictícia"}}})).ok()).toBe(true);
  const {hash,type}=await (await request.get(provider+"/test/latest-email",{params:{address:email}})).json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  if(process.env.SAINTS_FIXTURE_AUTOMOTIVE_DEFAULT==="1") {
    await expect(page.getByRole("heading",{name:"Hoje",exact:true})).toBeVisible();
  }
  const {data}=await (await page.request.get(api)).json();
  const org=data[0].id as string;
  expect((await request.post(provider+"/test/saints-operator",{data:{email}})).ok()).toBe(true);
  expect((await page.request.post(`${api}/${org}/studio-access`,{headers:{Origin:baseURL},data:{action:"activate"}})).ok()).toBe(true);
  return org;
}

for (const width of [390,1440]) test(`jornada do piloto com decisão pública e operação do box em ${width} px`,async({page,browser,request,baseURL},info)=>{
  test.setTimeout(120_000);
  const anonymous=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  const other=await browser.newContext();
  const client=await anonymous.newPage();
  const secondOwner=await other.newPage();
  const headers={Origin:baseURL!};
  const validity=new Date(Date.now()+30*86_400_000).toISOString().slice(0,10);
  try {
    const org=await studio(page,request,baseURL!,`essential-${randomUUID()}@saints.example`,"Estúdio Aurora fictício");
    const otherOrg=await studio(secondOwner,request,baseURL!,`essential-${randomUUID()}@saints.example`,"Estúdio Linha fictício");
    const commercial=`${api}/${org}/commercial`;
    const post=async(data:unknown)=>{
      const response=await page.request.post(commercial,{headers,data});
      expect(response.ok()).toBe(true);
      return (await response.json()).data;
    };
    const contact=(await post({action:"create_contact",contact:{name:"Ana Teste",email:"ana@saints.example",phone:"(27) 99999-1234",company:"",customer:true}})).id;
    const asset=(await post({action:"link_vehicle",contact,vehicle:{brand:"Fiat",model:"Uno",identifier:"ABC1D23",color:"Prata",year:2020,notes:"Nota privada"}})).id;
    const serviceResponse=await page.request.post(`${api}/${org}/settings/catalog`,{headers,
      data:{action:"save_service",value:{name:"Vitrificação",duration_value:2,duration_unit:"hours",base_price_cents:80000}},
    });
    expect(serviceResponse.ok()).toBe(true);
    const {data:{id:service}}=await serviceResponse.json();
    const boxResponse=await page.request.post(`${api}/${org}/settings/catalog`,{headers,
      data:{action:"save_box",value:{name:"Box Jornada",description:"Demonstração",display_order:1}}});
    expect(boxResponse.ok()).toBe(true);
    const {data:{id:box}}=await boxResponse.json();

    await page.goto(`/app?organization=${org}`);
    const menu=page.getByRole("navigation",{name:"Workspace",exact:true});
    await expect(menu.getByRole("link")).toHaveText(["Hoje","Agenda","Orçamentos","Clientes e veículos","Saints IA","Configurações"]);
    await menu.getByRole("link",{name:"Orçamentos"}).click();
    await expect(page.getByRole("heading",{name:"Orçamentos",exact:true})).toBeVisible();
    await page.setViewportSize({width,height:900});
    await page.getByRole("link",{name:"Novo orçamento"}).click();
    await page.getByLabel("Buscar cliente").fill("ABC-1D23");
    await page.getByRole("button",{name:"Buscar",exact:true}).click();
    const customers=page.getByRole("combobox",{name:"Cliente",exact:true});
    await expect(customers.getByRole("option",{name:/Ana Teste/})).toBeAttached();
    await customers.selectOption(contact,{timeout:5000});
    await expect(page.getByRole("combobox",{name:"Veículo",exact:true})).toHaveValue(asset);
    await page.getByLabel("Título do orçamento").fill("Proteção da pintura");
    await page.getByLabel("Validade",{exact:true}).fill(validity);
    await page.getByRole("combobox",{name:"Serviço",exact:true}).selectOption(service,{timeout:5000});
    await expect(page.getByLabel("Valor unitário em reais")).toHaveValue("800,00");
    await page.getByLabel("Quantidade").fill("2");
    await page.getByLabel("Descrição",{exact:true}).fill("Aplicação em duas áreas");
    await page.getByRole("button",{name:"Salvar rascunho"}).click();
    await expect(page.getByRole("heading",{name:"Proteção da pintura"})).toBeVisible();
    expect(page.url()).toContain("id=");
    const detail=page.url();
    const quote=new URL(detail).searchParams.get("id")!;
    await page.getByRole("link",{name:"Editar rascunho"}).click();
    await page.getByLabel("Valor unitário em reais").fill("749,50");
    await page.getByRole("button",{name:"Salvar rascunho"}).click();
    await expect(page.locator(".quote-total")).toContainText("1.499,00");
    await page.getByRole("button",{name:"Copiar link"}).click();
    const link=await page.getByLabel("Link individual").inputValue();
    const token=new URL(link).pathname.split("/").at(-1);
    expect(token).toMatch(/^[a-f0-9]{64}$/u);
    await expect(page.getByText("Enviado",{exact:true})).toBeVisible();
    await expect(page.getByRole("link",{name:"Editar rascunho"})).toHaveCount(0);

    await page.route("https://wa.me/**",route=>route.fulfill({contentType:"text/plain",body:"WhatsApp simulado"}));
    const whatsapp=page.waitForRequest(req=>new URL(req.url()).hostname==="wa.me",{timeout:8000});
    await page.getByRole("button",{name:"Compartilhar pelo WhatsApp do estúdio"}).click();
    const target=new URL((await whatsapp).url());
    expect(target.pathname).toBe("/5527999991234");
    expect(target.searchParams.get("text")).toContain(link);
    await page.goto(detail);

    const forged={action:"save_studio_quote",request:randomUUID(),contact,asset,title:"Documento concorrente",expires_on:validity,
      lines:[{service,description:"Outro orçamento",quantity:3,unit_cents:24689}],total_cents:1};
    const secondQuote=(await post(forged)).id;
    const expiredQuote=(await post({...forged,title:"Documento expirado",request:randomUUID()})).id;
    const secondLink=(await post({action:"share_studio_quote",document:secondQuote,expected:1,channel:"copy"})).url;
    const secondCopy=(await post({action:"share_studio_quote",document:secondQuote,expected:1,channel:"copy"})).url;
    const expiredLink=(await post({action:"share_studio_quote",document:expiredQuote,expected:1,channel:"copy"})).url;
    expect((await request.post(provider+"/test/expire-studio-quote",{data:{id:expiredQuote}})).ok()).toBe(true);
    expect((await secondOwner.request.post(commercial,{headers,data:{action:"share_studio_quote",document:quote,expected:2,channel:"copy"}})).status()).toBe(404);
    expect((await secondOwner.request.post(`${api}/${otherOrg}/commercial`,{headers,data:{action:"share_studio_quote",document:quote,expected:2,channel:"copy"}})).status()).toBe(404);

    const response=await client.goto(`${link}?id=${secondQuote}`);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(client.getByRole("heading",{name:"Orçamento",exact:true})).toBeVisible();
    await expect(client.getByText("Aplicação em duas áreas",{exact:true})).toBeVisible();
    await expect(client.locator(".quote-total")).toContainText("1.499,00");
    await expect(client.getByText("Ana Teste",{exact:true})).toHaveCount(0);
    await expect(client.getByText("Outro orçamento",{exact:true})).toHaveCount(0);
    expect(await client.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect((await new AxeBuilder({page:client}).include("main").analyze()).violations).toEqual([]);
    const approval=client.getByRole("button",{name:"Aprovar orçamento"});
    expect((await approval.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await client.screenshot({path:info.outputPath("decisao-mobile.png"),fullPage:true});
    const decision=(url:string,data:unknown)=>anonymous.request.post(`${url}/decision`.replace("/o/","/api/v1/public/quotes/"),{headers,data});
    expect((await decision(link,{decision:"approved",document:secondQuote})).status()).toBe(400);
    await approval.press("Enter");
    await expect(client.getByRole("status")).toContainText("Sua aprovação foi registrada.");
    await expect(client.getByRole("status")).toBeFocused();
    expect((await decision(link,{decision:"declined"})).status()).toBe(409);
    await page.reload();
    const history=page.getByRole("region",{name:"Histórico do orçamento"});
    await expect(history.getByText("Aprovado pelo cliente")).toBeVisible();
    await expect(history.locator("time")).toHaveCount(3);

    await page.getByRole("link",{name:"Reservar box"}).click();
    const dialog=page.getByRole("dialog",{name:"Nova reserva no box"});
    await expect(dialog.locator("#res-asset")).toHaveValue(asset);
    const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date());
    await dialog.locator("#res-box").selectOption(box);
    await dialog.locator("#res-start-date").fill(today);
    await dialog.locator("#res-start-time").fill("09:00");
    await dialog.getByRole("button",{name:"Criar reserva"}).click();
    await expect(dialog).toBeHidden();
    const detailPanel=page.locator(".agenda-detail-panel");
    await expect(detailPanel).toContainText("Fiat Uno");
    await detailPanel.getByRole("button",{name:"Confirmar reserva no box"}).click();
    await expect(page.getByRole("status")).toContainText("Reserva confirmada no box.");
    const range=page.getByRole("group",{name:"Alternar visualização da agenda"});
    const slot=page.getByRole("button",{name:/Fiat Uno · ABC1D23/}).filter({visible:true}).first();
    await expect(slot).toBeVisible();
    await range.getByRole("button",{name:"Semana",exact:true}).click();
    if(new Date(today+"T12:00:00Z").getUTCDay()===0) {
      await page.locator(".agenda-toolbar").getByRole("checkbox").check();
    }
    await expect(slot).toBeVisible();
    const conflict={kind:"reservation",resource_id:box,starts_at:`${today}T09:00:00-03:00`,
      ends_at:`${today}T11:00:00-03:00`,contact_id:contact,asset_id:asset,service_id:service,
      service_description:"Conflito de demonstração",initial_status:"pending_confirmation"};
    expect((await page.request.post(`${api}/${org}/agenda`,{headers,data:conflict})).status()).toBe(409);
    expect((await secondOwner.request.post(`${api}/${org}/agenda`,{headers,data:conflict})).status()).toBe(404);
    await page.goto(`/app?organization=${org}`);
    const card=page.locator("article.today-box-card",{hasText:"Box Jornada"});
    for(const name of ["Registrar chegada","Iniciar execução","Marcar pronto para entrega","Registrar entrega"]){
      await card.getByRole("button",{name,exact:true}).click();
    }
    const delivery=page.locator("section.today-delivery-bar");
    await delivery.locator('input[name="next_maintenance_on"]').fill(validity);
    await delivery.getByRole("button",{name:"Concluir entrega e salvar retorno manual"}).click();
    await expect(page.locator("#lista-retorno-manual")).toContainText("Ana Teste");
    await page.goto(detail);

    await client.goto(secondLink);
    await expect(client.locator(".quote-total")).toContainText("740,67");
    const results=await Promise.all([decision(secondLink,{decision:"declined"}),decision(secondCopy,{decision:"approved"})]);
    expect(results.map(result=>result.status()).sort()).toEqual([200,409]);
    const outcome=(await results.find(result=>result.ok())!.json()).data.status;
    await client.getByRole("button",{name:"Aprovar orçamento"}).click();
    const decisionError=client.getByRole("region",{name:"Decisão sobre o orçamento"}).getByRole("alert");
    await expect(decisionError).toHaveText("Este orçamento já recebeu uma decisão.");
    await expect(decisionError).toBeFocused();
    await expect(client.getByText(outcome==="approved"?"Aprovado":"Recusado",{exact:true})).toBeVisible();
    await client.goto(expiredLink);
    await expect(client.getByText("Expirado",{exact:true})).toBeVisible();
    await expect(client.getByRole("button",{name:"Aprovar orçamento"})).toHaveCount(0);
    expect((await decision(expiredLink,{decision:"approved"})).status()).toBe(410);

    await page.getByRole("link",{name:"Voltar aos orçamentos"}).click();
    await page.getByRole("combobox",{name:"Status",exact:true}).selectOption("expired",{timeout:5000});
    await page.getByRole("button",{name:"Filtrar"}).click();
    const list=page.getByRole("region",{name:"Lista de orçamentos"});
    await expect(list.getByRole("link",{name:"Documento expirado"})).toBeVisible();
    await expect(list.getByRole("link")).toHaveCount(1);

    expect((await anonymous.request.get("/api/v1/pilot-metrics")).status()).toBe(401);
    await page.goto(`/app/pilot?days=7&org=${org}`);
    const pilot=page.getByRole("region",{name:"Estúdio Aurora fictício"});
    await expect(pilot.getByText("Reservas criadas",{exact:true})).toBeVisible();
    await pilot.getByText("Rotina anterior ao piloto",{exact:true}).click();
    await pilot.getByLabel("Rotina informada").fill("Agenda manual de demonstração");
    await pilot.getByLabel("Números informados e período de referência").fill("10 por semana");
    const saved=page.waitForResponse(response=>response.request().method()==="POST"&&response.url().includes("/app/pilot"));
    await pilot.getByRole("button",{name:"Salvar rotina anterior"}).click();
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await pilot.getByText("Rotina anterior ao piloto",{exact:true}).click();
    await expect(pilot.getByLabel("Rotina informada")).toHaveValue("Agenda manual de demonstração");
    const csv=await page.request.get(`/api/v1/pilot-metrics?days=7&org=${org}`);
    expect(csv.ok()).toBe(true);
    expect((await csv.text()).split(/\r?\n/)).toHaveLength(2);
    expect(await csv.text()).toContain('"Estúdio Aurora fictício","3","2"');
  } finally {
    await Promise.all([anonymous.close(),other.close()]);
  }
});
