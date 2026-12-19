import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_AGENDA_END_HOUR,
  DEFAULT_AGENDA_START_HOUR,
  agendaQuerySchema,
  agendaUrl,
  agendaWeekBounds,
  computeReservationEndIso,
  createReservationSchema,
  formatSlotTimeRange,
  isActiveSlotStatus,
  localCalendarDate,
  reservationMultiDayInfo,
  transitionReservationSchema,
} from "../../src/features/agenda/agenda-contract.ts";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const BOX_ID = "22222222-2222-4222-8222-222222222222";
const CONTACT_ID = "33333333-3333-4333-8333-333333333333";
const ASSET_ID = "44444444-4444-4444-8444-444444444444";
const SERVICE_ID = "55555555-5555-4555-8555-555555555555";
const QUOTE_ID = "66666666-6666-4666-8666-666666666666";

test("agendaWeekBounds calcula Segunda a Sábado por padrão e inclui Domingo quando solicitado", () => {
  assert.equal(DEFAULT_AGENDA_START_HOUR, 8);
  assert.equal(DEFAULT_AGENDA_END_HOUR, 18);

  // 2026-12-23 é quarta-feira -> segunda 2026-12-21 a sábado 2026-12-26
  const midWeek = agendaWeekBounds("2026-12-23", false);
  assert.equal(midWeek.start, "2026-12-21");
  assert.equal(midWeek.end, "2026-12-26");
  assert.deepEqual(midWeek.days, [
    "2026-12-21",
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
    "2026-12-25",
    "2026-12-26",
  ]);

  // Com domingo incluído -> 7 dias até 2026-12-27
  const withSunday = agendaWeekBounds("2026-12-23", true);
  assert.equal(withSunday.start, "2026-12-21");
  assert.equal(withSunday.end, "2026-12-27");
  assert.equal(withSunday.days.length, 7);
  assert.equal(withSunday.days[6], "2026-12-27");

  // Âncora no domingo 2026-12-27 pertence à semana que começou em 2026-12-21
  const fromSunday = agendaWeekBounds("2026-12-27", true);
  assert.equal(fromSunday.start, "2026-12-21");
  assert.equal(fromSunday.end, "2026-12-27");

  // Virada de ano: 2026-12-31 (quinta-feira) -> segunda 2026-12-28 a domingo 2027-01-03
  const yearRollover = agendaWeekBounds("2026-12-31", true);
  assert.equal(yearRollover.start, "2026-12-28");
  assert.equal(yearRollover.end, "2027-01-03");
});

test("reservationMultiDayInfo gera rótulos Dia X/Y e respeita fuso e fronteira de meia-noite", () => {
  // Mesmo dia
  const single = reservationMultiDayInfo(
    "2026-12-21T09:00:00-03:00",
    "2026-12-21T12:00:00-03:00",
    "2026-12-21",
    "America/Sao_Paulo",
  );
  assert.deepEqual(single, {
    isMultiDay: false,
    startDate: "2026-12-21",
    endDate: "2026-12-21",
    dayIndex: 1,
    totalDays: 1,
    label: null,
  });

  // Serviço de 2 dias (Dia 1/2 e Dia 2/2)
  const day1 = reservationMultiDayInfo(
    "2026-12-21T08:00:00-03:00",
    "2026-12-22T18:00:00-03:00",
    "2026-12-21",
    "America/Sao_Paulo",
  );
  assert.equal(day1.isMultiDay, true);
  assert.equal(day1.totalDays, 2);
  assert.equal(day1.dayIndex, 1);
  assert.equal(day1.label, "Dia 1/2");

  const day2 = reservationMultiDayInfo(
    "2026-12-21T08:00:00-03:00",
    "2026-12-22T18:00:00-03:00",
    "2026-12-22",
    "America/Sao_Paulo",
  );
  assert.equal(day2.dayIndex, 2);
  assert.equal(day2.label, "Dia 2/2");

  // Serviço de 3 dias
  const day3 = reservationMultiDayInfo(
    "2026-12-21T08:00:00-03:00",
    "2026-12-23T17:00:00-03:00",
    "2026-12-22",
    "America/Sao_Paulo",
  );
  assert.equal(day3.totalDays, 3);
  assert.equal(day3.dayIndex, 2);
  assert.equal(day3.label, "Dia 2/3");

  // Virada UTC às 01:00Z ainda é dia anterior em America/Sao_Paulo
  assert.equal(localCalendarDate("2026-12-22T01:30:00Z", "America/Sao_Paulo"), "2026-12-21");
  assert.equal(localCalendarDate("2026-12-22T01:30:00Z", "UTC"), "2026-12-22");

  // Término exato às 00:00 do dia seguinte não abre um segundo dia civil
  const midnightEnd = reservationMultiDayInfo(
    "2026-12-21T20:00:00-03:00",
    "2026-12-22T00:00:00-03:00",
    "2026-12-21",
    "America/Sao_Paulo",
  );
  assert.equal(midnightEnd.isMultiDay, false);
  assert.equal(midnightEnd.label, null);
});

