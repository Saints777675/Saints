import "server-only";
import { z } from "zod";
import { openStudioAccessEnabled } from "@/config/environment";
import { siteOrigin } from "@/config/site";

const errors = {
  invalid: [400,"Confira os dados enviados."],
  unauthenticated: [401,"Entre na Saints para continuar."],
  forbidden: [403,"Você não tem permissão para esta ação."],
  not_found: [404,"O recurso não está disponível neste workspace."],
  conflict: [409,"Já existe um modelo com este nome ou ele mudou. Atualize a página e tente novamente."],
  reservation_conflict: [409,"A reserva foi atualizada. A agenda foi recarregada; confirme a conclusão novamente."],
  duplicate_plate: [409,"Esta placa já está vinculada a um veículo deste estúdio."],
  duplicate_catalog_name: [409,"Já existe um cadastro com este nome no estúdio. Edite o cadastro da lista ou use outro nome."],
  quote_decided: [409,"Este orçamento já recebeu uma decisão."],
  slot_conflict: [409,"Este box já está ocupado nesse horário. Escolha outro box ou ajuste o horário."],
  invalid_stage_transition: [409,"Esta mudança de etapa não é permitida para o estado atual do atendimento."],
  quote_expired: [410,"A validade deste orçamento terminou."],
  proposal_expired: [410,"Esta proposta de alteração da Saints IA expirou. Gere uma nova proposta antes de confirmar."],
  proposal_already_decided: [409,"Esta proposta de alteração da Saints IA já foi decidida."],
  quote_missing_whatsapp: [422,"O cliente está sem um WhatsApp válido. Copie o link ou atualize o contato no CRM."],
  quote_not_approved: [422,"Somente orçamentos aprovados pelo cliente podem gerar reserva de box."],
  maintenance_date_required: [422,"Informe a data da próxima manutenção ou registre uma justificativa explícita para concluir a entrega."],
  too_large: [413,"A solicitação excede o tamanho permitido."],
  photo_too_large: [413,"A foto excede o limite de 5 MB."],
  media_type: [415,"Envie os dados no formato JSON."],
  invalid_photo_type: [415,"Envie apenas imagens JPEG, PNG ou WebP."],
  photo_limit_reached: [422,"Limite de 6 fotos por etapa atingido neste atendimento."],
  rate_limited: [429,"Aguarde um minuto antes de tentar novamente."],
  media_quota_exceeded: [429,"A cota mensal de geração de mídia deste workspace foi atingida."],
  media_provider_unconfigured: [503,"O provedor de geração de mídia não está configurado neste ambiente."],
  unavailable: [503,"Este serviço está temporariamente indisponível."],
} as const;

export class ApiError extends Error {
  constructor(readonly code: keyof typeof errors) {
    super(errors[code][1]);
  }
}

export function parse<Output>(schema: z.ZodType<Output>, value: unknown): Output {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError("invalid");
  return result.data;
}

export function checkOrigin(request: Request) {
  const expected = siteOrigin();
  const origin = request.headers.get("origin");
  if (expected) {
    if (origin !== expected) throw new ApiError("forbidden");
    return;
  }
  if (openStudioAccessEnabled() && origin) {
    const requestOrigin = new URL(request.url).origin;
    if (origin === requestOrigin) return;
  }
  throw new ApiError("forbidden");
}

export async function readJson(request: Request, limit = 12_288): Promise<unknown> {
  if (!request.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i)) {
    throw new ApiError("media_type");
  }
  if (Number(request.headers.get("content-length")) > limit) throw new ApiError("too_large");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError("invalid");
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done,value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new ApiError("too_large"); }
      body += decoder.decode(value,{stream:true});
    }
    return JSON.parse(body + decoder.decode());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("invalid");
  } finally {
    reader.releaseLock();
  }
}

type AuditEvent = "crm.created" | "crm.updated" | "crm.deleted";

export function errorResponse(error: unknown, requestId = crypto.randomUUID(), durationMs = 0) {
  const headers = { "Cache-Control":"private, no-store", "X-Request-Id":requestId };
  const code = error instanceof ApiError ? error.code : "unavailable";
  const [failure,message] = errors[code];
  const context = { requestId, durationMs };
  if (failure >= 500) console.error(JSON.stringify({level:"error",event:"api.unavailable",code,...context}));
  if (failure===403||failure===429) console.warn(JSON.stringify({level:"warn",event:"api.rejected",code,...context}));
  return Response.json({error:{code,message,requestId}},{status:failure,headers:failure===429?{...headers,"Retry-After":"60"}:headers});
}

export async function respond(operation: () => Promise<unknown>, status = 200, audit?: AuditEvent) {
  const requestId = crypto.randomUUID();
  const headers = { "Cache-Control":"private, no-store", "X-Request-Id":requestId };
  const started = performance.now();
  const context = () => ({requestId, durationMs:Math.round(performance.now()-started)});
  try {
    const data = await operation();
    if (audit) console.info(JSON.stringify({level:"info",event:audit,...context()}));
    return Response.json({data},{status,headers});
  } catch (error) {
    return errorResponse(error, requestId, Math.round(performance.now()-started));
  }
}
