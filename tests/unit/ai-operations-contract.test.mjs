import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AI_MEDIA_LIMIT_IMAGES_30D,
  AI_MEDIA_LIMIT_VIDEOS_30D,
  AI_PROPOSAL_TTL_MINUTES,
  aiAdvanceAttendanceParamsSchema,
  aiAllToolNames,
  aiAssistantRequestSchema,
  aiAuditStatusLabels,
  aiCreateContactParamsSchema,
  aiCreateDealParamsSchema,
  aiCreateProposalDocumentParamsSchema,
  aiCreateReservationParamsSchema,
  aiCreateStudioQuoteParamsSchema,
  aiDiagnoseStaleQuotesParamsSchema,
  aiDiagnoseWeeklyOpenSlotsParamsSchema,
  aiLinkVehicleParamsSchema,
  aiMediaAspectRatios,
  aiMediaGenerateSchema,
  aiMediaKinds,
  aiMediaPatchSchema,
  aiMediaProviderModes,
  aiOperationalWriteTools,
  aiOwnerOnlyWriteTools,
  aiProposalDecisionSchema,
  aiReadToolNames,
  aiRoleLabels,
  aiSegmentLabels,
  aiStartAttendanceParamsSchema,
  aiToolLabels,
  aiTransitionReservationParamsSchema,
  aiUpdateBoxParamsSchema,
  aiUpdateDealStageParamsSchema,
  aiUpdateReturnParamsSchema,
  aiUpdateServicePriceParamsSchema,
  aiUpdateWorkspaceSettingsParamsSchema,
  aiWhatsAppDraftParamsSchema,
  aiWriteToolNames,
  buildAiWhatsAppUrl,
  canUseAiTool,
  formatCentsPtBr,
  isOwnerOnlyAiTool,
  isWriteAiTool,
} from "../../src/features/assistant/ai-operations-contract.ts";
import {
  computeWeeklyOpenSlots,
  filterStaleSentQuotes,
} from "../../src/features/assistant/ai-diagnostics.ts";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

test("classificação RBAC de ferramentas separa leitura, escrita operacional e ações exclusivas do Dono", () => {
  // Todos os conjuntos são coerentes e possuem rótulo em pt-BR
  assert.deepEqual(
    [...aiWriteToolNames],
    [...aiOperationalWriteTools, ...aiOwnerOnlyWriteTools],
  );
  for (const tool of aiAllToolNames) {
    assert.ok(aiToolLabels[tool], `Falta rótulo para ${tool}`);
  }
  assert.equal(aiRoleLabels.owner, "Dono");
  assert.equal(aiRoleLabels.member, "Recepção / equipe");
  assert.equal(aiRoleLabels.viewer, "Consulta");
  assert.equal(aiSegmentLabels.estetica_automotiva, "Estética automotiva");
  assert.equal(aiSegmentLabels.geral, "Workspace geral");
  assert.equal(aiAuditStatusLabels.pending_confirmation, "Aguardando confirmação");
  assert.equal(aiAuditStatusLabels.confirmed, "Confirmado e executado");

  // Ferramentas somente leitura
  for (const tool of aiReadToolNames) {
    assert.equal(isWriteAiTool(tool), false);
    assert.equal(isOwnerOnlyAiTool(tool), false);
    assert.equal(canUseAiTool("owner", tool), true);
    assert.equal(canUseAiTool("admin", tool), true);
    assert.equal(canUseAiTool("member", tool), true);
    assert.equal(canUseAiTool("viewer", tool), true);
  }
  assert.equal(canUseAiTool("viewer", "software_help"), true);

  // Ferramentas operacionais: owner/admin/member podem; viewer não
  for (const tool of aiOperationalWriteTools) {
    assert.equal(isWriteAiTool(tool), true);
    assert.equal(isOwnerOnlyAiTool(tool), false);
    assert.equal(canUseAiTool("owner", tool), true);
    assert.equal(canUseAiTool("admin", tool), true);
    assert.equal(canUseAiTool("member", tool), true);
    assert.equal(canUseAiTool("viewer", tool), false);
  }

  // Ferramentas exclusivas do Dono (preços, boxes e configurações do workspace/site)
  for (const tool of aiOwnerOnlyWriteTools) {
    assert.equal(isWriteAiTool(tool), true);
    assert.equal(isOwnerOnlyAiTool(tool), true);
    assert.equal(canUseAiTool("owner", tool), true);
    assert.equal(canUseAiTool("admin", tool), false);
    assert.equal(canUseAiTool("member", tool), false);
    assert.equal(canUseAiTool("viewer", tool), false);
  }

  // WhatsApp e geração de mídia: owner/admin/member podem; viewer bloqueado
  for (const tool of ["prepare_whatsapp_draft", "generate_image", "generate_video"]) {
    assert.equal(isWriteAiTool(tool), false);
    assert.equal(isOwnerOnlyAiTool(tool), false);
    assert.equal(canUseAiTool("owner", tool), true);
    assert.equal(canUseAiTool("admin", tool), true);
    assert.equal(canUseAiTool("member", tool), true);
    assert.equal(canUseAiTool("viewer", tool), false);
  }

  // Ferramenta desconhecida é negada para qualquer papel
  assert.equal(canUseAiTool("owner", "drop_database"), false);
  assert.equal(canUseAiTool("member", "unknown_tool"), false);
});

