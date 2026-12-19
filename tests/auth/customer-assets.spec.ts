import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const provider = `http://127.0.0.1:${process.env.SAINTS_FIXTURE_SUPABASE_PORT??"3182"}`;
const api = "/api/v1/organizations";

async function createSpace(page:Page,request:APIRequestContext,email:string,name:string) {
  const signup = await request.post(provider+"/auth/v1/signup",{data:{email,password:"Exemplo-42!",data:{full_name:"Pessoa fictícia"}}});
  expect(signup.ok()).toBe(true);
  const {hash,type}=await (await request.get(provider+"/test/latest-email",{params:{address:email}})).json();
  await page.goto("/auth/confirm?"+new URLSearchParams({token_hash:hash,type}));
  await page.getByLabel("Nome do seu espaço").fill(name);
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  const {data} = await (await page.request.get(api)).json();
  return data[0].id as string;
}

test("clientes e veículos em 390 px com busca, validação, teclado e isolamento",async({page,browser,request,baseURL},info)=>{
  test.setTimeout(120_000);
  const email = "essential-"+randomUUID()+"@saints.example";
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const invoke = (session:Page,org:string,data:unknown,method:"post"|"put"="post") =>
    session.request[method](`${api}/${org}/commercial`,{headers:{Origin:baseURL!},data});
  const model = {identifier:"ABC1D23",brand:"Fiat",model:"Uno",color:"Prata",year:2020,notes:"Revisar no retorno"};
  try {
    const a = await createSpace(page,request,email,"Estúdio Alfa fictício");
    const b = await createSpace(otherPage,request,"essential-"+randomUUID()+"@saints.example","Estúdio Beta fictício");
    expect((await request.post(provider+"/test/saints-operator",{data:{email}})).ok()).toBe(true);
    for (const organization of [a,b]) {
      const activated = await page.request.post(`${api}/${organization}/studio-access`,{headers:{Origin:baseURL!},data:{action:"activate"}});
      expect(activated.ok()).toBe(true);
    }
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/app/sales/contacts?organization="+a);
    await expect(page.getByRole("heading",{name:"Clientes e veículos",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Clientes e contatos do estúdio"})).toBeVisible();
    await page.getByLabel("Nome do cliente").fill("Ana Ferreira");
    await page.getByLabel("WhatsApp",{exact:true}).fill("(27) 99999-1234");
    await page.getByRole("button",{name:"Salvar cliente"}).click();
    await expect(page.getByRole("heading",{name:"Ana Ferreira"})).toBeVisible();
    const contact = new URL(page.url()).searchParams.get("id")!;
    const vehicles = page.getByRole("region",{name:"Veículos",exact:true});
    await vehicles.getByText("Vincular veículo",{exact:true}).focus();
    await page.keyboard.press("Enter");
    await vehicles.getByLabel("Marca").fill(model.brand);
    await vehicles.getByLabel("Modelo").fill(model.model);
    await vehicles.getByLabel("Placa").fill("ERR");
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByRole("alert")).toHaveText("Use uma placa como ABC-1234 ou ABC1D23.");
    await expect(vehicles.getByLabel("Placa")).toBeFocused();
    await vehicles.getByLabel("Placa").fill("abc-1d23");
    await vehicles.getByLabel("Cor").fill(model.color);
    await vehicles.getByLabel("Ano").fill(String(model.year));
    await vehicles.getByLabel("Observações do veículo").fill(model.notes);
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByText("Fiat Uno")).toBeVisible();
    await expect(vehicles.getByText("ABC1D23 · Prata · 2020",{exact:true})).toBeVisible();

    await vehicles.getByLabel("Marca").fill("Honda");
    await vehicles.getByLabel("Modelo").fill("Fit");
    await vehicles.getByLabel("Placa").fill("abc1d23");
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByRole("alert")).toHaveText("Esta placa já está vinculada a um veículo deste estúdio.");
    await expect(vehicles.getByLabel("Modelo")).toHaveValue("Fit");
    await vehicles.getByLabel("Placa").fill("xyz-1234");
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByText("Honda Fit")).toBeVisible();
    await expect(vehicles.getByText("Último serviço")).toHaveCount(2);
    await expect(vehicles.getByText("Próxima manutenção")).toHaveCount(2);
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect((await vehicles.getByRole("button",{name:"Salvar veículo"}).boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect((await new AxeBuilder({page}).include(".customer-vehicles").analyze()).violations).toEqual([]);
      await vehicles.screenshot({path:info.outputPath(`veiculos-${width}.png`)});
    }
    await page.getByRole("link",{name:"Ver todos"}).click();
    for (const term of ["Ana","(27) 99999-1234","27999991234","abc-1d23","ABC1D23","XYZ-1234"]) {
      const search = page.getByRole("textbox",{name:"Buscar por nome, WhatsApp ou placa"});
      await search.fill(term);
      const response = page.waitForResponse(result=>result.url().endsWith("/commercial") &&
        result.request().method()==="PUT" && result.request().postDataJSON()?.q===term);
      await search.press("Enter");
      expect((await response).ok()).toBe(true);
      await expect(page.getByRole("link",{name:"Ana Ferreira"})).toBeVisible();
    }
    await page.getByRole("textbox",{name:"Buscar por nome, WhatsApp ou placa"}).fill("ABC0Z00");
    await page.getByRole("button",{name:"Buscar",exact:true}).click();
    await expect(page.getByText("Nenhum contato corresponde a esta consulta.")).toBeVisible();

    expect((await invoke(otherPage,a,{view:"contacts",id:contact},"put")).status()).toBe(404);
    expect((await invoke(otherPage,b,{view:"contacts",id:contact},"put")).status()).toBe(404);
    expect((await invoke(otherPage,b,{action:"link_vehicle",contact,vehicle:model})).status()).toBe(404);
    const createB = await invoke(otherPage,b,{action:"create_contact",contact:{name:"Pessoa Beta",email:"",phone:"",company:"",customer:true}});
    expect(createB.ok()).toBe(true);
    const {data:customerB} = await createB.json();
    expect((await invoke(otherPage,b,{action:"link_vehicle",contact:customerB.id,vehicle:model})).ok()).toBe(true);
    const own = await invoke(otherPage,b,{view:"contacts",q:"ABC1D23"},"put");
    expect(own.ok()).toBe(true);
    expect((await own.json()).data.rows.map((row:{name:string})=>row.name)).toEqual(["Pessoa Beta"]);
  } finally {
    await other.close();
  }
});
