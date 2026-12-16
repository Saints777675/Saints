type DirectReason = "purchase_intent" | "human_requested";

const humanRequest = /\b(?:fal(?:ar|e)|conversar|converse|me\s+pass(?:a|e)|me\s+transfir(?:a|e))\s+(?:com|para)\s+(?:(?:uma?|o|a|alguma?)\s+)?(?:pessoa|humano|atendente|equipe)\b|\b(?:quero|preciso|prefiro|gostaria de|cham[ae])\s+(?:(?:de|um|uma|o|a)\s+){0,2}(?:ajuda humana|atendimento humano|atendente|humano)\b/;
const paymentRequest = /\b(?:(?:me\s+)?(?:mand(?:a|ar|e)|envi(?:a|ar|e)|pass(?:a|ar|e)|inform(?:a|ar|e))(?:\s+me)?|qual(?:\s+e)?|quero|me\s+d[ae])\s+(?:(?:o|a|os|sua|seu)\s+){0,3}(?:chave(?:\s+(?:do|de))?\s+pix|(?:dados\s+(?:do|para)\s+)?pix)\b/;
const bookingConfirmation = /\b(?:confirmo|(?:quero|pode|vou)\s+confirmar)\s+(?:(?:o|a|meu|minha|esse|essa)\s+){0,2}(?:agendamento|reserva|consulta|horario)\b/;
const bookingApproval = /^(?:(?:fechado|combinado|perfeito|sim|entao|por favor)[,\s]+)?pode\s+(?:me\s+)?(?:agendar|reservar)(?:\s+para\s+\w+)?(?:\s+as\s+\d{1,2}(?:h\d{0,2}|:\d{2})?)?$/;
const clauseBoundary = /[.!?;\n]+|\b(?:mas|porem|contudo|entretanto|so que)\b/u;
const negation = /\bnao\s+(?:quero|preciso|prefiro|vou|desejo|confirmo|me\s+|pod(?:e|eria)|mand|envi|pass|cham)/;

export function classifySupportMessage(text: string): {reason: DirectReason | null; hot: boolean} {
  const clauses = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(clauseBoundary);
  const active = clauses.filter(clause => !negation.test(clause));
  const hot = active.some(clause => paymentRequest.test(clause)
    || bookingConfirmation.test(clause) || bookingApproval.test(clause.trim()));
  const human = active.some(clause => humanRequest.test(clause));
  return { reason: human ? "human_requested" : hot ? "purchase_intent" : null, hot };
}
