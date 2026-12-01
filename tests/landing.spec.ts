import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("navegação, acesso privado e status dos recursos", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("/");
  await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
  const mark = page.locator('.signature img[src="/graphics/saints-cromo-marca.webp"]');
  await expect(mark).toHaveCount(2);
  await expect.poll(() => mark.first().evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(64);
  const homeLink = page.getByRole("link", {name:"Saints, início", exact:true});
  await expect(homeLink).toHaveText("");
  await expect(homeLink).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", {name:"Saints, voltar ao início"})).toHaveText("Saints");
  await expect(page.getByRole("heading", {level: 1})).toContainText("Multiplique o potencial.");
  await expect(page.getByText("Organize seus pedidos de orçamento e saiba quem precisa de retorno hoje.",{exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Do pedido à proposta"})).toBeVisible();
  const hero = page.locator(".hero-actions");
  const signup = hero.getByRole("link", {name:"Criar conta"});
  await expect(hero.getByRole("link", {name:"Entrar"})).toHaveAttribute("href","/login");
  await expect(page.locator('a[href^="/demo"]')).toHaveCount(0);
  await expect(page.getByRole("radiogroup", {name:"Vistas da demonstração"})).toHaveCount(0);
  await signup.click();
  await expect(page).toHaveURL(/\/register$/);
  await page.goto("/");
  await page.getByText("Imobiliárias",{exact:true}).click();
  await expect(page.getByText(/imóveis visitados/)).toBeVisible();
  await page.getByText("Posso contratar um plano?",{exact:true}).click();
  await expect(page.getByText(/^Os cinco planos apresentam/)).toBeVisible();
  const status = page.getByRole("button",{name:"Status dos recursos"});
  await status.click();
  await expect(page.getByRole("dialog")).toContainText("Entre na sua conta para abrir o workspace.");
  await page.keyboard.press("Escape");
  await expect(status).toBeFocused();
  await page.getByRole("link",{name:"Privacidade",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Privacidade"})).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("demonstração interna sem JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("permite trocar a vista pelo teclado", async ({page}) => {
    await page.goto("/demo");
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
  const heroImage = page.locator(".hero-art img");
  for (const width of [320,360,375,390,430,768,1024,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(info.project.name==="Chrome" && width===768){
      await expect.poll(() => heroImage.evaluate(image => (image as HTMLImageElement).currentSrc)).toContain("saints-cromo-mobile.webp");
    }
    if(info.project.name==="Chrome" && [390,1440].includes(width)){
      await expect.poll(() => heroImage.evaluate(image => (image as HTMLImageElement).currentSrc)).toContain(width===390?"saints-cromo-mobile.webp":"saints-cromo.webp");
      await expect.poll(() => heroImage.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(width===390?480:960);
      await page.screenshot({path:info.outputPath(`landing-${width}.png`)});
      expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    }
  }
  await page.setViewportSize({width:390,height:844});
  const homeLinkBounds = await page.getByRole("link",{name:"Saints, início",exact:true}).boundingBox();
  expect(homeLinkBounds?.width).toBeGreaterThanOrEqual(44);
  expect(homeLinkBounds?.height).toBeGreaterThanOrEqual(44);
  await page.getByLabel("Menu de navegação").click();
  await page.getByRole("navigation",{name:"Navegação móvel"}).getByRole("link",{name:"Soluções"}).click();
  await expect(page).toHaveURL(/\/solutions$/);
  await expect(page.getByRole("heading",{name:"Soluções por segmento"})).toBeVisible();
  await expect(page.locator(".mobile-menu")).not.toHaveAttribute("open","");
  const broken = await page.locator('a[href^="#"]').evaluateAll(links => links.map(link=>link.getAttribute("href")!).filter(hash=>!document.getElementById(hash.slice(1))));
  expect(broken).toEqual([]);
});
