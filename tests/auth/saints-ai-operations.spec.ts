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
    quotes: { approved: string; sent: string; stale: string };
    reservationId: string;
    returnId: string;
  };
  studioB: {
    org: string;
    boxB: string;
    serviceB: string;
    contactB: string;
    quoteB: string;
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

    // Nomes distintos ou com prefixo sobreposto no mesmo pedido exigem esclarecimento sem criar proposta
    const extraLavagemRes = await page.request.post(`${api}/${orgA}/settings/catalog`, {
      headers,
      data: {
        action: "save_service",
        value: {
          name: "Lavagem técnica premium",
          duration_value: 2,
          duration_unit: "hours",
          base_price_cents: 45000,
        },
      },
    });
    expect(extraLavagemRes.ok()).toBe(true);

    await ops
      .getByLabel("Pedido para a Saints IA")
      .fill("Alterar preço de Lavagem técnica e Polimento técnico para R$ 420");
    await ops.getByRole("button", { name: "Executar" }).click();
    await expect(ops.locator(".saints-ai-turns")).toContainText("Encontrei mais de um serviço");
    await expect(ops.locator("section.saints-ai-proposal")).toHaveCount(0);

    await ops
      .getByLabel("Pedido para a Saints IA")
      .fill("Alterar preço de Lavagem técnica e Lavagem técnica premium para R$ 420");
    await ops.getByRole("button", { name: "Executar" }).click();
    await expect(ops.locator(".saints-ai-turns").getByText("Encontrei mais de um serviço")).toHaveCount(2);
    await expect(ops.locator("section.saints-ai-proposal")).toHaveCount(0);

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

    // 9b. Cota de mídia em 30 dias (20 fotos / 5 vídeos -> HTTP 429 media_quota_exceeded) sem estourar limitMediaWrite(20)
    const quotaSeedRes = await request.post(`${provider}/test/seed-ai-media-quota`, {
      data: { org: orgA, images: 19, videos: 4 },
    });
    expect(quotaSeedRes.ok()).toBe(true);

    const quotaStateRes = await page.request.get(`${api}/${orgA}/assistant/media`);
    expect(quotaStateRes.ok()).toBe(true);
    const quotaState = (await quotaStateRes.json()).data.quota;
    expect(quotaState.imagesUsed).toBe(20);
    expect(quotaState.imagesLimit).toBe(20);
    expect(quotaState.videosUsed).toBe(5);
    expect(quotaState.videosLimit).toBe(5);

    const imgQuotaExceeded = await page.request.post(`${api}/${orgA}/assistant/media`, {
      headers,
      data: {
        kind: "image",
        prompt: "Tentativa de 21a foto acima da cota de 30 dias",
        aspect_ratio: "1:1",
      },
    });
    expect(imgQuotaExceeded.status()).toBe(429);
    expect((await imgQuotaExceeded.json()).error.code).toBe("media_quota_exceeded");

    const vidQuotaExceeded = await page.request.post(`${api}/${orgA}/assistant/media`, {
      headers,
      data: {
        kind: "video",
        prompt: "Tentativa de 6o video acima da cota de 30 dias",
        aspect_ratio: "9:16",
      },
    });
    expect(vidQuotaExceeded.status()).toBe(429);
    expect((await vidQuotaExceeded.json()).error.code).toBe("media_quota_exceeded");

    // 9c. Sprint 6 · Diagnósticos comerciais R1 ("Onde tenho janela livre esta semana?") e R2 ("Orçamentos sem resposta há +3 dias")
    await opsReloaded.getByRole("tab", { name: "Conversa e comandos" }).click();

    // R1: Atalho "Onde tenho janela livre esta semana?"
    await opsReloaded.getByRole("button", { name: "Onde tenho janela livre esta semana?" }).click();
    const weeklyTurn = opsReloaded.locator("article.saints-ai-turn").first();
    await expect(weeklyTurn).toContainText("Janelas livres da semana");
    await expect(weeklyTurn).toContainText(/Box [123]/);
    await expect(weeklyTurn).not.toContainText("Box Privado B");
    const ownerSlotHref = await weeklyTurn
      .locator(".saints-ai-data-card a.saints-ai-link")
      .first()
      .getAttribute("href");
    expect(ownerSlotHref).toContain("/app/agenda");
    expect(ownerSlotHref).toContain("novo=1");

    // R2: Atalho "Orçamentos sem resposta há +3 dias" -> lista apenas orçamento parado (>3 dias) com "Preparar WhatsApp"
    await opsReloaded.getByRole("button", { name: "Orçamentos sem resposta há +3 dias" }).click();
    const staleTurn = opsReloaded.locator("article.saints-ai-turn").first();
    await expect(staleTurn).toContainText("Orçamentos sem resposta (+3 dias)");
    await expect(staleTurn).toContainText("Lavagem técnica Porsche 911");
    await expect(staleTurn).toContainText("Marina Costa");
    await expect(staleTurn).toContainText("Sem resposta há 4 dias");
    await expect(staleTurn).not.toContainText("Polimento técnico BMW M3");
    await expect(staleTurn).not.toContainText("Vitrificação 9H Porsche 911");

    const prepareBtn = staleTurn.getByRole("button", { name: /Preparar WhatsApp/ });
    await expect(prepareBtn).toBeVisible();
    await prepareBtn.click();

    const staleWaTurn = opsReloaded.locator("article.saints-ai-turn").first();
    const staleWaCard = staleWaTurn.locator("section.saints-ai-whatsapp-card");
    await expect(staleWaCard).toBeVisible();
    await expect(staleWaCard).toContainText("Marina Costa");
    await expect(staleWaCard).toContainText("27999991111");
    await expect(staleWaCard).toContainText("Lavagem técnica Porsche 911");
    await expect(staleWaCard).toContainText("Nenhuma mensagem é enviada automaticamente.");
    await expect(page).toHaveURL(new RegExp(`/app/assistant\\?organization=${orgA}$`));

    const staleWaTextarea = staleWaCard.getByLabel("Mensagem editável");
    const customFollowUp = "Olá Marina! Posso reservar um horário esta semana para o Porsche 911?";
    await staleWaTextarea.fill(customFollowUp);
    await expect(staleWaCard.getByRole("link", { name: "Abrir no WhatsApp" })).toHaveAttribute(
      "href",
      `https://wa.me/5527999991111?text=${encodeURIComponent(customFollowUp)}`,
    );
    expect(externalWhatsAppRequests).toEqual([]);

    // Viewer: pode ler os dois diagnósticos, mas vê Agenda sem novo=true e NÃO vê "Preparar WhatsApp"
    await viewerPage.setViewportSize({ width: 1440, height: 900 });
    await viewerPage.goto(`/app/assistant?organization=${orgA}`);
    const viewerOps = viewerPage.locator("section.saints-ai-ops").first();
    await expect(viewerOps).toContainText("Perfil: Leitura");

    await viewerOps.getByRole("button", { name: "Onde tenho janela livre esta semana?" }).click();
    const viewerWeeklyTurn = viewerOps.locator("article.saints-ai-turn").first();
    await expect(viewerWeeklyTurn).toContainText("Janelas livres da semana");
    const viewerSlotHrefs = await viewerWeeklyTurn
      .locator(".saints-ai-data-card a.saints-ai-link")
      .evaluateAll(links => links.map(link => link.getAttribute("href") ?? ""));
    expect(viewerSlotHrefs.length).toBeGreaterThan(0);
    for (const href of viewerSlotHrefs) {
      expect(href).toContain("/app/agenda");
      expect(href).not.toContain("novo=");
    }

    await viewerOps.getByRole("button", { name: "Orçamentos sem resposta há +3 dias" }).click();
    const viewerStaleTurn = viewerOps.locator("article.saints-ai-turn").first();
    await expect(viewerStaleTurn).toContainText("Lavagem técnica Porsche 911");
    await expect(viewerStaleTurn.getByRole("button", { name: /Preparar WhatsApp/ })).toHaveCount(0);

    // Viewer bloqueado (403) ao chamar prepare_whatsapp_draft diretamente para o orçamento parado
    expect(
      (
        await viewerPage.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "tool",
            tool: "prepare_whatsapp_draft",
            params: { kind: "quote_follow_up", quote_id: seeded.studioA.quotes.stale },
          },
        })
      ).status(),
    ).toBe(403);

    // buildWhatsAppDraft falha fechado (404) para quote_id de outra organização ou inexistente
    expect(
      (
        await page.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "tool",
            tool: "prepare_whatsapp_draft",
            params: { kind: "quote_follow_up", quote_id: seeded.studioB.quoteB },
          },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.post(`${api}/${orgA}/assistant`, {
          headers,
          data: {
            mode: "tool",
            tool: "prepare_whatsapp_draft",
            params: { kind: "quote_follow_up", quote_id: randomUUID() },
          },
        })
      ).status(),
    ).toBe(404);

    // Trilha de auditoria completa em organization_ai_tool_audits (diagnósticos, WhatsApp, mídia, 2 etapas; zero Gemini real)
    const finalBootstrap = (await (await page.request.get(`${api}/${orgA}/assistant`)).json()).data;
    expect(finalBootstrap.providerStatus.chatEngine).toBe("local_operations");
    const audits: Array<{ tool_name: string; action_kind: string; status: string }> =
      finalBootstrap.recentAudits;
    expect(
      audits.some(
        a => a.tool_name === "diagnose_weekly_open_slots" && a.action_kind === "read" && a.status === "executed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "diagnose_stale_quotes" && a.action_kind === "read" && a.status === "executed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "prepare_whatsapp_draft" && a.action_kind === "whatsapp" && a.status === "executed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "generate_image" && a.action_kind === "media" && a.status === "executed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "generate_video" && a.action_kind === "media" && a.status === "executed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "update_service_price" && a.action_kind === "write" && a.status === "confirmed",
      ),
    ).toBe(true);
    expect(
      audits.some(
        a => a.tool_name === "update_service_price" && a.action_kind === "write" && a.status === "cancelled",
      ),
    ).toBe(true);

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