test("computeReservationEndIso calcula término automático por horas e dias", () => {
  assert.equal(
    computeReservationEndIso("2026-12-21T11:00:00.000Z", 2, "hours"),
    "2026-12-21T13:00:00.000Z",
  );
  assert.equal(
    computeReservationEndIso("2026-12-21T11:00:00.000Z", 1.5, "hours"),
    "2026-12-21T12:30:00.000Z",
  );
  assert.equal(
    computeReservationEndIso("2026-12-21T11:00:00.000Z", 2, "days"),
    "2026-12-23T11:00:00.000Z",
  );
  // Entradas inválidas ou duração <= 0 preservam o início
  assert.equal(computeReservationEndIso("2026-12-21T11:00:00.000Z", 0, "hours"), "2026-12-21T11:00:00.000Z");
  assert.equal(computeReservationEndIso("2026-12-21T11:00:00.000Z", -3, "days"), "2026-12-21T11:00:00.000Z");
  assert.equal(computeReservationEndIso("invalida", 2, "hours"), "invalida");
});

test("formatSlotTimeRange, isActiveSlotStatus e agendaUrl preservam contexto", () => {
  assert.equal(
    formatSlotTimeRange("2026-12-21T09:00:00-03:00", "2026-12-21T11:30:00-03:00", "America/Sao_Paulo"),
    "09:00–11:30",
  );
  assert.equal(
    formatSlotTimeRange("2026-12-21T08:00:00-03:00", "2026-12-22T18:00:00-03:00", "America/Sao_Paulo"),
    "21/12 08:00 → 22/12 18:00",
  );

  for (const status of ["pending_confirmation", "confirmed", "blocked"]) {
    assert.equal(isActiveSlotStatus(status), true, status);
  }
  for (const status of ["rescheduled", "no_show", "cancelled", "completed"]) {
    assert.equal(isActiveSlotStatus(status), false, status);
  }

  assert.equal(agendaUrl(ORG_ID), `/app/agenda?organization=${ORG_ID}`);
  assert.equal(
    agendaUrl(ORG_ID, { view: "week", date: "2026-12-21", box: BOX_ID, includeSunday: true }),
    `/app/agenda?organization=${ORG_ID}&view=week&date=2026-12-21&box=${BOX_ID}&sunday=1`,
  );
  assert.equal(
    agendaUrl(ORG_ID, { novo: true, quote: QUOTE_ID }),
    `/app/agenda?organization=${ORG_ID}&novo=1&quote=${QUOTE_ID}`,
  );
});

