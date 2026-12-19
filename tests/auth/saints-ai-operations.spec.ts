import { randomUUID } from "node:crypto";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const provider = `http://127.0.0.1:${process.env.SAINTS_FIXTURE_SUPABASE_PORT ?? "3182"}`;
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

type SeedAiOpsResponse = {
  studioA: {
    org: string;
    boxes: { box1: string; box2: string; box3: string };
    services: { lavagem: string; polimento: string; vitrificacao: string };
    contacts: { marina: string; rafael: string };
    assets: { porsche: string; bmw: string };
    quotes: { approved: string; sent: string };
    reservationId: string;
    returnId: string;
  };
  studioB: {
    org: string;
    boxB: string;
    serviceB: string;
    contactB: string;
  };
  generalOrg: {
    org: string;
    pipeline: string;
    contactG: string;
    dealG: string;
  };
};

test("Saints IA operacional universal: navegação, drawer, isolamento, RBAC, confirmação 2 etapas, WhatsApp, mídia, a11y e responsividade", async ({
  page,
  browser,
  request,
  baseURL,
}, info) => {
  test.setTimeout(240_000);
  const receptionContext = await browser.newContext();
  const viewerContext = await browser.newContext();
  const studioBContext = await browser.newContext();
  const generalContext = await browser.newContext();
  const receptionPage = await receptionContext.newPage();
  const viewerPage = await viewerContext.newPage();
  const studioBPage = await studioBContext.newPage();
  const generalPage = await generalContext.newPage();
  const headers = { Origin: baseURL! };
  const screenshotDir = process.env.SAINTS_AI_SCREENSHOT_DIR;

  const capture = async (target: Page, filename: string, fullPage = false) => {
    await target.screenshot({ path: info.outputPath(filename), fullPage });
    if (screenshotDir) {
      await target.screenshot({ path: path.join(screenshotDir, filename), fullPage });
    }
  };

  // Rastrear qualquer saída inesperada para WhatsApp (garantir zero envio automático)
  const externalWhatsAppRequests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("wa.me") || req.url().includes("whatsapp")) {
      externalWhatsAppRequests.push(req.url());
    }
  });

  try {
    const suffix = randomUUID();
    const ownerAEmail = `essential-${suffix}-owner-a@saints.example`;
    const receptionEmail = `essential-${suffix}-recepcao@saints.example`;
    const viewerEmail = `essential-${suffix}-viewer@saints.example`;
    const ownerBEmail = `essential-${suffix}-owner-b@saints.example`;
    const generalEmail = `essential-${suffix}-geral@saints.example`;

    const orgA = await createAccount(page, request, ownerAEmail, "Studio Prime Fictício");
    await createAccount(receptionPage, request, receptionEmail, "Espaço Auxiliar Recepção");
    await createAccount(viewerPage, request, viewerEmail, "Espaço Auxiliar Viewer");
    const orgB = await createAccount(studioBPage, request, ownerBEmail, "Studio Isolado B");
    const orgGeneral = await createAccount(
      generalPage,
      request,
      generalEmail,
      "Consultoria Geral Fictícia",
    );

    const seedRes = await request.post(`${provider}/test/seed-ai-ops`, {
      data: {
        ownerEmail: ownerAEmail,
        receptionEmail,
        viewerEmail,
        secondStudioEmail: ownerBEmail,
        generalEmail,
      },
    });
    expect(seedRes.ok()).toBe(true);
    const seeded = (await seedRes.json()) as SeedAiOpsResponse;
    expect(seeded.studioA.org).toBe(orgA);
    expect(seeded.studioB.org).toBe(orgB);
    expect(seeded.generalOrg.org).toBe(orgGeneral);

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
    await expect(drawer).toContainText("Studio Prime Fictício");
    await expect(drawer).toContainText("Estética Automotiva");
    await expect(drawer).toContainText("Perfil: Dono");
    await expect(drawer).toContainText("Tela: Agenda");
    await expect(drawer.getByRole("link", { name: "Abrir em tela cheia" })).toHaveAttribute(
      "href",
      `/app/assistant?organization=${orgA}`,
    );

    // Consulta de dados reais dentro do drawer (somente Studio A, zero vazamento de Studio B)
    await drawer.getByLabel("Pedido para a Saints IA").fill("Conferir agenda de hoje");
    await drawer.getByRole("button", { name: "Executar" }).click();
    await expect(drawer.locator(".saints-ai-turns")).toContainText("Marina Costa");
    await expect(drawer.locator(".saints-ai-turns")).toContainText("Polimento técnico");
    await expect(drawer).not.toContainText("Segredo Estúdio B");
    await expect(drawer).not.toContainText("Box Privado B");

    // Auditoria Axe no drawer + captura saints-ia-drawer-agenda-1440.png
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("dialog.saints-ai-drawer").analyze()).violations).toEqual([]);
    await capture(page, "saints-ia-drawer-agenda-1440.png", false);

    // Escape fecha o drawer e restaura o foco no botão do cabeçalho
    await page.keyboard.press("Escape");
    await expect(drawer).not.toBeVisible();
    await expect(launcherBtn).toBeFocused();

    // 2. Disponibilidade universal em Workspace Geral (sem segmento): /app/assistant + drawer + ajuda adaptada
    await generalPage.setViewportSize({ width: 1440, height: 900 });
    await generalPage.emulateMedia({ reducedMotion: "reduce" });
    await generalPage.goto(`/app/assistant?organization=${orgGeneral}`);

    // Em /app/assistant o foco da Saints IA oculta visualmente o <aside>, mas o menu lateral continua montado com Saints IA para workspaces gerais
    const generalSidebarLink = generalPage
      .locator('aside nav[aria-label="Workspace"] a', { hasText: "Saints IA" })
      .first();
    await expect(generalSidebarLink).toBeAttached();
    await expect(generalSidebarLink).toHaveAttribute(
      "href",
      `/app/assistant?organization=${orgGeneral}`,
    );
    await expect(generalPage.getByRole("heading", { name: "Saints IA", exact: true })).toBeVisible();
    const generalLauncher = generalPage
      .getByRole("banner")
      .getByRole("button", { name: "Saints IA" });
    await expect(generalLauncher).toBeVisible();

    const generalOps = generalPage.locator("section.saints-ai-ops").first();
    await expect(generalOps).toContainText("Consultoria Geral Fictícia");
    await expect(generalOps).toContainText("Saints geral");
    await expect(generalOps).toContainText("Perfil: Dono");

    // Ajuda sobre o software adaptada ao vocabulário de workspace geral
    await generalOps
      .getByLabel("Pedido para a Saints IA")
      .fill("Como funciona o fluxo de propostas na Saints?");
    await generalOps.getByRole("button", { name: "Executar" }).click();
    await expect(generalOps.locator(".saints-ai-turns")).toContainText(/Propostas/i);
    await expect(generalOps.locator(".saints-ai-turns")).not.toContainText(/reserva de box/i);

    // Inspeção de dados do workspace geral (somente Consultoria Geral, zero vazamento dos estúdios)
    await generalOps
      .getByLabel("Pedido para a Saints IA")
      .fill("Mostre as negociações abertas no funil.");
    await generalOps.getByRole("button", { name: "Executar" }).click();
    await expect(generalOps.locator(".saints-ai-turns")).toContainText("Consultoria trimestral");
    await expect(generalOps.locator(".saints-ai-turns")).toContainText("Ana Martins");
    await expect(generalOps).not.toContainText("Marina Costa");
    await expect(generalOps).not.toContainText("Segredo Estúdio B");

    // Drawer também funciona no workspace geral com Escape + restauração de foco
    await generalLauncher.click();
    const generalDrawer = generalPage.locator("dialog.saints-ai-drawer");
    await expect(generalDrawer).toBeVisible();
    await expect(generalDrawer).toContainText("Saints geral");
    await generalPage.keyboard.press("Escape");
    await expect(generalDrawer).not.toBeVisible();
    await expect(generalLauncher).toBeFocused();

    // 3. Tela cheia /app/assistant no Estúdio A (ajuda automotiva + confirmação em 2 etapas)
    await page.goto(`/app/assistant?organization=${orgA}`);
    const ops = page.locator("section.saints-ai-ops").first();
    await expect(ops).toBeVisible();
    await expect(ops).toContainText("Studio Prime Fictício");
    await expect(ops).toContainText("Estética Automotiva");
    await expect(ops).toContainText("Perfil: Dono");

    // Ajuda adaptada ao vocabulário automotivo
    await ops.getByLabel("Pedido para a Saints IA").fill("Como funciona a agenda por box?");
    await ops.getByRole("button", { name: "Executar" }).click();
    await expect(ops.locator(".saints-ai-turns")).toContainText(/box/i);
    await expect(ops.locator(".saints-ai-turns")).toContainText(/orçamentos aprovados/i);

    // 4. Fluxo de cancelamento (Cancelar deixa o catálogo intacto)
    await ops
      .getByLabel("Pedido para a Saints IA")
      .fill("Alterar preço de Lavagem técnica para R$ 420");
    await ops.getByRole("button", { name: "Executar" }).click();

    const cancelProposalCard = ops.locator("section.saints-ai-proposal").first();
    await expect(cancelProposalCard).toBeVisible();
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
      .fill("Alterar preço de Polimento técnico para R$ 1.950");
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

    // Obter o proposalId pendente para testar bloqueio de Recepção e Studio B na confirmação
    const bootstrapWithPending = await (
      await page.request.get(`${api}/${orgA}/assistant`)
    ).json();
    const pendingProposalId = bootstrapWithPending.data.pendingProposals[0]?.id as string;
    expect(pendingProposalId).toBeTruthy();

    // 6. RBAC (Dono vs Recepção vs Viewer) e Isolamento multi-tenant (Studio B -> Studio A)
    // Recepção NÃO pode propor edição de preço, nem configurações do workspace, nem confirmar proposta do Dono
    expect(
      (
        await receptionPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "tool",
            tool: "update_service_price",
            params: { service_id: seeded.studioA.services.polimento, base_price_cents: 199000 },
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await receptionPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "tool",
            tool: "update_workspace_settings",
            params: { hours: "Seg a Dom 24h" },
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await receptionPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "chat",
            message: "Alterar preço de Polimento técnico para R$ 1.990",
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await receptionPage.request.post(
          `${api}/${orgA}/assistant/proposals/${pendingProposalId}`,
          { headers, data: { decision: "confirm" } },
        )
      ).status(),
    ).toBe(403);

    // Na UI, Recepção recebe recusa clara com role="alert" ao pedir edição de preço
    await receptionPage.setViewportSize({ width: 1440, height: 900 });
    await receptionPage.goto(`/app/assistant?organization=${orgA}`);
    const receptionOps = receptionPage.locator("section.saints-ai-ops").first();
    await expect(receptionOps).toContainText("Perfil: Recepção");
    await receptionOps
      .getByLabel("Pedido para a Saints IA")
      .fill("Alterar preço de Polimento técnico para R$ 1.990");
    await receptionOps.getByRole("button", { name: "Executar" }).click();
    await expect(receptionOps.getByRole("alert")).toBeVisible();

    // Viewer pode ler e pedir ajuda, mas recebe 403 em escritas, WhatsApp e mídia
    expect((await viewerPage.request.get(`${api}/${orgA}/assistant`)).status()).toBe(200);
    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: { mode: "help", question: "Quais são as permissões?" },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: { mode: "tool", tool: "prepare_whatsapp_draft", params: { query: "Marina" } },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/assistant/media`, {
          headers,
          data: { kind: "image", prompt: "Foto teste viewer", aspect_ratio: "1:1" },
        })
      ).status(),
    ).toBe(403);

    // Isolamento Studio B -> Studio A (404 em todas as rotas de assistente, proposta e mídia)
    expect((await studioBPage.request.get(`${api}/${orgA}/assistant`)).status()).toBe(404);
    expect(
      (
        await studioBPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: { mode: "chat", message: "Listar clientes" },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await studioBPage.request.post(
          `${api}/${orgA}/assistant/proposals/${pendingProposalId}`,
          { headers, data: { decision: "confirm" } },
        )
      ).status(),
    ).toBe(404);
    expect((await studioBPage.request.get(`${api}/${orgA}/assistant/media`)).status()).toBe(404);
    expect(
      (
        await studioBPage.request.post(`${api}/${orgA}/assistant/media`, {
          headers,
          data: { kind: "image", prompt: "Tentativa cross-tenant", aspect_ratio: "1:1" },
        })
      ).status(),
    ).toBe(404);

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
    await waPanel.getByLabel("Cliente ou busca (opcional)").fill("Marina");
    await waPanel.getByRole("button", { name: "Preparar rascunho" }).click();

    const waCard = waPanel.locator("section.saints-ai-whatsapp-card");
    await expect(waCard).toBeVisible();
    await expect(waCard).toContainText("Marina Costa");
    await expect(waCard).toContainText("27999991111");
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
      `https://wa.me/5527999991111?text=${encodeURIComponent(editedWaMessage)}`,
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

    // Obter assetId para verificar isolamento Studio B no PATCH
    const mediaListAfterImg = await (
      await page.request.get(`${api}/${orgA}/assistant/media`)
    ).json();
    const savedImageId = mediaListAfterImg.data.assets[0]?.id as string;
    expect(savedImageId).toBeTruthy();
    expect(
      (
        await studioBPage.request.patch(`${api}/${orgA}/assistant/media/${savedImageId}`, {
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
  } finally {
    await Promise.all([
      receptionContext.close(),
      viewerContext.close(),
      studioBContext.close(),
      generalContext.close(),
    ]);
  }
});
