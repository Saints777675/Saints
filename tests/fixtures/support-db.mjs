import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const migrationDirectory = new URL("../../supabase/migrations/", import.meta.url);
const rpc = new Map([
  ["support_receive", ["p_org", "p_conversation_id", "p_event_id", "p_text", "p_reason", "p_hot"]],
  ["support_claim_turn", ["p_org", "p_conversation_id"]],
  ["support_finish_turn", ["p_org", "p_conversation_id", "p_message_id", "p_claim_token", "p_revision", "p_answer", "p_reason"]],
  ["support_claim_alert", ["p_org", "p_episode_id"]],
  ["support_finish_alert", ["p_org", "p_episode_id", "p_result"]],
  ["support_latest_handoffs", ["p_org", "p_conversation_ids"]],
  ["support_assume", ["p_org", "p_conversation_id", "p_expected_revision"]],
  ["support_release", ["p_org", "p_conversation_id", "p_expected_revision"]],
  ["support_reply", ["p_org", "p_conversation_id", "p_expected_revision", "p_event_id", "p_text"]],
  ["record_support_quick_reply", ["p_org", "p_conversation_id", "p_expected_revision", "p_shortcut"]],
]);
const businessProfile = "organization_business_profiles";
const relations = new Set(["support_threads", "support_messages", "support_handoffs", businessProfile]);
const profileFields = new Set(["organization_id", "business_name", "hours", "services", "payment", "pix_key", "location", "scheduling"]);

function identifier(input) {
  if (!/^[a-z_]\w*$/.test(input)) throw new Error("Identificador inválido no fixture");
  return '"' + input + '"';
}

function selectSql(table, params) {
  const fields = (params.get("select") ?? "*").split(",").map(field => field === "*" ? field : identifier(field));
  const sql = "select " + fields.join(", ") + " from public." + identifier(table);
  const values = [];
  const filters = [];
  for (const [column, value] of params) {
    if (["select", "order", "offset", "limit"].includes(column)) continue;
    const field = identifier(column);
    const [operator, ...segments] = value.split(".");
    const argument = segments.join(".");
    if (operator === "is" && argument === "null") filters.push(field + " is null");
    else if (operator === "in" && argument.startsWith("(") && argument.endsWith(")")) {
      const entries = argument.slice(1, -1).split(",");
      const placeholders = entries.map(entry => "$" + values.push(entry.replace(/^"|"$/g, "")));
      filters.push(field + " in (" + placeholders.join(", ") + ")");
    } else {
      const token = { eq: "=", neq: "<>", gte: ">=", lte: "<=" }[operator];
      if (!token) throw new Error("Filtro inválido no fixture");
      filters.push(field + " " + token + " $" + values.push(argument));
    }
  }
  const where = filters.length ? " where " + filters.join(" and ") : "";
  const ordered = params.get("order")?.split(",").map(field => {
    const [column, direction] = field.split(".");
    if (direction && direction !== "asc" && direction !== "desc") throw new Error("Ordem inválida no fixture");
    return [identifier(column), direction ?? "asc"].join(" ");
  });
  const orderBy = ordered?.length ? " order by " + ordered.join(", ") : "";
  const limit = params.has("limit") ? " limit $" + values.push(Number(params.get("limit"))) : "";
  const offset = params.has("offset") ? " offset $" + values.push(Number(params.get("offset"))) : "";
  return { sql: sql + where + orderBy + limit + offset, values };
}

export async function createSupportFixture() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
  `);
  for (const filename of [
    "20261128015738_personal_workspaces.sql",
    "20261128144510_organization_core.sql",
    "20261212161853_organization_essential_plan.sql",
    "20261214120000_support_handoff.sql",
    "20261214180000_support_quick_replies.sql",
  ]) {
    await db.exec(await readFile(new URL(filename, migrationDirectory), "utf8"));
  }
  return {
    async createWorkspace(userId, workspace) {
      return db.transaction(async tx => {
        await tx.query("insert into auth.users values ($1) on conflict do nothing", [userId]);
        await tx.query("insert into personal_workspaces (owner_id, name, display_name) values ($1, $2, $3)",
          [userId, workspace.name, workspace.display_name]);
        const { rows: [organization] } = await tx.query("select id from organizations where workspace_owner_id=$1", [userId]);
        return organization.id;
      });
    },
    async addViewer(userId, organizationId) {
      await db.query("insert into organization_members (organization_id, user_id, role) values ($1, $2, 'viewer')", [organizationId, userId]);
    },
    async audit(organizationId) {
      const { rows: [row] } = await db.query(`
        select
          (select count(*)::int from support_handoffs where organization_id = $1) as episodes,
          (select count(*)::int from support_messages where organization_id = $1 and role = 'assistant') as ai_messages
      `, [organizationId]);
      return row;
    },
    async auditQuickReplies(organizationId) {
      const { rows: [row] } = await db.query(`
        select
          (select count(*)::int from support_messages where organization_id = $1) as messages,
          (select count(*)::int from saints_private.support_quick_reply_uses where organization_id = $1) as uses
      `, [organizationId]);
      return row;
    },
    async rest(path, method, params, body, userId, serviceRole) {
      const action = path.startsWith("rpc/") ? path.slice(4) : null;
      const columns = action && rpc.get(action);
      const writeProfile = path === businessProfile && ["PATCH", "POST"].includes(method);
      if ((!columns || method !== "POST") && !writeProfile && (!relations.has(path) || !["GET", "HEAD"].includes(method))) return null;
      const payload = await db.transaction(async tx => {
        if (serviceRole) await tx.exec("set local role service_role");
        else if (userId) {
          await tx.exec("set local role authenticated");
          await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
        } else await tx.exec("set local role anon");
        if (columns) {
          const args = columns.map(key => body[key] ?? null);
          const placeholders = args.map((_, index) => "$" + (index + 1));
          const { rows: [row] } = await tx.query("select public." + identifier(action) + "(" + placeholders.join(", ") + ") as result", args);
          return row.result;
        }
        if (writeProfile) {
          const fields = Object.keys(body);
          if (!fields.length || fields.some(field => !profileFields.has(field))) {
            throw new Error("Campos inválidos no fixture do perfil");
          }
          const values = fields.map(field => body[field]);
          const placeholders = fields.map((_, index) => "$" + (index + 1));
          if (method === "POST") {
            return (await tx.query(
              `insert into public.${businessProfile} (${fields.map(identifier).join(",")})
                 values (${placeholders.join(",")}) returning organization_id`,
              values,
            )).rows;
          }
          const org = params.get("organization_id");
          if (!org?.startsWith("eq.") || fields.includes("organization_id")) throw new Error("Perfil sem escopo no fixture");
          const assignments = fields.map((field, index) => identifier(field) + "=" + placeholders[index]);
          return (await tx.query(
            `update public.${businessProfile} set ${assignments.join(",")}
              where organization_id=$${values.length + 1} returning organization_id`,
            [...values, org.slice(3)],
          )).rows;
        }
        const query = selectSql(path, params);
        return (await tx.query(query.sql, query.values)).rows;
      });
      return { payload };
    },
  };
}
