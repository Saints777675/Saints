import "server-only";
import { emptyBusinessProfile, type BusinessProfile } from "@/features/workspace/business-profile";
import type { organizationAccess } from "./access";

type Database = Awaited<ReturnType<typeof organizationAccess>>["client"];
const profileFields = "business_name,hours,services,payment";
const shortcutFields = "business_name,hours,services,payment,pix_key,location,scheduling";
const captureFields = "whatsapp_number,whatsapp_message,capture_revision";
const reviewFields =
  "google_review_url,google_reviews_enabled,google_reviews_min_interval_days,google_reviews_auto_on_won";

function missingColumn(error: { code?: string } | null) {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export async function readBusinessProfile(client: Database, organizationId: string) {
  const table = client.from("organization_business_profiles");
  const candidates = [
    { select: `${shortcutFields},${captureFields},${reviewFields}`, shortcuts: true, capture: true, reviews: true },
    { select: `${shortcutFields},${reviewFields}`, shortcuts: true, capture: false, reviews: true },
    { select: `${shortcutFields},${captureFields}`, shortcuts: true, capture: true, reviews: false },
    { select: `${profileFields},location,${captureFields}`, shortcuts: false, capture: true, reviews: false },
    { select: shortcutFields, shortcuts: true, capture: false, reviews: false },
    { select: profileFields, shortcuts: false, capture: false, reviews: false },
  ] as const;

  for (const candidate of candidates) {
    const response = await table.select(candidate.select).eq("organization_id", organizationId).maybeSingle();
    if (!response.error) {
      const data = response.data as Partial<BusinessProfile> | null;
      return {
        profile: data ? { ...emptyBusinessProfile, ...data } : null,
        available: true,
        shortcutsAvailable: candidate.shortcuts,
        captureAvailable: candidate.capture,
        reviewsAvailable: candidate.reviews,
      };
    }
    if (!missingColumn(response.error)) {
      return { profile: null, available: false, shortcutsAvailable: false, captureAvailable: false, reviewsAvailable: false };
    }
  }

  return { profile: null, available: false, shortcutsAvailable: false, captureAvailable: false, reviewsAvailable: false };
}
