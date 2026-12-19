import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceAttendanceBaseSchema,
  advanceAttendanceSchema,
  attendanceNextActionLabels,
  attendanceNextStage,
  attendanceStageLabels,
  attendanceStageShortLabels,
  attendanceStages,
  buildManualReturnWhatsAppUrl,
  classifyReturnDue,
  defaultReturnWhatsAppMessage,
  formatShortDayPtBr,
  formatTimePtBr,
  formatYmdPtBr,
  maintenanceReturnStatusLabels,
  returnsQuerySchema,
  startAttendanceSchema,
  suggestNextMaintenanceDate,
  suggestNextMaintenanceDays,
  todayQuerySchema,
  todayUrl,
  updateReturnSchema,
} from "../../src/features/operations/studio-today-contract.ts";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const RES_ID = "22222222-2222-4222-8222-222222222222";

test("suggestNextMaintenanceDate sugere prazos por categoria de serviço e respeita virada de mês/ano", () => {
  assert.equal(suggestNextMaintenanceDays("PPF Frontal Completo"), 180);
  assert.equal(suggestNextMaintenanceDays("Aplicação de película protetora"), 180);
  assert.equal(suggestNextMaintenanceDays("Polimento técnico em 2 etapas"), 120);
  assert.equal(suggestNextMaintenanceDays("Correção de verniz"), 120);
  assert.equal(suggestNextMaintenanceDays("Vitrificação cerâmica 9H"), 90);
  assert.equal(suggestNextMaintenanceDays("Coating de vidros"), 90);
  assert.equal(suggestNextMaintenanceDays("Lavagem técnica detalhada"), 30);
  assert.equal(suggestNextMaintenanceDays("Higienização interna + selante"), 30);
  assert.equal(suggestNextMaintenanceDays("Enceramento premium"), 30);
  assert.equal(suggestNextMaintenanceDays("Serviço personalizado"), 90);
  assert.equal(suggestNextMaintenanceDays(null), 90);

  // Datas calculadas a partir de 2026-12-19 (virada de ano)
  assert.equal(suggestNextMaintenanceDate("Lavagem técnica", "2026-12-19"), "2027-01-18");
  assert.equal(suggestNextMaintenanceDate("Vitrificação cerâmica 9H", "2026-12-19"), "2027-03-19");
  assert.equal(suggestNextMaintenanceDate("Polimento técnico", "2026-12-19"), "2027-04-18");
  assert.equal(suggestNextMaintenanceDate("PPF Frontal", "2026-12-19"), "2027-06-17");
  assert.equal(suggestNextMaintenanceDate("Vitrificação", "data-invalida"), "data-invalida");
});

test("buildManualReturnWhatsAppUrl e defaultReturnWhatsAppMessage montam link manual seguro para WhatsApp", () => {
  const message = defaultReturnWhatsAppMessage({
    clientName: "  Camila Rocha ",
    vehicleLabel: "Audi Q5",
    plate: "ghi7j89",
    serviceName: "Polimento técnico",
    dueOn: "2026-12-26",
  });
  assert.equal(
    message,
    "Olá, Camila Rocha! Tudo bem? Passando para lembrar da manutenção recomendada do seu Audi Q5 (GHI7J89) referente ao serviço de Polimento técnico, prevista para 26/12/2026. Podemos agendar o melhor horário para você no estúdio?",
  );

  // Fallback quando campos opcionais não estão preenchidos
  const minimal = defaultReturnWhatsAppMessage({
    clientName: " ",
    vehicleLabel: "",
  });
  assert.equal(
    minimal,
    "Olá, cliente! Tudo bem? Passando para lembrar da manutenção recomendada do seu veículo. Podemos agendar o melhor horário para você no estúdio?",
  );

  // Normalização de telefone brasileiro (10 ou 11 dígitos recebe DDI 55)
  assert.equal(
    buildManualReturnWhatsAppUrl("(27) 99999-3333", "Oi Camila, vamos agendar?"),
    `https://wa.me/5527999993333?text=${encodeURIComponent("Oi Camila, vamos agendar?")}`,
  );
  assert.equal(
    buildManualReturnWhatsAppUrl("2733221100", "   "),
    "https://wa.me/552733221100",
  );
  // Telefone já com DDI (12-15 dígitos) não duplica 55
  assert.equal(
    buildManualReturnWhatsAppUrl("+55 (27) 99999-3333", "Mensagem editada!"),
    `https://wa.me/5527999993333?text=${encodeURIComponent("Mensagem editada!")}`,
  );
  // Entradas inválidas retornam null
  assert.equal(buildManualReturnWhatsAppUrl("", "Olá"), null);
  assert.equal(buildManualReturnWhatsAppUrl(null, "Olá"), null);
  assert.equal(buildManualReturnWhatsAppUrl("12345", "Olá"), null);
  assert.equal(buildManualReturnWhatsAppUrl("1234567890123456", "Olá"), null);
});

