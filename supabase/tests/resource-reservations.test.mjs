import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations = new URL("../migrations/", import.meta.url);

test("reservas por box aplicam exclusão GiST, validação de orçamento aprovado, ciclo de vida e isolamento", async () => {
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
      const { id: contact } = await first(
        "insert into commercial_contacts(organization_id,name,phone) values($1,$2,$3) returning id",
        [org, `Cliente ${suffix}`, "27999990001"],
      );
      const { id: contact2 } = await first(
        "insert into commercial_contacts(organization_id,name,phone) values($1,$2,$3) returning id",
        [org, `Cliente Secundário ${suffix}`, "27999990002"],
      );
      const { id: asset } = await first(
        "insert into customer_assets(organization_id,contact_id,brand,model,identifier) values($1,$2,'Porsche','911 Carrera','ABC1D23') returning id",
        [org, contact],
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
      const { id: inactiveBox } = await first(
        "insert into organization_schedulable_resources(organization_id,name,display_order,active) values($1,'Box Manutenção',3,false) returning id",
        [org],
      );
      const { id: serviceShort } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,'Lavagem técnica',2,'hours',35000) returning id",
        [org],
      );
      const { id: serviceMultiDay } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,'Vitrificação cerâmica 9H',2,'days',320000) returning id",
        [org],
      );
      const { id: inactiveService } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents,active) values($1,'Serviço antigo',1,'hours',10000,false) returning id",
        [org],
      );
      return { contact, contact2, asset, asset2, box1, box2, inactiveBox, serviceShort, serviceMultiDay, inactiveService };
    }

    const studioA = await seedStudio(orgA, "A");
    const studioB = await seedStudio(orgB, "B");

    // Create quotes in Studio A: draft, sent, declined, approved
    const validity = (await first("select (current_date+10)::text as d")).d;
    await identity(ownerA);
    const makeQuote = async (title, serviceId = studioA.serviceShort) =>
      (
        await first(
          "select save_studio_quote($1,null,null,$2,$3,$4,$5,$6,$7) as id",
          [
            orgA,
            randomUUID(),
            studioA.contact,
            studioA.asset,
            title,
            validity,
            JSON.stringify([{ service: serviceId, description: "Etapa completa no box", quantity: 1, unit_cents: 35000 }]),
          ],
        )
      ).id;

    const draftQuote = await makeQuote("Orçamento rascunho");
    const sentQuote = await makeQuote("Orçamento enviado");
    const declinedQuote = await makeQuote("Orçamento recusado");
    const approvedQuote = await makeQuote("Orçamento aprovado", studioA.serviceMultiDay);

    const { link: { token: sentToken } } = await first("select issue_studio_quote_link($1,$2,1) as link", [orgA, sentQuote]);
    const { link: { token: declinedToken } } = await first("select issue_studio_quote_link($1,$2,1) as link", [orgA, declinedQuote]);
    const { link: { token: approvedToken } } = await first("select issue_studio_quote_link($1,$2,1) as link", [orgA, approvedQuote]);
    assert.ok(sentToken);

    await db.exec("reset role; set role anon");
    await first("select decide_studio_quote_link($1,'declined')", [declinedToken]);
    await first("select decide_studio_quote_link($1,'approved')", [approvedToken]);

    // Helpers for reservation RPCs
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
          args.quote_document_id ?? null,
          args.service_description ?? "",
          args.operational_notes ?? "",
          args.block_reason ?? "",
          args.initial_status ?? "pending_confirmation",
        ],
      );

    const transitionRes = (org, id, action, expectedRevision, extra = {}) =>
      first(
        `select transition_resource_reservation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result`,
        [
          org,
          id,
          action,
          expectedRevision,
          extra.resource_id ?? null,
          extra.starts_at ?? null,
          extra.ends_at ?? null,
          extra.service_description ?? null,
          extra.operational_notes ?? null,
          extra.block_reason ?? null,
          extra.note ?? "",
        ],
      );

    // 1. Reception creates reservation from approved quote (2-day multi-day service)
    await identity(receptionA);
    const { id: multiDayId } = await createRes(orgA, {
      resource_id: studioA.box1,
      starts_at: "2026-12-21T09:00:00-03:00",
      ends_at: "2026-12-22T17:00:00-03:00",
      contact_id: studioA.contact,
      asset_id: studioA.asset,
      service_id: studioA.serviceMultiDay,
      quote_document_id: approvedQuote,
      service_description: "Lavagem descontaminante + polimento técnico + vitrificação 9H em 2 dias.",
      operational_notes: "Cliente deixa chave reserva na recepção.",
    });
    assert.ok(multiDayId);

    // Verify audit event created
    const createdEvents = (
      await db.query("select action, previous_status, next_status from organization_resource_reservation_events where reservation_id=$1", [multiDayId])
    ).rows;
    assert.deepEqual(createdEvents, [{ action: "created", previous_status: null, next_status: "pending_confirmation" }]);

    // 2. Unapproved quotes rejected with P0422 (draft, sent, declined)
    for (const unapprovedId of [draftQuote, sentQuote, declinedQuote]) {
      await assert.rejects(
        createRes(orgA, {
          resource_id: studioA.box2,
          starts_at: "2026-12-21T09:00:00-03:00",
          ends_at: "2026-12-21T11:00:00-03:00",
          contact_id: studioA.contact,
          asset_id: studioA.asset,
          service_id: studioA.serviceShort,
          quote_document_id: unapprovedId,
          service_description: "Tentativa com orçamento não aprovado",
        }),
        { code: "P0422" },
      );
    }

    // Approved quote with mismatched contact/vehicle rejected with 23514
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-21T09:00:00-03:00",
        ends_at: "2026-12-21T11:00:00-03:00",
        contact_id: studioA.contact2,
        asset_id: studioA.asset2,
        service_id: studioA.serviceShort,
        quote_document_id: approvedQuote,
        service_description: "Tentativa com outro veículo",
      }),
      { code: "23514" },
    );

    // 3. Exclusion constraint 23P01: overlap on Day 1 AND Day 2 of the 2-day service on Box 1
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box1,
        starts_at: "2026-12-21T14:00:00-03:00",
        ends_at: "2026-12-21T16:00:00-03:00",
        contact_id: studioA.contact2,
        asset_id: studioA.asset2,
        service_id: studioA.serviceShort,
        service_description: "Conflito no dia 1",
      }),
      { code: "23P01" },
    );
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box1,
        starts_at: "2026-12-22T10:00:00-03:00",
        ends_at: "2026-12-22T12:00:00-03:00",
        contact_id: studioA.contact2,
        asset_id: studioA.asset2,
        service_id: studioA.serviceShort,
        service_description: "Conflito no dia 2 de serviço multidia",
      }),
      { code: "23P01" },
    );

    // Same time slot on Box 2 SUCCEEDS (standalone reservation, no quote)
    const { id: standaloneId } = await createRes(orgA, {
      resource_id: studioA.box2,
      starts_at: "2026-12-21T09:00:00-03:00",
      ends_at: "2026-12-21T11:00:00-03:00",
      contact_id: studioA.contact2,
      asset_id: studioA.asset2,
      service_id: studioA.serviceShort,
      service_description: "Lavagem detalhada com higienização interna.",
    });
    assert.ok(standaloneId);

    // Adjacent slot [11:00, 13:00) on Box 2 SUCCEEDS (half-open range)
    const { id: blockId } = await createRes(orgA, {
      resource_id: studioA.box2,
      kind: "block",
      starts_at: "2026-12-21T11:00:00-03:00",
      ends_at: "2026-12-21T13:00:00-03:00",
      block_reason: "Manutenção da iluminária de inspeção",
    });
    assert.ok(blockId);

    // Reservation overlapping block fails with 23P01
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-21T12:00:00-03:00",
        ends_at: "2026-12-21T14:00:00-03:00",
        contact_id: studioA.contact2,
        asset_id: studioA.asset2,
        service_id: studioA.serviceShort,
        service_description: "Conflito com bloqueio",
      }),
      { code: "23P01" },
    );

    // 4. Lifecycle transitions: confirm -> update_details -> reschedule -> slot freed & new slot protected
    const confirmed = (await transitionRes(orgA, standaloneId, "confirm", 1, { note: "Confirmado via WhatsApp" })).result;
    assert.equal(confirmed.status, "confirmed");
    assert.equal(confirmed.revision, 2);

    // Stale revision fails with 40001
    await assert.rejects(transitionRes(orgA, standaloneId, "cancel", 1), { code: "40001" });

    // Update details
    const updated = (
      await transitionRes(orgA, standaloneId, "update_details", 2, {
        service_description: "Lavagem detalhada + cera carnaúba + acabamento de caixa de rodas.",
        operational_notes: "Entregar até 11h15.",
      })
    ).result;
    assert.equal(updated.revision, 3);

    // Reschedule colliding with block fails with 23P01 and rolls back (standaloneId remains confirmed!)
    await assert.rejects(
      transitionRes(orgA, standaloneId, "reschedule", 3, {
        resource_id: studioA.box2,
        starts_at: "2026-12-21T11:30:00-03:00",
        ends_at: "2026-12-21T13:30:00-03:00",
      }),
      { code: "23P01" },
    );
    assert.equal((await first("select status from organization_resource_reservations where id=$1", [standaloneId])).status, "confirmed");

    // Reschedule to free slot 14:00-16:00 on Box 2 SUCCEEDS, marks old row 'rescheduled' and frees 09:00-11:00
    const rescheduled = (
      await transitionRes(orgA, standaloneId, "reschedule", 3, {
        resource_id: studioA.box2,
        starts_at: "2026-12-21T14:00:00-03:00",
        ends_at: "2026-12-21T16:00:00-03:00",
        note: "Cliente pediu horário à tarde",
      })
    ).result;
    assert.equal(rescheduled.previous_id, standaloneId);
    assert.equal(rescheduled.status, "pending_confirmation");
    assert.equal((await first("select status from organization_resource_reservations where id=$1", [standaloneId])).status, "rescheduled");

    // Old slot 09:00-11:00 on Box 2 is now FREE!
    const { id: rebookedOldSlotId } = await createRes(orgA, {
      resource_id: studioA.box2,
      starts_at: "2026-12-21T09:00:00-03:00",
      ends_at: "2026-12-21T11:00:00-03:00",
      contact_id: studioA.contact,
      asset_id: studioA.asset,
      service_id: studioA.serviceShort,
      service_description: "Novo encaixe após remarcação",
    });
    assert.ok(rebookedOldSlotId);

    // New slot 14:00-16:00 on Box 2 is PROTECTED (23P01)
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-21T15:00:00-03:00",
        ends_at: "2026-12-21T17:00:00-03:00",
        contact_id: studioA.contact,
        asset_id: studioA.asset,
        service_id: studioA.serviceShort,
        service_description: "Conflito no novo horário remarcado",
      }),
      { code: "23P01" },
    );

    // Cancel block -> frees 11:00-13:00 on Box 2
    const cancelledBlock = (await transitionRes(orgA, blockId, "cancel", 1, { note: "Manutenção concluída antes" })).result;
    assert.equal(cancelledBlock.status, "cancelled");
    const { id: afterBlockCancelId } = await createRes(orgA, {
      resource_id: studioA.box2,
      starts_at: "2026-12-21T11:00:00-03:00",
      ends_at: "2026-12-21T13:00:00-03:00",
      contact_id: studioA.contact,
      asset_id: studioA.asset,
      service_id: studioA.serviceShort,
      service_description: "Reserva após cancelamento de bloqueio",
    });
    assert.ok(afterBlockCancelId);

    // Mark no_show -> frees slot and prevents further transition
    const noShow = (await transitionRes(orgA, afterBlockCancelId, "no_show", 1, { note: "Cliente não compareceu" })).result;
    assert.equal(noShow.status, "no_show");
    await assert.rejects(transitionRes(orgA, afterBlockCancelId, "confirm", 2), { code: "40001" });

    // Complete transition
    const completed = (await transitionRes(orgA, rebookedOldSlotId, "complete", 1)).result;
    assert.equal(completed.status, "completed");

    // Inactive box / inactive service rejected
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.inactiveBox,
        kind: "block",
        starts_at: "2026-12-23T09:00:00-03:00",
        ends_at: "2026-12-23T10:00:00-03:00",
        block_reason: "Box inativo",
      }),
      { code: "P0002" },
    );
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-23T09:00:00-03:00",
        ends_at: "2026-12-23T10:00:00-03:00",
        contact_id: studioA.contact,
        asset_id: studioA.asset,
        service_id: studioA.inactiveService,
        service_description: "Serviço inativo",
      }),
      { code: "P0002" },
    );

    // 5. No physical DELETE for authenticated (even ownerA)
    await identity(ownerA);
    await assert.rejects(
      db.query("delete from organization_resource_reservations where id=$1", [multiDayId]),
      { code: "42501" },
    );

    // 6. Cross-org FK checks: Studio A cannot link Studio B resources/contacts/assets/services
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioB.box1,
        kind: "block",
        starts_at: "2026-12-24T09:00:00-03:00",
        ends_at: "2026-12-24T10:00:00-03:00",
        block_reason: "Tentativa cross-org box",
      }),
      { code: "P0002" },
    );
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-24T09:00:00-03:00",
        ends_at: "2026-12-24T10:00:00-03:00",
        contact_id: studioB.contact,
        asset_id: studioB.asset,
        service_id: studioA.serviceShort,
        service_description: "Tentativa cross-org contato",
      }),
      { code: "P0002" },
    );
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        starts_at: "2026-12-24T09:00:00-03:00",
        ends_at: "2026-12-24T10:00:00-03:00",
        contact_id: studioA.contact,
        asset_id: studioA.asset,
        service_id: studioB.serviceShort,
        service_description: "Tentativa cross-org serviço",
      }),
      { code: "P0002" },
    );

    // 7. Viewer can read Studio A reservations/events, cannot write
    await identity(viewerA);
    assert.ok((await db.query("select id from organization_resource_reservations where organization_id=$1", [orgA])).rows.length >= 4);
    assert.ok((await db.query("select id from organization_resource_reservation_events where organization_id=$1", [orgA])).rows.length >= 4);
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        kind: "block",
        starts_at: "2026-12-25T09:00:00-03:00",
        ends_at: "2026-12-25T10:00:00-03:00",
        block_reason: "Viewer tentando bloquear",
      }),
      { code: "42501" },
    );
    await assert.rejects(transitionRes(orgA, multiDayId, "confirm", 1), { code: "42501" });

    // 8. Studio B isolation: sees 0 rows of Studio A, rejected on write
    await identity(ownerB);
    assert.equal((await db.query("select id from organization_resource_reservations where organization_id=$1", [orgA])).rows.length, 0);
    assert.equal((await db.query("select id from organization_resource_reservation_events where organization_id=$1", [orgA])).rows.length, 0);
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        kind: "block",
        starts_at: "2026-12-25T09:00:00-03:00",
        ends_at: "2026-12-25T10:00:00-03:00",
        block_reason: "Outro estúdio tentando escrever",
      }),
      { code: "42501" },
    );
    await assert.rejects(transitionRes(orgA, multiDayId, "cancel", 1), { code: "42501" });

    // 9. Non-segment organization rejected with 42501
    await identity(genericOwner);
    await assert.rejects(
      createRes(orgGeneric, {
        resource_id: studioA.box1,
        kind: "block",
        starts_at: "2026-12-25T09:00:00-03:00",
        ends_at: "2026-12-25T10:00:00-03:00",
        block_reason: "Sem segmento",
      }),
      { code: "42501" },
    );

    // 10. Anonymous rejected on tables and RPCs
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select * from organization_resource_reservations"), { code: "42501" });
    await assert.rejects(db.query("select * from organization_resource_reservation_events"), { code: "42501" });
    await assert.rejects(
      createRes(orgA, {
        resource_id: studioA.box2,
        kind: "block",
        starts_at: "2026-12-26T09:00:00-03:00",
        ends_at: "2026-12-26T10:00:00-03:00",
        block_reason: "Anon",
      }),
      { code: "42501" },
    );
  } finally {
    await db.close();
  }
});
