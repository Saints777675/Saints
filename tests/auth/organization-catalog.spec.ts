import { randomInt, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
const api = "/api/v1/organizations";
test("catálogo no modo aberto valida cadastros, disponibilidade e histórico", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(120_000);
  const token = randomUUID().slice(0, 8);
  const serviceName = `Vitrificação ${token}`;
  const boxPpf = `Box PPF ${token}`;
  const boxWash = `Box Lavagem ${token}`;
  const contactName = `Cliente catálogo ${token}`;
  const plateLetters = [...token.slice(0, 3)].map((char) => String.fromCharCode(65 + parseInt(char, 16))).join("");
  const plate = `${plateLetters}${randomInt(1000, 10000)}`;

  const other = await browser.newContext();
  const desk = await other.newPage();
  const post = (target: Page, path: string, data: unknown) => target.request.post(path, { headers: { Origin: baseURL! }, data });
  const catalog = (id: string) => `${api}/${id}/settings/catalog`;
  try {
    const response = await page.request.get(api);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    const a = data[0].id as string;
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

    const newService = services.getByRole("button",{name:"Novo serviço"});
    await newService.press("Enter");
    const serviceForm = services.locator("form");
    await expect(serviceForm.getByLabel("Nome do serviço")).toBeFocused();
    await serviceForm.getByLabel("Nome do serviço").fill(serviceName);
    await serviceForm.getByLabel("Duração",{exact:true}).fill("0");
    await serviceForm.getByLabel("Unidade de duração").selectOption("days");
    await serviceForm.getByLabel("Preço base em reais").fill("1299,90");
    const saveService = serviceForm.getByRole("button",{name:"Salvar serviço"});
    await saveService.press("Enter");
    await expect(serviceForm.getByRole("alert")).toHaveText("Informe uma duração maior que zero.");
    await expect(serviceForm.getByLabel("Duração",{exact:true})).toBeFocused();
    await serviceForm.getByLabel("Duração",{exact:true}).fill("2");
    await saveService.press("Enter");
    await expect(services.getByRole("listitem").filter({hasText:serviceName})).toContainText(/2 dias · R\$\s*1\.299,90/);
    await expect(newService).toBeFocused();
    await services.getByRole("button",{name:`Editar ${serviceName}`}).click();
    await serviceForm.getByLabel("Preço base em reais").fill("1499,90");
    await saveService.click();
    await expect(services.getByRole("listitem").filter({hasText:serviceName})).toContainText(/2 dias · R\$\s*1\.499,90/);

    const newBox = boxes.getByRole("button",{name:"Novo box"});
    const boxForm = boxes.locator("form");
    for (const [name,order] of [[boxPpf,"20"],[boxWash,"10"]]) {
      await newBox.click();
      await boxForm.getByLabel("Nome do box").fill(name);
      await boxForm.getByLabel("Descrição ou uso").fill("Área de preparação");
      await boxForm.getByLabel("Ordem de exibição").fill(order);
      await boxForm.getByRole("button",{name:"Salvar box"}).click();
      await expect(boxes.getByText(name,{exact:true})).toBeVisible();
    }
    await expect(boxes.getByRole("listitem").filter({ hasText: new RegExp(`${boxWash}|${boxPpf}`) }).locator("strong")).toHaveText([boxWash, boxPpf]);
    await boxes.getByRole("button",{name:`Editar ${boxPpf}`}).click();
    await boxForm.getByLabel("Descrição ou uso").fill("Aplicação de película");
    await boxForm.getByRole("button",{name:"Salvar box"}).click();
    await expect(boxes.getByRole("listitem").filter({hasText:boxPpf})).toContainText("Aplicação de película");

    await newService.click();
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect((await saveService.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect((await new AxeBuilder({page}).include(".studio-settings").analyze()).violations).toEqual([]);
      await page.locator(".studio-settings").screenshot({path:info.outputPath(`configuracoes-${width}.png`)});
    }
    await serviceForm.getByLabel("Nome do serviço").fill(`Lavagem técnica ${token}`);
    await serviceForm.getByLabel("Duração",{exact:true}).fill("1,5");
    await serviceForm.getByLabel("Preço base em reais").fill("180,25");
    await saveService.click();
    await expect(services.getByRole("listitem").filter({hasText:`Lavagem técnica ${token}`})).toContainText(/1,5 horas · R\$\s*180,25/);

    const commercial=`${api}/${a}/commercial`;
    const client=await post(page,commercial,{action:"create_contact",contact:{name:contactName,email:"",phone:"",company:"",customer:true}});
    expect(client.ok()).toBe(true);
    const {data:{id:contact}}=await client.json();
    const vehicle=await post(page,commercial,{action:"link_vehicle",contact,vehicle:{
      brand:"Fiat",model:"Uno",identifier:plate,color:"",year:null,notes:""}});
    expect(vehicle.ok()).toBe(true);
    await page.goto(newQuote);
    await page.getByLabel("Buscar cliente").fill(contactName);
    await page.getByRole("button",{name:"Buscar",exact:true}).click();
    await page.getByRole("combobox",{name:"Cliente",exact:true}).selectOption(contact,{timeout:5000});
    const select = (target:Page)=>target.getByRole("combobox",{name:"Serviço",exact:true});
    await select(page).selectOption({label:serviceName},{timeout:5000});
    await expect(page.getByLabel("Valor unitário em reais")).toHaveValue("1499,90");
    await page.getByLabel("Título do orçamento").fill("Orçamento de vitrificação");
    await page.getByLabel("Validade").fill("2032-02-10");
    await page.getByRole("button",{name:"Salvar rascunho"}).click();
    await expect(page).toHaveURL(/[?&]id=[0-9a-f-]{36}/);
    const savedQuote = page.url();

    await page.goto(settings);
    await services.getByRole("button",{name:`Desativar ${serviceName}`}).click();
    await expect(services.getByRole("button",{name:`Reativar ${serviceName}`})).toBeVisible();
    await boxes.getByRole("button",{name:`Desativar ${boxPpf}`}).click();
    await expect(boxes.getByRole("button",{name:`Reativar ${boxPpf}`})).toBeVisible();
    await page.goto(savedQuote);
    await expect(page.getByText(serviceName,{exact:true})).toBeVisible();
    await expect(page.getByText(/R\$\s*1\.499,90/).first()).toBeVisible();

    await desk.goto(newQuote);
    await expect(select(desk)).toContainText(`Lavagem técnica ${token}`);
    await expect(select(desk).getByRole("option", { name: serviceName, exact: true })).toHaveCount(0);

    await desk.goto(`/app?organization=${a}`);
    const available = desk.locator("article.today-box-card");
    await expect(available.filter({hasText:boxWash})).toBeVisible();
    await expect(available.filter({hasText:boxPpf})).toHaveCount(0);
    const catalogResponse = await desk.request.get(catalog(a));
    expect(catalogResponse.ok()).toBe(true);
    const { data: saved } = await catalogResponse.json();
    expect(saved.boxes).toEqual(expect.arrayContaining([expect.objectContaining({ name: boxWash })]));
  } finally {
    await other.close();
  }
});