test("buildAiWhatsAppUrl e formatCentsPtBr normalizam telefones brasileiros e valores monetários", () => {
  assert.equal(
    buildAiWhatsAppUrl("(27) 99999-1111", "Olá Marina! Seu veículo está pronto."),
    `https://wa.me/5527999991111?text=${encodeURIComponent("Olá Marina! Seu veículo está pronto.")}`,
  );
  assert.equal(
    buildAiWhatsAppUrl("2733224455", "   "),
    "https://wa.me/552733224455",
  );
  // Números que já trazem DDI (12 a 15 dígitos) não duplicam 55
  assert.equal(
    buildAiWhatsAppUrl("+55 (11) 98888-7777", "  Confirmando horário às 14h  "),
    `https://wa.me/5511988887777?text=${encodeURIComponent("Confirmando horário às 14h")}`,
  );
  assert.equal(
    buildAiWhatsAppUrl("+44 20 7946 0958", "Hello"),
    "https://wa.me/442079460958?text=Hello",
  );

  // Entradas inválidas retornam null
  assert.equal(buildAiWhatsAppUrl("", "Oi"), null);
  assert.equal(buildAiWhatsAppUrl(null, "Oi"), null);
  assert.equal(buildAiWhatsAppUrl(undefined, "Oi"), null);
  assert.equal(buildAiWhatsAppUrl("99999-1111", "Oi"), null);
  assert.equal(buildAiWhatsAppUrl("1234567890123456", "Oi"), null);

  // Formatação monetária pt-BR
  assert.match(formatCentsPtBr(145000), /^R\$\s1\.450,00$/);
  assert.match(formatCentsPtBr(0), /^R\$\s0,00$/);
  assert.match(formatCentsPtBr(199990), /^R\$\s1\.999,90$/);
});

