import { expect,test } from "@playwright/test";

for(const width of [390,1440]) test(`Soluções leva à Estética Automotiva em ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto("/");
  const nav = width===390
    ? page.getByRole("navigation",{name:"Navegação móvel"})
    : page.getByRole("navigation",{name:"Navegação principal"});
  if(width===390) await page.getByLabel("Menu de navegação").click();
  await nav.getByText("Soluções",{exact:true}).click();
  await nav.getByRole("link",{name:"Estética Automotiva",exact:true}).click();
  await expect(page).toHaveURL(/\/estetica-automotiva$/);
  await expect(page.getByRole("heading",{name:"O que a Saints resolve no seu estúdio"})).toBeVisible();
  const footer=page.getByRole("region",{name:"Comece a organizar seu estúdio"});
  await expect(footer.getByRole("link",{name:"Criar conta"})).toHaveAttribute("href","/register");
  await expect(footer.getByRole("link",{name:"Entrar no painel"})).toHaveAttribute("href","/login");
  const contact=await page.getByRole("link",{name:"Falar sobre meu estúdio"}).getAttribute("href");
  expect(new URL(contact!).searchParams.get("text")).toContain("quero saber como ela pode ajudar meu estúdio");
  await expect(page.getByRole("link",{name:"Saints IA"})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.goto("/platform");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/app/sales/opportunities");
  await expect(page).toHaveURL(/\/login$/);
});
