import "server-only";
import { z } from "zod";
import { loadIdentity } from "@/lib/auth";
import { localReply } from "@/features/assistant/knowledge";
import { ApiError,parse } from "@/server/core/api";
import { minuteLimit } from "@/server/core/rate-limit";

const input = z.strictObject({ question:z.string().trim().min(1).max(500) });
const checkLimit = minuteLimit(12);

export async function answerQuestion(body:unknown){
  const identity=await loadIdentity();
  if(!identity)throw new ApiError("unauthenticated");
  const {question}=parse(input,body);
  checkLimit(identity.user.id);
  return localReply(question);
}
