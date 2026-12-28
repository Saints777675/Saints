import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = `http://127.0.0.1:${process.env.SAINTS_FIXTURE_SUPABASE_PORT??"3182"}`;
const api = "/api/v1/organizations";

async function account(page:Page,request:APIRequestContext,email:string,workspace?:string) {
  expect((await request.post(provider+"/auth/v1/signup",{data:{email,password:"Exemplo-42!",data:{full_name:"Pessoa de teste"}}})).ok()).toBe(true);
  const {hash,type} = await (await request.get(provider+"/test/latest-email",{params:{address:email}})).json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  if (!workspace) return;
  await page.getByLabel("Nome do seu espaço").fill(workspace);
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  const {data} = await (await page.request.get(api)).json();
  return data[0].id as string;
}

test("dono gerencia cadastros e recepção consulta opções ativas no próprio estúdio",async({page,browser,request,baseURL},info)=>{
  test.setTimeout(120_000);
  const prefix = randomUUID();
  const ownerEmail = `essential-${prefix}-dono@saints.example`;
  const deskEmail = `essential-${prefix}-recepcao@saints.example`;
  const other = await browser.newContext();
  const reception = await browser.newContext();
  const ownerB = await other.newPage();
  const desk = await reception.newPage();
  const post = (target:Page,path:string,data:unknown) => target.request.post(path,{headers:{Origin:baseURL!},data});
  const catalog = (id:string) => `${api}/${id}/settings/catalog`;

  try {
    const a = (await account(page,request,ownerEmail,"Estúdio Alfa fictício"))!;
    const b = (await account(ownerB,request,`essential-${prefix}-outro@saints.example`,"Estúdio Beta fictício"))!;
    await account(desk,request,deskEmail);
    expect((await request.post(provider+"/test/saints-operator",{data:{email:ownerEmail}})).ok()).toBe(true);
    for (const org of [a,b]) expect((await post(page,`${api}/${org}/studio-access`,{action:"activate"})).ok()).toBe(true);

    const settings = `/app/settings/workspace?organization=${a}`;
    const newQuote = `/app/sales/proposals?organization=${a}&novo=1`;
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto(settings);
    await expect(page.getByRole("heading",{name:"Configurações",exact:true})).toBeVisible();
    await expect(page.getByText("Segmento ativo",{exact:true})).toBeVisible();
    await expect(page.locator(".studio-segment")).toContainText("Estética Automotiva");
    const services = page.getByRole("region",{name:"Serviços e preços base"});
    const boxes = page.getByRole("region",{name:"Boxes disponíveis"});
    const team = page.getByRole("region",{name:"Equipe e permissões"});
    await team.getByLabel("E-mail da recepção").fill(deskEmail);
    await team.getByRole("button",{name:"Criar convite"}).click();
    await desk.goto(await team.getByLabel("Link do convite").inputValue());
    await desk.getByRole("button",{name:"Aceitar convite"}).click();
    await expect(desk).toHaveURL(new RegExp("/app\\?organization="+a+"$"));

    const newService = services.getByRole("button",{name:"Novo serviço"});
    await newService.press("Enter");
    const serviceForm = services.locator("form");
    await expect(serviceForm.getByLabel("Nome do serviço")).toBeFocused();
    await serviceForm.getByLabel("Nome do serviço").fill("Vitrificação");
    await serviceForm.getByLabel("Duração",{exact:true}).fill("0");
    await serviceForm.getByLabel("Unidade de duração").selectOption("days");
    await serviceForm.getByLabel("Preço base em reais").fill("1299,90");
    const saveService = serviceForm.getByRole("button",{name:"Salvar serviço"});
    await saveService.press("Enter");
    await expect(serviceForm.getByRole("alert")).toHaveText("Informe uma duração maior que zero.");
    await expect(serviceForm.getByLabel("Duração",{exact:true})).toBeFocused();
    await serviceForm.getByLabel("Duração",{exact:true}).fill("2");
    await saveService.press("Enter");
    await expect(services.getByText(/2 dias · R\$\s*1\.299,90/)).toBeVisible();
    await expect(newService).toBeFocused();
    await services.getByRole("button",{name:"Editar Vitrificação"}).click();
    await serviceForm.getByLabel("Preço base em reais").fill("1499,90");
    await saveService.click();
    await expect(services.getByText(/2 dias · R\$\s*1\.499,90/)).toBeVisible();

    const newBox = boxes.getByRole("button",{name:"Novo box"});
    const boxForm = boxes.locator("form");
    for (const [name,order] of [["Box PPF","20"],["Box Lavagem","10"]]) {
      await newBox.click();
      await boxForm.getByLabel("Nome do box").fill(name);
      await boxForm.getByLabel("Descrição ou uso").fill("Área de preparação");
      await boxForm.getByLabel("Ordem de exibição").fill(order);
      await boxForm.getByRole("button",{name:"Salvar box"}).click();
      await expect(boxes.getByText(name,{exact:true})).toBeVisible();
    }
    await expect(boxes.getByRole("listitem").locator("strong")).toHaveText(["Box Lavagem","Box PPF"]);
    await boxes.getByRole("button",{name:"Editar Box PPF"}).click();
    await boxForm.getByLabel("Descrição ou uso").fill("Aplicação de película");
    await boxForm.getByRole("button",{name:"Salvar box"}).click();
    await expect(boxes.getByText(/Aplicação de película/)).toBeVisible();

    await newService.click();
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect((await saveService.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect((await new AxeBuilder({page}).include(".studio-settings").analyze()).violations).toEqual([]);
      await page.locator(".studio-settings").screenshot({path:info.outputPath(`configuracoes-${width}.png`)});
    }
    await serviceForm.getByLabel("Nome do serviço").fill("Lavagem técnica");
    await serviceForm.getByLabel("Duração",{exact:true}).fill("1,5");
    await serviceForm.getByLabel("Preço base em reais").fill("180,25");
    await saveService.click();
    await expect(services.getByText(/1,5 horas · R\$\s*180,25/)).toBeVisible();

    const commercial=`${api}/${a}/commercial`;
    const client=await post(page,commercial,{action:"create_contact",contact:{name:"Cliente catálogo",email:"",phone:"",company:"",customer:true}});
    expect(client.ok()).toBe(true);
    const {data:{id:contact}}=await client.json();
    const vehicle=await post(page,commercial,{action:"link_vehicle",contact,vehicle:{
      brand:"Fiat",model:"Uno",identifier:"CAT1D23",color:"",year:null,notes:""}});
    expect(vehicle.ok()).toBe(true);
    await page.goto(newQuote);
    await page.getByLabel("Buscar cliente").fill("Cliente catálogo");
    await page.getByRole("button",{name:"Buscar",exact:true}).click();
    await page.getByRole("combobox",{name:"Cliente",exact:true}).selectOption(contact,{timeout:5000});
    const select = (target:Page)=>target.getByRole("combobox",{name:"Serviço",exact:true});
    await select(page).selectOption({label:"Vitrificação"},{timeout:5000});
    await expect(page.getByLabel("Valor unitário em reais")).toHaveValue("1499,90");
    await page.getByLabel("Título do orçamento").fill("Orçamento de vitrificação");
    await page.getByLabel("Validade").fill("2032-02-10");
    await page.getByRole("button",{name:"Salvar rascunho"}).click();
    await expect(page).toHaveURL(/[?&]id=[0-9a-f-]{36}/);
    const savedQuote = page.url();

    await page.goto(settings);
    await services.getByRole("button",{name:"Desativar Vitrificação"}).click();
    await expect(services.getByRole("button",{name:"Reativar Vitrificação"})).toBeVisible();
    await boxes.getByRole("button",{name:"Desativar Box PPF"}).click();
    await expect(boxes.getByRole("button",{name:"Reativar Box PPF"})).toBeVisible();
    await page.goto(savedQuote);
    await expect(page.getByText("Vitrificação",{exact:true})).toBeVisible();
    await expect(page.getByText(/R\$\s*1\.499,90/).first()).toBeVisible();

    await desk.goto(newQuote);
    await expect(select(desk).locator("option")).toHaveText(["Selecione um serviço ativo",/Lavagem técnica/]);
    await desk.goto(`/app?organization=${a}`);
    const available = desk.locator("article.today-box-card");
    await expect(available.filter({hasText:"Box Lavagem"})).toBeVisible();
    await expect(available.filter({hasText:"Box PPF"})).toHaveCount(0);
    expect((await desk.goto(settings))?.status()).toBe(403);

    const write = {action:"save_box",value:{name:"Box Lavagem",description:"",display_order:10}};
    expect((await desk.request.get(catalog(a))).status()).toBe(403);
    expect((await post(desk,catalog(a),write)).status()).toBe(403);
    expect((await ownerB.request.get(catalog(a))).status()).toBe(404);
    expect((await post(ownerB,catalog(a),write)).status()).toBe(404);
    expect((await post(ownerB,catalog(b),write)).status()).toBe(200);
    const own = await (await ownerB.request.get(catalog(b))).json();
    expect(own.data.services).toEqual([]);
    expect(own.data.boxes).toMatchObject([{name:"Box Lavagem",description:""}]);
  } finally {
    await Promise.all([other.close(),reception.close()]);
  }
});

test("dono configura preços por porte, pacotes e chave Pix do sinal com isolamento entre estúdios",async({page,browser,request,baseURL})=>{
  test.setTimeout(120_000);
  const prefix = randomUUID();
  const ownerEmail = `essential-${prefix}-dono-pix@saints.example`;
  const deskEmail = `essential-${prefix}-recepcao-pix@saints.example`;
  const other = await browser.newContext();
  const reception = await browser.newContext();
  const ownerB = await other.newPage();
  const desk = await reception.newPage();
  const headers = { Origin: baseURL! };

  try {
    const a = (await account(page,request,ownerEmail,"Estúdio Sprint 4 Alfa"))!;
    const b = (await account(ownerB,request,`essential-${prefix}-outro-pix@saints.example`,"Estúdio Sprint 4 Beta"))!;
    await account(desk,request,deskEmail);
    expect((await request.post(provider+"/test/saints-operator",{data:{email:ownerEmail}})).ok()).toBe(true);
    for (const org of [a,b]) expect((await page.request.post(`${api}/${org}/studio-access`,{headers,data:{action:"activate"}})).ok()).toBe(true);

    const settings = `/app/settings/workspace?organization=${a}`;
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto(settings);

    const team = page.getByRole("region",{name:"Equipe e permissões"});
    await team.getByLabel("E-mail da recepção").fill(deskEmail);
    await team.getByRole("button",{name:"Criar convite"}).click();
    await desk.goto(await team.getByLabel("Link do convite").inputValue());
    await desk.getByRole("button",{name:"Aceitar convite"}).click();
    await expect(desk).toHaveURL(new RegExp("/app\\?organization="+a+"$"));

    const services = page.getByRole("region",{name:"Serviços e preços base"});
    await services.getByRole("button",{name:"Novo serviço"}).click();
    const serviceForm = services.locator("form");
    await serviceForm.getByLabel("Nome do serviço").fill("Polimento + Vitrificação 9H");
    await serviceForm.getByLabel("Duração",{exact:true}).fill("2");
    await serviceForm.getByLabel("Unidade de duração").selectOption("days");
    await serviceForm.getByLabel("Preço base em reais").fill("1850,00");
    await serviceForm.getByLabel("Preço Hatch (opcional)").fill("1650,00");
    await serviceForm.getByLabel("Preço Sedan (opcional)").fill("1850,00");
    await serviceForm.getByLabel("Preço SUV (opcional)").fill("2150,00");
    await serviceForm.getByLabel("Preço Picape (opcional)").fill("2450,00");
    await serviceForm.getByLabel("Este cadastro é um pacote/combo").check();
    await serviceForm.getByLabel("Itens do pacote / combo (opcional)").fill("Lavagem descontaminante + Polimento técnico + Vitrificação 9H");
    await serviceForm.getByRole("button",{name:"Salvar serviço"}).click();

    await expect(services.getByText("Polimento + Vitrificação 9H",{exact:true})).toBeVisible();
    await expect(services.getByText("Pacote / Combo",{exact:true})).toBeVisible();
    await expect(services.getByText("Lavagem descontaminante + Polimento técnico + Vitrificação 9H",{exact:true})).toBeVisible();
    await expect(services.getByText(/Hatch R\$\s*1\.650,00 · Sedan R\$\s*1\.850,00 · SUV R\$\s*2\.150,00 · Picape R\$\s*2\.450,00/)).toBeVisible();

    const pixRegion = page.getByRole("region",{name:"Chave Pix do sinal"});
    const pixInput = pixRegion.getByLabel("Chave Pix do sinal (opcional)");
    const savePix = pixRegion.getByRole("button",{name:"Salvar chave Pix"});
    await pixInput.fill("chave invalida");
    await savePix.click();
    await expect(pixRegion.getByRole("alert")).toContainText("Informe uma chave Pix no formato");

    await pixInput.fill("PIX-ALFA@SAINTS.EXAMPLE");
    await savePix.click();
    await expect(pixRegion.getByRole("status")).toHaveText("Chave Pix do sinal salva.");
    await expect(pixInput).toHaveValue("pix-alfa@saints.example");

    await page.reload();
    await expect(services.getByText("Pacote / Combo",{exact:true})).toBeVisible();
    await expect(services.getByText(/Hatch R\$\s*1\.650,00/)).toBeVisible();
    await expect(pixInput).toHaveValue("pix-alfa@saints.example");

    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect((await savePix.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect((await new AxeBuilder({page}).include(".studio-settings").analyze()).violations).toEqual([]);
    }

    // Isolamento de recepção (403) e de outro estúdio (404)
    expect((await desk.request.get(`${api}/${a}/settings/catalog`)).status()).toBe(403);
    expect((await desk.request.patch(`${api}/${a}/studio-profile`,{headers,data:{pixKey:"hack@saints.example"}})).status()).toBe(403);
    expect((await ownerB.request.get(`${api}/${a}/settings/catalog`)).status()).toBe(404);
    expect((await ownerB.request.get(`${api}/${a}/studio-profile`)).status()).toBe(404);
    expect((await ownerB.request.patch(`${api}/${a}/studio-profile`,{headers,data:{pixKey:"hack@saints.example"}})).status()).toBe(404);

    // Estúdio B salva sua própria chave sem afetar o Estúdio A
    expect((await ownerB.request.patch(`${api}/${b}/studio-profile`,{headers,data:{pixKey:"pix-beta@saints.example"}})).status()).toBe(200);
    const profileA = await (await page.request.get(`${api}/${a}/studio-profile`)).json();
    expect(profileA.data.pixKey).toBe("pix-alfa@saints.example");
  } finally {
    await Promise.all([other.close(),reception.close()]);
  }
});
