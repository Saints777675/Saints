import type { BusinessProfile } from "@/features/workspace/business-profile";
import type { QuickReplyKind } from "@/features/operations/support-contract";

const sourceFields = {
  pix: "pix_key", location: "location", services: "services", scheduling: "scheduling",
} as const;
const prefixes = {pix:"Chave Pix: ", location:"Localização: ", services:"", scheduling:"Agendamento: "};

export function quickReplyText(profile: BusinessProfile | null, kind: QuickReplyKind): string | null {
  const value = profile?.[sourceFields[kind]].trim();
  return value ? prefixes[kind] + value : null;
}
