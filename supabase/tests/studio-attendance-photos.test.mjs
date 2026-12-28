import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations = new URL("../migrations/", import.meta.url);

test("checklist fotográfico: update_attendance_checklist, limite de 6 fotos por etapa, delete e isolamento RLS", async () => {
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
    await db.query("update organizations set segment=null where id=$1", [orgGeneric]);

    await db.query(
      "insert into organization_members(organization_id,user_id,role) values($1,$2,'member'),($1,$3,'viewer')",
      [orgA, receptionA, viewerA],
    );

    const first = async (sql, params = []) => (await db.query(sql, params)).rows[0];
    const identity = async userId => {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
    };

    async function seedAttendance(org, suffix, actorUserId) {
      await db.exec("reset role");
      const { id: contact } = await first(
        "insert into commercial_contacts(organization_id,name,phone) values($1,$2,$3) returning id",
        [org, `Cliente ${suffix}`, "27999991111"],
      );
      const { id: asset } = await first(
        "insert into customer_assets(organization_id,contact_id,brand,model,identifier) values($1,$2,'Porsche','911','ABC1D23') returning id",
        [org, contact],
      );
      const { id: box } = await first(
        "insert into organization_schedulable_resources(organization_id,name,display_order) values($1,'Box 1',1) returning id",
        [org],
      );
      const { id: service } = await first(
        "insert into organization_service_catalog(organization_id,name,duration_value,duration_unit,base_price_cents) values($1,'Polimento técnico',4,'hours',150000) returning id",
        [org],
      );
      await identity(actorUserId);
      const { id: resId } = await first(
        "select create_resource_reservation($1,$2,'reservation',$3,$4,$5,$6,$7,null,'Polimento','','','confirmed') as id",
        [org, box, "2026-12-21T09:00:00-03:00", "2026-12-21T13:00:00-03:00", contact, asset, service],
      );
      const { id: attId } = await first("select start_service_attendance($1,$2) as id", [org, resId]);
      return { attId };
    }

    const { attId: attA } = await seedAttendance(orgA, "A", receptionA);
    const { attId: attB } = await seedAttendance(orgB, "B", ownerB);

    // 1. update_attendance_checklist: persiste avarias, consentimento, revision e trava 40001
    await identity(receptionA);

    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgA, attA, 1, null, null]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgA, attA, 1, "x".repeat(1201), null]),
      { code: "23514" },
    );

    const check1 = (
      await first("select update_attendance_checklist($1,$2,$3,$4,$5) as r", [
        orgA,
        attA,
        1,
        "  Micro-risco no para-choque dianteiro  ",
        true,
      ])
    ).r;
    assert.equal(check1.revision, 2);
    assert.equal(check1.pre_existing_damage_notes, "Micro-risco no para-choque dianteiro");
    assert.equal(check1.promo_consent, true);
    assert.ok(check1.promo_consent_at);
    const savedConsentAt = check1.promo_consent_at;

    // Stale expected_revision rejeitado com 40001
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [
        orgA,
        attA,
        1,
        "Revisão antiga",
        false,
      ]),
      { code: "40001" },
    );

    // Atualiza só notas mantendo promo_consent=true e promo_consent_at preservado
    const check2 = (
      await first("select update_attendance_checklist($1,$2,$3,$4,$5) as r", [
        orgA,
        attA,
        2,
        "Micro-risco no para-choque e pequena marca na roda.",
        null,
      ])
    ).r;
    assert.equal(check2.revision, 3);
    assert.equal(check2.promo_consent, true);
    assert.equal(check2.promo_consent_at, savedConsentAt);

    // Revogar consentimento limpa promo_consent_at
    const check3 = (
      await first("select update_attendance_checklist($1,$2,$3,$4,$5) as r", [
        orgA,
        attA,
        3,
        null,
        false,
      ])
    ).r;
    assert.equal(check3.revision, 4);
    assert.equal(check3.promo_consent, false);
    assert.equal(check3.promo_consent_at, null);

    // 2. add_service_attendance_photo valida parâmetros e limite de 6 fotos por etapa
    const validPath = (phase, ext = "jpg") =>
      `${orgA}/${attA}/${phase}/${randomUUID()}.${ext}`;

    // Rejeições de validação (23514) e ownership (P0002)
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "saida", validPath("entrada"), "a.jpg", "image/jpeg", 1024,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", `${orgB}/${attA}/entrada/${randomUUID()}.jpg`, "a.jpg", "image/jpeg", 1024,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", validPath("entrada"), "a.gif", "image/gif", 1024,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", validPath("entrada"), "a.jpg", "image/jpeg", 5_242_881,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", validPath("entrada"), "a.jpg", "image/jpeg", 0,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attB, "entrada", `${orgA}/${attB}/entrada/${randomUUID()}.jpg`, "a.jpg", "image/jpeg", 1024,
      ]),
      { code: "P0002" },
    );

    // Adiciona 6 fotos na etapa entrada
    const entradaPhotoIds = [];
    const entradaPaths = [];
    for (let i = 1; i <= 6; i++) {
      const sp = validPath("entrada", "jpg");
      const { id } = await first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7) as id", [
        orgA,
        attA,
        "entrada",
        sp,
        `entrada-${i}.jpg`,
        "image/jpeg",
        2048 + i,
      ]);
      assert.ok(id);
      entradaPhotoIds.push(id);
      entradaPaths.push(sp);
    }

    // 7ª foto na etapa entrada falha com P0422
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", validPath("entrada", "jpg"), "entrada-7.jpg", "image/jpeg", 2048,
      ]),
      { code: "P0422" },
    );

    // Etapa entrega continua separada (aceita PNG e WebP)
    const { id: entregaPngId } = await first(
      "select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7) as id",
      [orgA, attA, "entrega", validPath("entrega", "png"), "entrega-1.png", "image/png", 4096],
    );
    const { id: entregaWebpId } = await first(
      "select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7) as id",
      [orgA, attA, "entrega", validPath("entrega", "webp"), "entrega-2.webp", "image/webp", 8192],
    );
    assert.ok(entregaPngId && entregaWebpId);

    // 3. delete_service_attendance_photo remove e devolve storage_path, liberando vaga
    const { path: deletedPath } = await first(
      "select delete_service_attendance_photo($1,$2,$3) as path",
      [orgA, attA, entradaPhotoIds[0]],
    );
    assert.equal(deletedPath, entradaPaths[0]);

    await assert.rejects(
      first("select delete_service_attendance_photo($1,$2,$3)", [orgA, attA, entradaPhotoIds[0]]),
      { code: "P0002" },
    );

    // Agora entrada voltou a ter 5 fotos, então aceita mais uma
    const { id: replacementId } = await first(
      "select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7) as id",
      [orgA, attA, "entrada", validPath("entrada", "jpg"), "entrada-reposicao.jpg", "image/jpeg", 1500],
    );
    assert.ok(replacementId);

    // 4. Escrita direta em organization_service_attendance_photos é bloqueada mesmo para ownerA
    await identity(ownerA);
    await assert.rejects(
      db.query(
        "insert into organization_service_attendance_photos(organization_id,attendance_id,phase,storage_path,file_name,mime_type,size_bytes) values($1,$2,'entrada',$3,'direto.jpg','image/jpeg',100)",
        [orgA, attA, validPath("entrada", "jpg")],
      ),
      { code: "42501" },
    );
    await assert.rejects(
      db.query("update organization_service_attendance_photos set file_name='x.jpg' where id=$1", [
        replacementId,
      ]),
      { code: "42501" },
    );
    await assert.rejects(
      db.query("delete from organization_service_attendance_photos where id=$1", [replacementId]),
      { code: "42501" },
    );

    // 5. Viewer lê fotos do próprio estúdio, mas não pode mutar checklist ou fotos
    await identity(viewerA);
    const viewerPhotos = (
      await db.query(
        "select id from organization_service_attendance_photos where organization_id=$1 and attendance_id=$2",
        [orgA, attA],
      )
    ).rows;
    assert.equal(viewerPhotos.length, 8);
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgA, attA, 4, "Viewer", null]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrega", validPath("entrega"), "v.jpg", "image/jpeg", 1024,
      ]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select delete_service_attendance_photo($1,$2,$3)", [orgA, attA, entregaPngId]),
      { code: "42501" },
    );

    // 6. Isolamento cross-studio (ownerB vê 0 fotos de orgA e RPCs falham com 42501)
    await identity(ownerB);
    const foreignPhotos = (
      await db.query("select id from organization_service_attendance_photos where organization_id=$1", [orgA])
    ).rows;
    assert.equal(foreignPhotos.length, 0);
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgA, attA, 4, "Invasão", true]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrega", validPath("entrega"), "inv.jpg", "image/jpeg", 1024,
      ]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select delete_service_attendance_photo($1,$2,$3)", [orgA, attA, entregaPngId]),
      { code: "42501" },
    );

    // 7. Organização sem segmento automotivo é bloqueada (42501)
    await identity(genericOwner);
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgGeneric, attA, 1, "Genérico", null]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgGeneric, attA, "entrada", `${orgGeneric}/${attA}/entrada/${randomUUID()}.jpg`, "g.jpg", "image/jpeg", 1024,
      ]),
      { code: "42501" },
    );

    // 8. Anônimo não lê nem executa RPCs (42501)
    await db.exec("reset role; set role anon");
    await assert.rejects(
      db.query("select * from organization_service_attendance_photos"),
      { code: "42501" },
    );
    await assert.rejects(
      first("select update_attendance_checklist($1,$2,$3,$4,$5)", [orgA, attA, 4, "Anon", null]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select add_service_attendance_photo($1,$2,$3,$4,$5,$6,$7)", [
        orgA, attA, "entrada", validPath("entrada"), "anon.jpg", "image/jpeg", 1024,
      ]),
      { code: "42501" },
    );
    await assert.rejects(
      first("select delete_service_attendance_photo($1,$2,$3)", [orgA, attA, entregaPngId]),
      { code: "42501" },
    );
  } finally {
    await db.close();
  }
});
