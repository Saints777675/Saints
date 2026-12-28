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

type SeedTodayResponse = {
  org: string;
  date: string;
  boxes: { box1: string; box2: string; box3: string };
  services: { lavagem: string; polimento: string; vitrificacao: string };
  contacts: { marina: string; rafael: string; camila: string };
  assets: { porsche: string; bmw: string; audi: string };
  reservations: { confirmed1: string; confirmed2: string; historical: string };
  attendances: { historical: string };
  returns: { pending: string };
};

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);
const WEBP_1X1 = Buffer.from(
  "UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
  "base64",
);

test("operação do dia Hoje, fluxo de atendimento, entrega com próxima manutenção/justificativa, retorno manual WhatsApp, isolamento, a11y e responsividade", async ({
  page,
  browser,
  request,
  baseURL,
}, info) => {
  test.setTimeout(180_000);
  const viewerContext = await browser.newContext();
  const studioBContext = await browser.newContext();
  const nonSegmentContext = await browser.newContext();
  const viewerPage = await viewerContext.newPage();
  const studioBPage = await studioBContext.newPage();
  const nonSegmentPage = await nonSegmentContext.newPage();
  const headers = { Origin: baseURL! };
  const screenshotDir = process.env.SAINTS_TODAY_SCREENSHOT_DIR;

  const capture = async (target: Page, filename: string) => {
    await target.screenshot({ path: info.outputPath(filename), fullPage: true });
    if (screenshotDir) {
      await target.screenshot({ path: path.join(screenshotDir, filename), fullPage: true });
    }
  };

  // Rastrear qualquer requisição de saída inesperada para wa.me (confirmar zero disparo automático)
  const externalRequests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("wa.me") || req.url().includes("whatsapp")) {
      externalRequests.push(req.url());
    }
  });

  try {
    const ownerAEmail = `essential-${randomUUID()}@saints.example`;
    const viewerAEmail = `essential-${randomUUID()}@saints.example`;
    const ownerBEmail = `essential-${randomUUID()}@saints.example`;
    const nonSegmentEmail = `essential-${randomUUID()}@saints.example`;

    const orgA = await createAccount(page, request, ownerAEmail, "Studio Prime Fictício");
    await createAccount(viewerPage, request, viewerAEmail, "Espaço Viewer Fictício");
    const orgB = await createAccount(studioBPage, request, ownerBEmail, "Studio Isolado Fictício");
    const orgNonSegment = await createAccount(
      nonSegmentPage,
      request,
      nonSegmentEmail,
      "Empresa Genérica Fictícia",
    );

    const seedARes = await request.post(`${provider}/test/seed-today`, {
      data: { email: ownerAEmail, viewerEmail: viewerAEmail },
    });
    expect(seedARes.ok()).toBe(true);
    const seedA = (await seedARes.json()) as SeedTodayResponse;
    expect(seedA.org).toBe(orgA);

    const seedBRes = await request.post(`${provider}/test/seed-today`, {
      data: { email: ownerBEmail },
    });
    expect(seedBRes.ok()).toBe(true);
    expect(orgB).not.toBe(orgA);

    // 1. Tela Hoje padrão em /app (1440x900): reservas confirmadas sob seus boxes com service_description
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/app?organization=${orgA}`);

    await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Veículos por box", exact: true })).toBeVisible();

    const box1Card = page.locator("article.today-box-card", { hasText: "Box 1" });
    const box2Card = page.locator("article.today-box-card", { hasText: "Box 2" });
    const box3Card = page.locator("article.today-box-card", { hasText: "Box 3" });

    await expect(box1Card).toContainText("Porsche 911 Carrera");
    await expect(box1Card).toContainText("ABC1D23");
    await expect(box1Card).toContainText(
      "Descontaminação de pintura, correção em 2 etapas e proteção cerâmica 9H.",
    );
    await expect(box1Card).toContainText("Confirmado (aguardando chegada)");
    await expect(box1Card).toContainText("Registre a chegada para liberar o checklist fotográfico.");

    await expect(box2Card).toContainText("BMW M3 Competition");
    await expect(box2Card).toContainText("DEF4G56");
    await expect(box2Card).toContainText(
      "Lavagem técnica detalhada com limpeza de rodas e acabamento interno.",
    );

    await expect(box3Card).toContainText("Box livre");

    // 2. Avançar Box 1 até Em execução e Box 2 até Pronto para entrega (estado rico para captura 1440px)
    // Box 1: Chegada -> Em execução
    await box1Card.getByRole("button", { name: "Registrar chegada" }).click();
    await expect(box1Card).toContainText("Chegada registrada");
    await expect(box1Card.locator(".today-step-time")).toHaveCount(1);

    await box1Card.getByRole("button", { name: "Iniciar execução" }).click();
    await expect(box1Card).toContainText("Em execução");
    await expect(box1Card.locator(".today-step-time")).toHaveCount(2);

    // Box 2: Chegada -> Em execução -> Pronto para entrega
    await box2Card.getByRole("button", { name: "Registrar chegada" }).click();
    await expect(box2Card).toContainText("Chegada registrada");
    await box2Card.getByRole("button", { name: "Iniciar execução" }).click();
    await expect(box2Card).toContainText("Em execução");
    await box2Card.getByRole("button", { name: "Marcar pronto para entrega" }).click();
    await expect(box2Card).toContainText("Pronto para entrega");
    await expect(box2Card.locator(".today-step-time")).toHaveCount(3);

    // Barra de entrega visível para BMW M3 Competition (DEF4G56)
    const deliveryBar = page.locator("section.today-delivery-bar");
    await expect(deliveryBar).toBeVisible();
    await expect(deliveryBar).toContainText("BMW M3 Competition (DEF4G56)");

    // Auditoria Axe + zero scroll horizontal + captura hoje-1440.png
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await capture(page, "hoje-1440.png");

    // 3. Capturar Mobile 390x844 enquanto há boxes ativos + barra de entrega + retornos
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);

    // Verificar alvos de toque >= 44px no mobile
    const mobileAdvanceBtn = box1Card.getByRole("button", { name: "Marcar pronto para entrega" });
    expect((await mobileAdvanceBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const mobileDeliveryBtn = deliveryBar.getByRole("button", {
      name: "Concluir entrega e salvar retorno manual",
    });
    expect((await mobileDeliveryBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const mobileDateInput = deliveryBar.locator('input[name="next_maintenance_on"]');
    expect((await mobileDateInput.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const mobileFilterBtn = page
      .locator(".returns-filter-bar")
      .getByRole("button", { name: /Abertos/ });
    expect((await mobileFilterBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    await capture(page, "hoje-mobile-390.png");

    // Voltar para 1440x900 para completar checklist fotográfico, entrega e retornos
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3b. R1 Checklist fotográfico no Box 1: validações, upload JPEG/PNG/WebP, notas, consentimento, reload e remoção
    const todaySnapshotBeforeChecklist = await (
      await page.request.get(`${api}/${orgA}/today?date=${seedA.date}`)
    ).json();
    const box1EntryBeforeChecklist = todaySnapshotBeforeChecklist.data.boxes
      .flatMap((box: { entries: Array<{ reservation_id: string; attendance: { id: string } | null }> }) => box.entries)
      .find((entry: { reservation_id: string }) => entry.reservation_id === seedA.reservations.confirmed1);
    expect(box1EntryBeforeChecklist?.attendance?.id).toBeTruthy();
    const porscheAttendanceId = box1EntryBeforeChecklist.attendance.id as string;

    const checklistToggle = box1Card.getByRole("button", { name: /Checklist fotográfico/i });
    await checklistToggle.click();
    await expect(checklistToggle).toHaveAttribute("aria-expanded", "true");

    const fileInputs = box1Card.locator('input[type="file"]');
    await expect(fileInputs).toHaveCount(2);

    // Rejeição de tipo inválido e arquivo > 5 MB na UI
    await fileInputs.nth(0).setInputFiles({
      name: "arquivo.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("texto invalido"),
    });
    await expect(box1Card.locator(".today-checklist [role='alert']")).toContainText(
      "Envie apenas imagens JPEG, PNG ou WebP.",
    );

    await fileInputs.nth(0).setInputFiles({
      name: "grande.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(5_242_881, 0xff),
    });
    await expect(box1Card.locator(".today-checklist [role='alert']")).toContainText(
      "A foto excede o limite de 5 MB.",
    );

    // Rejeição no servidor de MIME falsificado (magic bytes não conferem -> 415)
    const spoofedUpload = await page.request.post(
      `${api}/${orgA}/today/${porscheAttendanceId}/photos`,
      {
        headers,
        multipart: {
          phase: "entrada",
          file: {
            name: "falso.jpg",
            mimeType: "image/jpeg",
            buffer: Buffer.from("<html>spoof</html>"),
          },
        },
      },
    );
    expect(spoofedUpload.status()).toBe(415);

    // Upload válido JPEG (entrada), PNG (entrada) e WebP (entrega)
    await fileInputs.nth(0).setInputFiles({
      name: "parachoque-entrada.jpg",
      mimeType: "image/jpeg",
      buffer: JPEG_1X1,
    });
    await expect(box1Card.locator(".today-checklist [role='status']")).toContainText(
      "Foto de entrada adicionada ao checklist.",
    );

    await fileInputs.nth(0).setInputFiles({
      name: "roda-entrada.png",
      mimeType: "image/png",
      buffer: PNG_1X1,
    });
    await expect(box1Card.locator(".today-checklist-phase-count").nth(0)).toHaveText("2/6");

    await fileInputs.nth(1).setInputFiles({
      name: "entrega-brilho.webp",
      mimeType: "image/webp",
      buffer: WEBP_1X1,
    });
    await expect(box1Card.locator(".today-checklist [role='status']")).toContainText(
      "Foto de entrega adicionada ao checklist.",
    );
    await expect(box1Card.locator(".today-checklist-phase-count").nth(1)).toHaveText("1/6");

    // Notas de avarias pré-existentes + consentimento para divulgação
    await box1Card
      .getByLabel("Avarias pré-existentes")
      .fill("Risco superficial no para-choque dianteiro direito.");
    await box1Card
      .getByLabel("Cliente autorizou uso das fotos para divulgação do estúdio")
      .check();
    await box1Card.getByRole("button", { name: "Salvar checklist" }).click();
    await expect(box1Card.locator(".today-checklist [role='status']")).toContainText(
      "Checklist atualizado.",
    );

    // Recarregar página e verificar persistência, carregamento das imagens e remoção de 1 foto
    await page.reload();
    await box1Card.getByRole("button", { name: /Checklist fotográfico/i }).click();
    await expect(box1Card.getByLabel("Avarias pré-existentes")).toHaveValue(
      "Risco superficial no para-choque dianteiro direito.",
    );
    await expect(
      box1Card.getByLabel("Cliente autorizou uso das fotos para divulgação do estúdio"),
    ).toBeChecked();
    await expect(box1Card.locator(".today-checklist-thumb")).toHaveCount(3);
    const loadedThumbs = await box1Card.locator(".today-checklist-thumb").evaluateAll(imgs =>
      imgs.every(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0),
    );
    expect(loadedThumbs).toBe(true);

    const snapshotWithPhotos = await (
      await page.request.get(`${api}/${orgA}/today?date=${seedA.date}`)
    ).json();
    const porscheAttWithPhotos = snapshotWithPhotos.data.boxes
      .flatMap((box: { entries: Array<{ reservation_id: string; attendance: { id: string; photos: Array<{ id: string }> } | null }> }) => box.entries)
      .find((entry: { reservation_id: string }) => entry.reservation_id === seedA.reservations.confirmed1)?.attendance;
    expect(porscheAttWithPhotos?.photos?.length).toBe(3);
    const persistedPhotoId = porscheAttWithPhotos.photos[0].id as string;

    // Remover uma foto pela UI (deixando 2 fotos para conferência do Viewer)
    await box1Card.getByRole("button", { name: "Remover" }).first().click();
    await expect(box1Card.locator(".today-checklist-thumb")).toHaveCount(2);
    const remainingPhotoId = (
      await (await page.request.get(`${api}/${orgA}/today?date=${seedA.date}`)).json()
    ).data.boxes
      .flatMap((box: { entries: Array<{ reservation_id: string; attendance: { photos: Array<{ id: string }> } | null }> }) => box.entries)
      .find((entry: { reservation_id: string }) => entry.reservation_id === seedA.reservations.confirmed1)
      .attendance.photos[0].id as string;
    expect(remainingPhotoId).not.toBe(persistedPhotoId);

    // 4. Bloqueio de entrega sem data e sem justificativa (validação de UI + API 422 direta)
    const todaySnapshotBeforeDelivery = await (
      await page.request.get(`${api}/${orgA}/today?date=${seedA.date}`)
    ).json();
    const box2Entry = todaySnapshotBeforeDelivery.data.boxes
      .flatMap((box: { entries: Array<{ reservation_id: string; attendance: { id: string; revision: number } | null }> }) => box.entries)
      .find((entry: { reservation_id: string }) => entry.reservation_id === seedA.reservations.confirmed2);
    expect(box2Entry?.attendance?.id).toBeTruthy();
    const bmwAttendanceId = box2Entry.attendance.id as string;
    const bmwRevision = box2Entry.attendance.revision as number;

    // 4a. Validação na UI: limpar data de próxima manutenção e tentar concluir
    await deliveryBar.locator('input[name="next_maintenance_on"]').fill("");
    await deliveryBar
      .getByRole("button", { name: "Concluir entrega e salvar retorno manual" })
      .click();
    await expect(deliveryBar.getByRole("alert")).toContainText(
      "Informe a data da próxima manutenção ou registre uma justificativa explícita.",
    );

    // 4b. API direta 422 maintenance_date_required
    const apiBlockedDelivery = await page.request.patch(
      `${api}/${orgA}/today/${bmwAttendanceId}`,
      {
        headers,
        data: {
          expected_revision: bmwRevision,
          next_stage: "delivered",
          next_maintenance_on: null,
          skip_maintenance_reason: "   ",
        },
      },
    );
    expect(apiBlockedDelivery.status()).toBe(422);
    const blockedBody = await apiBlockedDelivery.json();
    expect(blockedBody.error.code).toBe("maintenance_date_required");

    // 5. Entrega do BMW (Box 2) com justificativa explícita ("Sem próxima manutenção prevista")
    const skipCheckbox = deliveryBar.getByLabel("Sem próxima manutenção prevista");
    await skipCheckbox.check();
    // Submeter com justificativa vazia também bloqueia e foca o campo
    await deliveryBar
      .getByRole("button", { name: "Concluir entrega e salvar retorno manual" })
      .click();
    await expect(deliveryBar.getByRole("alert")).toContainText(
      "Informe a data da próxima manutenção ou registre uma justificativa explícita.",
    );
    const reasonField = deliveryBar.getByLabel("Justificativa explícita");
    await expect(reasonField).toBeFocused();
    await reasonField.fill("Veículo será vendido pelo cliente na próxima semana.");
    await deliveryBar
      .getByRole("button", { name: "Concluir entrega e salvar retorno manual" })
      .click();

    await expect(box2Card).toContainText("Entregue");
    await expect(box2Card.locator(".today-step-time")).toHaveCount(4);
    await expect(box2Card).toContainText(
      "Sem próxima manutenção: Veículo será vendido pelo cliente na próxima semana.",
    );

    // 6. Avançar Box 1 (Porsche 911 Carrera) para Pronto para entrega e concluir COM data de próxima manutenção
    await box1Card.getByRole("button", { name: "Marcar pronto para entrega" }).click();
    await expect(box1Card).toContainText("Pronto para entrega");
    await expect(box1Card.locator(".today-step-time")).toHaveCount(3);

    // Clicar em "Registrar entrega" no card do Box 1 via teclado (foco + Enter)
    const deliverPorscheBtn = box1Card.getByRole("button", { name: "Registrar entrega" });
    await deliverPorscheBtn.focus();
    await page.keyboard.press("Enter");
    await expect(deliveryBar).toBeVisible();
    await expect(deliveryBar).toContainText("Porsche 911 Carrera (ABC1D23)");

    // Conferir sugestão de 90 dias para Vitrificação cerâmica 9H e editar data manualmente
    await expect(deliveryBar).toContainText("sugestão: 90 dias");
    const customNextMaintenance = "2027-03-25";
    await deliveryBar.locator('input[name="next_maintenance_on"]').fill(customNextMaintenance);
    await deliveryBar
      .getByRole("button", { name: "Concluir entrega e salvar retorno manual" })
      .click();

    await expect(box1Card).toContainText("Entregue");
    await expect(box1Card.locator(".today-step-time")).toHaveCount(4);
    await expect(box1Card).toContainText("Próxima manutenção: 25/03/2027");

    // Tarefa de retorno manual criada para Porsche 911 Carrera na lista de Hoje
    const todayReturnsPanel = page.locator("#lista-retorno-manual");
    await expect(todayReturnsPanel).toContainText("Porsche 911 Carrera");
    await expect(todayReturnsPanel).toContainText("ABC1D23");
    await expect(todayReturnsPanel).toContainText("25/03/2027");
    // BMW entregue com justificativa explícita NÃO entra na lista de retorno
    await expect(todayReturnsPanel).not.toContainText("DEF4G56");

    // 7. Clientes e veículos: Último serviço + Próxima manutenção + Lista de retorno manual
    await page.goto(`/app/sales/contacts?organization=${orgA}&id=${seedA.contacts.marina}`);
    await expect(page.getByRole("heading", { name: "Clientes e veículos", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Marina Costa" })).toBeVisible();

    const vehiclesRegion = page.getByRole("region", { name: "Veículos", exact: true });
    await expect(vehiclesRegion).toContainText("Porsche 911 Carrera");
    await expect(vehiclesRegion).toContainText("Vitrificação cerâmica 9H");
    await expect(vehiclesRegion).toContainText("25/03/2027");

    const contactsReturnsPanel = page.locator("#lista-retorno-manual");
    await expect(contactsReturnsPanel).toBeVisible();
    await expect(contactsReturnsPanel).toContainText("Audi Q5");
    await expect(contactsReturnsPanel).toContainText("Porsche 911 Carrera");

    // Auditoria Axe + zero scroll horizontal + captura clientes-retorno-1440.png
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
    await capture(page, "clientes-retorno-1440.png");

    // 8. Fluxo de retorno manual: Contatar no WhatsApp -> editar mensagem -> Abrir WhatsApp (manual, sem disparo automático) -> Concluir com generated_reservation = true
    const audiReturnItem = contactsReturnsPanel.locator("li.returns-item", {
      hasText: "Audi Q5",
    });
    await expect(audiReturnItem).toBeVisible();

    // Confirmar zero requisições automáticas para WhatsApp até este momento
    expect(externalRequests).toEqual([]);

    await audiReturnItem.getByRole("button", { name: "Contatar no WhatsApp" }).click();
    const messageTextarea = audiReturnItem.getByLabel("Mensagem para o WhatsApp");
    await expect(messageTextarea).toBeVisible();
    await expect(messageTextarea).toHaveValue(/Camila Rocha/);
    await expect(messageTextarea).toHaveValue(/Audi Q5/);
    await expect(messageTextarea).toHaveValue(/GHI7J89/);
    await expect(messageTextarea).toHaveValue(/Polimento técnico/);
    await expect(messageTextarea).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
    await expect(messageTextarea).toHaveValue(/Sugestão \(ciclo de 120 dias\):/i);

    await messageTextarea.fill("Texto alterado temporariamente");
    await audiReturnItem.getByRole("button", { name: "Restaurar rascunho" }).click();
    await expect(messageTextarea).toHaveValue(/Camila Rocha/);
    await expect(messageTextarea).toHaveValue(/Sugestão \(ciclo de 120 dias\):/i);

    const editedMessage =
      "Olá Camila! Confirmando a revisão do polimento do Audi Q5 (GHI7J89). Qual horário prefere nesta semana?";
    await messageTextarea.fill(editedMessage);

    const openWhatsAppLink = audiReturnItem.getByRole("link", { name: "Abrir WhatsApp" });
    await expect(openWhatsAppLink).toHaveAttribute("target", "_blank");
    await expect(openWhatsAppLink).toHaveAttribute("rel", /noopener/);
    const expectedHref = `https://wa.me/5527999993333?text=${encodeURIComponent(editedMessage)}`;
    await expect(openWhatsAppLink).toHaveAttribute("href", expectedHref);

    // Interceptar a aba externa para impedir tráfego real e validar URL exatamente aberta pelo clique do usuário
    await page.context().route("https://wa.me/**", route =>
      route.fulfill({ status: 200, contentType: "text/plain", body: "whatsapp-intercepted" }),
    );
    const [popup] = await Promise.all([
      page.context().waitForEvent("page"),
      openWhatsAppLink.click(),
    ]);
    expect(popup.url()).toBe(expectedHref);
    await popup.close();
    // Ainda zero envios automáticos pelo servidor da Saints (somente navegação manual no popup)
    expect(externalRequests).toEqual([]);

    await expect(audiReturnItem).toContainText("Contatado");

    // Concluir retorno indicando que gerou nova reserva (generated_reservation = true)
    await audiReturnItem.getByRole("button", { name: "Concluir" }).click();
    await audiReturnItem.getByRole("radio", { name: "Sim" }).check();
    await expect(
      audiReturnItem.getByRole("link", { name: "Abrir agenda para reservar" }),
    ).toBeVisible();
    await audiReturnItem
      .getByLabel("Observações (opcional)")
      .fill("Cliente reservou retorno para sexta-feira às 10h.");
    await audiReturnItem.getByRole("button", { name: "Confirmar conclusão" }).click();

    // Verificar persistência no servidor e na aba Concluídos após reload
    await page.reload();
    const reloadedReturnsPanel = page.locator("#lista-retorno-manual");
    await reloadedReturnsPanel.getByRole("button", { name: /Concluídos/ }).click();
    const completedAudiItem = reloadedReturnsPanel.locator("li.returns-item", {
      hasText: "Audi Q5",
    });
    await expect(completedAudiItem).toContainText("Concluído");
    await expect(completedAudiItem).toContainText("Gerou nova reserva");
    await expect(completedAudiItem).toContainText(
      "Cliente reservou retorno para sexta-feira às 10h.",
    );

    const completedReturnsApi = await (
      await page.request.get(`${api}/${orgA}/returns?status=completed`)
    ).json();
    const persistedAudiReturn = completedReturnsApi.data.returns.find(
      (item: { id: string }) => item.id === seedA.returns.pending,
    );
    expect(persistedAudiReturn).toBeTruthy();
    expect(persistedAudiReturn.status).toBe("completed");
    expect(persistedAudiReturn.generated_reservation).toBe(true);

    // 9. Isolamento entre estúdios (Studio B recebe 404 nas rotas /today e /returns de Studio A)
    expect(
      (await studioBPage.request.get(`${api}/${orgA}/today?date=${seedA.date}`)).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.post(`${api}/${orgA}/today`, {
          headers,
          data: { reservation_id: seedA.reservations.confirmed1 },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.patch(`${api}/${orgA}/today/${bmwAttendanceId}`, {
          headers,
          data: { expected_revision: 1, next_stage: "in_progress" },
        })
      ).status(),
    ).toBe(404);
    expect((await studioBPage.request.get(`${api}/${orgA}/returns`)).status()).toBe(404);
    expect(
      (
        await studioBPage.request.patch(`${api}/${orgA}/returns/${seedA.returns.pending}`, {
          headers,
          data: { action: "mark_contacted", expected_revision: 1 },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.patch(`${api}/${orgA}/today/${porscheAttendanceId}/checklist`, {
          headers,
          data: { expected_revision: 1, promo_consent: false },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.post(`${api}/${orgA}/today/${porscheAttendanceId}/photos`, {
          headers,
          multipart: {
            phase: "entrada",
            file: { name: "invasao.jpg", mimeType: "image/jpeg", buffer: JPEG_1X1 },
          },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.get(
          `${api}/${orgA}/today/${porscheAttendanceId}/photos/${remainingPhotoId}`,
        )
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.delete(
          `${api}/${orgA}/today/${porscheAttendanceId}/photos/${remainingPhotoId}`,
          { headers },
        )
      ).status(),
    ).toBe(404);

    // 10. Viewer consegue consultar /app em modo somente leitura, mas não pode mutar API
    await viewerPage.setViewportSize({ width: 1440, height: 900 });
    await viewerPage.goto(`/app?organization=${orgA}`);
    await expect(viewerPage.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
    await expect(viewerPage.getByText(/Acesso somente para consulta/i)).toBeVisible();
    await expect(viewerPage.getByRole("button", { name: "Registrar chegada" })).toHaveCount(0);
    await expect(viewerPage.getByRole("button", { name: "Contatar no WhatsApp" })).toHaveCount(0);

    const viewerBox1 = viewerPage.locator("article.today-box-card", { hasText: "Box 1" });
    await viewerBox1.getByRole("button", { name: /Checklist fotográfico/i }).click();
    await expect(viewerBox1).toContainText("Risco superficial no para-choque dianteiro direito.");
    await expect(viewerBox1).toContainText("Cliente autorizou uso das fotos para divulgação do estúdio.");
    await expect(viewerBox1.locator(".today-checklist-thumb")).toHaveCount(2);
    await expect(viewerBox1.locator('input[type="file"]')).toHaveCount(0);
    await expect(viewerBox1.getByRole("button", { name: "Remover" })).toHaveCount(0);
    await expect(viewerBox1.getByRole("button", { name: "Salvar checklist" })).toHaveCount(0);

    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/today`, {
          headers,
          data: { reservation_id: seedA.reservations.confirmed1 },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.patch(`${api}/${orgA}/today/${bmwAttendanceId}`, {
          headers,
          data: { expected_revision: 1, next_stage: "in_progress" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.patch(`${api}/${orgA}/returns/${seedA.returns.pending}`, {
          headers,
          data: { action: "mark_contacted", expected_revision: 1 },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.patch(`${api}/${orgA}/today/${porscheAttendanceId}/checklist`, {
          headers,
          data: { expected_revision: 1, promo_consent: false },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/today/${porscheAttendanceId}/photos`, {
          headers,
          multipart: {
            phase: "entrada",
            file: { name: "viewer.jpg", mimeType: "image/jpeg", buffer: JPEG_1X1 },
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.delete(
          `${api}/${orgA}/today/${porscheAttendanceId}/photos/${remainingPhotoId}`,
          { headers },
        )
      ).status(),
    ).toBe(403);

    // 11. Workspace sem segmento preserva /app padrão da Saints sem vazar UI de Estética Automotiva
    await nonSegmentPage.goto(`/app?organization=${orgNonSegment}`);
    await expect(nonSegmentPage.getByRole("heading", { name: "Veículos por box" })).toHaveCount(0);
    await expect(nonSegmentPage.locator("#lista-retorno-manual")).toHaveCount(0);
    await expect(nonSegmentPage.getByText(/quando a equipe Saints ativar o acesso/i)).toBeVisible();
    expect((await nonSegmentPage.request.get(`${api}/${orgNonSegment}/today`)).status()).toBe(403);
    expect((await nonSegmentPage.request.get(`${api}/${orgNonSegment}/returns`)).status()).toBe(
      403,
    );
  } finally {
    await Promise.all([
      viewerContext.close(),
      studioBContext.close(),
      nonSegmentContext.close(),
    ]);
  }
});
