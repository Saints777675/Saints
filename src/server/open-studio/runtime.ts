import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { handleAgendaRest, handleAgendaRpc, seedAgenda } from "./agenda";
import { handleAssistantRest, handleAssistantRpc } from "./assistant";
import { handleCatalogRest, handleCatalogRpc, seedCatalog } from "./catalog";
import { handleContactsRest, handleContactsRpc, seedContacts } from "./contacts";
import { handleQuotesRest, handleQuotesRpc, seedQuotes } from "./quotes";
import {
  OPEN_STUDIO_DISPLAY_NAME,
  OPEN_STUDIO_EMAIL,
  OPEN_STUDIO_NAME,
  OPEN_STUDIO_ORG_ID,
  OPEN_STUDIO_USER_ID,
  type OpenStudioStore,
  type RestContext,
  getStore,
  jsonResponse,
  readBody,
  resetOpenStudioStore,
  setStoreInitializer,
} from "./store";
import { handleTodayRest, handleTodayRpc, seedToday } from "./today";

export { OPEN_STUDIO_ORG_ID, OPEN_STUDIO_USER_ID, resetOpenStudioStore };

function createInitialStore(): OpenStudioStore {
  const store: OpenStudioStore = {
    workspace: {
      owner_id: OPEN_STUDIO_USER_ID,
      name: OPEN_STUDIO_NAME,
      display_name: OPEN_STUDIO_DISPLAY_NAME,
      segment: "estetica_automotiva",
      objective: "",
    },
    businessProfile: {
      organization_id: OPEN_STUDIO_ORG_ID,
      business_name: OPEN_STUDIO_NAME,
      services: "",
      hours: "",
      location: "",
      whatsapp_number: "",
      whatsapp_message: "",
      google_review_url: "",
      capture_revision: 1,
    },
    services: new Map(),
    boxes: new Map(),
    contacts: new Map(),
    assets: new Map(),
    quotes: new Map(),
    quoteLinks: new Map(),
    quoteRequests: new Map(),
    reservations: new Map(),
    reservationEvents: new Map(),
    attendances: new Map(),
    attendancePhotos: new Map(),
    attendancePhotoBlobs: new Map(),
    signedPhotoTokens: new Map(),
    returns: new Map(),
    activities: new Map(),
    invitations: new Map(),
    aiToolAudits: new Map(),
    aiMediaAssets: new Map(),
  };

  seedCatalog(store);
  seedContacts(store);
  seedQuotes(store);
  seedAgenda(store);
  seedToday(store);
  return store;
}

setStoreInitializer(createInitialStore);

const restHandlers = [
  handleCatalogRest,
  handleContactsRest,
  handleQuotesRest,
  handleAgendaRest,
  handleTodayRest,
  handleAssistantRest,
];

const rpcHandlers = [
  handleCatalogRpc,
  handleContactsRpc,
  handleQuotesRpc,
  handleAgendaRpc,
  handleTodayRpc,
  handleAssistantRpc,
];

function openStudioUserObject(): User {
  return {
    id: OPEN_STUDIO_USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: OPEN_STUDIO_EMAIL,
    app_metadata: { provider: "open_studio", providers: ["open_studio"] },
    user_metadata: {
      full_name: OPEN_STUDIO_DISPLAY_NAME,
      studio_name: OPEN_STUDIO_NAME,
    },
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

export async function openStudioFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method.toUpperCase();
  const store = getStore();

  if (pathname === "/auth/v1/user") {
    return jsonResponse(200, openStudioUserObject());
  }

  const ctx: RestContext = { request, method, pathname, searchParams, store };
  for (const handler of restHandlers) {
    const response = await handler(ctx);
    if (response) return response;
  }

  if (pathname.startsWith("/rest/v1/rpc/") && method === "POST") {
    const rpcName = pathname.slice("/rest/v1/rpc/".length);
    const body = await readBody(request);
    for (const handler of rpcHandlers) {
      const response = handler(rpcName, body, store);
      if (response) return response;
    }
    return jsonResponse(200, null);
  }

  return jsonResponse(404, { code: "open_studio_unsupported", message: `${method} ${pathname}` });
}

function createOpenStudioClient(): SupabaseClient {
  return createClient("http://open-studio.saints.local", "sb_publishable_open_studio", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: openStudioFetch },
  });
}

export function openStudioIdentity(): { client: SupabaseClient; user: User } {
  return {
    client: createOpenStudioClient(),
    user: openStudioUserObject(),
  };
}

export function openStudioPublicClient(): SupabaseClient {
  return createOpenStudioClient();
}
