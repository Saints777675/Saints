import { test } from "node:test";
import assert from "node:assert/strict";
import { seedPilotLocal } from "../../scripts/seed-pilot-local.mjs";

test("métricas do piloto usam os horários elegíveis e ficam restritas à equipe Saints",async()=>{
  const {db,org,owner,other,operator}=await seedPilotLocal();
  try {
    await db.exec("set role authenticated");
    for(const member of [owner,other]) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[member]);
      await assert.rejects(db.query("select read_pilot_metrics(7)"),{code:"42501"});
      await assert.rejects(db.query("select save_pilot_baseline($1,'Rotina','10')",[org]),{code:"42501"});
    }
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[operator]);
    await db.query("select save_pilot_baseline($1,'Agenda manual','10 por semana')",[org]);
    const {rows:[{metrics}]}=await db.query("select read_pilot_metrics(7) as metrics");
    assert.equal(metrics.length,2);
    const a=metrics.find(row=>row.id===org);
    assert.deepEqual([a.reservations,a.elapsed,a.absences,a.absence_rate,a.active_days,a.active_users],[4,2,1,50,1,1]);
    assert.equal(a.figures,"10 por semana");
    assert.deepEqual([a.sent,a.responded,a.decision_minutes,a.return_bookings],[1,1,60,1]);
    assert.equal(metrics.find(row=>row.id!==org).reservations,0);
    const {rows:[{metrics:month}]}=await db.query("select read_pilot_metrics(30,$1) as metrics",[org]);
    assert.equal(month.length,1);
    assert.equal(month[0].elapsed,3);
    assert.equal(month[0].absence_rate,33.33);
    await assert.rejects(db.query("select read_pilot_metrics(8)"),{code:"22023"});
  } finally {await db.close();}
});