test("constantes de cota de mídia, TTL de proposta e esquemas de entrada da Saints IA", () => {
  assert.equal(AI_MEDIA_LIMIT_IMAGES_30D, 20);
  assert.equal(AI_MEDIA_LIMIT_VIDEOS_30D, 5);
  assert.equal(AI_PROPOSAL_TTL_MINUTES, 15);
  assert.deepEqual([...aiMediaKinds], ["image", "video"]);
  assert.deepEqual([...aiMediaAspectRatios], ["1:1", "4:5", "9:16", "16:9"]);
  assert.deepEqual([...aiMediaProviderModes], ["live", "simulated"]);

  // aiAssistantRequestSchema: chat, help e tool
  const chatParsed = aiAssistantRequestSchema.parse({
    mode: "chat",
    message: "  Conferir agenda de hoje  ",
  });
  assert.deepEqual(chatParsed, {
    mode: "chat",
    message: "Conferir agenda de hoje",
    screen: "assistant",
    prefer_llm: true,
  });

  const helpParsed = aiAssistantRequestSchema.parse({
    mode: "help",
    question: "Como usar a agenda por box?",
    screen: "agenda",
  });
  assert.deepEqual(helpParsed, {
    mode: "help",
    question: "Como usar a agenda por box?",
    screen: "agenda",
  });

  const toolParsed = aiAssistantRequestSchema.parse({
    mode: "tool",
    tool: "update_service_price",
    params: { service_name: "Polimento", base_price_cents: 195000 },
    screen: "settings",
  });
  assert.equal(toolParsed.mode, "tool");
  assert.equal(toolParsed.tool, "update_service_price");

  // Rejeita campos extras (strictObject) e organization_id injetado no corpo
  assert.equal(
    aiAssistantRequestSchema.safeParse({
      mode: "chat",
      message: "Oi",
      organization_id: UUID_1,
    }).success,
    false,
  );
  assert.equal(
    aiAssistantRequestSchema.safeParse({ mode: "chat", message: "   " }).success,
    false,
  );
  assert.equal(
    aiAssistantRequestSchema.safeParse({ mode: "tool", tool: "invalid_tool" }).success,
    false,
  );

  // Decisão de proposta
  assert.deepEqual(aiProposalDecisionSchema.parse({ decision: "confirm" }), { decision: "confirm" });
  assert.deepEqual(aiProposalDecisionSchema.parse({ decision: "cancel" }), { decision: "cancel" });
  assert.equal(aiProposalDecisionSchema.safeParse({ decision: "approve" }).success, false);
  assert.equal(
    aiProposalDecisionSchema.safeParse({ decision: "confirm", extra: 1 }).success,
    false,
  );

  // Mídia (geração e salvamento na biblioteca)
  const mediaImg = aiMediaGenerateSchema.parse({
    kind: "image",
    prompt: "  Estúdio automotivo com iluminação prateada e carro vitrificado  ",
  });
  assert.equal(mediaImg.aspect_ratio, "1:1");
  assert.equal(mediaImg.require_provider, undefined);

  const mediaStrict = aiMediaGenerateSchema.parse({
    kind: "video",
    prompt: "Vídeo curto de antes e depois de polimento automotivo",
    aspect_ratio: "9:16",
    title: "Reels polimento",
    require_provider: true,
  });
  assert.equal(mediaStrict.require_provider, true);
  assert.equal(mediaStrict.aspect_ratio, "9:16");

  assert.equal(aiMediaGenerateSchema.safeParse({ kind: "image", prompt: "abc" }).success, false);
  assert.equal(
    aiMediaGenerateSchema.safeParse({ kind: "audio", prompt: "Descrição válida" }).success,
    false,
  );
  assert.equal(
    aiMediaGenerateSchema.safeParse({
      kind: "image",
      prompt: "Descrição válida",
      aspect_ratio: "21:9",
    }).success,
    false,
  );

  assert.deepEqual(aiMediaPatchSchema.parse({ saved_to_library: true, title: "Campanha" }), {
    saved_to_library: true,
    title: "Campanha",
  });
  assert.equal(aiMediaPatchSchema.safeParse({ saved_to_library: "yes" }).success, false);
});

