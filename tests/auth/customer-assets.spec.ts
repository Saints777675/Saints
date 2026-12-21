import { randomInt, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const api = "/api/v1/organizations";

test("clientes e veículos em 390 px com busca, validação e teclado no modo aberto", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(120_000);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const invoke = (session:Page,org:string,data:unknown,method:"post"|"put"="post") =>
    session.request[method](`${api}/${org}/commercial`,{headers:{Origin:baseURL!},data});
  const token = randomUUID();
  const letters = [...token.slice(0, 7)].map((char) => String.fromCharCode(65 + parseInt(char, 16))).join("");
  const digits = randomInt(1000000, 10000000).toString();
  const identifier = `${letters.slice(0, 3)}${digits[0]}${letters[3]}${digits.slice(1, 3)}`;
  const secondIdentifier = `${letters.slice(4, 7)}${digits.slice(3)}`;
  const formattedPlate = `${identifier.slice(0, 3).toLowerCase()}-${identifier.slice(3).toLowerCase()}`;
  const formattedSecondPlate = `${secondIdentifier.slice(0, 3)}-${secondIdentifier.slice(3)}`;
  const contactName = `Ana Ferreira ${token.slice(0, 8)}`;
  const model = { identifier, brand: "Fiat", model: "Uno", color: "Prata", year: 2020, notes: "Revisar no retorno" };
  try {
    const response = await page.request.get(api);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    const a = data[0].id as string;
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/app/sales/contacts?organization="+a);
    await expect(page.getByRole("heading",{name:"Clientes e veículos",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Clientes e contatos do estúdio"})).toBeVisible();
    await page.getByText("Novo cliente", { exact: true }).click();
    await page.getByLabel("Nome do cliente").fill(contactName);
    await page.getByLabel("WhatsApp",{exact:true}).fill("(27) 99999-1234");
    await page.getByRole("button",{name:"Salvar cliente"}).click();
    await expect(page.getByRole("heading",{name:contactName})).toBeVisible();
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
    await vehicles.getByLabel("Placa").fill(formattedPlate);
    await vehicles.getByLabel("Cor").fill(model.color);
    await vehicles.getByLabel("Ano").fill(String(model.year));
    await vehicles.getByLabel("Observações do veículo").fill(model.notes);
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByText("Fiat Uno")).toBeVisible();
    await expect(vehicles.getByText(`${identifier} · Prata · 2020`,{exact:true})).toBeVisible();

    await vehicles.getByLabel("Marca").fill("Honda");
    await vehicles.getByLabel("Modelo").fill("Fit");
    await vehicles.getByLabel("Placa").fill(identifier.toLowerCase());
    await vehicles.getByRole("button",{name:"Salvar veículo"}).press("Enter");
    await expect(vehicles.getByRole("alert")).toHaveText("Esta placa já está vinculada a um veículo deste estúdio.");
    await expect(vehicles.getByLabel("Modelo")).toHaveValue("Fit");
    await vehicles.getByLabel("Placa").fill(formattedSecondPlate.toLowerCase());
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
    for (const term of ["Ana","(27) 99999-1234","27999991234",formattedPlate,identifier.toLowerCase(),formattedSecondPlate]) {
      const search = page.getByRole("textbox",{name:"Buscar por nome, WhatsApp ou placa"});
      await search.fill(term);
      const response = page.waitForResponse(result=>result.url().endsWith("/commercial") &&
        result.request().method()==="PUT" && result.request().postDataJSON()?.q===term);
      await search.press("Enter");
      expect((await response).ok()).toBe(true);
      await expect(page.getByRole("link",{name:contactName})).toBeVisible();
    }
    await page.getByRole("textbox",{name:"Buscar por nome, WhatsApp ou placa"}).fill(`inexistente-${token}`);
    await page.getByRole("button",{name:"Buscar",exact:true}).click();
    await expect(page.getByText("Nenhum contato corresponde a esta consulta.")).toBeVisible();

    const persisted = await invoke(otherPage, a, { view: "contacts", id: contact }, "put");
    expect(persisted.ok()).toBe(true);
    await otherPage.goto("/app/sales/contacts?organization=" + a + "&id=" + contact);
    await expect(otherPage.getByRole("heading", { name: contactName })).toBeVisible();
    await expect(otherPage.getByRole("region", { name: "Veículos", exact: true }).getByText("Fiat Uno")).toBeVisible();
  } finally {
    await other.close();
  }
});