test("helpers de estágio, prazos de retorno, formatação pt-BR e todayUrl", () => {
  assert.deepEqual(attendanceStages, ["arrived", "in_progress", "ready", "delivered"]);
  assert.equal(attendanceStageLabels.arrived, "Chegada registrada");
  assert.equal(attendanceStageShortLabels.ready, "Pronto");
  assert.equal(attendanceNextStage.arrived, "in_progress");
  assert.equal(attendanceNextStage.in_progress, "ready");
  assert.equal(attendanceNextStage.ready, "delivered");
  assert.equal(attendanceNextStage.delivered, null);
  assert.equal(attendanceNextActionLabels.ready, "Registrar entrega");
  assert.equal(maintenanceReturnStatusLabels.pending, "Pendente");
  assert.equal(maintenanceReturnStatusLabels.contacted, "Contatado");
  assert.equal(maintenanceReturnStatusLabels.completed, "Concluído");

  assert.equal(formatYmdPtBr("2026-12-26"), "26/12/2026");
  assert.equal(formatYmdPtBr("invalido"), "");
  assert.equal(formatShortDayPtBr("2026-12-26"), "26/12");
  assert.equal(formatTimePtBr("2026-12-19T12:30:00Z", "America/Sao_Paulo"), "09:30");
  assert.equal(formatTimePtBr("invalido"), "");

  assert.deepEqual(classifyReturnDue("2026-12-18", "2026-12-19"), {
    bucket: "overdue",
    daysDiff: -1,
    label: "Atrasado há 1 dia · 18/12",
  });
  assert.deepEqual(classifyReturnDue("2026-12-15", "2026-12-19"), {
    bucket: "overdue",
    daysDiff: -4,
    label: "Atrasado há 4 dias · 15/12",
  });
  assert.deepEqual(classifyReturnDue("2026-12-19", "2026-12-19"), {
    bucket: "today",
    daysDiff: 0,
    label: "Hoje · 19/12",
  });
  assert.deepEqual(classifyReturnDue("2026-12-20", "2026-12-19"), {
    bucket: "upcoming",
    daysDiff: 1,
    label: "Em 1 dia · 20/12",
  });
  assert.deepEqual(classifyReturnDue("2026-12-26", "2026-12-19"), {
    bucket: "upcoming",
    daysDiff: 7,
    label: "Em 7 dias · 26/12",
  });
  assert.deepEqual(classifyReturnDue("2027-01-18", "2026-12-19"), {
    bucket: "future",
    daysDiff: 30,
    label: "Em 30 dias · 18/01",
  });

  assert.equal(todayUrl(ORG_ID), `/app?organization=${ORG_ID}`);
  assert.equal(
    todayUrl(ORG_ID, { date: "2026-12-19" }),
    `/app?organization=${ORG_ID}&date=2026-12-19`,
  );
});

