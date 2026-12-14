import "server-only";
import { emptyBusinessProfile } from "@/features/workspace/business-profile";
import type { organizationAccess } from "./access";

type Database = Awaited<ReturnType<typeof organizationAccess>>["client"];
const profileFields = "business_name,hours,services,payment";
const shortcutFields = "business_name,hours,services,payment,pix_key,location,scheduling";

export async function readBusinessProfile(client: Database, organizationId: string) {
  const table = client.from("organization_business_profiles");
  const result = await table.select(shortcutFields).eq("organization_id", organizationId).maybeSingle();
  if (!result.error) {
    return { profile: result.data ? {...emptyBusinessProfile,...result.data} : null, available:true, shortcutsAvailable:true };
  }
  if (result.error.code !== "42703" && result.error.code !== "PGRST204") {
    return { profile:null, available:false, shortcutsAvailable:false };
  }
  const legacy = await client.from("organization_business_profiles").select(profileFields).eq("organization_id", organizationId).maybeSingle();
  return {
    profile: legacy.data ? {...emptyBusinessProfile,...legacy.data} : null,
    available: !legacy.error,
    shortcutsAvailable: false,
  };
}
