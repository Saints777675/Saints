import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("navegação, prévia local e avisos de acesso", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("/");
  await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
  await expect(page.getByRole("heading", {level: 1})).toContainText("Multiplique o potencial.");
  const signup = page.getByRole("button", {name:"Começar gratuitamente"}).first();
  await signup.click();
  await expect(page.getByRole("dialog")).toContainText("cadastro está em preparação");
  await page.keyboard.press("Escape");
  await expect(signup).toBeFocused();
  await signup.click();
  await page.getByRole("dialog").getByRole("link", {name:"Explorar demonstração"}).click();
  await expect(page).toHaveURL(/#plataforma$/);
  const preview = page.getByRole("radiogroup", {name:"Vistas da demonstração"});
  for (const name of ["CRM","Automações","Saints AI","Visão geral"]) {
    await preview.getByText(name,{exact:true}).click();
    await expect(preview.getByRole("radio",{name,exact:true})).toBeChecked();
    await expect(page.locator(".preview-content:visible h3")).toHaveText(name);
  }
  await page.getByText("Imobiliárias",{exact:true}).click();
  await expect(page.getByText(/imóveis visitados/)).toBeVisible();
  await page.getByText("Posso contratar um plano?",{exact:true}).click();
  await expect(page.getByText(/A contratação e a cobrança/)).toBeVisible();
  await page.getByRole("button",{name:"Status dos recursos"}).click();
  await expect(page.getByRole("dialog")).toContainText("Contas, contratação e operações com dados reais estão em preparação.");
  await page.keyboard.press("Escape");
  await page.getByRole("link",{name:"Privacidade",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Privacidade"})).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("demonstração sem JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("permite trocar a vista pelo teclado", async ({page}) => {
    await page.goto("/");
    const options = page.getByRole("radiogroup",{name:"Vistas da demonstração"});
    const overview = options.getByRole("radio",{name:"Visão geral"});
    await expect(overview).toBeChecked();
    await overview.focus();
    await page.keyboard.press("ArrowDown");
    await expect(options.getByRole("radio",{name:"CRM"})).toBeChecked();
    await expect(page.getByRole("heading",{name:"Oportunidades",exact:true})).toBeVisible();
  });
});

test("menu móvel, largura e contraste",async({page},info)=>{
  await page.goto("/");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>document.fonts.ready);
  for (const width of [320,360,375,390,430,768,1024,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(info.project.name==="Chrome" && width===768){
      await expect.poll(() => page.locator(".orbit-stage img").evaluate(image => (image as HTMLImageElement).currentSrc)).toContain("orbita-mobile.webp");
    }
    if(info.project.name==="Chrome" && [390,1440].includes(width)){
      await expect.poll(() => page.locator(".orbit-stage img").evaluate(image => (image as HTMLImageElement).currentSrc)).toContain(width===390?"orbita-mobile.webp":"orbita.webp");
      await page.screenshot({path:info.outputPath(`landing-${width}.png`)});
      expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByLabel("Menu de navegação").click();
  await page.getByRole("navigation",{name:"Navegação móvel"}).getByRole("link",{name:"Soluções"}).click();
  await expect(page).toHaveURL(/\/solutions$/);
  await expect(page.getByRole("heading",{name:"Soluções por segmento"})).toBeVisible();
  await expect(page.locator(".mobile-menu")).not.toHaveAttribute("open","");
  const broken = await page.locator('a[href^="#"]').evaluateAll(links => links.map(link=>link.getAttribute("href")!).filter(hash=>!document.getElementById(hash.slice(1))));
  expect(broken).toEqual([]);
});