test("esquemas de parâmetros das ferramentas validam regras de negócio e integridade", () => {
  // update_service_price: exige identificador + pelo menos um campo para alterar
  assert.equal(
    aiUpdateServicePriceParamsSchema.safeParse({
      service_name: "Polimento técnico",
      base_price_cents: 195000,
    }).success,
    true,
  );
  assert.equal(
    aiUpdateServicePriceParamsSchema.safeParse({ base_price_cents: 195000 }).success,
    false,
  );
  assert.equal(
    aiUpdateServicePriceParamsSchema.safeParse({ service_name: "Polimento técnico" }).success,
    false,
  );
  assert.equal(
    aiUpdateServicePriceParamsSchema.safeParse({
      service_id: UUID_1,
      base_price_cents: -100,
    }).success,
    false,
  );

  // update_box
  assert.equal(
    aiUpdateBoxParamsSchema.safeParse({ box_name: "Box 1", description: "Box de vitrificação" })
      .success,
    true,
  );
  assert.equal(aiUpdateBoxParamsSchema.safeParse({ active: false }).success, false);

  // update_workspace_settings: exige pelo menos uma configuração
  assert.equal(
    aiUpdateWorkspaceSettingsParamsSchema.safeParse({ hours: "Seg a Sáb, 8h às 18h" }).success,
    true,
  );
  assert.equal(aiUpdateWorkspaceSettingsParamsSchema.safeParse({}).success, false);

  // create_contact & link_vehicle
  assert.equal(
    aiCreateContactParamsSchema.parse({ name: "  Lucas Silva  ", phone: "27999990000" }).customer,
    true,
  );
  assert.equal(
    aiLinkVehicleParamsSchema.safeParse({
      contact_id: UUID_1,
      brand: "Porsche",
      model: "911",
      identifier: "ABC1D23",
    }).success,
    true,
  );

  // create_studio_quote
  assert.equal(
    aiCreateStudioQuoteParamsSchema.safeParse({
      contact_id: UUID_1,
      asset_id: UUID_2,
      title: "Orçamento vitrificação",
      expires_on: "2026-12-30",
      lines: [{ service: UUID_3, quantity: 1, unit_cents: 250000 }],
    }).success,
    true,
  );
  assert.equal(
    aiCreateStudioQuoteParamsSchema.safeParse({
      contact_id: UUID_1,
      asset_id: UUID_2,
      title: "Sem itens",
      expires_on: "2026-12-30",
      lines: [],
    }).success,
    false,
  );

  // create_reservation (reserva + bloqueio) & transition_reservation
  assert.equal(
    aiCreateReservationParamsSchema.safeParse({
      kind: "reservation",
      resource_id: UUID_1,
      starts_at: "2026-12-20T12:00:00Z",
      ends_at: "2026-12-20T14:00:00Z",
      contact_id: UUID_2,
      asset_id: UUID_3,
      service_id: UUID_1,
      service_description: "Lavagem detalhada completa.",
    }).success,
    true,
  );
  assert.equal(
    aiCreateReservationParamsSchema.safeParse({
      kind: "block",
      resource_id: UUID_1,
      starts_at: "2026-12-20T15:00:00Z",
      ends_at: "2026-12-20T17:00:00Z",
      block_reason: "Manutenção de iluminação do box",
    }).success,
    true,
  );
  assert.equal(
    aiTransitionReservationParamsSchema.safeParse({
      reservation_id: UUID_1,
      action: "confirm",
      expected_revision: 1,
    }).success,
    true,
  );

  // start_attendance & advance_attendance (exige data ou justificativa na entrega)
  assert.equal(aiStartAttendanceParamsSchema.safeParse({ reservation_id: UUID_1 }).success, true);
  assert.equal(
    aiAdvanceAttendanceParamsSchema.safeParse({
      attendance_id: UUID_1,
      expected_revision: 2,
      next_stage: "ready",
    }).success,
    true,
  );
  assert.equal(
    aiAdvanceAttendanceParamsSchema.safeParse({
      attendance_id: UUID_1,
      expected_revision: 3,
      next_stage: "delivered",
      next_maintenance_on: null,
      skip_maintenance_reason: "   ",
    }).success,
    false,
  );
  assert.equal(
    aiAdvanceAttendanceParamsSchema.safeParse({
      attendance_id: UUID_1,
      expected_revision: 3,
      next_stage: "delivered",
      next_maintenance_on: "2027-03-20",
    }).success,
    true,
  );

  // update_maintenance_return, deals, proposal document & whatsapp draft
  assert.equal(
    aiUpdateReturnParamsSchema.safeParse({
      return_id: UUID_1,
      expected_revision: 1,
      action: "mark_contacted",
    }).success,
    true,
  );
  assert.equal(
    aiCreateDealParamsSchema.safeParse({
      contact_id: UUID_1,
      title: "Projeto anual",
      amount_cents: 500000,
    }).success,
    true,
  );
  assert.equal(
    aiUpdateDealStageParamsSchema.safeParse({
      deal_id: UUID_1,
      expected_revision: 1,
      stage: "Proposta",
    }).success,
    true,
  );
  assert.equal(
    aiCreateProposalDocumentParamsSchema.safeParse({
      title: "Proposta de consultoria",
      client_name: "Empresa Exemplo",
      scope: "Implantação operacional",
      items: "Diagnóstico e acompanhamento",
      terms: "Pagamento em 2 parcelas",
      amount_cents: 320000,
      expires_on: "2026-12-31",
    }).success,
    true,
  );
  assert.equal(
    aiWhatsAppDraftParamsSchema.parse({ query: "Marina" }).kind,
    "general_contact",
  );
});

