import { checkOrigin,readJson,respond } from "@/server/core/api";
import { answerQuestion } from "@/server/modules/assistant/service";
export function POST(request:Request){
  return respond(async()=>{
    checkOrigin(request);
    return answerQuestion(await readJson(request,4096));
  });
}
