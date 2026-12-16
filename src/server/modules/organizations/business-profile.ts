import "server-only";
import { emptyBusinessProfile } from "@/features/workspace/business-profile";
import type { organizationAccess } from "./access";

type Database = Awaited<ReturnType<typeof organizationAccess>>["client"];
const profileFields = "business_name,hours,services,payment";
const shortcutFields = "business_name,hours,services,payment,pix_key,location,scheduling";
const reviewFields =
  "business_name,hours,services,payment,pix_key,location,scheduling,google_review_url,google_reviews_enabled,google_reviews_min_interval_days,google_reviews_auto_on_won";

function missingColumn(error: { code?: string } | null) {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export async function readBusinessProfile(client: Database, organizationId: string) {
  const table = client.from("organization_business_profiles");
  const full = await table.select(reviewFields).eq("organization_id", organizationId).maybeSingle();
  if (!full.error) {
    return {
      profile: full.data ? { ...emptyBusinessProfile, ...full.data } : null,
      available: true,
      shortcutsAvailable: true,
      reviewsAvailable: true,
    };
  }
  if (!missingColumn(full.error)) {
    return { profile: null, available: false, shortcutsAvailable: false, reviewsAvailable: false };
  }

  const withShortcuts = await table.select(shortcutFields).eq("organization_id", organizationId).maybeSingle();
  if (!withShortcuts.error) {
    return {
      profile: withShortcuts.data ? { ...emptyBusinessProfile, ...withShortcuts.data } : null,
      available: true,
      shortcutsAvailable: true,
      reviewsAvailable: false,
    };
  }
  if (!missingColumn(withShortcuts.error)) {
    return { profile: null, available: false, shortcutsAvailable: false, reviewsAvailable: false };
  }

  const legacy = await table.select(profileFields).eq("organization_id", organizationId).maybeSingle();
  return {
    profile: legacy.data ? { ...emptyBusinessProfile, ...legacy.data } : null,
    available: !legacy.error,
    shortcutsAvailable: false,
    reviewsAvailable: false,
  };
}