test("esquemas Zod da agenda validam consulta, criação de reserva/bloqueio e transições", () => {
  const query = agendaQuerySchema.parse({});
  assert.deepEqual(query, { view: "day", includeSunday: false });
  assert.equal(agendaQuerySchema.safeParse({ view: "month" }).success, false);
  assert.equal(agendaQuerySchema.safeParse({ extra: 1 }).success, false);

  const booking = createReservationSchema.parse({
    kind: "reservation",
    resource_id: BOX_ID,
    starts_at: "2026-12-21T09:00:00-03:00",
    ends_at: "2026-12-21T12:00:00-03:00",
    contact_id: CONTACT_ID,
    asset_id: ASSET_ID,
    service_id: SERVICE_ID,
    quote_document_id: QUOTE_ID,
    service_description: "  Aplicação de PPF frontal completo  ",
    operational_notes: "  Chegada 08:45  ",
  });
  assert.equal(booking.kind, "reservation");
  assert.equal(booking.initial_status, "pending_confirmation");
  assert.equal(booking.service_description, "Aplicação de PPF frontal completo");
  assert.equal(booking.operational_notes, "Chegada 08:45");

  // Rejeita descrição vazia, janela invertida e ausência de offset
  assert.equal(
    createReservationSchema.safeParse({
      kind: "reservation",
      resource_id: BOX_ID,
      starts_at: "2026-12-21T09:00:00-03:00",
      ends_at: "2026-12-21T12:00:00-03:00",
      contact_id: CONTACT_ID,
      asset_id: ASSET_ID,
      service_id: SERVICE_ID,
      service_description: "   ",
    }).success,
    false,
  );
  const inverted = createReservationSchema.safeParse({
    kind: "reservation",
    resource_id: BOX_ID,
    starts_at: "2026-12-21T12:00:00-03:00",
    ends_at: "2026-12-21T09:00:00-03:00",
    contact_id: CONTACT_ID,
    asset_id: ASSET_ID,
    service_id: SERVICE_ID,
    service_description: "Polimento",
  });
  assert.equal(inverted.success, false);
  assert.equal(inverted.error.issues[0].message, "O horário de término precisa ser depois do início.");

  // Bloqueio válido e inválido
  const block = createReservationSchema.parse({
    kind: "block",
    resource_id: BOX_ID,
    starts_at: "2026-12-21T14:00:00-03:00",
    ends_at: "2026-12-21T17:00:00-03:00",
    block_reason: "Manutenção de iluminação",
  });
  assert.equal(block.kind, "block");
  assert.equal(block.operational_notes, "");

  assert.equal(
    createReservationSchema.safeParse({
      kind: "block",
      resource_id: BOX_ID,
      starts_at: "2026-12-21T14:00:00-03:00",
      ends_at: "2026-12-21T17:00:00-03:00",
      block_reason: "",
    }).success,
    false,
  );

  // Transições
  assert.equal(
    transitionReservationSchema.parse({ action: "confirm", expected_revision: 1 }).note,
    "",
  );
  assert.equal(
    transitionReservationSchema.safeParse({ action: "confirm", expected_revision: 0 }).success,
    false,
  );
  assert.equal(
    transitionReservationSchema.safeParse({
      action: "reschedule",
      expected_revision: 2,
      starts_at: "2026-12-22T15:00:00-03:00",
      ends_at: "2026-12-22T14:00:00-03:00",
    }).success,
    false,
  );
  assert.equal(
    transitionReservationSchema.safeParse({
      action: "reschedule",
      expected_revision: 2,
      resource_id: BOX_ID,
      starts_at: "2026-12-22T14:00:00-03:00",
      ends_at: "2026-12-22T16:00:00-03:00",
      note: "Pedido do cliente",
    }).success,
    true,
  );
  assert.equal(
    transitionReservationSchema.safeParse({
      action: "update_details",
      expected_revision: 3,
    }).success,
    false,
  );
  assert.equal(
    transitionReservationSchema.safeParse({
      action: "update_details",
      expected_revision: 3,
      service_description: "Nova descrição detalhada do serviço",
    }).success,
    true,
  );
  assert.equal(
    transitionReservationSchema.safeParse({
      action: "no_show",
      expected_revision: 4,
      note: "Não compareceu após 30 min",
    }).success,
    true,
  );
});
