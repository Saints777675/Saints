import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpGroup, workspaceDate } from "../../src/features/crm/follow-ups.ts";

test("classifica retornos pela data civil do workspace na virada do dia UTC", () => {
  const instant = new Date("2026-11-29T01:00:00Z");
  const today = workspaceDate("America/Sao_Paulo", instant);
  assert.equal(today, "2026-11-28");
  assert.equal(workspaceDate("UTC", instant), "2026-11-29");
  assert.equal(followUpGroup("2026-11-28", today), "today");
  assert.equal(followUpGroup("2026-11-27", today), "late");
  assert.equal(followUpGroup(null, today), "missing");
  assert.equal(followUpGroup("2026-11-29", today), "upcoming");
  assert.equal(followUpGroup("2026-12-05", today), "upcoming");
  assert.equal(followUpGroup("2026-12-06", today), null);
  assert.equal(followUpGroup("2027-01-01", "2026-12-31"), "upcoming");
});
