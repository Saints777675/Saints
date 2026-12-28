import { randomUUID } from "node:crypto";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = `http://127.0.0.1:${process.env.SAINTS_FIXTURE_SUPABASE_PORT??"3182"}`;
const api = "/api/v1/organizations";

async function createAccount(
  page: Page,
  request: APIRequestContext,
  email: string,
  workspaceName: string,
): Promise<string> {
  expect(
    (
      await request.post(`${provider}/auth/v1/signup`, {
        data: { email, password: "Exemplo-42!", data: { full_name: "Equipe de Teste" } },
      })
    ).ok(),
  ).toBe(true);
  const { hash, type } = await (
    await request.get(`${provider}/test/latest-email`, { params: { address: email } })
  ).json();
  await page.goto(`/auth/confirm?${new URLSearchParams({ token_hash: hash, type })}`);
  await page.getByLabel("Nome do seu espaço").fill(workspaceName);
  await page.getByRole("button", { name: "Criar meu espaço" }).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);
  const { data } = await (await page.request.get(api)).json();
  return data[0].id as string;
}

type SeedAgendaResponse = {
  org: string;
  date: string;
  boxes: { box1: string; box2: string; box3: string };
  services: { lavagem: string; polimento: string; vitrificacao: string };
  contacts: { marina: string; rafael: string };
  assets: { porsche: string; bmw: string };
  quotes: { approved: string; sent: string };
  reservations: { multiDay: string; pending: string; block: string };
};

