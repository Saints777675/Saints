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
  await expect(homeLink.locator("img")).toHaveCSS("width", "36px");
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

test("revela os cartões conforme a página rola", async ({page}) => {
  await page.setViewportSize({width:390,height:720});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  await page.getByRole("button", {name:"Rejeitar opcionais"}).click();
  const first = page.locator("#saints-ai");
  const last = page.locator("#recursos article").last();
  await expect(first).toHaveAttribute("data-scroll-reveal", "pending");
  await expect(first).toHaveCSS("opacity", "0");
  await first.evaluate(card => window.scrollBy(0, card.getBoundingClientRect().top - window.innerHeight + 60));
  await expect(first).toHaveAttribute("data-scroll-reveal", "shown");
  await expect(first).toHaveCSS("opacity", "1");
  await expect(last).toHaveAttribute("data-scroll-reveal", "pending");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(first).toHaveAttribute("data-scroll-reveal", "shown");

  const question = page.getByText("Posso contratar um plano?", {exact:true});
  await question.focus();
  await expect(question.locator("..")).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(question.locator("..")).toHaveAttribute("open", "");

  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload();
  await expect(first).toHaveCSS("opacity", "1");
  await expect(first).toHaveCSS("transition-duration", "0s");

  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.getByLabel("Menu de navegação").click();
  await page.getByRole("navigation",{name:"Navegação móvel"}).getByRole("link",{name:"Recursos"}).click();
  const card = page.locator("#administracao");
  await expect(card).toHaveAttribute("data-scroll-reveal","pending");
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute("data-scroll-reveal","shown");
  await expect(card).toHaveCSS("opacity","1");
});

test("apresenta o piloto na home e no menu Soluções", async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
  const section = page.getByRole("region",{name:"Soluções por segmento"});
  await expect(section).toBeVisible();
  await expect(section.getByText("Piloto",{exact:true})).toBeVisible();
  await expect(section.getByRole("heading",{name:"Próximos segmentos"})).toBeVisible();
  const details = page.getByRole("navigation",{name:"Navegação principal"});
  const trigger = details.getByLabel("Segmentos em Soluções");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(details.getByRole("link",{name:"Estética Automotiva"})).toHaveAttribute("href","/estetica-automotiva");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(details.getByRole("link",{name:"Estética Automotiva"})).toBeHidden();
  const segment = section.getByRole("link",{name:"Conhecer Estética Automotiva"});
  await expect(segment).toHaveAttribute("href","/estetica-automotiva");
  await segment.click();
  await expect(page).toHaveURL(/\/estetica-automotiva$/);
});

for (const width of [390,1440]) {
  test(`abre o WhatsApp do piloto a ${width} px`, async ({page}, info) => {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/estetica-automotiva");
    await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
    const title = "Saints para Estética Automotiva";
    await expect(page.getByRole("heading",{level:1,name:title})).toBeVisible();
    await expect(page).toHaveTitle(title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content",/orçamento pelo WhatsApp/);
    await expect(page.getByText("Capturas em preparação")).toBeVisible();
    await expect(page.getByRole("contentinfo").getByRole("link",{name:"Privacidade"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390) {
      await page.getByLabel("Menu de navegação").click();
      const mobile = page.getByRole("navigation",{name:"Navegação móvel"});
      await expect(mobile.getByRole("link",{name:"Estética Automotiva"})).toHaveAttribute("aria-current","page");
      await page.keyboard.press("Escape");
    }
    if (info.project.name === "Chrome") {
      await page.screenshot({path:info.outputPath(`estetica-${width}.png`),fullPage:true});
      expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    }
    const cta = page.getByRole("link",{name:"Quero participar do piloto"});
    expect((await cta.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const message = "Olá! Vi a página Saints para Estética Automotiva e quero participar do piloto.";
    const target = `https://wa.me/5527997995181?text=${encodeURIComponent(message)}`;
    await expect(cta).toHaveAttribute("href",target);
    await page.route("https://wa.me/**",route=>route.fulfill({body:"WhatsApp simulado"}));
    await cta.click();
    await expect(page).toHaveURL(target);
  });
}

test.describe("navegação sem JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("exibe todo o conteúdo da página inicial", async ({page}) => {
    await page.goto("/");
    await expect(page.locator("#saints-ai")).toHaveCSS("opacity", "1");
    await expect(page.getByRole("heading", {name:"Seu próximo passo começa aqui."})).toBeVisible();
  });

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