test("diagnósticos comerciais (Sprint 6): registro no contrato, RBAC e esquemas de entrada", () => {
  assert.ok(aiReadToolNames.includes("diagnose_weekly_open_slots"));
  assert.ok(aiReadToolNames.includes("diagnose_stale_quotes"));
  assert.equal(aiToolLabels.diagnose_weekly_open_slots, "Janelas livres da semana");
  assert.equal(aiToolLabels.diagnose_stale_quotes, "Orçamentos sem resposta (+3 dias)");

  for (const tool of ["diagnose_weekly_open_slots", "diagnose_stale_quotes"]) {
    assert.equal(isWriteAiTool(tool), false);
    assert.equal(isOwnerOnlyAiTool(tool), false);
    for (const role of ["owner", "admin", "member", "viewer"]) {
      assert.equal(canUseAiTool(role, tool), true);
    }
  }

  // aiDiagnoseWeeklyOpenSlotsParamsSchema
  assert.deepEqual(aiDiagnoseWeeklyOpenSlotsParamsSchema.parse({}), {
    include_sunday: false,
    min_slot_minutes: 60,
  });
  assert.deepEqual(
    aiDiagnoseWeeklyOpenSlotsParamsSchema.parse({
      date: "2026-12-28",
      include_sunday: true,
      min_slot_minutes: 120,
    }),
    { date: "2026-12-28", include_sunday: true, min_slot_minutes: 120 },
  );
  assert.equal(aiDiagnoseWeeklyOpenSlotsParamsSchema.safeParse({ min_slot_minutes: 15 }).success, false);
  assert.equal(aiDiagnoseWeeklyOpenSlotsParamsSchema.safeParse({ min_slot_minutes: 481 }).success, false);
  assert.equal(aiDiagnoseWeeklyOpenSlotsParamsSchema.safeParse({ date: "28/12/2026" }).success, false);
  assert.equal(
    aiDiagnoseWeeklyOpenSlotsParamsSchema.safeParse({ organization_id: UUID_1 }).success,
    false,
  );

  // aiDiagnoseStaleQuotesParamsSchema
  assert.deepEqual(aiDiagnoseStaleQuotesParamsSchema.parse({}), { min_days: 3 });
  assert.deepEqual(aiDiagnoseStaleQuotesParamsSchema.parse({ min_days: 7 }), { min_days: 7 });
  assert.equal(aiDiagnoseStaleQuotesParamsSchema.safeParse({ min_days: 0 }).success, false);
  assert.equal(aiDiagnoseStaleQuotesParamsSchema.safeParse({ min_days: 91 }).success, false);
  assert.equal(
    aiDiagnoseStaleQuotesParamsSchema.safeParse({ organization_id: UUID_1 }).success,
    false,
  );
});

