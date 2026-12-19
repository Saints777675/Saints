import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations = new URL("../migrations/", import.meta.url);

test("operação do dia: ciclo de atendimento, trava P0422 na entrega, histórico do veículo, retorno manual e isolamento", async () => {
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;`);

    for (const file of (await readdir(migrations)).filter(path => path.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(file, migrations), "utf8"));
    }

    const [ownerA, receptionA, viewerA, ownerB, genericOwner] = Array.from({ length: 5 }, () => randomUUID());
    await db.query("insert into auth.users(id) values($1),($2),($3),($4),($5)", [
      ownerA, receptionA, viewerA, ownerB, genericOwner,
    ]);
    await db.query(
      `insert into personal_workspaces(owner_id,name,display_name)
       values($1,'Estúdio Aurora','Dono A'),($2,'Estúdio Brisa','Dono B'),($3,'Oficina Genérica','Dono C')`,
      [ownerA, ownerB, genericOwner],
    );
    await db.query(
      "update organizations set segment='estetica_automotiva',time_zone='America/Sao_Paulo' where workspace_owner_id in ($1,$2)",
      [ownerA, ownerB],
    );

    const orgRows = (await db.query("select id,workspace_owner_id from organizations")).rows;
    const orgA = orgRows.find(r => r.workspace_owner_id === ownerA).id;
    const orgB = orgRows.find(r => r.workspace_owner_id === ownerB).id;
    const orgGeneric = orgRows.find(r => r.workspace_owner_id === genericOwner).id;
    await db.query("update organizations set segment=null where id=$1",[orgGeneric]);

    await db.query(
      "insert into organization_members(organization_id,user_id,role) values($1,$2,'member'),($1,$3,'viewer')",
      [orgA, receptionA, viewerA],
    );

    const first = async (sql, params = []) => (await db.query(sql, params)).rows[0];
    const identity = async userId => {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
    };

    async function seedStudio(org, suffix) {
      const { id: contact1 } = await first(
        "insert into commercial_contacts(organization_id,name,phone) values($1,$2,$3) returning id",
        [org, `Marina ${suffix}`, "27999991111"],
      );
      const { id: contact2 } = await first(
        "insert into commercial_contacts(organization_id,name,phone) values($1,$2,$3) returning id",
        [org, `Rafael ${suffix}`, "27999992222"],
      );
      const { id: asset1 } = await first(
        "insert into customer_assets(organization_id,contact_id,brand,model,identifier) values($1,$2,'Porsche','911 Carrera','ABC1D23') returning id",
        [org, contact1],
      );
      const { id: asset2 } = await first(
        "insert into customer_assets(organization_id,contact_id,brand,model,identifier) values($1,$2,'BMW','M3','DEF4G56') returning id",
        [org, contact2],
      );
      const { id: box1 } = await first(
        "insert into organization_schedulable_resources(organization_id,name,display_order) values($1,'Box 1',1) returning id",
        [org],
      );
      const { id: box2 } = await first(
        "insert into organization_schedulable_resources(organization_id,name,display_order) values($1,'Box 2',2) returning id",
        [org],
      );
      const { id: serviceVitrif } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,'Vitrificação cerâmica 9H',2,'days',320000) returning id",
        [org],
      );
      const { id: serviceLavagem } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,'Lavagem técnica',2,'hours',35000) returning id",
        [org],
      );
      return { contact1, contact2, asset1, asset2, box1, box2, serviceVitrif, serviceLavagem };
    }

    const studioA = await seedStudio(orgA, "A");
    const studioB = await seedStudio(orgB, "B");

    const createRes = (org, args) =>
      first(
        `select create_resource_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id`,
        [
          org,
          args.resource_id,
          args.kind ?? "reservation",
          args.starts_at,
          args.ends_at,
          args.contact_id ?? null,
          args.asset_id ?? null,
          args.service_id ?? null,
          null,
          args.service_description ?? "",
          args.operational_notes ?? "",
          args.block_reason ?? "",
          args.initial_status ?? "confirmed",
        ],
      );

    await identity(receptionA);

    // Seed reservations in Studio A:
    // 1) Confirmed reservation for vehicle 1 (will complete with next_maintenance_on)
    const { id: resConfirmed1 } = await createRes(orgA, {
      resource_id: studioA.box1,
      starts_at: "2026-12-21T09:00:00-03:00",
      ends_at: "2026-12-21T16:00:00-03:00",
      contact_id: studioA.contact1,
      asset_id: studioA.asset1,
      service_id: studioA.serviceVitrif,
      service_description: "Correção em 2 etapas e proteção cerâmica 9H.",
      initial_status: "confirmed",
    });

    // 2) Confirmed reservation for vehicle 2 (will complete with skip_maintenance_reason)
    const { id: resConfirmed2 } = await createRes(orgA, {
      resource_id: studioA.box2,
      starts_at: "2026-12-21T10:00:00-03:00",
      ends_at: "2026-12-21T12:00:00-03:00",
      contact_id: studioA.contact2,
      asset_id: studioA.asset2,
      service_id: studioA.serviceLavagem,
      service_description: "Lavagem técnica detalhada de pré-venda.",
      initial_status: "confirmed",
    });

    // 3) Pending confirmation reservation (cannot start attendance until confirmed)
    const { id: resPending } = await createRes(orgA, {
      resource_id: studioA.box2,
      starts_at: "2026-12-21T14:00:00-03:00",
      ends_at: "2026-12-21T16:00:00-03:00",
      contact_id: studioA.contact2,
      asset_id: studioA.asset2,
      service_id: studioA.serviceLavagem,
      service_description: "Lavagem pendente.",
      initial_status: "pending_confirmation",
    });

    // 4) Block (cannot start attendance)
    const { id: blockId } = await createRes(orgA, {
      resource_id: studioA.box1,
      kind: "block",
      starts_at: "2026-12-22T09:00:00-03:00",
      ends_at: "2026-12-22T11:00:00-03:00",
      block_reason: "Manutenção de iluminação",
    });

    // 5) Future reservation for generated_reservation_id link check
    const { id: futureResA } = await createRes(orgA, {
      resource_id: studioA.box1,
      starts_at: "2027-03-21T09:00:00-03:00",
      ends_at: "2027-03-21T11:00:00-03:00",
      contact_id: studioA.contact1,
      asset_id: studioA.asset1,
      service_id: studioA.serviceLavagem,
      service_description: "Manutenção de vitrificação 90 dias.",
      initial_status: "pending_confirmation",
    });

    // Non-confirmed reservation rejected with P0409, block rejected with 23514
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgA, resPending]),
      { code: "P0409" },
    );
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgA, blockId]),
      { code: "23514" },
    );

    // 1. Start attendance -> arrived with arrived_at, idempotent on second call
    const { id: att1 } = await first("select start_service_attendance($1,$2) as id", [orgA, resConfirmed1]);
    assert.ok(att1);
    const { id: att1Again } = await first("select start_service_attendance($1,$2) as id", [orgA, resConfirmed1]);
    assert.equal(att1Again, att1);

    const rowArrived = await first(
      "select stage, arrived_at, started_at, ready_at, delivered_at, revision, service_name, service_description from organization_service_attendances where id=$1",
      [att1],
    );
    assert.equal(rowArrived.stage, "arrived");
    assert.ok(rowArrived.arrived_at);
    assert.equal(rowArrived.started_at, null);
    assert.equal(rowArrived.ready_at, null);
    assert.equal(rowArrived.delivered_at, null);
    assert.equal(rowArrived.revision, 1);
    assert.equal(rowArrived.service_name, "Vitrificação cerâmica 9H");

    // Skipping stage (arrived -> ready or arrived -> delivered) rejected with P0409
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att1, 1, "ready"]),
      { code: "P0409" },
    );
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4,$5)", [orgA, att1, 1, "delivered", "2027-03-21"]),
      { code: "P0409" },
    );

    // 2. arrived -> in_progress
    const stepInProgress = (
      await first("select advance_service_attendance($1,$2,$3,$4) as r", [orgA, att1, 1, "in_progress"])
    ).r;
    assert.equal(stepInProgress.stage, "in_progress");
    assert.equal(stepInProgress.revision, 2);
    assert.equal(stepInProgress.maintenance_return_id, null);

    // Stale revision rejected with 40001
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att1, 1, "ready"]),
      { code: "40001" },
    );

    // 3. in_progress -> ready
    const stepReady = (
      await first("select advance_service_attendance($1,$2,$3,$4) as r", [orgA, att1, 2, "ready"])
    ).r;
    assert.equal(stepReady.stage, "ready");
    assert.equal(stepReady.revision, 3);

    // 4. Delivery WITHOUT next_maintenance_on AND WITHOUT skip_reason rejected with P0422
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4,$5,$6)", [orgA, att1, 3, "delivered", null, null]),
      { code: "P0422" },
    );
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4,$5,$6)", [orgA, att1, 3, "delivered", null, "   "]),
      { code: "P0422" },
    );

    // 5. Delivery WITH next_maintenance_on SUCCEEDS -> marks reservation completed, updates customer_assets, creates pending return
    const stepDelivered = (
      await first("select advance_service_attendance($1,$2,$3,$4,$5,$6) as r", [
        orgA, att1, 3, "delivered", "2027-03-21", null,
      ])
    ).r;
    assert.equal(stepDelivered.stage, "delivered");
    assert.equal(stepDelivered.revision, 4);
    assert.ok(stepDelivered.maintenance_return_id);

    const rowDelivered = await first(
      "select stage, arrived_at, started_at, ready_at, delivered_at, next_maintenance_on::text as next_maint, skip_maintenance_reason from organization_service_attendances where id=$1",
      [att1],
    );
    assert.equal(rowDelivered.stage, "delivered");
    assert.ok(rowDelivered.arrived_at && rowDelivered.started_at && rowDelivered.ready_at && rowDelivered.delivered_at);
    assert.equal(rowDelivered.next_maint, "2027-03-21");
    assert.equal(rowDelivered.skip_maintenance_reason, "");

    // Reservation marked completed + audit event recorded
    const res1After = await first("select status from organization_resource_reservations where id=$1", [resConfirmed1]);
    assert.equal(res1After.status, "completed");
    const completedEvents = (
      await db.query("select action, next_status from organization_resource_reservation_events where reservation_id=$1 and action='completed'", [resConfirmed1])
    ).rows;
    assert.equal(completedEvents.length, 1);

    // customer_assets updated with last_service_name, last_service_at, next_maintenance_on
    const asset1After = await first(
      "select last_service_name, last_service_at, next_maintenance_on::text as next_maint from customer_assets where id=$1",
      [studioA.asset1],
    );
    assert.equal(asset1After.last_service_name, "Vitrificação cerâmica 9H");
    assert.ok(asset1After.last_service_at);
    assert.equal(asset1After.next_maint, "2027-03-21");

    // Manual return row created as pending
    const ret1Id = stepDelivered.maintenance_return_id;
    const ret1 = await first(
      "select status, due_on::text as due_on, service_name, contacted_at, completed_at, generated_reservation from organization_maintenance_returns where id=$1",
      [ret1Id],
    );
    assert.equal(ret1.status, "pending");
    assert.equal(ret1.due_on, "2027-03-21");
    assert.equal(ret1.service_name, "Vitrificação cerâmica 9H");
    assert.equal(ret1.contacted_at, null);
    assert.equal(ret1.completed_at, null);
    assert.equal(ret1.generated_reservation, false);

    // Further advancing delivered attendance rejected with P0409
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4,$5)", [orgA, att1, 4, "delivered", "2027-04-01"]),
      { code: "P0409" },
    );

    // 6. Second vehicle: delivery WITH explicit skip_maintenance_reason (no date) -> succeeds, updates asset with null next_maintenance_on, does NOT create maintenance return
    const { id: att2 } = await first("select start_service_attendance($1,$2) as id", [orgA, resConfirmed2]);
    await first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att2, 1, "in_progress"]);
    await first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att2, 2, "ready"]);
    const stepDeliveredSkip = (
      await first("select advance_service_attendance($1,$2,$3,$4,$5,$6) as r", [
        orgA, att2, 3, "delivered", null, "Veículo preparado para venda; cliente não retornará.",
      ])
    ).r;
    assert.equal(stepDeliveredSkip.stage, "delivered");
    assert.equal(stepDeliveredSkip.maintenance_return_id, null);

    const asset2After = await first(
      "select last_service_name, last_service_at, next_maintenance_on from customer_assets where id=$1",
      [studioA.asset2],
    );
    assert.equal(asset2After.last_service_name, "Lavagem técnica");
    assert.ok(asset2After.last_service_at);
    assert.equal(asset2After.next_maintenance_on, null);

    const returnsForAtt2 = (
      await db.query("select id from organization_maintenance_returns where attendance_id=$1", [att2])
    ).rows;
    assert.equal(returnsForAtt2.length, 0);

    // 7. Manual return lifecycle: mark_contacted -> complete with generated_reservation = true & valid org reservation
    const contacted = (
      await first("select update_maintenance_return($1,$2,$3,$4,$5,$6,$7) as r", [
        orgA, ret1Id, 1, "mark_contacted", false, null, "Enviado lembrete pelo WhatsApp.",
      ])
    ).r;
    assert.equal(contacted.status, "contacted");
    assert.equal(contacted.revision, 2);

    // Create a Studio B reservation to verify cross-org generated_reservation_id is rejected!
    await identity(ownerB);
    const { id: resStudioB } = await createRes(orgB, {
      resource_id: studioB.box1,
      starts_at: "2027-03-21T09:00:00-03:00",
      ends_at: "2027-03-21T11:00:00-03:00",
      contact_id: studioB.contact1,
      asset_id: studioB.asset1,
      service_id: studioB.serviceLavagem,
      service_description: "Reserva do Estúdio B.",
      initial_status: "confirmed",
    });

    await identity(receptionA);
    await assert.rejects(
      first("select update_maintenance_return($1,$2,$3,$4,$5,$6,$7)", [
        orgA, ret1Id, 2, "complete", true, resStudioB, "Tentativa cross-org",
      ]),
      { code: "P0002" },
    );

    const completedRet = (
      await first("select update_maintenance_return($1,$2,$3,$4,$5,$6,$7) as r", [
        orgA, ret1Id, 2, "complete", true, futureResA, "Cliente confirmou retorno para março.",
      ])
    ).r;
    assert.equal(completedRet.status, "completed");
    assert.equal(completedRet.revision, 3);
    assert.equal(completedRet.generated_reservation, true);

    const ret1Final = await first(
      "select status, contacted_at, completed_at, generated_reservation, generated_reservation_id, notes from organization_maintenance_returns where id=$1",
      [ret1Id],
    );
    assert.equal(ret1Final.status, "completed");
    assert.ok(ret1Final.contacted_at);
    assert.ok(ret1Final.completed_at);
    assert.equal(ret1Final.generated_reservation, true);
    assert.equal(ret1Final.generated_reservation_id, futureResA);
    assert.equal(ret1Final.notes, "Cliente confirmou retorno para março.");

    // Completing again rejected with P0409
    await assert.rejects(
      first("select update_maintenance_return($1,$2,$3,$4,$5)", [orgA, ret1Id, 3, "complete", false]),
      { code: "P0409" },
    );

    // 8. No physical DELETE even for ownerA
    await identity(ownerA);
    await assert.rejects(
      db.query("delete from organization_service_attendances where id=$1", [att1]),
      { code: "42501" },
    );
    await assert.rejects(
      db.query("delete from organization_maintenance_returns where id=$1", [ret1Id]),
      { code: "42501" },
    );

    // 9. Viewer can read Studio A attendances & returns, cannot mutate
    await identity(viewerA);
    assert.equal(
      (await db.query("select id from organization_service_attendances where organization_id=$1", [orgA])).rows.length,
      2,
    );
    assert.equal(
      (await db.query("select id from organization_maintenance_returns where organization_id=$1", [orgA])).rows.length,
      1,
    );
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgA, resConfirmed1]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att1, 4, "in_progress"]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select update_maintenance_return($1,$2,$3,$4)", [orgA, ret1Id, 3, "mark_contacted"]),
      { code: "42501" },
    );

    // 10. Studio B isolation: sees 0 rows of Studio A, rejected on all RPCs
    await identity(ownerB);
    assert.equal(
      (await db.query("select id from organization_service_attendances where organization_id=$1", [orgA])).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select id from organization_maintenance_returns where organization_id=$1", [orgA])).rows.length,
      0,
    );
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgA, resConfirmed1]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att1, 4, "delivered"]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select update_maintenance_return($1,$2,$3,$4)", [orgA, ret1Id, 3, "mark_contacted"]),
      { code: "42501" },
    );

    // 11. Non-segment organization rejected with 42501
    await identity(genericOwner);
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgGeneric, resConfirmed1]),
      { code: "42501" },
    );

    // 12. Anonymous rejected on tables and RPCs
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select * from organization_service_attendances"), { code: "42501" });
    await assert.rejects(db.query("select * from organization_maintenance_returns"), { code: "42501" });
    await assert.rejects(
      first("select start_service_attendance($1,$2)", [orgA, resConfirmed1]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select advance_service_attendance($1,$2,$3,$4)", [orgA, att1, 4, "in_progress"]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select update_maintenance_return($1,$2,$3,$4)", [orgA, ret1Id, 3, "mark_contacted"]),
      { code: "42501" },
    );
  } finally {
    await db.close();
  }
});
