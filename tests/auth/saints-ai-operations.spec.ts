import { randomUUID } from "node:crypto";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
const api = "/api/v1/organizations";
test("Saints IA no modo aberto: navegação, confirmação, WhatsApp, mídia e acessibilidade", async ({ page, baseURL }, info) => {
  test.setTimeout(240_000); const headers = { Origin: baseURL! }; const screenshotDir = process.env.SAINTS_AI_SCREENSHOT_DIR;
  const capture = async (target: Page, filename: string, fullPage = false) => { await target.screenshot({ path: info.outputPath(filename), fullPage }); if (screenshotDir) await target.screenshot({ path: path.join(screenshotDir, filename), fullPage }); };
  const externalWhatsAppRequests: string[] = []; page.on("request", (req) => { if (req.url().includes("wa.me") || req.url().includes("whatsapp")) externalWhatsAppRequests.push(req.url()); });
  const orgResponse = await page.request.get(api); expect(orgResponse.ok()).toBe(true); const orgA = (await orgResponse.json()).data[0].id as string; const orgB = randomUUID();
  const suffix = [...randomUUID().slice(0, 8)].map((char) => String.fromCharCode(65 + parseInt(char, 16))).join("");
  const lavagemBaseName = `Lavagem técnica ${suffix}`;
  const lavagemName = `${lavagemBaseName} premium`;
  const polimentoName = `Polimento técnico ${suffix}`;
  const contactName = `Marina Costa ${suffix}`; const contactPhone = `279${(parseInt(randomUUID().slice(0, 8), 16) % 100000000).toString().padStart(8, "0")}`;
  const saveService = async (name: string, base_price_cents: number): Promise<string> => {
    const response = await page.request.post(`${api}/${orgA}/settings/catalog`, { headers, data: { action: "save_service", value: { name, duration_value: 2, duration_unit: "hours", base_price_cents } } });
    expect(response.ok()).toBe(true); return (await response.json()).data.id as string;
  };
  await saveService(lavagemBaseName, 18025);
  const seeded = { studioA: { services: { lavagem: await saveService(lavagemName, 35000), polimento: await saveService(polimentoName, 145000) } } };
  const contactResponse = await page.request.post(`${api}/${orgA}/commercial`, { headers, data: { action: "create_contact", contact: { name: contactName, email: `${randomUUID()}@saints.example`, phone: contactPhone, company: "", customer: true } } });
  expect(contactResponse.ok()).toBe(true);
  const orgName = (await orgResponse.json()).data[0].name as string;
  // 1. Disponibilidade universal em Estética Automotiva (menu lateral + botão global + drawer na Agenda)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/app?organization=${orgA}`);

  const studioNav = page.getByRole("navigation", { name: "Workspace", exact: true });
  await expect(studioNav.getByRole("link")).toHaveText([
    "Hoje",
    "Agenda",
    "Orçamentos",
    "Clientes e veículos",
    "Saints IA",
    "Configurações",
  ]);
  await expect(page.getByRole("banner").getByRole("button", { name: "Saints IA" })).toBeVisible();

  // Abrir drawer rápido na tela de Agenda
  await page.goto(`/app/agenda?organization=${orgA}`);
  const launcherBtn = page.getByRole("banner").getByRole("button", { name: "Saints IA" });
  await expect(launcherBtn).toBeVisible();
  await launcherBtn.click();

  const drawer = page.locator("dialog.saints-ai-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText(orgName);
  await expect(drawer).toContainText("Estética Automotiva");
  await expect(drawer).toContainText("Perfil: Dono");
  await expect(drawer).toContainText("Tela: Agenda");
  await expect(drawer.getByRole("link", { name: "Abrir em tela cheia" })).toHaveAttribute(
    "href",
    `/app/assistant?organization=${orgA}`,
  );

  await drawer.getByLabel("Pedido para a Saints IA").fill("Como funciona a agenda por box?");
  await drawer.getByRole("button", { name: "Executar" }).click();
  await expect(drawer.locator(".saints-ai-turns")).toContainText(/box/i);

  // Auditoria Axe no drawer + captura saints-ia-drawer-agenda-1440.png
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include("dialog.saints-ai-drawer").analyze()).violations).toEqual([]);
  await capture(page, "saints-ia-drawer-agenda-1440.png", false);

  // Escape fecha o drawer e restaura o foco no botão do cabeçalho
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(launcherBtn).toBeFocused();
  // 3. Tela cheia /app/assistant no Estúdio A (ajuda automotiva + confirmação em 2 etapas)
  await page.goto(`/app/assistant?organization=${orgA}`);
  const ops = page.locator("section.saints-ai-ops").first();
  await expect(ops).toBeVisible();
  await expect(ops).toContainText(orgName);
  await expect(ops).toContainText("Estética Automotiva");
  await expect(ops).toContainText("Perfil: Dono");

  // Ajuda adaptada ao vocabulário automotivo
  await ops.getByLabel("Pedido para a Saints IA").fill("Como funciona a agenda por box?");
  await ops.getByRole("button", { name: "Executar" }).click();
  await expect(ops.locator(".saints-ai-turns")).toContainText(/box/i);
  await expect(ops.locator(".saints-ai-turns")).toContainText(/orçamentos aprovados/i);
  // Nomes distintos no mesmo pedido exigem esclarecimento.
  await ops.getByLabel("Pedido para a Saints IA").fill(`Alterar preço de ${lavagemName} e ${polimentoName} para R$ 420`);
  await ops.getByRole("button", { name: "Executar" }).click();
  await expect(ops.locator(".saints-ai-turns")).toContainText("Encontrei mais de um serviço");
  await expect(ops.locator("section.saints-ai-proposal")).toHaveCount(0);
  await ops.getByLabel("Pedido para a Saints IA").fill(`Alterar preço de ${lavagemBaseName} e ${lavagemName} para R$ 420`);
  await ops.getByRole("button", { name: "Executar" }).click();
  await expect(ops.locator(".saints-ai-turns").getByText("Encontrei mais de um serviço")).toHaveCount(2);
  await expect(ops.locator("section.saints-ai-proposal")).toHaveCount(0);

  // 4. Fluxo de cancelamento (Cancelar deixa o catálogo intacto)
  await ops
    .getByLabel("Pedido para a Saints IA")
    .fill(`Alterar preço de ${lavagemName} para R$ 420`);
  await ops.getByRole("button", { name: "Executar" }).click();

  const cancelProposalCard = ops.locator("section.saints-ai-proposal").first();
  await expect(cancelProposalCard).toBeVisible();
  await expect(cancelProposalCard).toContainText(lavagemName);
  await expect(cancelProposalCard).toContainText("R$ 350,00");
  await expect(cancelProposalCard).toContainText("R$ 420,00");

  // Antes de cancelar, catálogo ainda tem R$ 350,00
  const catalogBeforeCancel = await (
    await page.request.get(`${api}/${orgA}/settings/catalog`)
  ).json();
  expect(
    catalogBeforeCancel.data.services.find((s: { id: string }) => s.id === seeded.studioA.services.lavagem)
      .base_price_cents,
  ).toBe(35000);

  await cancelProposalCard.getByRole("button", { name: "Cancelar" }).click();
  await expect(cancelProposalCard).toContainText(/cancelad/i);

  // Após cancelar, catálogo continua intacto (35000)
  const catalogAfterCancel = await (
    await page.request.get(`${api}/${orgA}/settings/catalog`)
  ).json();
  expect(
    catalogAfterCancel.data.services.find((s: { id: string }) => s.id === seeded.studioA.services.lavagem)
      .base_price_cents,
  ).toBe(35000);

  // 5. Fluxo de confirmação humana em 2 etapas (Dono altera preço de Polimento técnico: R$ 1.450 -> R$ 1.950)
  await ops
    .getByLabel("Pedido para a Saints IA")
    .fill(`Alterar preço de ${polimentoName} para R$ 1.950`);
  await ops.getByRole("button", { name: "Executar" }).click();

  const priceProposalCard = ops.locator("section.saints-ai-proposal").first();
  await expect(priceProposalCard).toBeVisible();
  await expect(priceProposalCard).toContainText("Antes");
  await expect(priceProposalCard).toContainText("Depois");
  await expect(priceProposalCard).toContainText("R$ 1.450,00");
  await expect(priceProposalCard).toContainText("R$ 1.950,00");
  await expect(priceProposalCard.getByRole("button", { name: "Confirmar ação" })).toBeVisible();

  // Capturar tela cheia 1440x900 com cabeçalho, pílulas e prévia Antes/Depois visíveis + auditoria Axe
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  await capture(page, "saints-ia-full-1440.png", false);

  // ANTES de clicar "Confirmar ação", preço no catálogo continua 145000
  const catalogBeforeConfirm = await (
    await page.request.get(`${api}/${orgA}/settings/catalog`)
  ).json();
  expect(
    catalogBeforeConfirm.data.services.find((s: { id: string }) => s.id === seeded.studioA.services.polimento)
      .base_price_cents,
  ).toBe(145000);

  // Obtém o ID pendente para verificar auditoria e uso único.
  const bootstrapWithPending = await (
    await page.request.get(`${api}/${orgA}/assistant`)
  ).json();
  const pendingProposalId = bootstrapWithPending.data.pendingProposals[0]?.id as string;
  expect(pendingProposalId).toBeTruthy();
  // Tentativa de sobrescrever organization_id no corpo é rejeitada (400 strict schema)
  expect(
    (
      await page.request.post(`${api}/${orgA}/assistant`, {
        headers,
        data: { mode: "chat", message: "Listar clientes", organization_id: orgB },
      })
    ).status(),
  ).toBe(400);

  // 7. Dono clica "Confirmar ação" -> preço atualizado no catálogo + auditoria "confirmed" + uso único (409)
  await priceProposalCard.getByRole("button", { name: "Confirmar ação" }).click();
  await expect(priceProposalCard).toContainText(/Confirmado e executado|atualizado/i);

  const catalogAfterConfirm = await (
    await page.request.get(`${api}/${orgA}/settings/catalog`)
  ).json();
  expect(
    catalogAfterConfirm.data.services.find((s: { id: string }) => s.id === seeded.studioA.services.polimento)
      .base_price_cents,
  ).toBe(195000);

  // Replay da mesma proposta já decidida retorna 409
  const replayRes = await page.request.post(
    `${api}/${orgA}/assistant/proposals/${pendingProposalId}`,
    { headers, data: { decision: "confirm" } },
  );
  expect(replayRes.status()).toBe(409);

  // Conferir auditoria na aba Auditoria e via API
  await ops.getByRole("tab", { name: "Auditoria" }).click();
  const auditPanel = ops.getByRole("tabpanel", { name: "Auditoria" });
  await expect(auditPanel).toContainText("Editar serviço e preço");
  await expect(auditPanel).toContainText("Confirmado e executado");

  const bootstrapAfterConfirm = await (
    await page.request.get(`${api}/${orgA}/assistant`)
  ).json();
  const confirmedAudit = bootstrapAfterConfirm.data.recentAudits.find(
    (item: { id: string; status: string }) => item.id === pendingProposalId,
  );
  expect(confirmedAudit).toBeTruthy();
  expect(confirmedAudit.status).toBe("confirmed");

  // 8. Rascunho de WhatsApp: contato verificado + textarea editável + link wa.me reativo (zero envio automático)
  await ops.getByRole("tab", { name: "WhatsApp" }).click();
  const waPanel = ops.getByRole("tabpanel", { name: "WhatsApp" });
  await waPanel.getByLabel("Cliente ou busca (opcional)").fill(contactName);
  await waPanel.getByRole("button", { name: "Preparar rascunho" }).click();

  const waCard = waPanel.locator("section.saints-ai-whatsapp-card");
  await expect(waCard).toBeVisible();
  await expect(waCard).toContainText(contactName);
  await expect(waCard).toContainText(contactPhone);
  await expect(waCard).toContainText("Nenhuma mensagem é enviada automaticamente.");

  const waTextarea = waCard.getByLabel("Mensagem editável");
  const editedWaMessage =
    "Olá Marina! Confirmando o polimento técnico do Porsche 911 amanhã às 09h no Box 1.";
  await waTextarea.fill(editedWaMessage);

  const waLink = waCard.getByRole("link", { name: "Abrir no WhatsApp" });
  await expect(waLink).toHaveAttribute("target", "_blank");
  await expect(waLink).toHaveAttribute("rel", /noopener/);
  await expect(waLink).toHaveAttribute(
    "href",
    `https://wa.me/55${contactPhone}?text=${encodeURIComponent(editedWaMessage)}`,
  );
  expect(externalWhatsAppRequests).toEqual([]);

  // 9. Geração de Foto e Vídeo (modo simulado + badge + salvar nos ativos + cota + strict 503)
  await ops.getByRole("tab", { name: "Criar foto e vídeo" }).click();
  const mediaPanel = ops.getByRole("tabpanel", { name: "Criar foto e vídeo" });
  await expect(mediaPanel).toContainText("Fotos: 0/20 · Vídeos: 0/5");
  await expect(mediaPanel).toContainText("Demonstração · modo simulado");

  // Gerar Foto
  await mediaPanel
    .getByLabel("Descrição da foto ou vídeo")
    .fill("Porsche 911 cinza recém vitrificado em estúdio escuro com luz prateada");
  await mediaPanel.getByLabel("Título do ativo (opcional)").fill("Campanha Porsche 911");
  await mediaPanel.getByRole("button", { name: "Gerar mídia" }).click();

  const mediaPreview = mediaPanel.locator("section.saints-ai-media-result");
  await expect(mediaPreview).toBeVisible();
  await expect(mediaPreview).toContainText("Demonstração · modo simulado");
  await expect(mediaPreview.locator("img.saints-ai-media-preview")).toHaveAttribute(
    "src",
    /^data:image\/svg\+xml;base64,/,
  );
  await expect(mediaPreview.getByRole("link", { name: "Baixar" })).toHaveAttribute(
    "download",
    /campanha-porsche-911/,
  );
  await expect(mediaPanel).toContainText("Fotos: 1/20 · Vídeos: 0/5");

  // Salvar foto nos ativos da organização
  await mediaPreview.getByRole("button", { name: "Salvar nos ativos da organização" }).click();
  await expect(mediaPreview).toContainText("Salvo nos ativos da organização");
  await expect(mediaPanel).toContainText("Ativos salvos da organização (1)");

  // Confirma o ativo salvo e rejeita PATCH para um ativo inexistente.
  const mediaListAfterImg = await (
    await page.request.get(`${api}/${orgA}/assistant/media`)
  ).json();
  const savedImageId = mediaListAfterImg.data.assets[0]?.id as string;
  expect(savedImageId).toBeTruthy();
  expect(
    (
      await page.request.patch(`${api}/${orgA}/assistant/media/${randomUUID()}`, {
        headers,
        data: { saved_to_library: true },
      })
    ).status(),
  ).toBe(404);

  // Gerar Vídeo
  await mediaPanel.getByRole("button", { name: "Vídeo", exact: true }).click();
  await mediaPanel.getByLabel("Proporção").selectOption("9:16");
  await mediaPanel
    .getByLabel("Descrição da foto ou vídeo")
    .fill("Vídeo vertical antes e depois do polimento técnico com acabamento espelhado");
  await mediaPanel.getByLabel("Título do ativo (opcional)").fill("Reels Polimento");
  await mediaPanel.getByRole("button", { name: "Gerar mídia" }).click();

  await expect(mediaPreview).toContainText("Reels Polimento");
  await expect(mediaPreview).toContainText("Vídeo · 9:16");
  await expect(mediaPreview).toContainText("Demonstração · modo simulado");
  await expect(mediaPanel).toContainText("Fotos: 1/20 · Vídeos: 1/5");

  await mediaPreview.getByRole("button", { name: "Salvar nos ativos da organização" }).click();
  await expect(mediaPanel).toContainText("Ativos salvos da organização (2)");

  // Recarregar página e confirmar persistência de ativos e cota
  await page.reload();
  const opsReloaded = page.locator("section.saints-ai-ops").first();
  await opsReloaded.getByRole("tab", { name: "Criar foto e vídeo" }).click();
  const mediaReloaded = opsReloaded.getByRole("tabpanel", { name: "Criar foto e vídeo" });
  await expect(mediaReloaded).toContainText("Fotos: 1/20 · Vídeos: 1/5");
  await expect(mediaReloaded).toContainText("Ativos salvos da organização (2)");
  await expect(mediaReloaded).toContainText("Campanha Porsche 911");
  await expect(mediaReloaded).toContainText("Reels Polimento");

  // Teste estrito de provedor ausente: require_provider: true -> HTTP 503 media_provider_unconfigured sem vazar stack/segredos
  const strictRes = await page.request.post(`${api}/${orgA}/assistant/media`, {
    headers,
    data: {
      kind: "image",
      prompt: "Teste de erro limpo quando provedor não está configurado",
      aspect_ratio: "1:1",
      require_provider: true,
    },
  });
  expect(strictRes.status()).toBe(503);
  const strictRaw = await strictRes.text();
  const strictBody = JSON.parse(strictRaw);
  expect(strictBody.error.code).toBe("media_provider_unconfigured");
  expect(strictRaw).not.toMatch(/at\s+\w+\s+\(|GEMINI_API_KEY|SAINTS_AI_MEDIA_API_KEY|Bearer\s/i);

  // 10. Responsividade 390x844 (zero scroll horizontal, alvos >= 44px, 0 violações Axe, captura mobile)
  await page.setViewportSize({ width: 390, height: 844 });
  await opsReloaded.getByRole("tab", { name: "Conversa e comandos" }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);

  const mobileLauncher = page.getByRole("banner").getByRole("button", { name: "Saints IA" });
  expect((await mobileLauncher.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const mobileTab = opsReloaded.getByRole("tab", { name: "Conversa e comandos" });
  expect((await mobileTab.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const mobileChip = opsReloaded.locator(".saints-ai-chip").first();
  expect((await mobileChip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const mobileSubmit = opsReloaded.getByRole("button", { name: "Executar" });
  expect((await mobileSubmit.boundingBox())?.height).toBeGreaterThanOrEqual(44);

  await capture(page, "saints-ia-mobile-390.png", false);
});
