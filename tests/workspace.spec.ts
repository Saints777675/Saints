import { expect,test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("preserva consentimento, políticas públicas e acesso privado",async({page,request},info)=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Rejeitar opcionais"}).click();
  await page.reload();
  await expect(page.getByRole("button",{name:"Rejeitar opcionais"})).toHaveCount(0);
  await page.getByRole("link",{name:"Cookies",exact:true}).click();
  await expect(page).toHaveURL(/\/cookies$/);
  const manage=page.getByRole("main").getByRole("button",{name:"Gerenciar cookies"});
  await manage.click();
  await page.getByRole("checkbox",{name:"Medição de uso"}).check();
  await page.getByRole("button",{name:"Salvar preferências"}).click();
  await expect(page.getByRole("status")).toContainText("Preferências salvas");
  await manage.click();
  await page.getByRole("button",{name:"Revogar opcionais"}).click();
  for(const route of ["/terms","/privacy","/refund-policy","/acceptable-use","/security","/robots.txt","/sitemap.xml","/llms.txt","/llms-full.txt"]) {
    expect((await request.get(route)).ok()).toBe(true);
  }
  await page.goto("/register");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
  await page.goto("/app/agenda");
  await expect(page).toHaveURL(/\/app\/agenda$/);
  await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible();
  if(info.project.name==="Chrome") {
    await page.goto("/");
    expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  }
});
