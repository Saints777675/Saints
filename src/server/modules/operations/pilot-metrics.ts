import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { ApiError, parse } from "@/server/core/api";

const count=z.number().nonnegative();
const row=z.object({id:z.uuid(),name:z.string(),routine:z.string(),figures:z.string(),sent:count,responded:count,
  decision_minutes:count.nullable(),reservations:count,elapsed:count,absences:count,absence_rate:count.nullable(),
  return_bookings:count,active_days:count,active_users:count});

async function operator() {
  const identity=await loadIdentity();
  if(!identity) throw new ApiError("unauthenticated");
  const {data,error}=await identity.client.rpc("is_saints_operator");
  if(error) throw new ApiError("unavailable");
  if(data!==true) throw new ApiError("forbidden");
  return identity.client;
}

export async function pilotMetrics(days:7|30,org?:string) {
  const client=await operator();
  const {data,error}=await client.rpc("read_pilot_metrics",{p_days:days,p_org:parse(z.uuid().optional(),org)??null});
  if(error) throw new ApiError(error.code==="42501"?"forbidden":"unavailable");
  return parse(z.array(row),data);
}

export async function savePilotBaseline(form:FormData) {
  const client=await operator();
  const {data,error}=await client.rpc("save_pilot_baseline",{p_org:parse(z.uuid(),form.get("org")),
    p_routine:parse(z.string().trim().max(4000),form.get("routine")),
    p_figures:parse(z.string().trim().max(2000),form.get("figures"))});
  if(error) throw new ApiError(error.code==="42501"?"forbidden":error.code==="P0002"?"not_found":"unavailable");
  return data;
}

export const pilotColumns = [
  ["sent","Orçamentos enviados"],["responded","Orçamentos respondidos"],["decision_minutes","Tempo médio até decisão (min)"],
  ["reservations","Reservas criadas"],["elapsed","Horários decorridos"],["absences","Faltas"],["absence_rate","Taxa de faltas (%)"],
  ["return_bookings","Retornos que geraram reserva"],["active_days","Dias ativos"],["active_users","Usuários ativos"],
] as const;
