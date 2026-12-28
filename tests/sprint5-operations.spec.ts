import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const OPEN_STUDIO_ORG_ID = "00000000-0000-4000-8000-000000000201";
const FOREIGN_ORG_ID = "00000000-0000-4000-8000-000000000999";

const BOXES = {
  box1: "10000000-0000-4000-8000-000000000001",
  box2: "10000000-0000-4000-8000-000000000002",
  box3: "10000000-0000-4000-8000-000000000003",
};
const SERVICES = {
  lavagem: "20000000-0000-4000-8000-000000000003",
};
const CONTACTS = {
  rafael: "30000000-0000-4000-8000-000000000001",
  mariana: "30000000-0000-4000-8000-000000000004",
};
const VEHICLES = {
  bmw: "40000000-0000-4000-8000-000000000001",
  audi: "40000000-0000-4000-8000-000000000004",
};

const JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const WEBP_1X1 = Buffer.from(
  "UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
  "base64",
);

test("Sprint 5 Open-Studio: checklist fotográfico, retorno inteligente WhatsApp, isolamento de fotos e a11y", async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(90_000);
  const isChrome = info.project.name === "Chrome";
  const boxName = isChrome ? "Box 1" : "Box 3";
  const attendanceId = isChrome
    ? "70000000-0000-4000-8000-000000000001"
    : "70000000-0000-4000-8000-000000000002";
  const returnClient = isChrome
    ? { name: "Rafael Mendes", vehicle: "BMW 320i", plate: "ABC4D21", phone: "5527997995181" }
    : { name: "Mariana Costa", vehicle: "Audi Q3", plate: "JKL2M10", phone: "5527999778899" };

  // Rastrear qualquer disparo automático para wa.me / whatsapp
  const autoWhatsAppRequests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("wa.me") || req.url().includes("whatsapp")) {
      autoWhatsAppRequests.push(req.url());
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });

  // Garantir estado limpo de fotos deste attendance antes de iniciar
  const cleanupPhotos = async () => {
    const snapRes = await page.request.get(`/api/v1/organizations/${OPEN_STUDIO_ORG_ID}/today`);
    if (!snapRes.ok()) return;
    const snapJson = await snapRes.json();
    const att = snapJson.data?.boxes
      ?.flatMap((box: { entries: Array<{ attendance: { id: string; photos?: Array<{ id: string }> } | null }> }) => box.entries)
      ?.find((entry: { attendance: { id: string } | null }) => entry.attendance?.id === attendanceId)?.attendance;
    for (const photo of att?.photos ?? []) {
      await page.request.delete(
        `/api/v1/organizations/${OPEN_STUDIO_ORG_ID}/today/${attendanceId}/photos/${photo.id}`,
        { headers: { Origin: baseURL! } },
      );
    }
  };
  await cleanupPhotos();

  await page.goto(`/app?organization=${OPEN_STUDIO_ORG_ID}`);

  const boxCard = page
    .locator("article.today-box-card", { hasText: boxName })
    .locator(".today-entry", { hasText: returnClient.vehicle });
  await expect(boxCard).toBeVisible();

  // R1: Expandir checklist fotográfico
  const checklistToggle = boxCard.getByRole("button", { name: /Checklist fotográfico/i });
  expect((await checklistToggle.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await checklistToggle.click();
  await expect(checklistToggle).toHaveAttribute("aria-expanded", "true");

  const fileInputs = boxCard.locator('input[type="file"]');
  await expect(fileInputs).toHaveCount(2);

  // Rejeição de MIME inválido e arquivo > 5 MB
  await fileInputs.nth(0).setInputFiles({
    name: "invalido.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("nao-e-imagem"),
  });
  await expect(boxCard.locator(".today-checklist [role='alert']")).toContainText(
    "Envie apenas imagens JPEG, PNG ou WebP.",
  );

  await fileInputs.nth(0).setInputFiles({
    name: "grande.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(5_242_881, 0xff),
  });
  await expect(boxCard.locator(".today-checklist [role='alert']")).toContainText(
    "A foto excede o limite de 5 MB.",
  );

  // Upload entrada (JPEG) e entrega (PNG + WebP)
  await fileInputs.nth(0).setInputFiles({
    name: "entrada-frente.jpg",
    mimeType: "image/jpeg",
    buffer: JPEG_1X1,
  });
  await expect(boxCard.locator(".today-checklist [role='status']")).toContainText(
    "Foto de entrada adicionada ao checklist.",
  );

  await fileInputs.nth(1).setInputFiles({
    name: "entrega-lateral.png",
    mimeType: "image/png",
    buffer: PNG_1X1,
  });
  await expect(boxCard.locator(".today-checklist [role='status']")).toContainText(
    "Foto de entrega adicionada ao checklist.",
  );

  await fileInputs.nth(1).setInputFiles({
    name: "entrega-traseira.webp",
    mimeType: "image/webp",
    buffer: WEBP_1X1,
  });
  await expect(boxCard.locator(".today-checklist-phase-count").nth(1)).toHaveText("2/6");

  // Salvar notas de avarias pré-existentes e consentimento para divulgação
  await boxCard
    .getByLabel("Avarias pré-existentes")
    .fill(`Avaria registrada (${info.project.name}): micro-risco no capô.`);
  await boxCard
    .getByLabel("Cliente autorizou uso das fotos para divulgação do estúdio")
    .check();

  const saveChecklistBtn = boxCard.getByRole("button", { name: "Salvar checklist" });
  expect((await saveChecklistBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await saveChecklistBtn.click();
  await expect(boxCard.locator(".today-checklist [role='status']")).toContainText(
    "Checklist atualizado.",
  );

  // Verificar carregamento das miniaturas locais assinadas e rota fail-closed
  const thumbs = boxCard.locator(".today-checklist-thumb");
  await expect(thumbs).toHaveCount(3);
  const loadedAll = await thumbs.evaluateAll(imgs =>
    imgs.every(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0),
  );
  expect(loadedAll).toBe(true);

  const firstSrc = await thumbs.first().getAttribute("src");
  expect(firstSrc).toBeTruthy();
  const parsedUrl = new URL(firstSrc!, baseURL!);
  const photoPathOnly = parsedUrl.pathname;

  // Sem sig/exp -> 403; sig adulterado -> 403; cross-org -> 404
  expect((await page.request.get(photoPathOnly)).status()).toBe(403);
  const tamperedUrl = new URL(parsedUrl.href);
  tamperedUrl.searchParams.set("sig", `${tamperedUrl.searchParams.get("sig")}x`);
  expect((await page.request.get(tamperedUrl.pathname + tamperedUrl.search)).status()).toBe(403);
  const crossOrgPath = photoPathOnly.replace(OPEN_STUDIO_ORG_ID, FOREIGN_ORG_ID);
  expect((await page.request.get(crossOrgPath + parsedUrl.search)).status()).toBe(404);

  // Remover uma foto e conferir atualização
  await boxCard.getByRole("button", { name: "Remover" }).first().click();
  await expect(thumbs).toHaveCount(2);

  // R2: Retorno inteligente no WhatsApp (rascunho editável, restaurar rascunho, wa.me manual, zero disparo automático)
  const returnsPanel = page.locator("#lista-retorno-manual");
  const returnItem = returnsPanel.locator("li.returns-item", { hasText: returnClient.vehicle });
  await expect(returnItem).toBeVisible();

  const whatsAppBtn = returnItem.getByRole("button", { name: "Contatar no WhatsApp" });
  expect((await whatsAppBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await whatsAppBtn.click();

  const draftField = returnItem.getByLabel("Mensagem para o WhatsApp");
  await expect(draftField).toBeVisible();
  await expect(draftField).toHaveValue(new RegExp(returnClient.name));
  await expect(draftField).toHaveValue(new RegExp(returnClient.vehicle));
  await expect(draftField).toHaveValue(new RegExp(returnClient.plate));
  await expect(draftField).toHaveValue(/Manutenção de Vitrificação/);
  await expect(draftField).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
  await expect(draftField).toHaveValue(/Sugestão \(ciclo de 90 dias\):/i);

  const initialDraft = await draftField.inputValue();
  await draftField.fill("Mensagem customizada manualmente pela recepção.");
  await returnItem.getByRole("button", { name: "Restaurar rascunho" }).click();
  await expect(draftField).toHaveValue(initialDraft);

  const customMsg = `Olá ${returnClient.name}! Revisão do ${returnClient.vehicle} (${returnClient.plate}).`;
  await draftField.fill(customMsg);
  const waLink = returnItem.getByRole("link", { name: "Abrir WhatsApp" });
  await expect(waLink).toHaveAttribute(
    "href",
    `https://wa.me/${returnClient.phone}?text=${encodeURIComponent(customMsg)}`,
  );
  await expect(waLink).toHaveAttribute("target", "_blank");
  await expect(waLink).toHaveAttribute("rel", /noopener/);
  expect(autoWhatsAppRequests).toEqual([]);

  // R4: Responsividade (1440px, 768px, 390px) + Axe 0 violações em main + alvos >= 44px
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  }

  // Limpar fotos residuais deste teste no atendimento para manter estado limpo
  while ((await boxCard.getByRole("button", { name: "Remover" }).count()) > 0) {
    await boxCard.getByRole("button", { name: "Remover" }).first().click();
  }
  expect(attendanceId).toBeTruthy();
});

test("Sprint 5 Open-Studio: Agenda visão Dia drag-and-drop desktop/tablet, conflito 409 com rollback e paridade Remarcar", async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(90_000);
  const headers = { Origin: baseURL! };
  const isChrome = info.project.name === "Chrome";
  const testDate = isChrome ? "2031-05-10" : "2031-05-12";
  const contactId = isChrome ? CONTACTS.rafael : CONTACTS.mariana;
  const assetId = isChrome ? VEHICLES.bmw : VEHICLES.audi;
  const targetVehicleText = isChrome ? /BMW 320i · ABC4D21/ : /Audi Q3 · JKL2M10/;

  // Semear duas reservas isoladas nesta data futura (Box 2 13:00-15:00 ocupada + Box 3 09:00-11:00 arrastável)
  const createSeed = async (resourceId: string, startTime: string, endTime: string, desc: string) => {
    const res = await page.request.post(`/api/v1/organizations/${OPEN_STUDIO_ORG_ID}/agenda`, {
      headers,
      data: {
        kind: "reservation",
        resource_id: resourceId,
        starts_at: `${testDate}T${startTime}:00-03:00`,
        ends_at: `${testDate}T${endTime}:00-03:00`,
        contact_id: contactId,
        asset_id: assetId,
        service_id: SERVICES.lavagem,
        service_description: desc,
        operational_notes: "",
        initial_status: "confirmed",
      },
    });
    expect(res.status()).toBe(201);
  };

  await createSeed(BOXES.box2, "13:00", "15:00", `Reserva ocupada ${info.project.name}`);
  await createSeed(BOXES.box3, "09:00", "11:00", `Reserva arrastável ${info.project.name}`);

  await page.emulateMedia({ reducedMotion: "reduce" });

  const dragCardToSlot = async (
    card: ReturnType<typeof page.locator>,
    dayGrid: ReturnType<typeof page.locator>,
    boxId: string,
    startTime: string,
    expectedStatus: number,
  ) => {
    await card.scrollIntoViewIfNeeded();
    const targetCell = dayGrid.locator(
      `.agenda-slot-cell[data-box-id="${boxId}"][data-start-time="${startTime}"]`,
    );
    await targetCell.scrollIntoViewIfNeeded();
    const cardBox = await card.boundingBox();
    const targetBox = await targetCell.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    const patchPromise = page.waitForResponse(
      res =>
        res.request().method() === "PATCH" &&
        res.url().includes(`/api/v1/organizations/${OPEN_STUDIO_ORG_ID}/agenda/`),
    );
    await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(targetBox!.x + targetBox!.width / 2, targetBox!.y + targetBox!.height / 2, {
      steps: 12,
    });
    await page.mouse.up();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(expectedStatus);
  };

  // 1. Desktop (1440x900): conflito 409 com rollback + drag válido + paridade teclado/toque de Remarcar
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/app/agenda?organization=${OPEN_STUDIO_ORG_ID}&date=${testDate}`);

  const dayGrid = page.locator(".agenda-board-desktop");
  const detailPanel = page.locator(".agenda-detail-panel");
  const draggableCard = dayGrid.locator('button.agenda-card[data-draggable="true"]', {
    hasText: `Reserva arrastável ${info.project.name}`,
  });
  await expect(draggableCard).toBeVisible();
  await draggableCard.click();
  await expect(detailPanel).toContainText("Box 3");
  await expect(detailPanel).toContainText("09:00–11:00");

  // Paridade teclado & toque no botão Remarcar
  const remarcarBtn = detailPanel.getByRole("button", { name: "Remarcar" });
  expect((await remarcarBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await remarcarBtn.focus();
  await page.keyboard.press("Enter");
  await expect(detailPanel.getByRole("heading", { name: "Remarcar horário" })).toBeVisible();
  await detailPanel.getByRole("button", { name: "Cancelar" }).click();

  // Conflito 409 ao soltar em Box 2 às 13:00 -> rollback visual imediato + alerta em português
  const gridBoxBefore = await dayGrid.boundingBox();
  const rectBeforeConflict = await draggableCard.boundingBox();
  expect(gridBoxBefore).not.toBeNull();
  expect(rectBeforeConflict).not.toBeNull();
  await dragCardToSlot(draggableCard, dayGrid, BOXES.box2, "13:00", 409);
  await expect(page.locator(".agenda-status-banner[role='alert']")).toContainText(
    /conflito de horário: este box já está ocupado/i,
  );
  await expect(detailPanel).toContainText("Box 3");
  await expect(detailPanel).toContainText("09:00–11:00");
  await expect(
    dayGrid.getByRole("group", { name: "Box 3" }).locator("button.agenda-card", {
      hasText: `Reserva arrastável ${info.project.name}`,
    }),
  ).toBeVisible();
  const gridBoxAfter = await dayGrid.boundingBox();
  const rectAfterRollback = await draggableCard.boundingBox();
  expect(gridBoxAfter).not.toBeNull();
  expect(rectAfterRollback).not.toBeNull();
  const relBeforeX = rectBeforeConflict!.x - gridBoxBefore!.x;
  const relBeforeY = rectBeforeConflict!.y - gridBoxBefore!.y;
  const relAfterX = rectAfterRollback!.x - gridBoxAfter!.x;
  const relAfterY = rectAfterRollback!.y - gridBoxAfter!.y;
  expect(Math.abs(relAfterX - relBeforeX)).toBeLessThanOrEqual(2);
  expect(Math.abs(relAfterY - relBeforeY)).toBeLessThanOrEqual(2);

  // Drag válido para Box 2 às 10:00 -> preserva duração (10:00–12:00) e persiste após reload
  await dragCardToSlot(draggableCard, dayGrid, BOXES.box2, "10:00", 200);
  await expect(page.locator(".agenda-status-banner[role='status']")).toContainText(
    /horário remarcado para Box 2.*às 10:00/i,
  );
  await expect(detailPanel).toContainText("Box 2");
  await expect(detailPanel).toContainText("10:00–12:00");
  await page.reload();
  await expect(detailPanel).toContainText("Box 2");
  await expect(detailPanel).toContainText("10:00–12:00");
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);

  // 2. Tablet (820x1024): grade diária visível + drag válido para Box 1 às 10:00 + zero overflow + Axe
  await page.setViewportSize({ width: 820, height: 1024 });
  await expect(dayGrid).toBeVisible();
  await expect(draggableCard).toContainText(targetVehicleText);
  await dragCardToSlot(draggableCard, dayGrid, BOXES.box1, "10:00", 200);
  await expect(detailPanel).toContainText("Box 1");
  await expect(detailPanel).toContainText("10:00–12:00");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
});
