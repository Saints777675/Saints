import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { test } from "../fixtures/csp";

test("cadastro e entrada continuam disponíveis quando a checagem externa da senha falha", async ({ page, request }) => {
  const email = `cadastro-${randomUUID()}@saints.example`;
  const password = "Falha-42!";
  const provider = "http://127.0.0.1:3182";
  expect((await request.post(`${provider}/test/signup-auto-confirm`, { data: { enabled: true } })).ok()).toBe(true);
  expect((await request.post(`${provider}/test/automotive-default`, { data: { enabled: true } })).ok()).toBe(true);

  try {
    const fillRegistration = async () => {
      await page.goto("/register");
      await page.getByLabel("Seu nome completo").fill("Pessoa de teste");
      await page.getByLabel("E-mail").fill(email);
      await page.getByLabel("Senha", { exact: true }).fill(password);
      await page.getByLabel("Confirme sua senha").fill(password);
      await page.getByRole("checkbox", { name: /Aceito os Termos de Uso/ }).check();
      await page.getByRole("button", { name: "Criar conta" }).click();
    };

    await fillRegistration();
    await expect(page).toHaveURL(/\/app\?organization=[0-9a-f-]+$/);
    await expect(page.getByRole("main")).toContainText("Hoje");
    await page.getByRole("button", { name: "Sair da conta" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await fillRegistration();
    await expect(page.getByRole("status")).toContainText("Este e-mail já tem uma conta na Saints");
    await page.getByRole("link", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.reload();
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/app\?organization=[0-9a-f-]+$/);
  } finally {
    await request.post(`${provider}/test/signup-auto-confirm`, { data: { enabled: false } });
    await request.post(`${provider}/test/automotive-default`, { data: { enabled: false } });
  }
});
