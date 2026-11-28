import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("tokens e amostra local pelo teclado",async({page},info)=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto("/design-system");
  await expect(page.getByRole("heading",{level:1})).toHaveText("Fundaçãovisual.");
  await page.getByRole("tab",{name:"Cores"}).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab",{name:"Tipografia"})).toBeFocused();
  await expect(page.getByText("Geist Sans",{exact:true})).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab",{name:"Espaçamento"})).toBeFocused();
  const trigger=page.getByRole("button",{name:"Criar amostra"});
  await trigger.click();
  const field=page.getByLabel("Nome da amostra");
  await expect(field).toBeFocused();
  await page.getByRole("button",{name:"Salvar amostra"}).click();
  await expect(field).toHaveAttribute("aria-invalid","true");
  await field.fill("Botão primário");
  await page.getByLabel("Marcar como favorita").check();
  if(info.project.name==="Chrome")expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await page.getByRole("button",{name:"Salvar amostra"}).click();
  await expect(page.getByText(/salva como favorita nesta sessão/)).toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();await page.keyboard.press("Escape");await expect(trigger).toBeFocused();
  expect(errors).toEqual([]);
});
test("layout, movimento reduzido e acessibilidade",async({page},info)=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/design-system");
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,360,375,390,430,768,1024,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(info.project.name==="Chrome" && [390,1440].includes(width)){
      await page.screenshot({path:info.outputPath(`fundacao-${width}.png`),fullPage:true});
      expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    }
  }
});
