import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, checkOrigin, parse, readJson, respond } from "@/server/core/api";

const project = z.strictObject({id:z.uuid(), title:z.string().trim().min(1).max(80)});
const link = z.strictObject({conversation:z.uuid(), project:z.uuid()});
const operation = z.discriminatedUnion("action", [
  z.strictObject({action:z.literal("create"), project}),
  z.strictObject({action:z.literal("assign"), conversation:z.uuid(), project:z.uuid().nullable()}),
  z.strictObject({action:z.literal("import"), account:z.uuid(), confirm:z.boolean(),
    projects:z.array(project).max(100).refine(items => new Set(items.map(item=>item.id)).size===items.length),
    links:z.array(link).max(1000).refine(items => new Set(items.map(item=>item.conversation)).size===items.length)}),
]);

async function identity() {
  const result = await loadIdentity();
  if (!result || result.user.is_anonymous) throw new ApiError("unauthenticated");
  return result;
}

export function GET() {
  return respond(async () => {
    const {client} = await identity();
    const {data,error} = await client.from("ai_projects").select("id,title").order("created_at").order("id");
    if (error) throw new ApiError("unavailable");
    return data;
  });
}

export function POST(request: Request) {
  return respond(async () => {
    checkOrigin(request);
    const {client,user} = await identity();
    const input = parse(operation, await readJson(request, 150_000));
    if (input.action === "create") {
      const {data,error} = await client.from("ai_projects").insert(input.project).select("id,title").single();
      if (error) throw new ApiError(error.code==="23505" ? "conflict" : "unavailable");
      return data;
    }
    if (input.action === "assign") {
      const {data,error} = await client.from("ai_conversations").update({project_id:input.project})
        .eq("id",input.conversation).eq("user_id",user.id).select("id").maybeSingle();
      if (error?.code==="23503" || !error && !data) throw new ApiError("not_found");
      if (error) throw new ApiError("unavailable");
      return data;
    }
    if (input.account !== user.id) throw new ApiError("forbidden");
    const {data,error} = await client.rpc("import_ai_projects", {
      projects:input.projects,links:input.links,confirm:input.confirm,
    });
    if (error) throw new ApiError("unavailable");
    return data;
  });
}
