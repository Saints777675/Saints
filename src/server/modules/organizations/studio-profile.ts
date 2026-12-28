import "server-only";
import { z } from "zod";
import { ApiError, parse } from "@/server/core/api";
import { listOrganizations, organizationAccess } from "./access";
import { readBusinessProfile } from "./business-profile";
import {
  formatStudioLocationLine,
  parseStudioLocationLine,
  resolveStudioGoogleMapsReviewUrl,
} from "@/features/reviews/google-maps-link";
import { parseGoogleReviewUrl } from "@/features/reviews/url.mjs";
import { pixKey } from "@/features/workspace/business-profile";

export type StudioEstablishmentProfile = {
  organizationId: string;
  studioName: string;
  address: string;
  location: string;
  fullLocation: string;
  whatsapp: string;
  directReviewUrl: string;
  pixKey: string;
  mapsUrl: string | null;
  recommendedUrl: string | null;
  canEdit: boolean;
};

const studioProfileInput = z.object({
  studioName: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(200),
  location: z.string().trim().max(120).optional().default(""),
  whatsapp: z.string().trim().max(40).optional().default(""),
  directReviewUrl: z.string().trim().max(300).optional().default(""),
  pixKey: pixKey.optional(),
});

const studioPixKeyInput = z.strictObject({
  pixKey,
});

export async function readStudioEstablishmentProfile(org: string): Promise<StudioEstablishmentProfile> {
  const [access, memberships] = await Promise.all([
    organizationAccess(org, "read", true),
    listOrganizations(true).catch(() => []),
  ]);
  if (access.segment !== "estetica_automotiva") throw new ApiError("forbidden");
  const membership = memberships.find(item => item.id === access.organizationId);
  const { profile } = await readBusinessProfile(access.client, access.organizationId);
  const studioName = profile?.business_name?.trim() || membership?.name || "Seu estúdio";
  const fullLocation = profile?.location?.trim() || "";
  const { address, location } = parseStudioLocationLine(fullLocation);
  const whatsapp = profile?.whatsapp_number?.trim() || "";
  const directReviewUrl = profile?.google_review_url?.trim() || "";
  const savedPixKey = profile?.pix_key?.trim() || "";
  const resolved = resolveStudioGoogleMapsReviewUrl({
    studioName,
    address,
    location,
    directReviewUrl,
  });

  return {
    organizationId: access.organizationId,
    studioName,
    address,
    location,
    fullLocation,
    whatsapp,
    directReviewUrl: resolved.directReviewUrl ?? "",
    pixKey: savedPixKey,
    mapsUrl: resolved.mapsUrl,
    recommendedUrl: resolved.recommendedUrl,
    canEdit: membership?.role === "owner",
  };
}

export async function saveStudioEstablishmentProfile(
  org: string,
  raw: unknown,
): Promise<StudioEstablishmentProfile> {
  const access = await organizationAccess(org, "settings", true);
  if (access.segment !== "estetica_automotiva") throw new ApiError("forbidden");
  const input = parse(studioProfileInput, raw);
  const directReviewUrl = input.directReviewUrl
    ? parseGoogleReviewUrl(input.directReviewUrl)
    : "";
  if (input.directReviewUrl && !directReviewUrl) {
    throw new ApiError("invalid");
  }

  const fullLocation = formatStudioLocationLine({
    address: input.address,
    location: input.location,
  });
  const payload = {
    business_name: input.studioName,
    location: fullLocation,
    whatsapp_number: input.whatsapp,
    ...(directReviewUrl !== null ? { google_review_url: directReviewUrl } : {}),
    ...(input.pixKey !== undefined ? { pix_key: input.pixKey } : {}),
  };

  const { data: updated, error: updateError } = await access.client
    .from("organization_business_profiles")
    .update(payload)
    .eq("organization_id", access.organizationId)
    .select("organization_id")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "42501") throw new ApiError("forbidden");
    if (updateError.code === "23514") throw new ApiError("invalid");
    throw new ApiError("unavailable");
  }

  if (!updated) {
    const { error: insertError } = await access.client
      .from("organization_business_profiles")
      .insert({
        organization_id: access.organizationId,
        hours: "",
        services: "",
        payment: "",
        ...payload,
      });
    if (insertError) {
      if (insertError.code === "42501") throw new ApiError("forbidden");
      if (insertError.code === "23514") throw new ApiError("invalid");
      if (insertError.code === "23505") throw new ApiError("conflict");
      throw new ApiError("unavailable");
    }
  }

  return readStudioEstablishmentProfile(access.organizationId);
}

export async function saveStudioPixKey(org: string, raw: unknown): Promise<{ pixKey: string }> {
  const access = await organizationAccess(org, "settings", true);
  if (access.segment !== "estetica_automotiva") throw new ApiError("forbidden");
  const input = parse(studioPixKeyInput, raw);

  const { data: updated, error: updateError } = await access.client
    .from("organization_business_profiles")
    .update({ pix_key: input.pixKey })
    .eq("organization_id", access.organizationId)
    .select("organization_id")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "42501") throw new ApiError("forbidden");
    if (updateError.code === "23514") throw new ApiError("invalid");
    throw new ApiError("unavailable");
  }

  if (!updated) {
    const memberships = await listOrganizations(true).catch(() => []);
    const membership = memberships.find(item => item.id === access.organizationId);
    const rawName = (membership?.name ?? "").trim();
    const fallbackName = rawName.length >= 2 ? rawName.slice(0, 100) : "Seu estúdio";

    const { error: insertError } = await access.client
      .from("organization_business_profiles")
      .insert({
        organization_id: access.organizationId,
        business_name: fallbackName,
        hours: "",
        services: "",
        payment: "",
        pix_key: input.pixKey,
      });
    if (insertError) {
      if (insertError.code === "42501") throw new ApiError("forbidden");
      if (insertError.code === "23514") throw new ApiError("invalid");
      if (insertError.code === "23505") throw new ApiError("conflict");
      throw new ApiError("unavailable");
    }
  }

  return { pixKey: input.pixKey };
}