test("computeWeeklyOpenSlots analisa boxes ativos, bloqueios, janela decorrida, após 18h, domingo e ranking", () => {
  const resources = [
    { id: "box-inactive", organization_id: UUID_1, name: "Box Inativo", description: "", display_order: 0, active: false, revision: 1 },
    { id: "box-2", organization_id: UUID_1, name: "Box 2", description: "", display_order: 2, active: true, revision: 1 },
    { id: "box-1", organization_id: UUID_1, name: "Box 1", description: "", display_order: 1, active: true, revision: 1 },
  ];
  // 2026-12-28 (segunda), 2026-12-29 (terça), 2026-12-30 (quarta)
  const reservations = [
    // Box 1 na terça: confirmado 09:00-12:00 e bloqueado 14:00-16:00 -> sobra 08-09 (1h), 12-14 (2h), 16-18 (2h)
    {
      id: "r1",
      organization_id: UUID_1,
      resource_id: "box-1",
      kind: "reservation",
      status: "confirmed",
      starts_at: "2026-12-29T09:00:00-03:00",
      ends_at: "2026-12-29T12:00:00-03:00",
    },
    {
      id: "r2",
      organization_id: UUID_1,
      resource_id: "box-1",
      kind: "block",
      status: "blocked",
      starts_at: "2026-12-29T14:00:00-03:00",
      ends_at: "2026-12-29T16:00:00-03:00",
    },
    // Box 2 na terça: pendente 08:00-10:00 -> sobra 10:00-18:00 (8h)
    {
      id: "r3",
      organization_id: UUID_1,
      resource_id: "box-2",
      kind: "reservation",
      status: "pending_confirmation",
      starts_at: "2026-12-29T08:00:00-03:00",
      ends_at: "2026-12-29T10:00:00-03:00",
    },
    // Cancelado e concluído NÃO bloqueiam janela
    {
      id: "r4",
      organization_id: UUID_1,
      resource_id: "box-2",
      kind: "reservation",
      status: "cancelled",
      starts_at: "2026-12-29T10:00:00-03:00",
      ends_at: "2026-12-29T18:00:00-03:00",
    },
    {
      id: "r5",
      organization_id: UUID_1,
      resource_id: "box-2",
      kind: "reservation",
      status: "completed",
      starts_at: "2026-12-29T10:00:00-03:00",
      ends_at: "2026-12-29T18:00:00-03:00",
    },
  ];

  // Hoje = segunda 2026-12-28 às 10:15 (-03:00) -> arredonda para 10:30 até 18:00 (7h30 = 450min)
  const result = computeWeeklyOpenSlots({
    resources,
    reservations,
    weekDays: ["2026-12-28", "2026-12-29"],
    todayYmd: "2026-12-28",
    nowIso: "2026-12-28T10:15:00-03:00",
    timeZone: "America/Sao_Paulo",
    minSlotMinutes: 60,
  });

  assert.equal(result.activeBoxCount, 2);
  assert.equal(result.bestSlots.some(slot => slot.resourceId === "box-inactive"), false);
  // Segunda-feira vem primeiro por data, Box 1 antes de Box 2 (display_order), ambos com 450min (10:30-18:00)
  assert.equal(result.bestSlots[0].date, "2026-12-28");
  assert.equal(result.bestSlots[0].resourceId, "box-1");
  assert.equal(result.bestSlots[0].startTime, "10:30");
  assert.equal(result.bestSlots[0].endTime, "18:00");
  assert.equal(result.bestSlots[0].durationMinutes, 450);

  // Terça-feira: maior janela primeiro -> Box 2 (10:00-18:00 = 480min), depois Box 1 (12:00-14:00 e 16:00-18:00 = 120min, 08:00-09:00 = 60min)
  const tuesdaySlots = result.bestSlots.filter(slot => slot.date === "2026-12-29");
  assert.equal(tuesdaySlots[0].resourceId, "box-2");
  assert.equal(tuesdaySlots[0].durationMinutes, 480);
  assert.equal(tuesdaySlots[1].resourceId, "box-1");
  assert.equal(tuesdaySlots[1].durationMinutes, 120);
  assert.equal(tuesdaySlots[3].durationMinutes, 60);

  // Após 18:00 no mesmo dia (effectiveStartMs >= dayEndMs): hoje não gera janelas negativas/vazias
  const afterHours = computeWeeklyOpenSlots({
    resources,
    reservations: [],
    weekDays: ["2026-12-28", "2026-12-29"],
    todayYmd: "2026-12-28",
    nowIso: "2026-12-28T18:10:00-03:00",
    timeZone: "America/Sao_Paulo",
  });
  assert.equal(afterHours.bestSlots.some(slot => slot.date === "2026-12-28"), false);
  assert.equal(afterHours.bestSlots.every(slot => slot.date === "2026-12-29"), true);
  assert.equal(afterHours.bestSlots[0].durationMinutes, 600);

  // Dias passados são ignorados e lista sem domingo (include_sunday = false) não inclui domingo
  const pastAndSunday = computeWeeklyOpenSlots({
    resources: [resources[1]],
    reservations: [],
    weekDays: ["2026-12-27", "2026-12-28"], // 27 é domingo (passado se hoje=28), ou se hoje=27 e weekDays Mon..Sat
    todayYmd: "2026-12-28",
    nowIso: "2026-12-28T07:00:00-03:00",
    timeZone: "America/Sao_Paulo",
  });
  assert.equal(pastAndSunday.bestSlots.some(slot => slot.date === "2026-12-27"), false);
  assert.equal(pastAndSunday.bestSlots.length, 1);

  // Simula hoje = domingo 2026-12-27 com include_sunday=false (weekDays da próxima semana Seg..Sáb sem domingo)
  const sundayExcluded = computeWeeklyOpenSlots({
    resources: [resources[1]],
    reservations: [],
    weekDays: ["2026-12-28", "2026-12-29"],
    todayYmd: "2026-12-27",
    nowIso: "2026-12-27T11:00:00-03:00",
    timeZone: "America/Sao_Paulo",
  });
  assert.equal(sundayExcluded.bestSlots.some(slot => slot.date === "2026-12-27"), false);
  assert.equal(sundayExcluded.bestSlots[0].date, "2026-12-28");
});