test("agenda completa por box valida Dia/Semana, fluxo de orçamento, concorrência 409, transições, isolamento e a11y", async ({
  page,
  browser,
  request,
  baseURL,
}, info) => {
  test.setTimeout(180_000);
  const studioBContext = await browser.newContext();
  const nonSegmentContext = await browser.newContext();
  const studioBPage = await studioBContext.newPage();
  const nonSegmentPage = await nonSegmentContext.newPage();
  const headers = { Origin: baseURL! };
  const targetDate = "2026-12-21";
  const nextDate = "2026-12-22";
  const thirdDate = "2026-12-23";
  const screenshotDir = process.env.SAINTS_AGENDA_SCREENSHOT_DIR;

  const capture = async (target: Page, filename: string) => {
    await target.screenshot({ path: info.outputPath(filename), fullPage: true });
    if (screenshotDir) {
      await target.screenshot({ path: path.join(screenshotDir, filename), fullPage: true });
    }
  };

  try {
    const ownerAEmail = `essential-${randomUUID()}@saints.example`;
    const ownerBEmail = `essential-${randomUUID()}@saints.example`;
    const nonSegmentEmail = `essential-${randomUUID()}@saints.example`;

    const orgA = await createAccount(page, request, ownerAEmail, "Studio Prime Fictício");
    const orgB = await createAccount(studioBPage, request, ownerBEmail, "Studio Isolado Fictício");
    const orgNonSegment = await createAccount(
      nonSegmentPage,
      request,
      nonSegmentEmail,
      "Empresa Genérica Fictícia",
    );

    const seedARes = await request.post(`${provider}/test/seed-agenda`, {
      data: { email: ownerAEmail, date: targetDate, seedReservations: true },
    });
    expect(seedARes.ok()).toBe(true);
    const seedA = (await seedARes.json()) as SeedAgendaResponse;
    expect(seedA.org).toBe(orgA);

    const seedBRes = await request.post(`${provider}/test/seed-agenda`, {
      data: { email: ownerBEmail, date: targetDate, seedReservations: false },
    });
    expect(seedBRes.ok()).toBe(true);

    // 1. Desktop 1440x900: navegação e visão Dia (boxes x horários + painel de detalhes)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/app/agenda?organization=${orgA}&date=${targetDate}`);

    await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible();
    await expect(page.locator(".agenda-box-heading", { hasText: "Box 1" })).toBeVisible();
    await expect(page.locator(".agenda-box-heading", { hasText: "Box 2" })).toBeVisible();
    await expect(page.locator(".agenda-box-heading", { hasText: "Box 3" })).toBeVisible();

    const dayGrid = page.locator(".agenda-board-desktop");
    await expect(dayGrid.getByText(/Porsche 911 Carrera · ABC1D23/)).toBeVisible();
    await expect(dayGrid.getByText(/Serviço de 2 dias · Dia 1\/2/)).toBeVisible();
    await expect(dayGrid.getByText(/BMW M3 Competition · DEF4G56/)).toBeVisible();
    await expect(dayGrid.getByText(/Calibração das luminárias de inspeção/)).toBeVisible();

    const detailPanel = page.locator(".agenda-detail-panel");
    await dayGrid.getByRole("button", { name: /Porsche 911 Carrera · ABC1D23/ }).click();
    await expect(detailPanel).toContainText("Porsche 911 Carrera");
    await expect(detailPanel).toContainText("Descontaminação de pintura, polimento técnico em 2 etapas");
    await expect(detailPanel).toContainText("Integridade de horários");

    // Auditoria Axe + zero scroll horizontal + captura 1440px (Dia)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await capture(page, "agenda-day-1440.png");

    // 2. Alternar para Semana (Seg-Sáb + filtro por box + toggle Domingo)
    const viewSwitch = page.getByRole("group", { name: "Alternar visualização da agenda" });
    await viewSwitch.getByRole("button", { name: "Semana", exact: true }).click();
    await expect(page).toHaveURL(/view=week/);

    const weekCols = page.locator(".agenda-week-col");
    await expect(weekCols).toHaveCount(6);
    await expect(page.locator(".agenda-board-desktop").getByText("Dia 1/2")).toBeVisible();
    await expect(page.locator(".agenda-board-desktop").getByText("Dia 2/2")).toBeVisible();
    await expect(page.locator(".agenda-board-desktop").getByText("Calibração das luminárias de inspeção")).toBeVisible();

    // Auditoria Axe + captura 1440px (Semana)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await capture(page, "agenda-week-1440.png");

    // Toggle Domingo (Seg-Dom = 7 colunas)
    const sundayCheckbox = page.locator(".agenda-toolbar").getByRole("checkbox");
    await sundayCheckbox.click();
    await expect(sundayCheckbox).toBeChecked();
    await expect(page).toHaveURL(/sunday=1/);
    await expect(weekCols).toHaveCount(7);

    // Filtro por box na visão Semana
    const boxFilter = page.locator(".agenda-toolbar").getByLabel("Box");
    await boxFilter.selectOption(seedA.boxes.box3);
    await expect(page.locator(".agenda-board-desktop").getByText("Calibração das luminárias de inspeção")).toBeVisible();
    await expect(page.locator(".agenda-board-desktop").getByText(/Porsche 911 Carrera/)).toHaveCount(0);
    await boxFilter.selectOption("");
    await sundayCheckbox.click();
    await expect(sundayCheckbox).not.toBeChecked();

    // Voltar para Dia
    await viewSwitch.getByRole("button", { name: /^Dia ·/ }).click();
    await expect(page.locator(".agenda-day-grid")).toBeVisible();

    // 3. Teclado: abrir + Nova reserva, pressionar Escape para fechar e restaurar foco no botão
    const newReservationBtn = page.getByRole("button", { name: "Nova reserva" });
    await newReservationBtn.click();
    const resDialog = page.getByRole("dialog", { name: "Nova reserva no box" });
    await expect(resDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(resDialog).toBeHidden();
    await expect(newReservationBtn).toBeFocused();

    // 4. Criar reserva clicando diretamente em um horário livre na grade (Box 3 às 09:00)
    await page.getByRole("button", { name: "Reservar Box 3 em 21/12 às 09:00" }).click();
    await expect(resDialog).toBeVisible();
    await expect(resDialog.locator("#res-box")).toHaveValue(seedA.boxes.box3);
    await expect(resDialog.locator("#res-start-time")).toHaveValue("09:00");
    await resDialog.locator("#res-contact").selectOption(seedA.contacts.rafael);
    await expect(resDialog.locator("#res-asset")).toHaveValue(seedA.assets.bmw);
    await resDialog.locator("#res-service").selectOption(seedA.services.lavagem);
    await expect(resDialog.locator("#res-end-time")).toHaveValue("11:00");
    await resDialog
      .locator("#res-description")
      .fill("Pré-lavagem snow foam, pincelamento de emblemas e selante sintético.");
    await resDialog.locator("#res-notes").fill("Entregar chave ao consultor da recepção.");
    await resDialog.getByRole("button", { name: "Criar reserva" }).click();
    await expect(resDialog).toBeHidden();
    await expect(detailPanel).toContainText(
      "Pré-lavagem snow foam, pincelamento de emblemas e selante sintético.",
    );
    await expect(detailPanel).toContainText("Entregar chave ao consultor da recepção.");

    // 5. Bloqueio impede reserva sobreposta (Box 3 das 13:00 às 15:00 está bloqueado)
    await newReservationBtn.click();
    await expect(resDialog).toBeVisible();
    await resDialog.locator("#res-box").selectOption(seedA.boxes.box3);
    await resDialog.locator("#res-contact").selectOption(seedA.contacts.rafael);
    await resDialog.locator("#res-service").selectOption(seedA.services.lavagem);
    await resDialog.locator("#res-start-date").fill(targetDate);
    await resDialog.locator("#res-start-time").fill("13:30");
    await resDialog.locator("#res-end-date").fill(targetDate);
    await resDialog.locator("#res-end-time").fill("14:30");
    await resDialog.locator("#res-description").fill("Tentativa em horário bloqueado.");
    await resDialog.getByRole("button", { name: "Criar reserva" }).click();
    await expect(resDialog.getByRole("alert")).toContainText(/conflit|ocupad|já possui/i);

    // 6. Serviço de 2 dias impede reserva sobreposta no 2º dia (Box 1 no dia 22/12 às 10:00)
    await resDialog.locator("#res-box").selectOption(seedA.boxes.box1);
    await resDialog.locator("#res-start-date").fill(nextDate);
    await resDialog.locator("#res-start-time").fill("10:00");
    await resDialog.locator("#res-end-date").fill(nextDate);
    await resDialog.locator("#res-end-time").fill("12:00");
    await resDialog.locator("#res-description").fill("Tentativa no segundo dia da vitrificação.");
    await resDialog.getByRole("button", { name: "Criar reserva" }).click();
    await expect(resDialog.getByRole("alert")).toContainText(/conflit|ocupad|já possui/i);
    await page.keyboard.press("Escape");
    await expect(resDialog).toBeHidden();

    // 7. Transições no painel lateral: Confirmar -> Editar descrição -> Remarcar (com conflito + livre) -> Registrar falta
    await dayGrid
      .getByRole("button", { name: /BMW M3 Competition · DEF4G56.*Lavagem técnica detalhada/i })
      .click();
    await expect(detailPanel).toContainText("Aguardando recepção");
    await detailPanel.getByRole("button", { name: "Confirmar reserva no box" }).click();
    await expect(detailPanel).toContainText("Confirmado");

    // Editar descrição
    await detailPanel.getByRole("button", { name: "Editar descrição" }).click();
    await detailPanel
      .getByRole("textbox", { name: "Descrição do serviço no dia" })
      .fill("Lavagem técnica completa com descontaminação ferrosa das pinças.");
    await detailPanel.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(detailPanel).toContainText(
      "Lavagem técnica completa com descontaminação ferrosa das pinças.",
    );

    // Remarcar: primeiro tentar colidir com o bloqueio do Box 3 (13:00-15:00)
    await detailPanel.getByRole("button", { name: "Remarcar" }).click();
    await detailPanel.getByLabel("Box").selectOption(seedA.boxes.box3);
    await detailPanel.getByLabel("Hora de início").fill("13:30");
    await detailPanel.getByLabel("Hora de término").fill("14:30");
    await detailPanel.getByRole("button", { name: "Salvar horário" }).click();
    await expect(page.locator(".agenda-status-banner[role='alert']")).toContainText(
      /conflit|ocupad|já possui/i,
    );

    // Agora remarcar para horário livre no Box 2 (15:00-17:00)
    await detailPanel.getByLabel("Box").selectOption(seedA.boxes.box2);
    await detailPanel.getByLabel("Hora de início").fill("15:00");
    await detailPanel.getByLabel("Hora de término").fill("17:00");
    await detailPanel.getByRole("button", { name: "Salvar horário" }).click();
    await expect(page.locator(".agenda-status-banner[role='status']")).toContainText(/remarcado/i);
    await expect(detailPanel).toContainText("15:00–17:00");

    // Registrar falta
    await detailPanel.getByRole("button", { name: "Registrar falta" }).click();
    const noShowRegion = detailPanel.getByRole("region", { name: "Confirmar registro de falta" });
    await expect(noShowRegion).toBeVisible();
    await noShowRegion.getByRole("button", { name: "Confirmar falta" }).click();
    await expect(detailPanel).toContainText("Falta");

    // 7b. Visão Dia: paridade teclado/toque de Remarcar + drag-and-drop com conflito 409 (rollback) e remarcação válida persistida
    const draggableCard = dayGrid.locator('button.agenda-card[data-draggable="true"]', {
      hasText: /Pré-lavagem snow foam/i,
    });
    await expect(draggableCard).toBeVisible();
    await draggableCard.click();
    await expect(detailPanel).toContainText("Box 3");
    await expect(detailPanel).toContainText("09:00–11:00");

    // Paridade teclado & toque no botão Remarcar (>= 44px + Enter abre formulário inline)
    const remarcarBtn = detailPanel.getByRole("button", { name: "Remarcar" });
    expect((await remarcarBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await remarcarBtn.focus();
    await page.keyboard.press("Enter");
    await expect(detailPanel.getByRole("heading", { name: "Remarcar horário" })).toBeVisible();
    await detailPanel.getByRole("button", { name: "Cancelar" }).click();

    const dragCardToSlot = async (boxId: string, startTime: string, expectedStatus: number) => {
      await draggableCard.scrollIntoViewIfNeeded();
      const targetCell = dayGrid.locator(
        `.agenda-slot-cell[data-box-id="${boxId}"][data-start-time="${startTime}"]`,
      );
      await targetCell.scrollIntoViewIfNeeded();
      const cardBox = await draggableCard.boundingBox();
      const targetBox = await targetCell.boundingBox();
      expect(cardBox).not.toBeNull();
      expect(targetBox).not.toBeNull();
      const startX = cardBox!.x + cardBox!.width / 2;
      const startY = cardBox!.y + cardBox!.height / 2;
      const endX = targetBox!.x + targetBox!.width / 2;
      const endY = targetBox!.y + targetBox!.height / 2;

      const patchPromise = page.waitForResponse(
        res =>
          res.request().method() === "PATCH" &&
          res.url().includes(`/api/v1/organizations/${orgA}/agenda/`),
      );
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(endX, endY, { steps: 12 });
      await page.mouse.up();
      const patchRes = await patchPromise;
      expect(patchRes.status()).toBe(expectedStatus);
    };

    const gridBefore = await dayGrid.boundingBox();
    const originalRect = await draggableCard.boundingBox();
    expect(gridBefore).not.toBeNull();
    expect(originalRect).not.toBeNull();

    // Arraste para slot ocupado (Box 3 às 13:00 — bloqueio) -> 409 + rollback visual + alerta em português
    await dragCardToSlot(seedA.boxes.box3, "13:00", 409);
    await expect(page.locator(".agenda-status-banner[role='alert']")).toContainText(
      /conflito de horário: este box já está ocupado/i,
    );
    await expect(detailPanel).toContainText("Box 3");
    await expect(detailPanel).toContainText("09:00–11:00");
    await expect(
      dayGrid.getByRole("group", { name: "Box 3" }).locator("button.agenda-card", {
        hasText: /Pré-lavagem snow foam/i,
      }),
    ).toBeVisible();
    const gridAfter = await dayGrid.boundingBox();
    const rolledBackRect = await draggableCard.boundingBox();
    expect(gridAfter).not.toBeNull();
    expect(rolledBackRect).not.toBeNull();
    expect(
      Math.abs((rolledBackRect!.x - gridAfter!.x) - (originalRect!.x - gridBefore!.x)),
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs((rolledBackRect!.y - gridAfter!.y) - (originalRect!.y - gridBefore!.y)),
    ).toBeLessThanOrEqual(2);

    // Arraste para slot livre (Box 2 às 10:00) -> preserva duração de 2h (10:00–12:00) e persiste após reload
    await dragCardToSlot(seedA.boxes.box2, "10:00", 200);
    await expect(page.locator(".agenda-status-banner[role='status']")).toContainText(
      /horário remarcado para Box 2 às 10:00/i,
    );
    await expect(detailPanel).toContainText("Box 2");
    await expect(detailPanel).toContainText("10:00–12:00");

    await page.reload();
    await expect(detailPanel).toContainText("Box 2");
    await expect(detailPanel).toContainText("10:00–12:00");
    await expect(
      dayGrid.getByRole("group", { name: "Box 2" }).locator("button.agenda-card", {
        hasText: /Pré-lavagem snow foam/i,
      }),
    ).toBeVisible();

    // 8. Fluxo "Reservar box" a partir de orçamento aprovado em Orçamentos (StudioQuotes)
    await page.goto(`/app/sales/proposals?organization=${orgA}&mode=quotes&id=${seedA.quotes.approved}`);
    await expect(page.getByRole("heading", { name: "Vitrificação 9H Porsche 911" })).toBeVisible();
    await page.getByRole("link", { name: "Reservar box" }).click();
    await expect(page).toHaveURL(new RegExp(`/app/agenda\\?.*quote=${seedA.quotes.approved}`));
    await expect(resDialog).toBeVisible();
    await expect(resDialog.locator("#res-contact")).toHaveValue(seedA.contacts.marina);
    await expect(resDialog.locator("#res-asset")).toHaveValue(seedA.assets.porsche);
    await expect(resDialog.locator("#res-service")).toHaveValue(seedA.services.vitrificacao);
    await expect(resDialog.locator("#res-description")).toHaveValue(/Descontaminação/);
    // Criar reserva vinculada ao orçamento aprovado no dia 23/12-24/12 no Box 2
    await resDialog.locator("#res-box").selectOption(seedA.boxes.box2);
    await resDialog.locator("#res-start-date").fill(thirdDate);
    await resDialog.locator("#res-start-time").fill("08:00");
    await expect(resDialog.locator("#res-end-date")).toHaveValue("2026-12-24");
    await resDialog.getByRole("button", { name: "Criar reserva" }).click();
    await expect(resDialog).toBeHidden();
    await expect(detailPanel).toContainText("Porsche 911 Carrera");
    await expect(detailPanel).toContainText("Aprovado");
    await expect(page).toHaveURL(/[?&]reservationId=[0-9a-f-]{36}/);
    await page.reload();
    await expect(detailPanel).toContainText("Porsche 911 Carrera");
    await expect(detailPanel).toContainText("Aprovado");

    // 9. Concorrência: 2 POSTs HTTP simultâneos para o mesmo box e intervalo -> exatamente [201, 409]
    const concurrentPayload = {
      kind: "reservation",
      resource_id: seedA.boxes.box3,
      starts_at: "2026-12-25T10:00:00-03:00",
      ends_at: "2026-12-25T12:00:00-03:00",
      contact_id: seedA.contacts.rafael,
      asset_id: seedA.assets.bmw,
      service_id: seedA.services.lavagem,
      service_description: "Teste de concorrência simultânea no Box 3.",
      operational_notes: "",
      initial_status: "pending_confirmation",
    };
    const [raceA, raceB] = await Promise.all([
      page.request.post(`${api}/${orgA}/agenda`, { headers, data: concurrentPayload }),
      page.request.post(`${api}/${orgA}/agenda`, { headers, data: concurrentPayload }),
    ]);
    expect([raceA.status(), raceB.status()].sort((a, b) => a - b)).toEqual([201, 409]);
    const conflictResponse = raceA.status() === 409 ? raceA : raceB;
    const conflictJson = await conflictResponse.json();
    expect(conflictJson.error.code).toBe("slot_conflict");
    expect(conflictJson.error.message).toMatch(/box|horário|ocupad|conflit/i);

    // 10. Isolamento entre estúdios (Studio B recebe 404/403 nas rotas de Studio A)
    expect(
      (await studioBPage.request.get(`${api}/${orgA}/agenda?date=${targetDate}`)).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.post(`${api}/${orgA}/agenda`, {
          headers,
          data: concurrentPayload,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.get(`${api}/${orgA}/agenda/${seedA.reservations.multiDay}`)
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.patch(`${api}/${orgA}/agenda/${seedA.reservations.multiDay}`, {
          headers,
          data: { action: "cancel", expected_revision: 1, note: "Invasão" },
        })
      ).status(),
    ).toBe(404);
    expect(orgB).not.toBe(orgA);

    // 11. Workspace sem segmento não vaza Agenda por box na navegação
    await nonSegmentPage.goto(`/app?organization=${orgNonSegment}`);
    const nonSegmentNav = nonSegmentPage.getByRole("navigation", { name: "Workspace", exact: true });
    await expect(nonSegmentNav).toHaveCount(0);
    await nonSegmentPage.goto(`/app/agenda?organization=${orgNonSegment}`);
    await expect(
      nonSegmentPage.getByText(/quando a equipe Saints ativar o acesso/i),
    ).toBeVisible();

    // 12. Responsividade 390x844 (mobile agrupado por box, zero scroll horizontal, alvos >= 44px, Axe 0 violações)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/app/agenda?organization=${orgA}&date=${targetDate}`);
    await expect(page.locator(".agenda-mobile-list")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);

    const mobilePrimaryBtn = page.getByRole("button", { name: "Nova reserva" });
    expect((await mobilePrimaryBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const mobileAddBtn = page.locator(".agenda-mobile-add").first();
    expect((await mobileAddBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const mobileSegmentedBtn = page
      .getByRole("group", { name: "Alternar visualização da agenda" })
      .getByRole("button", { name: "Semana" });
    expect((await mobileSegmentedBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    await capture(page, "agenda-mobile-390.png");
  } finally {
    await Promise.all([studioBContext.close(), nonSegmentContext.close()]);
  }
});