test("esquemas Zod da operação do dia e lista de retorno manual validam regras de entrega e conclusão", () => {
  assert.deepEqual(todayQuerySchema.parse({}), {});
  assert.deepEqual(todayQuerySchema.parse({ date: "2026-12-19" }), { date: "2026-12-19" });
  assert.equal(todayQuerySchema.safeParse({ date: "19/12/2026" }).success, false);
  assert.equal(todayQuerySchema.safeParse({ extra: true }).success, false);

  assert.deepEqual(startAttendanceSchema.parse({ reservation_id: RES_ID }), {
    reservation_id: RES_ID,
  });
  assert.equal(startAttendanceSchema.safeParse({ reservation_id: "invalido" }).success, false);

  // Avanço intermediário não exige próxima manutenção
  assert.equal(
    advanceAttendanceSchema.safeParse({
      expected_revision: 1,
      next_stage: "in_progress",
    }).success,
    true,
  );
  assert.equal(
    advanceAttendanceSchema.safeParse({
      expected_revision: 2,
      next_stage: "ready",
    }).success,
    true,
  );

  // Entrega sem data e sem justificativa falha no schema refinado, mas passa no base schema para o servidor retornar 422
  const blockedDelivery = advanceAttendanceSchema.safeParse({
    expected_revision: 3,
    next_stage: "delivered",
    next_maintenance_on: null,
    skip_maintenance_reason: "   ",
  });
  assert.equal(blockedDelivery.success, false);
  assert.equal(
    blockedDelivery.error.issues[0].message,
    "Informe a data da próxima manutenção ou registre uma justificativa explícita.",
  );
  assert.equal(
    advanceAttendanceBaseSchema.safeParse({
      expected_revision: 3,
      next_stage: "delivered",
    }).success,
    true,
  );

  // Entrega com data da próxima manutenção
  const deliveredWithDate = advanceAttendanceSchema.parse({
    expected_revision: 3,
    next_stage: "delivered",
    next_maintenance_on: "2027-03-19",
  });
  assert.equal(deliveredWithDate.next_maintenance_on, "2027-03-19");

  // Entrega com justificativa explícita sem data
  const deliveredWithReason = advanceAttendanceSchema.parse({
    expected_revision: 3,
    next_stage: "delivered",
    next_maintenance_on: null,
    skip_maintenance_reason: "  Veículo em processo de venda pelo proprietário.  ",
  });
  assert.equal(
    deliveredWithReason.skip_maintenance_reason,
    "Veículo em processo de venda pelo proprietário.",
  );

  // Rejeita revisão inválida ou estágio fora da progressão
  assert.equal(
    advanceAttendanceSchema.safeParse({
      expected_revision: 0,
      next_stage: "in_progress",
    }).success,
    false,
  );
  assert.equal(
    advanceAttendanceSchema.safeParse({
      expected_revision: 1,
      next_stage: "arrived",
    }).success,
    false,
  );

  // Consulta e mutações da lista de retorno manual
  assert.deepEqual(returnsQuerySchema.parse({}), { status: "all" });
  assert.deepEqual(returnsQuerySchema.parse({ status: "open" }), { status: "open" });
  assert.equal(returnsQuerySchema.safeParse({ status: "archived" }).success, false);

  const contacted = updateReturnSchema.parse({
    action: "mark_contacted",
    expected_revision: 1,
    notes: "  Mensagem enviada no WhatsApp  ",
  });
  assert.equal(contacted.action, "mark_contacted");
  assert.equal(contacted.notes, "Mensagem enviada no WhatsApp");

  const completedWithRes = updateReturnSchema.parse({
    action: "complete",
    expected_revision: 2,
    generated_reservation: true,
    generated_reservation_id: RES_ID,
    notes: "Cliente agendou manutenção.",
  });
  assert.equal(completedWithRes.action, "complete");
  assert.equal(completedWithRes.generated_reservation, true);
  assert.equal(completedWithRes.generated_reservation_id, RES_ID);

  // Rejeita vincular generated_reservation_id quando generated_reservation = false
  const invalidGenRes = updateReturnSchema.safeParse({
    action: "complete",
    expected_revision: 2,
    generated_reservation: false,
    generated_reservation_id: RES_ID,
  });
  assert.equal(invalidGenRes.success, false);
  assert.equal(
    invalidGenRes.error.issues[0].message,
    "Marque que o retorno gerou reserva ao vincular um agendamento.",
  );
});