test("filterStaleSentQuotes filtra enviados > 3 dias sem decisão e ordena do mais antigo para o mais recente", () => {
  const nowMs = Date.parse("2026-12-28T15:00:00Z");
  const baseDetails = {
    studio: "Studio Teste",
    vehicle: { brand: "BMW", model: "320i", plate: "ABC1D23" },
    lines: [],
  };
  const makeQuote = (id, overrides) => ({
    id,
    title: `Orçamento ${id}`,
    contact_id: UUID_1,
    status: "sent",
    quote_sent_at: new Date(nowMs - 5 * 86_400_000).toISOString(),
    quote_decided_at: null,
    client_name: "Cliente Teste",
    expires_on: "2027-01-15",
    total_cents: 150000,
    quote_details: baseDetails,
    ...overrides,
  });

  const quotes = [
    makeQuote("exact-3d", { quote_sent_at: new Date(nowMs - 3 * 86_400_000).toISOString() }), // limite <= 3d excluído
    makeQuote("recent-2d", { quote_sent_at: new Date(nowMs - 2 * 86_400_000).toISOString() }),
    makeQuote("stale-4d", { quote_sent_at: new Date(nowMs - 4 * 86_400_000).toISOString() }), // incluído (4 dias)
    makeQuote("stale-6d", { quote_sent_at: new Date(nowMs - 6 * 86_400_000).toISOString() }), // mais antigo -> 1º
    makeQuote("decided-5d", { quote_decided_at: new Date(nowMs - 86_400_000).toISOString() }), // já decidido -> excluído
    makeQuote("approved-5d", { status: "approved" }), // não sent -> excluído
    makeQuote("draft-5d", { status: "draft", quote_sent_at: null }), // draft -> excluído
  ];

  const stale = filterStaleSentQuotes(quotes, { minDays: 3, nowMs, timeZone: "America/Sao_Paulo" });
  assert.deepEqual(
    stale.map(entry => ({ id: entry.quote.id, daysWaiting: entry.daysWaiting })),
    [
      { id: "stale-6d", daysWaiting: 6 },
      { id: "stale-4d", daysWaiting: 4 },
    ],
  );
});
