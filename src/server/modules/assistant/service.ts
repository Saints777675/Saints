import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { localAssistant } from "@/features/assistant/knowledge";
import { ApiError,parse } from "@/server/core/api";

const input = z.strictObject({ question:z.string().trim().min(1).max(500) });
const windows = new Map<string,{until:number;count:number}>();

export async function answerQuestion(body:unknown){
  const identity=await loadIdentity();
  if(!identity)throw new ApiError("unauthenticated");
  const {question}=parse(input,body);
  const now=Date.now();
  if(windows.size>=1000){
    for(const [id,state] of windows) if(state.until<=now)windows.delete(id);
  }
  const active=windows.get(identity.user.id);
  if(active && active.until>now){
    if(active.count>=12)throw new ApiError("rate_limited");
    active.count++;
  }else{
    if(windows.size>=1000&&!active)throw new ApiError("rate_limited");
    windows.set(identity.user.id,{until:now+60_000,count:1});
  }
  return {answer:await localAssistant.answer(question)};
}
