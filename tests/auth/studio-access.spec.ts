import { expect, test } from "@playwright/test";

test("modo aberto compartilha o workspace e exige origem válida nas mutações", async ({ page, browser, baseURL }) => {
  const response = await page.request.get("/api/v1/organizations");
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  expect(data).toHaveLength(1);
  const organization = data[0].id as string;
  const other = await browser.newContext();
  try {
    const second = await other.request.get(`${baseURL}/api/v1/organizations`);
    expect(second.ok()).toBe(true);
    expect((await second.json()).data[0].id).toBe(organization);
    const commercial = `${baseURL}/api/v1/organizations/${organization}/commercial`;
    expect((await other.request.post(commercial, { data: {} })).status()).toBe(403);
    expect((await other.request.post(commercial, { headers: { Origin: "https://invalid.example" }, data: {} })).status()).toBe(403);
    expect((await other.request.post(commercial, { headers: { Origin: baseURL! }, data: {} })).status()).toBe(400);
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();

  } finally {
    await other.close();
  }
});