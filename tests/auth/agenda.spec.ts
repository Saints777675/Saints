import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("agenda no modo aberto valida bloqueio, conflito e navegação", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const organizations = await page.request.get("/api/v1/organizations");
  expect(organizations.ok()).toBe(true);
  const organization = (await organizations.json()).data[0].id as string;
  const date = "2032-02-10";
  const agenda = `/api/v1/organizations/${organization}/agenda`;
  const query = `${agenda}?date=${date}&includeOptions=1`;
  const headers = { Origin: baseURL! };
  const box = await page.request.post(`/api/v1/organizations/${organization}/settings/catalog`, { headers, data: { action: "save_box", value: { name: `Box agenda ${randomUUID()}`, description: "", display_order: 500 } } });
  expect(box.ok()).toBe(true);
  const resource = { id: (await box.json()).data.id as string };
  const options = await page.request.get(query);
  expect(options.ok()).toBe(true);
  expect((await options.json()).data.options.resources.some((entry: { id: string }) => entry.id === resource.id)).toBe(true);
  const block = {
    kind: "block",
    resource_id: resource.id,
    starts_at: `${date}T12:00:00.000Z`,
    ends_at: `${date}T13:00:00.000Z`,
    block_reason: "Manutenção de teste",
    operational_notes: "Reserva de teste",
  };
  const attempts = await Promise.all([
    page.request.post(agenda, { headers, data: block }),
    page.request.post(agenda, { headers, data: block }),

  ]);
  expect(attempts.map((response) => response.status()).sort()).toEqual([201, 409]);
  const other = await browser.newContext();
  try {
    const loaded = await other.request.get(`${baseURL}${query}`);
    expect(loaded.ok()).toBe(true);
    expect(JSON.stringify((await loaded.json()).data)).toContain(block.block_reason);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/app/agenda?organization=${organization}&date=${date}`);
    await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible();
    await expect(page.locator(".agenda-board-desktop").getByText(block.block_reason).first()).toBeVisible();
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    const viewSwitch = page.getByRole("group", { name: "Alternar visualização da agenda" });
    await viewSwitch.getByRole("button", { name: "Semana", exact: true }).click();
    await expect(page).toHaveURL(/view=week/);
    await expect(page.locator(".agenda-week-col")).toHaveCount(6);
    await expect(page.locator(".agenda-board-desktop").getByText(block.block_reason).first()).toBeVisible();
    await viewSwitch.getByRole("button", { name: /^Dia/ }).click();
    const newReservation = page.getByRole("button", { name: "Nova reserva" });
    await newReservation.click();
    const dialog = page.getByRole("dialog", { name: "Nova reserva no box" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(newReservation).toBeFocused();
  } finally {
    await other.close();
  }
});