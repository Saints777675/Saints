import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const migrations = new URL("../migrations/", import.meta.url);

test("saints IA operations: isolamento RLS entre estúdios e workspace geral, papéis owner/member/viewer/anon e bloqueio de DELETE", async () => {
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `);

    for (const file of (await readdir(migrations)).filter(path => path.endsWith(".sql")).sort()) {
      await db.exec(await readFile(new URL(file, migrations), "utf8"));
    }

    const [ownerA, receptionA, viewerA, ownerB, generalOwner] = Array.from({ length: 5 }, () => randomUUID());
    await db.query("insert into auth.users(id) values($1),($2),($3),($4),($5)", [
      ownerA, receptionA, viewerA, ownerB, generalOwner,
    ]);
    await db.query(
      `insert into personal_workspaces(owner_id, name, display_name)
       values($1, 'Estúdio Aurora', 'Dono A'),($2, 'Estúdio Brisa', 'Dono B'),($3, 'Consultoria Geral', 'Dono Geral')`,
      [ownerA, ownerB, generalOwner],
    );
    await db.query(
      "update organizations set segment='estetica_automotiva' where workspace_owner_id in ($1, $2)",
      [ownerA, ownerB],
    );

    const orgRows = (await db.query("select id, workspace_owner_id from organizations")).rows;
    const studioA = orgRows.find(row => row.workspace_owner_id === ownerA).id;
    const studioB = orgRows.find(row => row.workspace_owner_id === ownerB).id;
    const generalOrg = orgRows.find(row => row.workspace_owner_id === generalOwner).id;
    await db.query("update organizations set segment=null where id=$1", [generalOrg]);

    await db.query(
      "insert into organization_members(organization_id, user_id, role) values($1, $2, 'member'), ($1, $3, 'viewer')",
      [studioA, receptionA, viewerA],
    );

    const identity = async userId => {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    };

    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

    // 1. Owner A creates an owner-only write proposal and a media asset in Studio A
    await identity(ownerA);
    const ownerProposal = (
      await db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary,
          payload, before_snapshot, after_snapshot, owner_only, expires_at
        ) values($1, $2, 'owner', 'write', 'update_service_price', 'pending_confirmation',
          'Atualizar preço de Polimento técnico', '{"base_price_cents":195000}'::jsonb,
          '{"price":"R$ 1.450,00"}'::jsonb, '{"price":"R$ 1.950,00"}'::jsonb, true, $3)
        returning id, status`,
        [studioA, ownerA, expiresAt],
      )
    ).rows[0];
    assert.equal(ownerProposal.status, "pending_confirmation");

    const mediaA = (
      await db.query(
        `insert into organization_ai_media_assets(
          organization_id, actor_id, kind, prompt, title, aspect_ratio, provider_mode,
          provider_label, mime_type, data_uri, notice
        ) values($1, $2, 'image', 'Porsche 911 após vitrificação', 'Porsche vitrificado',
          '1:1', 'simulated', 'Simulado Saints', 'image/svg+xml', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
          'Modo demonstração') returning id, saved_to_library`,
        [studioA, ownerA],
      )
    ).rows[0];
    assert.equal(mediaA.saved_to_library, false);

    // Physical DELETE forbidden even for owner
    await assert.rejects(
      db.query("delete from organization_ai_tool_audits where id=$1", [ownerProposal.id]),
      { code: "42501" },
    );
    await assert.rejects(
      db.query("delete from organization_ai_media_assets where id=$1", [mediaA.id]),
      { code: "42501" },
    );

    // 2. Reception (member) in Studio A:
    //    - CAN insert operational write proposal, WhatsApp audit, media asset
    //    - CANNOT insert owner_only write proposal (42501)
    //    - CANNOT confirm/cancel owner_only proposal (0 rows affected)
    //    - CAN save media to library
    await identity(receptionA);
    await assert.rejects(
      db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary, owner_only, expires_at
        ) values($1, $2, 'member', 'write', 'update_service_price', 'pending_confirmation', 'Tentativa indevida', true, $3)`,
        [studioA, receptionA, expiresAt],
      ),
      { code: "42501" },
    );

    // Cannot spoof actor_role='owner'
    await assert.rejects(
      db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary, owner_only, expires_at
        ) values($1, $2, 'owner', 'write', 'update_service_price', 'pending_confirmation', 'Spoof', true, $3)`,
        [studioA, receptionA, expiresAt],
      ),
      { code: "42501" },
    );

    // Cannot confirm Owner A's owner_only proposal
    const receptionTryConfirm = await db.query(
      `update organization_ai_tool_audits set status='confirmed', confirmed_by=$1, decided_at=clock_timestamp()
       where id=$2 returning id`,
      [receptionA, ownerProposal.id],
    );
    assert.equal(receptionTryConfirm.rows.length, 0);

    // CAN create operational write proposal & confirm it
    const opProposal = (
      await db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary, owner_only, expires_at
        ) values($1, $2, 'member', 'write', 'create_contact', 'pending_confirmation', 'Criar cliente', false, $3)
        returning id`,
        [studioA, receptionA, expiresAt],
      )
    ).rows[0];

    const confirmedOp = (
      await db.query(
        `update organization_ai_tool_audits set status='confirmed', confirmed_by=$1, decided_at=clock_timestamp(),
         result_summary='Cliente cadastrado' where id=$2 returning id, status`,
        [receptionA, opProposal.id],
      )
    ).rows[0];
    assert.equal(confirmedOp.status, "confirmed");

    // Single-use: second update on already confirmed proposal affects 0 rows
    const secondConfirm = await db.query(
      `update organization_ai_tool_audits set status='cancelled', decided_at=clock_timestamp() where id=$1 returning id`,
      [opProposal.id],
    );
    assert.equal(secondConfirm.rows.length, 0);

    // Reception can save media asset to library
    const savedMedia = (
      await db.query(
        "update organization_ai_media_assets set saved_to_library=true where id=$1 returning saved_to_library",
        [mediaA.id],
      )
    ).rows[0];
    assert.equal(savedMedia.saved_to_library, true);

    // 3. Viewer in Studio A:
    //    - CAN read audits & media
    //    - CAN insert read/help audit
    //    - CANNOT insert write/whatsapp/media audits or media assets
    //    - CANNOT update media library or confirm proposals
    await identity(viewerA);
    const viewerReadAudits = await db.query("select id from organization_ai_tool_audits where organization_id=$1", [studioA]);
    assert.equal(viewerReadAudits.rows.length, 2);
    const viewerReadMedia = await db.query("select id from organization_ai_media_assets where organization_id=$1", [studioA]);
    assert.equal(viewerReadMedia.rows.length, 1);

    await db.query(
      `insert into organization_ai_tool_audits(
        organization_id, actor_id, actor_role, action_kind, tool_name, status, summary
      ) values($1, $2, 'viewer', 'help', 'software_help', 'executed', 'Como criar orçamento')`,
      [studioA, viewerA],
    );

    await assert.rejects(
      db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary, expires_at
        ) values($1, $2, 'viewer', 'write', 'create_contact', 'pending_confirmation', 'Bloqueado', $3)`,
        [studioA, viewerA, expiresAt],
      ),
      { code: "42501" },
    );

    await assert.rejects(
      db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary
        ) values($1, $2, 'viewer', 'whatsapp', 'prepare_whatsapp_draft', 'executed', 'Bloqueado')`,
        [studioA, viewerA],
      ),
      { code: "42501" },
    );

    await assert.rejects(
      db.query(
        `insert into organization_ai_media_assets(
          organization_id, actor_id, kind, prompt, provider_mode, mime_type, data_uri
        ) values($1, $2, 'image', 'Teste', 'simulated', 'image/svg+xml', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')`,
        [studioA, viewerA],
      ),
      { code: "42501" },
    );

    const viewerTryUpdateMedia = await db.query(
      "update organization_ai_media_assets set saved_to_library=false where id=$1 returning id",
      [mediaA.id],
    );
    assert.equal(viewerTryUpdateMedia.rows.length, 0);

    // 4. Studio B (ownerB) CANNOT see or modify Studio A rows
    await identity(ownerB);
    assert.equal((await db.query("select id from organization_ai_tool_audits where organization_id=$1", [studioA])).rows.length, 0);
    assert.equal((await db.query("select id from organization_ai_media_assets where organization_id=$1", [studioA])).rows.length, 0);
    assert.equal(
      (await db.query("update organization_ai_tool_audits set status='cancelled', decided_at=clock_timestamp() where id=$1 returning id", [ownerProposal.id])).rows.length,
      0,
    );
    await assert.rejects(
      db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary
        ) values($1, $2, 'owner', 'read', 'read_today_summary', 'executed', 'Cross org')`,
        [studioA, ownerB],
      ),
      { code: "42501" },
    );

    // 5. General (non-segment) workspace owner works normally for audits and media!
    await identity(generalOwner);
    const generalProposal = (
      await db.query(
        `insert into organization_ai_tool_audits(
          organization_id, actor_id, actor_role, action_kind, tool_name, status, summary, owner_only, expires_at
        ) values($1, $2, 'owner', 'write', 'update_workspace_settings', 'pending_confirmation',
          'Atualizar perfil do workspace geral', true, $3) returning id`,
        [generalOrg, generalOwner, expiresAt],
      )
    ).rows[0];
    assert.ok(generalProposal.id);

    const generalMedia = (
      await db.query(
        `insert into organization_ai_media_assets(
          organization_id, actor_id, kind, prompt, title, aspect_ratio, provider_mode,
          provider_label, mime_type, data_uri, notice
        ) values($1, $2, 'video', 'Apresentação da consultoria', 'Vídeo institucional',
          '16:9', 'simulated', 'Simulado Saints', 'image/svg+xml', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
          'Modo demonstração') returning id`,
        [generalOrg, generalOwner],
      )
    ).rows[0];
    assert.ok(generalMedia.id);

    // General owner still cannot see Studio A
    assert.equal((await db.query("select id from organization_ai_tool_audits where organization_id=$1", [studioA])).rows.length, 0);

    // 6. Owner A confirms their owner_only proposal cleanly
    await identity(ownerA);
    const confirmedOwner = (
      await db.query(
        `update organization_ai_tool_audits set status='confirmed', confirmed_by=$1, decided_at=clock_timestamp(),
         result_summary='Preço atualizado' where id=$2 returning status`,
        [ownerA, ownerProposal.id],
      )
    ).rows[0];
    assert.equal(confirmedOwner.status, "confirmed");

    // 7. Anon is completely blocked (42501)
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select id from organization_ai_tool_audits"), { code: "42501" });
    await assert.rejects(db.query("select id from organization_ai_media_assets"), { code: "42501" });
  } finally {
    await db.close();
  }
});
