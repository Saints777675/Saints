import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

const fixturePort = Number(process.env.SAINTS_FIXTURE_SUPABASE_PORT ?? 3182);
const sitePort = Number(process.env.SAINTS_FIXTURE_SITE_PORT ?? 3183);
const fixtureOrigin = `http://127.0.0.1:${fixturePort}`;
const siteOrigin = `http://127.0.0.1:${sitePort}`;

const serviceKey = process.env.SAINTS_SUPPORT_FIXTURE_SERVICE_KEY;
const supportFixture = serviceKey ? await (await import("./support-db.mjs")).createSupportFixture() : null;

const accounts = new Map();
const emails = new Map();
const tokens = new Map();
const codes = new Map();
const access = new Map();
const refresh = new Map();
const workspaces = new Map();
const configurations = new Map();
const opportunities = new Map();
const offers = new Map();
const followUps = new Map();
const workspacePreferences = new Map();
const notificationReads = new Map();
const additionalSpaces = new Map();
const saintsOperators = new Set();
const studios = new Set();
const studioContacts = new Map();
const customerAssets = new Map();
const organizationCatalogs = {
  organization_service_catalog:new Map(),
  organization_schedulable_resources:new Map(),
};
const studioInvites = new Map();
const studioAccessEvents = [];
const commercialContexts = new Map();
const savedDocuments = new Map();
const studioQuoteLinks = new Map();
const studioQuoteRequests = new Map();
const resourceReservations = new Map();
const resourceReservationEvents = new Map();
const serviceAttendances = new Map();
const serviceAttendancePhotos = new Map();
const attendancePhotoBlobs = new Map();
const signedPhotoTokens = new Map();
const maintenanceReturns = new Map();
const pilotBaselines = new Map();
const aiToolAudits = new Map();
const aiMediaAssets = new Map();
const activeSlotStatuses = new Set(["pending_confirmation", "confirmed", "blocked"]);
function saoPauloTodayYmd() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map(key => parts.find(p => p.type === key)?.value).join("-");
}
function addDaysYmd(ymd, days) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function matchesFilter(filter, value) {
  if (!filter) return true;
  if (filter.startsWith("eq.")) return value === filter.slice(3);
  if (filter.startsWith("in.(") && filter.endsWith(")")) {
    const items = filter.slice(4, -1).split(",").map(item => item.replace(/^"|"$/g, ""));
    return items.includes(value);
  }
  return true;
}
function hasSlotOverlap(org, resourceId, startsAt, endsAt, excludeId = null) {
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  for (const item of resourceReservations.values()) {
    if (
      item.organization_id === org &&
      item.resource_id === resourceId &&
      item.id !== excludeId &&
      activeSlotStatuses.has(item.status) &&
      Date.parse(item.starts_at) < endMs &&
      Date.parse(item.ends_at) > startMs
    ) {
      return true;
    }
  }
  return false;
}
const quoteStatus = quote=>quote.quote_decision??(Date.parse(quote.quote_expires_at)<=Date.now()?"expired":quote.quote_sent_at?"sent":"draft");
const quoteHash = token=>createHash("sha256").update(token).digest("hex");
const receiptStatusOrder = { confirmed: 0, pending_confirmation: 1, completed: 2 };
function approvedQuoteReceipt(org, quoteId) {
  const receipt = {};
  const pixKey = businessProfiles.get(org)?.pix_key?.trim();
  if (pixKey) receipt.pix_key = pixKey;
  const match = [...resourceReservations.values()]
    .filter(
      item =>
        item.organization_id === org &&
        item.quote_document_id === quoteId &&
        item.kind === "reservation" &&
        Object.hasOwn(receiptStatusOrder, item.status),
    )
    .sort(
      (a, b) =>
        receiptStatusOrder[a.status] - receiptStatusOrder[b.status] ||
        Date.parse(b.starts_at) - Date.parse(a.starts_at) ||
        String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")),
    )[0];
  if (match) {
    const box = organizationCatalogs.organization_schedulable_resources.get(match.resource_id);
    if (box && box.organization_id === org) {
      receipt.reservation = {
        box_name: box.name,
        starts_at: match.starts_at,
        ends_at: match.ends_at,
        status: match.status,
        time_zone: "America/Sao_Paulo",
      };
    }
  }
  return receipt;
}
const dashboardLeads = new Map();
const dashboardFailures = new Set();
const kanbanOrganizations = new Set();
const businessProfiles = new Map();
const connectionStates = new Map();
const simulatorAudits = new Map();
const simulatedOrganizations = new Set();
const reviewInvites = new Map();
const reviewFeedbacks = new Map();
const reviewSnapshots = new Map();
const reviewOptOuts = new Map();
const reviewContacts = new Map();
const capturePages = new Map();
const captureTotals = new Map();
const captureProspects = new Map();
const captureFields = ["business_name", "services", "hours", "location", "whatsapp_number", "whatsapp_message"];
const publishedCapture = slug => [...capturePages.entries()].find(([, page]) => page.slug === slug && page.status === "published");
const validGoogleReviewUrl = target => typeof target === "string" && target.length <= 300 && (
  /^https:\/\/g\.page\/r\/[A-Za-z0-9_-]{3,80}\/review$/.test(target)
  || /^https:\/\/search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]{10,120}$/.test(target)
);
let signupAutoConfirm = false;
let automotiveDefault = process.env.SAINTS_FIXTURE_AUTOMOTIVE_DEFAULT === "1";
const key = randomBytes(32);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function session(account, expiresIn = 3600) {
  const user = account.user;
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: user.id, iss: fixtureOrigin + "/auth/v1", aud: "authenticated", role: "authenticated", iat: now, exp: now + expiresIn, session_id: randomUUID() };
  const unsigned = encode({ alg: "HS256", typ: "JWT" }) + "." + encode(claims);
  const token = unsigned + "." + createHmac("sha256", key).update(unsigned).digest("base64url");
  const refreshToken = randomUUID();
  access.set(token, { account, expires: claims.exp, refreshToken });
  refresh.set(refreshToken, { account, token });
  return { access_token: token, refresh_token: refreshToken, expires_in: expiresIn, token_type: "bearer", user };
}

function send(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(payload === undefined ? undefined : JSON.stringify(payload));
}

function sendPostgrest(request, response, status, rows) {
  const wantsObject = request.headers.accept?.includes("application/vnd.pgrst.object+json");
  if (wantsObject) {
    if (!rows.length) {
      return send(response, 406, { code: "PGRST116", details: "The result contains 0 rows", message: "JSON object requested, multiple (or no) rows returned" });
    }
    return send(response, status, rows[0]);
  }
  return send(response, status, rows);
}

function sendRows(response,method,params,rows) {
  const offset=Number(params.get("offset")??0);
  const limit=Number(params.get("limit")??rows.length);
  const subset=rows.slice(offset,offset+limit);
  const range=subset.length ? offset+"-"+(offset+subset.length-1) : "*";
  response.writeHead(200,{"Content-Type":"application/json","Content-Range":range+"/"+rows.length});
  response.end(method==="HEAD"?undefined:JSON.stringify(subset));
}

async function read(request) {
  let data = "";
  for await (const chunk of request) data += chunk;
  return JSON.parse(data || "{}");
}

async function readBinary(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const PHOTO_BUCKET = "studio-attendance-photos";
const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PHOTO_PATH_PATTERN = /^[0-9a-f-]+\/[0-9a-f-]+\/(entrada|entrega)\/[0-9a-f-]+\.(jpg|png|webp)$/;

function decodeStoragePath(raw) {
  try {
    const decoded = raw.split("/").map(segment => decodeURIComponent(segment)).join("/");
    if (!decoded || decoded.includes("..")) return null;
    return decoded;
  } catch {
    return null;
  }
}

function issueSignedPhotoToken(storagePath, expiresInSeconds) {
  const token = randomBytes(18).toString("hex");
  const expiresAt = Date.now() + Math.max(1, Number(expiresInSeconds || 300)) * 1000;
  signedPhotoTokens.set(token, { storagePath, expiresAt });
  return {
    token,
    expiresAt,
    signedURL: `/object/sign/${PHOTO_BUCKET}/${storagePath}?token=${token}&exp=${expiresAt}`,
  };
}

function deliver(account, type, challenge) {
  const hash = randomUUID();
  tokens.set(hash, { account, type });
  const code = challenge ? randomUUID() : undefined;
  if (code) codes.set(code, { account, challenge, hash, type });
  emails.set(account.user.email, { hash, type, code });
}

const server = createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
  const method = request.method;
  const token = request.headers.authorization?.replace(/^Bearer /, "");
  const identity = access.get(token);
  const account = identity && identity.expires > Date.now() / 1000 ? identity.account : undefined;
  if (pathname === "/auth/v1/health") return send(response, 200, { ok: true });
  if (pathname === "/test/expire-studio-quote" && method==="POST") {
    const {id}=await read(request);
    const quote=savedDocuments.get(id);
    if (!quote?.quote_details) return send(response,404);
    quote.quote_expires_at=new Date(Date.now()-1000).toISOString();
    return send(response,204);
  }
  if (pathname === "/test/expire-ai-proposal" && method === "POST") {
    const { id } = await read(request);
    const proposal = aiToolAudits.get(id);
    if (!proposal) return send(response, 404);
    proposal.expires_at = new Date(Date.now() - 1000).toISOString();
    return send(response, 204);
  }
  if (pathname === "/test/seed-ai-media-quota" && method === "POST") {
    const { email, org: explicitOrg, images = 0, videos = 0, daysAgo = 1 } = await read(request);
    const accountId = email ? accounts.get(email)?.user.id : undefined;
    const org = explicitOrg ?? workspaces.get(accountId)?.organizationId;
    const spaceOwner = [...workspaces.values()].find(item => item.organizationId === org);
    const actorId = accountId ?? spaceOwner?.owner_id;
    if (!org || !actorId) return send(response, 404);
    const createdAt = new Date(Date.now() - Number(daysAgo) * 86_400_000).toISOString();
    const imgCount = Math.max(0, Number(images) || 0);
    const vidCount = Math.max(0, Number(videos) || 0);
    for (let i = 0; i < imgCount; i++) {
      const id = randomUUID();
      aiMediaAssets.set(id, {
        id,
        organization_id: org,
        actor_id: actorId,
        kind: "image",
        prompt: `Seed quota image ${i + 1}`,
        title: `Seed quota image ${i + 1}`,
        aspect_ratio: "1:1",
        provider_mode: "simulated",
        provider_label: "Modo demonstração Saints",
        mime_type: "image/svg+xml",
        data_uri: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        poster_uri: null,
        notice: "Seed de cota",
        saved_to_library: false,
        created_at: createdAt,
      });
    }
    for (let i = 0; i < vidCount; i++) {
      const id = randomUUID();
      aiMediaAssets.set(id, {
        id,
        organization_id: org,
        actor_id: actorId,
        kind: "video",
        prompt: `Seed quota video ${i + 1}`,
        title: `Seed quota video ${i + 1}`,
        aspect_ratio: "9:16",
        provider_mode: "simulated",
        provider_label: "Modo demonstração Saints",
        mime_type: "image/svg+xml",
        data_uri: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        poster_uri: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        notice: "Seed de cota",
        saved_to_library: false,
        created_at: createdAt,
      });
    }
    return send(response, 200, { org, imagesSeeded: imgCount, videosSeeded: vidCount });
  }
  if (pathname === "/test/seed-ai-ops" && method === "POST") {
    const {
      ownerEmail,
      receptionEmail,
      viewerEmail,
      secondStudioEmail,
      generalEmail,
      date = saoPauloTodayYmd(),
    } = await read(request);
    const nowIso = new Date().toISOString();
    const result = {};

    if (ownerEmail) {
      const ownerId = accounts.get(ownerEmail)?.user.id;
      const space = workspaces.get(ownerId);
      const org = space?.organizationId;
      if (!org) return send(response, 404);
      studios.add(org);

      const addSpaceMember = (memberEmail, role) => {
        if (!memberEmail) return null;
        const memberId = accounts.get(memberEmail)?.user.id;
        if (!memberId) return null;
        const current = additionalSpaces.get(memberId) ?? [];
        if (!current.some(item => item.organization_id === org)) {
          additionalSpaces.set(memberId, [
            ...current,
            { organization_id: org, role, organizations: { name: space.name, plan: "pro" } },
          ]);
        }
        return memberId;
      };
      addSpaceMember(receptionEmail, "member");
      addSpaceMember(viewerEmail, "viewer");

      const servicesMap = organizationCatalogs.organization_service_catalog;
      const boxesMap = organizationCatalogs.organization_schedulable_resources;
      const makeBox = (name, description, display_order) => {
        const id = randomUUID();
        boxesMap.set(id, { id, organization_id: org, name, description, display_order, active: true, revision: 1 });
        return id;
      };
      const makeService = (name, duration_value, duration_unit, base_price_cents) => {
        const id = randomUUID();
        servicesMap.set(id, {
          id, organization_id: org, name, duration_value, duration_unit, base_price_cents,
          is_package: false, package_items: "",
          price_hatch_cents: null, price_sedan_cents: null, price_suv_cents: null, price_picape_cents: null,
          active: true, revision: 1,
        });
        return id;
      };

      const box1 = makeBox("Box 1", "Preparação e polimento técnico", 1);
      const box2 = makeBox("Box 2", "Lavagem técnica e acabamento", 2);
      const box3 = makeBox("Box 3", "Vitrificação e cura controlada", 3);

      const lavagem = makeService("Lavagem técnica", 2, "hours", 35000);
      const polimento = makeService("Polimento técnico", 6, "hours", 145000);
      const vitrificacao = makeService("Vitrificação cerâmica 9H", 2, "days", 320000);

      const marina = randomUUID();
      const rafael = randomUUID();
      studioContacts.set(marina, {
        id: marina, organization_id: org, name: "Marina Costa", email: "marina@example.org",
        phone: "27999991111", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
      });
      studioContacts.set(rafael, {
        id: rafael, organization_id: org, name: "Rafael Mendes", email: "rafael@example.org",
        phone: "27999992222", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
      });

      const porsche = randomUUID();
      const bmw = randomUUID();
      customerAssets.set(porsche, {
        id: porsche, organization_id: org, contact_id: marina, kind: "vehicle",
        brand: "Porsche", model: "911 Carrera", color: "Cinza", year: 2023, notes: "", identifier: "ABC1D23",
        last_service_name: "Vitrificação cerâmica 9H", last_service_at: nowIso, next_maintenance_on: addDaysYmd(date, 7),
      });
      customerAssets.set(bmw, {
        id: bmw, organization_id: org, contact_id: rafael, kind: "vehicle",
        brand: "BMW", model: "M3 Competition", color: "Preto", year: 2024, notes: "", identifier: "DEF4G56",
        last_service_name: null, last_service_at: null, next_maintenance_on: null,
      });

      const expiresOn = "2027-01-31";
      const expiresAt = new Date(Date.parse(expiresOn) + 86_400_000).toISOString();
      const approvedQuote = randomUUID();
      savedDocuments.set(approvedQuote, {
        id: approvedQuote, organization_id: org, kind: "quote", title: "Vitrificação 9H Porsche 911",
        contact_id: marina, created_at: nowIso, current_version: 1, version: 1, approved_version: 1,
        quote_asset_id: porsche, quote_expires_at: expiresAt, quote_sent_at: nowIso,
        quote_decision: "approved", quote_decided_at: nowIso,
        quote_details: {
          studio: space.name,
          vehicle: { brand: "Porsche", model: "911 Carrera", plate: "ABC1D23" },
          lines: [{ service: vitrificacao, name: "Vitrificação cerâmica 9H", description: "Proteção cerâmica completa.", quantity: 1, unit_cents: 320000 }],
        },
        snapshot: { title: "Vitrificação 9H Porsche 911", client_name: "Marina Costa", amount_cents: 320000, expires_on: expiresOn },
      });

      const sentQuote = randomUUID();
      savedDocuments.set(sentQuote, {
        id: sentQuote, organization_id: org, kind: "quote", title: "Polimento técnico BMW M3",
        contact_id: rafael, created_at: nowIso, current_version: 1, version: 1, approved_version: null,
        quote_asset_id: bmw, quote_expires_at: expiresAt, quote_sent_at: nowIso,
        quote_decision: null, quote_decided_at: null,
        quote_details: {
          studio: space.name,
          vehicle: { brand: "BMW", model: "M3 Competition", plate: "DEF4G56" },
          lines: [{ service: polimento, name: "Polimento técnico", description: "Correção de verniz em 2 etapas.", quantity: 1, unit_cents: 145000 }],
        },
        snapshot: { title: "Polimento técnico BMW M3", client_name: "Rafael Mendes", amount_cents: 145000, expires_on: expiresOn },
      });

      const fourDaysAgoIso = new Date(Date.now() - 4 * 86_400_000).toISOString();
      const staleQuote = randomUUID();
      savedDocuments.set(staleQuote, {
        id: staleQuote, organization_id: org, kind: "quote", title: "Lavagem técnica Porsche 911",
        contact_id: marina, created_at: fourDaysAgoIso, current_version: 1, version: 1, approved_version: null,
        quote_asset_id: porsche, quote_expires_at: expiresAt, quote_sent_at: fourDaysAgoIso,
        quote_decision: null, quote_decided_at: null,
        quote_details: {
          studio: space.name,
          vehicle: { brand: "Porsche", model: "911 Carrera", plate: "ABC1D23" },
          lines: [{ service: lavagem, name: "Lavagem técnica", description: "Lavagem técnica detalhada.", quantity: 1, unit_cents: 35000 }],
        },
        snapshot: { title: "Lavagem técnica Porsche 911", client_name: "Marina Costa", amount_cents: 35000, expires_on: expiresOn },
      });

      const resId = randomUUID();
      resourceReservations.set(resId, {
        id: resId, organization_id: org, resource_id: box1, kind: "reservation", status: "confirmed",
        starts_at: `${date}T09:00:00-03:00`, ends_at: `${date}T15:00:00-03:00`,
        contact_id: marina, asset_id: porsche, service_id: polimento, quote_document_id: approvedQuote,
        service_description: "Polimento técnico completo", operational_notes: "", block_reason: "",
        rescheduled_from_id: null, revision: 1, created_by: ownerId, created_at: nowIso, updated_at: nowIso,
      });

      const returnId = randomUUID();
      maintenanceReturns.set(returnId, {
        id: returnId, organization_id: org, attendance_id: randomUUID(), contact_id: marina,
        asset_id: porsche, service_id: vitrificacao, service_name: "Vitrificação cerâmica 9H",
        due_on: addDaysYmd(date, 5), status: "pending", contacted_at: null, completed_at: null,
        generated_reservation: false, generated_reservation_id: null, notes: "Revisão de 90 dias",
        revision: 1, created_at: nowIso, updated_at: nowIso,
      });

      businessProfiles.set(org, {
        organization_id: org, business_name: space.name, hours: "Seg a Sáb · 08h às 18h",
        services: "Lavagem técnica, Polimento técnico, Vitrificação cerâmica 9H",
        payment: "Pix, cartão em até 6x", pix_key: "", location: "Av. Central, 100",
        scheduling: "Agendamento com hora marcada", whatsapp_number: "+5527999990001",
        whatsapp_message: "Olá! Quero agendar no estúdio.", capture_revision: 1,
        google_review_url: "", google_reviews_enabled: false, google_reviews_min_interval_days: 30, google_reviews_auto_on_won: false,
      });

      result.studioA = {
        org, boxes: { box1, box2, box3 }, services: { lavagem, polimento, vitrificacao },
        contacts: { marina, rafael }, assets: { porsche, bmw },
        quotes: { approved: approvedQuote, sent: sentQuote, stale: staleQuote },
        reservationId: resId, returnId,
      };
    }

    if (secondStudioEmail) {
      const ownerBId = accounts.get(secondStudioEmail)?.user.id;
      const spaceB = workspaces.get(ownerBId);
      const orgB = spaceB?.organizationId;
      if (!orgB) return send(response, 404);
      studios.add(orgB);
      const boxB = randomUUID();
      const serviceB = randomUUID();
      const contactB = randomUUID();
      organizationCatalogs.organization_schedulable_resources.set(boxB, {
        id: boxB, organization_id: orgB, name: "Box Privado B", description: "Somente Estúdio B", display_order: 1, active: true, revision: 1,
      });
      organizationCatalogs.organization_service_catalog.set(serviceB, {
        id: serviceB, organization_id: orgB, name: "Serviço Exclusivo B", duration_value: 3, duration_unit: "hours", base_price_cents: 99000,
        is_package: false, package_items: "",
        price_hatch_cents: null, price_sedan_cents: null, price_suv_cents: null, price_picape_cents: null,
        active: true, revision: 1,
      });
      studioContacts.set(contactB, {
        id: contactB, organization_id: orgB, name: "Segredo Estúdio B", email: "segredo-b@example.org",
        phone: "27988887777", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
      });
      const assetB = randomUUID();
      customerAssets.set(assetB, {
        id: assetB, organization_id: orgB, contact_id: contactB, kind: "vehicle",
        brand: "Audi", model: "RS6", color: "Preto", year: 2024, notes: "", identifier: "BBB9B99",
        last_service_name: null, last_service_at: null, next_maintenance_on: null,
      });
      const quoteB = randomUUID();
      const expiresB = "2027-01-31";
      savedDocuments.set(quoteB, {
        id: quoteB, organization_id: orgB, kind: "quote", title: "Orçamento Secreto Estúdio B",
        contact_id: contactB, created_at: nowIso, current_version: 1, version: 1, approved_version: null,
        quote_asset_id: assetB, quote_expires_at: new Date(Date.parse(expiresB) + 86_400_000).toISOString(), quote_sent_at: nowIso,
        quote_decision: null, quote_decided_at: null,
        quote_details: {
          studio: spaceB.name,
          vehicle: { brand: "Audi", model: "RS6", plate: "BBB9B99" },
          lines: [{ service: serviceB, name: "Serviço Exclusivo B", description: "", quantity: 1, unit_cents: 99000 }],
        },
        snapshot: { title: "Orçamento Secreto Estúdio B", client_name: "Segredo Estúdio B", amount_cents: 99000, expires_on: expiresB },
      });
      result.studioB = { org: orgB, boxB, serviceB, contactB, quoteB };
    }

    if (generalEmail) {
      const generalId = accounts.get(generalEmail)?.user.id;
      const spaceG = workspaces.get(generalId);
      const orgG = spaceG?.organizationId;
      if (!orgG) return send(response, 404);
      studios.delete(orgG);
      kanbanOrganizations.add(orgG);
      const pipeline = randomUUID();
      const configuration = {
        name: "Comercial Geral", segment: "Consultoria", goal: "Fechar contratos", fields: ["Canal"],
        stages: ["Novo", "Proposta", "Negociação", "Fechado"], entities: ["Leads"], views: ["Kanban"], tasks: [], metrics: [],
      };
      configurations.set(pipeline, { id: pipeline, organization_id: orgG, configuration, revision: 1, name: configuration.name });
      const contactG = randomUUID();
      studioContacts.set(contactG, {
        id: contactG, organization_id: orgG, name: "Ana Martins", email: "ana@example.org",
        phone: "11988884444", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
      });
      const dealG = randomUUID();
      opportunities.set(dealG, {
        id: dealG, organization_id: orgG, crm_id: pipeline, revision: 1, stage: "Proposta", outcome: "open",
        title: "Consultoria trimestral", contact: "Ana Martins", contact_id: contactG, owner_id: generalId,
        amount_cents: 450000, amount_confirmed_cents: null, expected_close: addDaysYmd(date, 14),
        next_contact: addDaysYmd(date, 2), next_action: "Enviar versão revisada", loss_reason: "",
        notes: "", tags: [], custom_fields: {}, favorite: false, archived_at: null, updated_at: nowIso,
      });
      businessProfiles.set(orgG, {
        organization_id: orgG, business_name: spaceG.name, hours: "Seg a Sex · 09h às 18h",
        services: "Consultoria estratégica e implantação", payment: "Pix e boleto",
        pix_key: "", location: "São Paulo, SP", scheduling: "Reunião online",
        whatsapp_number: "+5511988880000", whatsapp_message: "Olá! Quero falar com a consultoria.",
        capture_revision: 1, google_review_url: "", google_reviews_enabled: false,
        google_reviews_min_interval_days: 30, google_reviews_auto_on_won: false,
      });
      result.generalOrg = { org: orgG, pipeline, contactG, dealG };
    }

    return send(response, 200, result);
  }
  if (pathname === "/test/saints-operator" && method === "POST") {
    const {email} = await read(request);
    const user = accounts.get(email)?.user;
    if (!user) return send(response,404);
    saintsOperators.add(user.id);
    return send(response,204);
  }
  if (pathname === "/test/studio-events") return send(response,200,studioAccessEvents);
  if (pathname.startsWith("/test/password-range/") && method === "GET") {
    const prefix = pathname.slice("/test/password-range/".length);
    if (!/^[0-9A-F]{5}$/.test(prefix) || request.headers["add-padding"] !== "true") return send(response, 400);
    const hash = value => createHash("sha1").update(value).digest("hex").toUpperCase();
    if (hash("Falha-42!").startsWith(prefix)) return send(response, 503);
    const exposed = hash("Vazada-42!");
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end(exposed.startsWith(prefix) ? `${exposed.slice(5)}:10\r\n` : `${"0".repeat(35)}:0\r\n`);
    return;
  }
  if (pathname === "/test/latest-email") return send(response, 200, emails.get(searchParams.get("address")) ?? null);
  if (pathname === "/test/signup-auto-confirm" && method === "POST") {
    signupAutoConfirm = (await read(request)).enabled === true;
    return send(response, 204);
  }
  if (pathname === "/test/automotive-default" && method === "POST") {
    automotiveDefault = (await read(request)).enabled === true;
    return send(response, 204);
  }
  if (pathname === "/test/connection-monitor" && method === "POST") {
    const { email, status, checkedAt = new Date().toISOString(), simulated = true } = await read(request);
    const organizationId = workspaces.get(accounts.get(email)?.user.id)?.organizationId;
    if (!organizationId) return send(response, 404);
    if (!["connected", "disconnected", "unknown", "missing", "unavailable"].includes(status)) return send(response, 400);
    connectionStates.set(organizationId, { status, checked_at: checkedAt, simulated });
    return send(response, 200, { organizationId });
  }
  if (pathname === "/test/ai-simulator-audit" && method === "GET") {
    const accountId = accounts.get(searchParams.get("email"))?.user.id;
    const organizationId = workspaces.get(accountId)?.organizationId;
    if (!organizationId) return send(response, 404);
    if (!simulatorAudits.has(accountId)) simulatorAudits.set(accountId, { profileReads: 0, writes: [] });
    return send(response, 200, {
      ...simulatorAudits.get(accountId),
      telemetryOrganizations: Number(simulatedOrganizations.has(organizationId)),
    });
  }
  if (supportFixture && pathname === "/test/support-audit" && method === "GET") {
    const ownerId = accounts.get(searchParams.get("email"))?.user.id;
    const organizationId = workspaces.get(ownerId)?.organizationId;
    if (!organizationId) return send(response, 404);
    return send(response, 200, await supportFixture.audit(organizationId));
  }
  if (supportFixture && pathname === "/test/support-quick-reply-audit" && method === "GET") {
    const userId = accounts.get(searchParams.get("email"))?.user.id;
    const organizationId = workspaces.get(userId)?.organizationId;
    if (!organizationId) return send(response, 404);
    return send(response, 200, await supportFixture.auditQuickReplies(organizationId));
  }
  if (supportFixture && pathname === "/test/support-viewer" && method === "POST") {
    const { ownerEmail, viewerEmail } = await read(request);
    const owner = workspaces.get(accounts.get(ownerEmail)?.user.id);
    const viewerId = accounts.get(viewerEmail)?.user.id;
    if (!owner || !workspaces.has(viewerId)) return send(response, 404);
    await supportFixture.addViewer(viewerId, owner.organizationId);
    additionalSpaces.set(viewerId, [...(additionalSpaces.get(viewerId) ?? []), {
      organization_id: owner.organizationId, role: "viewer", organizations: { name: owner.name, plan: "essential" },
    }]);
    return send(response, 204);
  }
  if (pathname==="/test/dashboard" && method==="POST") {
    const {email,viewerEmail,opportunityId,date,failure}=await read(request);
    const space=workspaces.get(accounts.get(email)?.user.id);
    if (!space) return send(response,404);
    const org=space.organizationId;
    if (failure) dashboardFailures.add(org);
    if (viewerEmail) {
      const viewer=accounts.get(viewerEmail)?.user.id;
      if (!viewer) return send(response,404);
      additionalSpaces.set(viewer,[...(additionalSpaces.get(viewer)??[]),{
        organization_id:org,role:"viewer",organizations:{name:space.name,plan:"essential"},
      }]);
    }
    if (opportunityId) {
      const deal=opportunities.get(opportunityId);
      if (deal?.organization_id!==org) return send(response,404);
      const lead=randomUUID();
      const standalone=randomUUID();
      dashboardLeads.set(org,[
        {id:lead,name:"Lead convertido",next_contact:date},
        {id:standalone,name:"Lead sem orçamento",next_contact:date},
      ]);
      opportunities.set(deal.id,{...deal,lead_id:lead});
    }
    return send(response,200,{org});
  }
  if (pathname === "/test/revoke-sessions" && method === "POST") {
    const { email } = await read(request);
    const target = accounts.get(email);
    for (const [key, entry] of refresh) {
      if (entry.account === target) {
        refresh.delete(key);
        access.delete(entry.token);
      }
    }
    return send(response, 204);
  }

  if (pathname === "/test/seed-commercial-context" && method === "POST") {
    const { email } = await read(request);
    const org = workspaces.get(accounts.get(email)?.user.id)?.organizationId;
    if (!org) return send(response,404);
    const company = {id:randomUUID(),name:"Empresa fora da primeira página",website:""};
    const person = {id:randomUUID(),name:"Contato fora da primeira página",company_id:company.id,customer_at:null,archived_at:null};
    const archived = {id:randomUUID(),name:"Contato arquivado",company_id:company.id,customer_at:null,archived_at:"2026-12-01"};
    const deal = {id:randomUUID(),title:"Negociação antiga",contact_id:person.id,crm_id:randomUUID(),archived_at:null};
    const dealWithArchivedContact = {...deal,id:randomUUID(),contact_id:archived.id};
    const document = {id:randomUUID(),title:"Proposta existente",kind:"proposal",contact_id:person.id,opportunity_id:deal.id};
    const fillers = (template) => Array.from({length:100},(_,index)=>({...template,id:randomUUID(),name:`Registro ${index}`}));
    commercialContexts.set(org,{
      commercial_companies:[...fillers(company),company],commercial_contacts:[...fillers(person),person,archived],
      crm_opportunities:[...fillers(deal),deal,dealWithArchivedContact],commercial_documents:[document],
      commercial_document_templates:[],commercial_document_versions:[],commercial_activities:[],commercial_views:[],
    });
    return send(response,200,{org,company,person,archived,deal,dealWithArchivedContact,document});
  }

  if (pathname === "/test/seed-kanban" && method === "POST") {
    const { email } = await read(request);
    const org = workspaces.get(accounts.get(email)?.user.id)?.organizationId;
    if (!org) return send(response,404);
    const pipeline = randomUUID();
    const configuration = {name:"Oficina",segment:"Serviços",goal:"Reparos",fields:["Canal"],
      stages:["Novo","Orçamento","Agendado","Retornar"],entities:["Leads"],views:["Kanban"],tasks:[],metrics:[]};
    configurations.set(pipeline,{id:pipeline,organization_id:org,configuration,revision:1,name:configuration.name});
    const item = {organization_id:org,crm_id:pipeline,revision:1,stage:"Novo",outcome:"open",contact:"Cliente fictício",
      contact_id:null,owner_id:null,amount_cents:null,amount_confirmed_cents:null,expected_close:null,next_contact:null,
      next_action:"",loss_reason:"",notes:"",tags:[],custom_fields:{},favorite:false,archived_at:null,updated_at:new Date().toISOString()};
    const deal={...item,id:randomUUID(),title:"Revisão principal"};
    opportunities.set(deal.id,deal);
    for (let i=1;i<=26;i++) {
      const id=randomUUID();
      opportunities.set(id,{...item,id,title:"Revisão adicional "+i,stage:"Orçamento",amount_cents:1000});
    }
    kanbanOrganizations.add(org);
    return send(response,200,{org,deal:deal.id});
  }

  if (pathname === "/test/seed-reviews" && method === "POST") {
    const { email } = await read(request);
    const org = workspaces.get(accounts.get(email)?.user.id)?.organizationId;
    if (!org) return send(response, 404);
    const pipeline = randomUUID();
    const configuration = {
      name: "Serviços", segment: "Serviços", goal: "Atender clientes", fields: ["Canal"],
      stages: ["Novo", "Orçamento", "Fechado"], entities: ["Leads"], views: ["Kanban"], tasks: [], metrics: [],
    };
    configurations.set(pipeline, { id: pipeline, organization_id: org, configuration, revision: 1, name: configuration.name });
    const contact1 = { id: randomUUID(), organization_id: org, name: "Carla Ferreira", email: "carla@example.org", phone: "", company_id: null, customer_at: new Date().toISOString(), favorite: false, archived_at: null, notes: "" };
    const contact2 = { id: randomUUID(), organization_id: org, name: "Diego Alves", email: "diego@example.org", phone: "", company_id: null, customer_at: new Date().toISOString(), favorite: false, archived_at: null, notes: "" };
    reviewContacts.set(contact1.id, contact1);
    reviewContacts.set(contact2.id, contact2);
    const baseDeal = {
      organization_id: org, crm_id: pipeline, revision: 1, stage: "Fechado", outcome: "won",
      owner_id: null, amount_cents: 25000, amount_confirmed_cents: 25000, expected_close: null, next_contact: null,
      next_action: "", loss_reason: "", notes: "", tags: [], custom_fields: {}, favorite: false, archived_at: null,
      updated_at: new Date().toISOString(),
    };
    const deal1 = { ...baseDeal, id: randomUUID(), title: "Revisão completa", contact: contact1.name, contact_id: contact1.id };
    const deal2 = { ...baseDeal, id: randomUUID(), title: "Segundo serviço", contact: contact1.name, contact_id: contact1.id };
    const deal3 = { ...baseDeal, id: randomUUID(), title: "Instalação elétrica", contact: contact2.name, contact_id: contact2.id };
    opportunities.set(deal1.id, deal1);
    opportunities.set(deal2.id, deal2);
    opportunities.set(deal3.id, deal3);
    kanbanOrganizations.add(org);
    return send(response, 200, { org, crmId: pipeline, contact1: contact1.id, contact2: contact2.id, deal1: deal1.id, deal2: deal2.id, deal3: deal3.id });
  }

  if (pathname === "/test/seed-capture-prospect" && method === "POST") {
    const { email } = await read(request);
    const org = workspaces.get(accounts.get(email)?.user.id)?.organizationId;
    if (!org) return send(response, 404);
    captureProspects.set(org, [{
      id: randomUUID(), business_name: "Empresa revisada", services: "Revisão de exemplo",
      hours: "", address: "Endereço fictício do simulador", sourced_fields: ["address"],
    }]);
    return send(response, 200, { org });
  }

  if (pathname === "/test/seed-agenda" && method === "POST") {
    const { email, date = "2026-12-21", seedReservations = true } = await read(request);
    const userId = accounts.get(email)?.user.id;
    const space = workspaces.get(userId);
    const org = space?.organizationId;
    if (!org) return send(response, 404);
    studios.add(org);

    const servicesMap = organizationCatalogs.organization_service_catalog;
    const boxesMap = organizationCatalogs.organization_schedulable_resources;
    const makeBox = (name, description, display_order) => {
      const id = randomUUID();
      boxesMap.set(id, { id, organization_id: org, name, description, display_order, active: true, revision: 1 });
      return id;
    };
    const makeService = (name, duration_value, duration_unit, base_price_cents) => {
      const id = randomUUID();
      servicesMap.set(id, {
        id, organization_id: org, name, duration_value, duration_unit, base_price_cents,
        is_package: false, package_items: "",
        price_hatch_cents: null, price_sedan_cents: null, price_suv_cents: null, price_picape_cents: null,
        active: true, revision: 1,
      });
      return id;
    };

    const box1 = makeBox("Box 1", "Preparação e polimento técnico", 1);
    const box2 = makeBox("Box 2", "Lavagem técnica e detalhamento", 2);
    const box3 = makeBox("Box 3", "Vitrificação e cura controlada", 3);

    const lavagem = makeService("Lavagem técnica", 2, "hours", 35000);
    const polimento = makeService("Polimento técnico", 6, "hours", 145000);
    const vitrificacao = makeService("Vitrificação cerâmica 9H", 2, "days", 320000);

    const marina = randomUUID();
    const rafael = randomUUID();
    studioContacts.set(marina, {
      id: marina, organization_id: org, name: "Marina Costa", email: "marina@example.org",
      phone: "27999991111", customer_at: new Date().toISOString(), archived_at: null, notes: "", company_id: null, favorite: false,
    });
    studioContacts.set(rafael, {
      id: rafael, organization_id: org, name: "Rafael Mendes", email: "rafael@example.org",
      phone: "27999992222", customer_at: new Date().toISOString(), archived_at: null, notes: "", company_id: null, favorite: false,
    });

    const porsche = randomUUID();
    const bmw = randomUUID();
    customerAssets.set(porsche, {
      id: porsche, organization_id: org, contact_id: marina, kind: "vehicle",
      brand: "Porsche", model: "911 Carrera", color: "Cinza", year: 2023, notes: "", identifier: "ABC1D23",
      last_service_name: null, last_service_at: null, next_maintenance_on: null,
    });
    customerAssets.set(bmw, {
      id: bmw, organization_id: org, contact_id: rafael, kind: "vehicle",
      brand: "BMW", model: "M3 Competition", color: "Preto", year: 2024, notes: "", identifier: "DEF4G56",
      last_service_name: null, last_service_at: null, next_maintenance_on: null,
    });

    const nowIso = new Date().toISOString();
    const expiresOn = "2027-01-31";
    const expiresAt = new Date(Date.parse(expiresOn) + 86_400_000).toISOString();
    const approvedQuote = randomUUID();
    savedDocuments.set(approvedQuote, {
      id: approvedQuote, organization_id: org, kind: "quote", title: "Vitrificação 9H Porsche 911",
      contact_id: marina, created_at: nowIso, current_version: 1, version: 1, approved_version: 1,
      quote_asset_id: porsche, quote_expires_at: expiresAt, quote_sent_at: nowIso,
      quote_decision: "approved", quote_decided_at: nowIso,
      quote_details: {
        studio: space.name,
        vehicle: { brand: "Porsche", model: "911 Carrera", plate: "ABC1D23" },
        lines: [{ service: vitrificacao, name: "Vitrificação cerâmica 9H", description: "Descontaminação, correção em 2 etapas e proteção 9H.", quantity: 1, unit_cents: 320000 }],
      },
      snapshot: { title: "Vitrificação 9H Porsche 911", client_name: "Marina Costa", amount_cents: 320000, expires_on: expiresOn },
    });

    const sentQuote = randomUUID();
    savedDocuments.set(sentQuote, {
      id: sentQuote, organization_id: org, kind: "quote", title: "Polimento técnico BMW M3",
      contact_id: rafael, created_at: nowIso, current_version: 1, version: 1, approved_version: null,
      quote_asset_id: bmw, quote_expires_at: expiresAt, quote_sent_at: nowIso,
      quote_decision: null, quote_decided_at: null,
      quote_details: {
        studio: space.name,
        vehicle: { brand: "BMW", model: "M3 Competition", plate: "DEF4G56" },
        lines: [{ service: polimento, name: "Polimento técnico", description: "Corte, refino e lustro em verniz duro.", quantity: 1, unit_cents: 145000 }],
      },
      snapshot: { title: "Polimento técnico BMW M3", client_name: "Rafael Mendes", amount_cents: 145000, expires_on: expiresOn },
    });

    const seeded = {};
    if (seedReservations) {
      const nextDayDate = new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      const addSeeded = entry => {
        const id = randomUUID();
        const row = {
          id, organization_id: org, rescheduled_from_id: null, revision: 1,
          created_by: userId, created_at: nowIso, updated_at: nowIso, ...entry,
        };
        resourceReservations.set(id, row);
        const eventId = randomUUID();
        resourceReservationEvents.set(eventId, {
          id: eventId, organization_id: org, reservation_id: id, action: "created", actor_id: userId,
          previous_status: null, next_status: row.status, previous_resource_id: null, next_resource_id: row.resource_id,
          previous_starts_at: null, previous_ends_at: null, next_starts_at: row.starts_at, next_ends_at: row.ends_at,
          note: row.kind === "block" ? row.block_reason : "", created_at: nowIso,
        });
        return id;
      };
      seeded.multiDay = addSeeded({
        resource_id: box1, kind: "reservation", status: "confirmed",
        starts_at: `${date}T09:00:00-03:00`, ends_at: `${nextDayDate}T17:00:00-03:00`,
        contact_id: marina, asset_id: porsche, service_id: vitrificacao, quote_document_id: approvedQuote,
        service_description: "Descontaminação de pintura, polimento técnico em 2 etapas e aplicação de vitrificação cerâmica 9H.",
        operational_notes: "Cliente deixa chave reserva na recepção.", block_reason: "",
      });
      seeded.pending = addSeeded({
        resource_id: box2, kind: "reservation", status: "pending_confirmation",
        starts_at: `${date}T09:00:00-03:00`, ends_at: `${date}T11:00:00-03:00`,
        contact_id: rafael, asset_id: bmw, service_id: lavagem, quote_document_id: null,
        service_description: "Lavagem técnica detalhada com limpeza de rodas e higienização interna.",
        operational_notes: "Confirmar chegada 30 minutos antes.", block_reason: "",
      });
      seeded.block = addSeeded({
        resource_id: box3, kind: "block", status: "blocked",
        starts_at: `${date}T13:00:00-03:00`, ends_at: `${date}T15:00:00-03:00`,
        contact_id: null, asset_id: null, service_id: null, quote_document_id: null,
        service_description: "", operational_notes: "Equipe elétrica confirmada.",
        block_reason: "Calibração das luminárias de inspeção",
      });
    }

    return send(response, 200, {
      org, date,
      boxes: { box1, box2, box3 },
      services: { lavagem, polimento, vitrificacao },
      contacts: { marina, rafael },
      assets: { porsche, bmw },
      quotes: { approved: approvedQuote, sent: sentQuote },
      reservations: seeded,
    });
  }

  if (pathname === "/test/seed-today" && method === "POST") {
    const { email, date = saoPauloTodayYmd(), viewerEmail } = await read(request);
    const userId = accounts.get(email)?.user.id;
    const space = workspaces.get(userId);
    const org = space?.organizationId;
    if (!org) return send(response, 404);
    studios.add(org);

    if (viewerEmail) {
      const viewerId = accounts.get(viewerEmail)?.user.id;
      if (!viewerId) return send(response, 404);
      const currentSpaces = additionalSpaces.get(viewerId) ?? [];
      if (!currentSpaces.some(entry => entry.organization_id === org)) {
        additionalSpaces.set(viewerId, [
          ...currentSpaces,
          { organization_id: org, role: "viewer", organizations: { name: space.name, plan: "pro" } },
        ]);
      }
    }

    const servicesMap = organizationCatalogs.organization_service_catalog;
    const boxesMap = organizationCatalogs.organization_schedulable_resources;
    const makeBox = (name, description, display_order) => {
      const id = randomUUID();
      boxesMap.set(id, { id, organization_id: org, name, description, display_order, active: true, revision: 1 });
      return id;
    };
    const makeService = (name, duration_value, duration_unit, base_price_cents) => {
      const id = randomUUID();
      servicesMap.set(id, {
        id, organization_id: org, name, duration_value, duration_unit, base_price_cents,
        is_package: false, package_items: "",
        price_hatch_cents: null, price_sedan_cents: null, price_suv_cents: null, price_picape_cents: null,
        active: true, revision: 1,
      });
      return id;
    };

    const box1 = makeBox("Box 1", "Preparação e polimento técnico", 1);
    const box2 = makeBox("Box 2", "Lavagem técnica e acabamento", 2);
    const box3 = makeBox("Box 3", "Vitrificação e cura controlada", 3);

    const lavagem = makeService("Lavagem técnica", 2, "hours", 35000);
    const polimento = makeService("Polimento técnico", 6, "hours", 145000);
    const vitrificacao = makeService("Vitrificação cerâmica 9H", 2, "days", 320000);

    const nowIso = new Date().toISOString();
    const yesterdayDate = addDaysYmd(date, -1);
    const yesterdayIso = `${yesterdayDate}T16:30:00-03:00`;
    const dueIn7Days = addDaysYmd(date, 7);

    const marina = randomUUID();
    const rafael = randomUUID();
    const camila = randomUUID();
    studioContacts.set(marina, {
      id: marina, organization_id: org, name: "Marina Costa", email: "marina@example.org",
      phone: "27999991111", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
    });
    studioContacts.set(rafael, {
      id: rafael, organization_id: org, name: "Rafael Mendes", email: "rafael@example.org",
      phone: "27999992222", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
    });
    studioContacts.set(camila, {
      id: camila, organization_id: org, name: "Camila Rocha", email: "camila@example.org",
      phone: "27999993333", customer_at: nowIso, archived_at: null, notes: "", company_id: null, favorite: false,
    });

    const porsche = randomUUID();
    const bmw = randomUUID();
    const audi = randomUUID();
    customerAssets.set(porsche, {
      id: porsche, organization_id: org, contact_id: marina, kind: "vehicle",
      brand: "Porsche", model: "911 Carrera", color: "Cinza", year: 2023, notes: "", identifier: "ABC1D23",
      last_service_name: null, last_service_at: null, next_maintenance_on: null,
    });
    customerAssets.set(bmw, {
      id: bmw, organization_id: org, contact_id: rafael, kind: "vehicle",
      brand: "BMW", model: "M3 Competition", color: "Preto", year: 2024, notes: "", identifier: "DEF4G56",
      last_service_name: null, last_service_at: null, next_maintenance_on: null,
    });
    customerAssets.set(audi, {
      id: audi, organization_id: org, contact_id: camila, kind: "vehicle",
      brand: "Audi", model: "Q5", color: "Branco", year: 2022, notes: "", identifier: "GHI7J89",
      last_service_name: "Polimento técnico", last_service_at: yesterdayIso, next_maintenance_on: dueIn7Days,
    });

    const addSeedRes = entry => {
      const id = randomUUID();
      const row = {
        id, organization_id: org, rescheduled_from_id: null, revision: 1,
        created_by: userId, created_at: nowIso, updated_at: nowIso, ...entry,
      };
      resourceReservations.set(id, row);
      const eventId = randomUUID();
      resourceReservationEvents.set(eventId, {
        id: eventId, organization_id: org, reservation_id: id, action: "created", actor_id: userId,
        previous_status: null, next_status: row.status, previous_resource_id: null, next_resource_id: row.resource_id,
        previous_starts_at: null, previous_ends_at: null, next_starts_at: row.starts_at, next_ends_at: row.ends_at,
        note: "", created_at: nowIso,
      });
      return id;
    };

    const confirmed1 = addSeedRes({
      resource_id: box1, kind: "reservation", status: "confirmed",
      starts_at: `${date}T09:00:00-03:00`, ends_at: `${date}T15:00:00-03:00`,
      contact_id: marina, asset_id: porsche, service_id: vitrificacao, quote_document_id: null,
      service_description: "Descontaminação de pintura, correção em 2 etapas e proteção cerâmica 9H.",
      operational_notes: "Cliente deixa chave reserva na recepção.", block_reason: "",
    });
    const confirmed2 = addSeedRes({
      resource_id: box2, kind: "reservation", status: "confirmed",
      starts_at: `${date}T10:00:00-03:00`, ends_at: `${date}T12:00:00-03:00`,
      contact_id: rafael, asset_id: bmw, service_id: lavagem, quote_document_id: null,
      service_description: "Lavagem técnica detalhada com limpeza de rodas e acabamento interno.",
      operational_notes: "Veículo preparado para entrega rápida.", block_reason: "",
    });
    const historicalRes = addSeedRes({
      resource_id: box3, kind: "reservation", status: "completed",
      starts_at: `${yesterdayDate}T09:00:00-03:00`, ends_at: `${yesterdayDate}T16:00:00-03:00`,
      contact_id: camila, asset_id: audi, service_id: polimento, quote_document_id: null,
      service_description: "Polimento técnico em 2 etapas com selante protetor.",
      operational_notes: "", block_reason: "",
    });

    const histAttId = randomUUID();
    serviceAttendances.set(histAttId, {
      id: histAttId, organization_id: org, reservation_id: historicalRes, resource_id: box3,
      contact_id: camila, asset_id: audi, service_id: polimento,
      service_name: "Polimento técnico",
      service_description: "Polimento técnico em 2 etapas com selante protetor.",
      stage: "delivered",
      arrived_at: `${yesterdayDate}T09:05:00-03:00`,
      started_at: `${yesterdayDate}T09:20:00-03:00`,
      ready_at: `${yesterdayDate}T15:40:00-03:00`,
      delivered_at: yesterdayIso,
      next_maintenance_on: dueIn7Days,
      skip_maintenance_reason: "",
      pre_existing_damage_notes: "",
      promo_consent: false,
      promo_consent_at: null,
      revision: 4,
      created_by: userId,
      created_at: `${yesterdayDate}T09:05:00-03:00`,
      updated_at: yesterdayIso,
    });

    const histRetId = randomUUID();
    maintenanceReturns.set(histRetId, {
      id: histRetId, organization_id: org, attendance_id: histAttId,
      contact_id: camila, asset_id: audi, service_id: polimento,
      service_name: "Polimento técnico",
      due_on: dueIn7Days,
      status: "pending",
      contacted_at: null,
      completed_at: null,
      generated_reservation: false,
      generated_reservation_id: null,
      notes: "",
      revision: 1,
      created_at: yesterdayIso,
      updated_at: yesterdayIso,
    });

    return send(response, 200, {
      org, date,
      boxes: { box1, box2, box3 },
      services: { lavagem, polimento, vitrificacao },
      contacts: { marina, rafael, camila },
      assets: { porsche, bmw, audi },
      reservations: { confirmed1, confirmed2, historical: historicalRes },
      attendances: { historical: histAttId },
      returns: { pending: histRetId },
    });
  }

  try {
    if(pathname==="/auth/v1/authorize"&&method==="GET"){
      const provider=searchParams.get("provider");
      const challenge=searchParams.get("code_challenge");
      const next=new URL(searchParams.get("redirect_to"));
      if(!["github","google"].includes(provider)||!challenge||next.origin!==siteOrigin||next.pathname!=="/auth/confirm")return send(response,400,{code:"invalid_request"});
      const email=provider+"@saints.example";
      const user={id:randomUUID(),email,aud:"authenticated",role:"authenticated",created_at:new Date().toISOString(),user_metadata:{full_name:"Prestador Exemplo"},app_metadata:{provider}};
      const social={user,confirmed:true};
      deliver(social,"signup",challenge);
      next.searchParams.set("code",emails.get(email).code);
      response.writeHead(302,{Location:next.href});
      return response.end();
    }
    if (pathname === "/auth/v1/signup" && method === "POST") {
      const { email, password, data, code_challenge } = await read(request);
      if (accounts.has(email)) return send(response, 422, { code: "user_already_exists" });
      const user = { id: randomUUID(), email, aud: "authenticated", role: "authenticated", created_at: new Date().toISOString(), user_metadata: data, app_metadata: { provider: "email" } };
      const newAccount = { user, password, confirmed: signupAutoConfirm };
      accounts.set(email, newAccount);
      if (signupAutoConfirm) return send(response, 200, session(newAccount));
      deliver(newAccount, "signup", code_challenge);
      return send(response, 200, user);
    }
    if (pathname === "/auth/v1/verify" && method === "POST") {
      const { token_hash, type } = await read(request);
      const entry = tokens.get(token_hash);
      if (!entry || entry.type !== type) return send(response, 403, { code: "otp_expired", msg: "Link expired" });
      tokens.delete(token_hash);
      entry.account.confirmed = true;
      return send(response, 200, session(entry.account));
    }
    if (pathname === "/auth/v1/token" && searchParams.get("grant_type") === "password") {
      const { email, password } = await read(request);
      const result = accounts.get(email);
      if (!result?.confirmed || result.password !== password) return send(response, 400, { code: "invalid_credentials", msg: "Invalid credentials" });
      return send(response, 200, session(result));
    }
    if (pathname === "/auth/v1/token" && searchParams.get("grant_type") === "pkce") {
      const { auth_code, code_verifier } = await read(request);
      const entry = codes.get(auth_code);
      const challenge = typeof code_verifier === "string"
        ? createHash("sha256").update(code_verifier).digest("base64url")
        : undefined;
      if (!entry || !tokens.has(entry.hash) || entry.challenge !== challenge) {
        return send(response, 400, { code: "bad_code_verifier", msg: "Invalid code or verifier" });
      }
      codes.delete(auth_code);
      tokens.delete(entry.hash);
      entry.account.confirmed = true;
      return send(response, 200, session(entry.account, 1));
    }
    if (pathname === "/auth/v1/token" && searchParams.get("grant_type") === "refresh_token") {
      const { refresh_token } = await read(request);
      const entry = refresh.get(refresh_token);
      if (!entry) return send(response, 400, { code: "refresh_token_not_found", msg: "Session expired" });
      refresh.delete(refresh_token);
      access.delete(entry.token);
      return send(response, 200, session(entry.account));
    }
    if (pathname === "/auth/v1/recover" && method === "POST") {
      const { email } = await read(request);
      const result = accounts.get(email);
      if (result?.confirmed) deliver(result, "recovery");
      return send(response, 200, {});
    }
    if (supportFixture && (/^\/rest\/v1\/(?:rpc\/)?support_/.test(pathname)
      || pathname === "/rest/v1/rpc/record_support_quick_reply"
      || pathname === "/rest/v1/organization_business_profiles")) {
      const serviceRole = request.headers.apikey === serviceKey && (!token || token === serviceKey);
      if (!account && !serviceRole) return send(response, 401, { code: "session_not_found" });
      try {
        const result = await supportFixture.rest(pathname.slice("/rest/v1/".length), method, searchParams,
          ["POST", "PATCH"].includes(method) ? await read(request) : null, account?.user.id, serviceRole);
        if (!result) return send(response, 404, { code: "PGRST205" });
        const { payload } = result;
        if (method === "HEAD") {
          response.writeHead(200, { "Content-Range": "*/" + payload.length });
          return response.end();
        }
        if (Array.isArray(payload) && request.headers.accept?.includes("application/vnd.pgrst.object+json")) {
          if (payload.length !== 1) return send(response, 406, { code: "PGRST116" });
          return send(response, 200, payload[0]);
        }
        return send(response, 200, payload);
      } catch (error) {
        const status = { "42501":403, "22023":400, "23503":409, "23505":409 }[error.code];
        return send(response, status ?? 500, { code: error.code ?? "support_fixture_error", message: error.message });
      }
    }
    if (pathname === "/rest/v1/rpc/resolve_google_review_click" && method === "POST") {
      const { p_token } = await read(request);
      const invite = [...reviewInvites.values()].find(item => item.public_token === p_token && item.status !== "cancelled");
      if (!invite) return send(response, 200, null);
      const profile = businessProfiles.get(invite.organization_id);
      if (!profile?.google_reviews_enabled || !validGoogleReviewUrl(profile.google_review_url) || profile.google_review_url !== invite.destination_url) {
        return send(response, 200, null);
      }
      invite.click_count += 1;
      invite.last_clicked_at = new Date().toISOString();
      invite.updated_at = invite.last_clicked_at;
      return send(response, 200, profile.google_review_url);
    }
    if (pathname === "/rest/v1/rpc/read_google_review_landing" && method === "POST") {
      const { p_token } = await read(request);
      const invite = [...reviewInvites.values()].find(item => item.public_token === p_token && item.status !== "cancelled");
      if (!invite) return send(response, 200, null);
      const profile = businessProfiles.get(invite.organization_id);
      if (!profile?.google_reviews_enabled || !validGoogleReviewUrl(profile.google_review_url) || profile.google_review_url !== invite.destination_url) {
        return send(response, 200, null);
      }
      const feedbackSubmitted = [...reviewFeedbacks.values()].some(item => item.organization_id === invite.organization_id && item.invite_id === invite.id);
      return send(response, 200, { business_name: profile.business_name, destination_url: profile.google_review_url, feedback_submitted: feedbackSubmitted });
    }
    if (pathname === "/rest/v1/rpc/submit_google_review_private_feedback" && method === "POST") {
      const { p_token, p_category, p_message } = await read(request);
      if (!p_token || !p_category || !p_message || p_message.trim().length < 10) return send(response, 400, { code: "22023" });
      const invite = [...reviewInvites.values()].find(item => item.public_token === p_token && item.status !== "cancelled");
      if (!invite) return send(response, 404, { code: "P0002" });
      const profile = businessProfiles.get(invite.organization_id);
      if (!profile?.google_reviews_enabled || !validGoogleReviewUrl(profile.google_review_url)) return send(response, 400, { code: "23514" });
      const already = [...reviewFeedbacks.values()].some(item => item.organization_id === invite.organization_id && item.invite_id === invite.id);
      if (!already) {
        const id = randomUUID();
        reviewFeedbacks.set(id, {
          id, organization_id: invite.organization_id, invite_id: invite.id, contact_id: invite.contact_id,
          category: p_category.trim(), message: p_message.trim(), created_at: new Date().toISOString(),
        });
      }
      return send(response, 200, { saved: true, destination_url: profile.google_review_url });
    }
    if (pathname === "/rest/v1/rpc/read_published_capture_page" && method === "POST") {
      const { requested_slug } = await read(request);
      return send(response, 200, publishedCapture(requested_slug)?.[1].published_snapshot ?? null);
    }
    if (pathname === "/rest/v1/rpc/record_capture_event" && method === "POST") {
      if (request.headers.apikey !== "saints-capture-fixture-only") return send(response, 403, { code: "42501" });
      const { requested_slug, event_kind } = await read(request);
      const published = publishedCapture(requested_slug);
      if (!published) return send(response, 200, false);
      const [org] = published;
      const totals = captureTotals.get(org) ?? { visits: 0, whatsapp_clicks: 0 };
      totals[event_kind === "visit" ? "visits" : "whatsapp_clicks"]++;
      captureTotals.set(org, totals);
      return send(response, 200, true);
    }
    if (["/rest/v1/rpc/read_studio_quote_link","/rest/v1/rpc/decide_studio_quote_link"].includes(pathname) && method==="POST") {
      const {token:secret,decision}=await read(request);
      const link=typeof secret==="string"&&studioQuoteLinks.get(quoteHash(secret));
      const quote=link&&savedDocuments.get(link.id);
      const decide=pathname.endsWith("decide_studio_quote_link");
      if (decide && !["approved","declined"].includes(decision)) return send(response,400,{code:"23514"});
      if (!quote||quote.current_version!==link.version) return send(response,200,decide?{error:"not_found"}:null);
      const status=quoteStatus(quote);
      if (decide) {
        if (status==="expired") return send(response,200,{error:"quote_expired"});
        if (status!=="sent") return send(response,200,{error:"quote_decided"});
        quote.quote_decision=decision;
        quote.quote_decided_at=new Date().toISOString();
        quote.approved_version=decision==="approved"?quote.current_version:null;
        return send(response,200,{
          status:decision,
          ...(decision==="approved"?approvedQuoteReceipt(quote.organization_id,quote.id):{}),
        });
      }
      const {studio,vehicle,lines}=quote.quote_details;
      return send(response,200,{
        studio,vehicle,lines:lines.map(({service:_,...line})=>line),
        status,total_cents:quote.snapshot.amount_cents,expires_on:quote.snapshot.expires_on,
        ...(status==="approved"?approvedQuoteReceipt(quote.organization_id,quote.id):{}),
      });
    }
    if (pathname.startsWith(`/storage/v1/object/sign/${PHOTO_BUCKET}/`) && method === "GET") {
      const storagePath = decodeStoragePath(pathname.slice(`/storage/v1/object/sign/${PHOTO_BUCKET}/`.length));
      const sigToken = searchParams.get("token") ?? "";
      const entry = sigToken ? signedPhotoTokens.get(sigToken) : undefined;
      if (!entry || entry.storagePath !== storagePath || entry.expiresAt <= Date.now()) {
        return send(response, 403, { statusCode: "403", error: "Forbidden", message: "Invalid or expired token" });
      }
      const blob = storagePath ? attendancePhotoBlobs.get(storagePath) : undefined;
      if (!blob) {
        return send(response, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
      }
      response.writeHead(200, {
        "Content-Type": blob.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return response.end(blob.bytes);
    }
    if (!account) return send(response, 401, { code: "session_not_found", msg: "Session not found" });

    const simulatorAudit = simulatorAudits.get(account.user.id);
    if (simulatorAudit && pathname.startsWith("/rest/v1/")) {
      if (!["GET", "HEAD"].includes(method)) simulatorAudit.writes.push(pathname);
      if (method === "GET" && pathname === "/rest/v1/organization_business_profiles") simulatorAudit.profileReads++;
    }

    if (pathname === "/auth/v1/user") {
      if (method === "PUT") account.password = (await read(request)).password;
      return send(response, 200, account.user);
    }
    if (pathname === "/auth/v1/logout" && method === "POST") {
      access.delete(token);
      refresh.delete(identity.refreshToken);
      return send(response, 204);
    }
    if (pathname === "/rest/v1/workspace_feedback" && method === "POST") {
      const feedback = await read(request);
      if (!workspaces.has(account.user.id) || !feedback.message) {
        return send(response, 403, { code: "42501", message: "Feedback requires an existing workspace" });
      }
      return send(response, 201);
    }
    if (pathname === "/rest/v1/organization_members" && method === "GET") {
      const workspace = workspaces.get(account.user.id);
      const filter = searchParams.get("organization_id");
      const requestedPlan=searchParams.get("select")?.includes(",plan)");
      if (requestedPlan&&account.user.email.startsWith("essential-legacy-")) return send(response,400,{code:"42703",message:"column plan does not exist"});
      const plan=account.user.email.startsWith("essential-")?"essential":"pro";
      if (account.user.email==="fundacao@saints.example" && !additionalSpaces.has(account.user.id)) {
        additionalSpaces.set(account.user.id,[{organization_id:randomUUID(),role:"viewer",organizations:{name:"Espaço de consulta",plan:"pro"}}]);
      }
      const memberships = [...(workspace?[{organization_id:workspace.organizationId,role:"owner",organizations:{name:workspace.name,...(requestedPlan?{plan}:{})}}]:[]),...(additionalSpaces.get(account.user.id)??[])];
      return send(response,200,memberships.filter(row=>!filter||filter==="eq."+row.organization_id).map(row=>({
        ...row,
        organizations:{...row.organizations,segment:studios.has(row.organization_id)?"estetica_automotiva":null},
      })));
    }
    if (pathname === "/rest/v1/rpc/is_saints_operator" && method === "POST") {
      return send(response,200,saintsOperators.has(account.user.id));
    }
    if (["/rest/v1/rpc/read_pilot_metrics","/rest/v1/rpc/save_pilot_baseline"].includes(pathname) && method==="POST") {
      if (!saintsOperators.has(account.user.id)) return send(response,403,{code:"42501"});
      const {p_org,p_days,p_routine,p_figures}=await read(request);
      if(pathname.endsWith("save_pilot_baseline")) {
        if(!studios.has(p_org)) return send(response,404,{code:"P0002"});
        pilotBaselines.set(p_org,{routine:p_routine,figures:p_figures});
        return send(response,200,null);
      }
      const now=Date.now();
      const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(now);
      const since=Date.parse(day+"T00:00:00-03:00")-(p_days-1)*86400000;
      const inPeriod=stamp=>Date.parse(stamp)>=since&&Date.parse(stamp)<=now;
      const rows=[...workspaces.values()].filter(space=>studios.has(space.organizationId)&&(!p_org||p_org===space.organizationId)).map(space=>{
        const id=space.organizationId;
        const quotes=[...savedDocuments.values()].filter(row=>row.organization_id===id&&row.quote_asset_id);
        const reservations=[...resourceReservations.values()].filter(row=>row.organization_id===id&&row.kind==="reservation");
        const elapsed=reservations.filter(row=>inPeriod(row.starts_at)&&!["cancelled","rescheduled"].includes(row.status));
        const absences=elapsed.filter(row=>row.status==="no_show").length;
        const decided=quotes.filter(row=>inPeriod(row.quote_decided_at));
        const activity=reservations.filter(row=>inPeriod(row.created_at)&&row.created_by&&!saintsOperators.has(row.created_by));
        return {id,name:space.name,...(pilotBaselines.get(id)??{routine:"",figures:""}),
          sent:quotes.filter(row=>inPeriod(row.quote_sent_at)).length,responded:decided.length,
          decision_minutes:decided.length?Math.round(decided.reduce((total,row)=>total+(Date.parse(row.quote_decided_at)-Date.parse(row.quote_sent_at))/60000,0)*100/decided.length)/100:null,
          reservations:reservations.filter(row=>inPeriod(row.created_at)&&!row.rescheduled_from_id).length,
          elapsed:elapsed.length,absences,absence_rate:elapsed.length?Math.round(absences*10000/elapsed.length)/100:null,
          return_bookings:[...maintenanceReturns.values()].filter(row=>row.organization_id===id&&row.generated_reservation&&inPeriod(row.completed_at)).length,
          active_days:new Set(activity.map(row=>row.created_at.slice(0,10))).size,active_users:new Set(activity.map(row=>row.created_by)).size};
      });
      return send(response,200,rows);
    }
    if (pathname === "/rest/v1/rpc/manage_studio_access" && method === "POST") {
      if (!saintsOperators.has(account.user.id)) return send(response,403,{code:"42501"});
      const {p_org,p_action,p_reason} = await read(request);
      const workspace = [...workspaces.values()].find(item=>item.organizationId===p_org);
      if (!workspace || (p_action==="support" && !studios.has(p_org))) return send(response,404,{code:"P0002"});
      if (p_action==="support" || !studios.has(p_org)) {
        studioAccessEvents.push({organization_id:p_org,actor_id:account.user.id,action:p_action,reason:p_reason});
      }
      studios.add(p_org);
      return send(response,200,{id:p_org,name:workspace.name,segment:"estetica_automotiva"});
    }
    if (pathname === "/rest/v1/rpc/accept_studio_invite" && method === "POST") {
      const {p_token} = await read(request);
      const invitation = studioInvites.get(p_token);
      if (!account.confirmed || invitation?.email!==account.user.email) return send(response,403,{code:"42501"});
      const workspace = [...workspaces.values()].find(item=>item.organizationId===invitation.organization);
      const spaces = additionalSpaces.get(account.user.id)??[];
      if (!spaces.some(item=>item.organization_id===workspace.organizationId)) {
        additionalSpaces.set(account.user.id,[...spaces,{
          organization_id:workspace.organizationId,role:"member",organizations:{name:workspace.name,plan:"pro"},
        }]);
      }
      studioInvites.delete(p_token);
      return send(response,200,workspace.organizationId);
    }
    if (method === "POST" && ["/rest/v1/rpc/read_studio_team","/rest/v1/rpc/invite_studio_member","/rest/v1/rpc/deactivate_studio_member"].includes(pathname)) {
      const {p_org,p_email,p_member} = await read(request);
      if (!studios.has(p_org) || workspaces.get(account.user.id)?.organizationId!==p_org) return send(response,403,{code:"42501"});
      if (pathname.endsWith("invite_studio_member")) {
        const key = randomBytes(32).toString("hex");
        studioInvites.set(key,{id:randomUUID(),organization:p_org,email:p_email,expires_at:new Date(Date.now()+604_800_000).toISOString()});
        return send(response,200,key);
      }
      if (pathname.endsWith("deactivate_studio_member")) {
        const spaces = additionalSpaces.get(p_member)??[];
        const remaining = spaces.filter(item=>item.organization_id!==p_org);
        additionalSpaces.set(p_member,remaining);
        return send(response,200,remaining.length!==spaces.length);
      }
      const members = [{id:account.user.id,email:account.user.email,role:"owner"}];
      for (const entry of accounts.values()) {
        if (additionalSpaces.get(entry.user.id)?.some(item=>item.organization_id===p_org && item.role==="member")) {
          members.push({id:entry.user.id,email:entry.user.email,role:"member"});
        }
      }
      const invitations = [...studioInvites.values()].filter(item=>item.organization===p_org);
      return send(response,200,{members,invitations});
    }
    const commercialOrg = workspaces.get(account.user.id)?.organizationId;
    const scopedOrg=searchParams.get("organization_id")?.slice(3);
    const canRead = org=>org && (org===commercialOrg || additionalSpaces.get(account.user.id)?.some(space=>space.organization_id===org));
    const canWriteStudio = org=>studios.has(org) && (org===commercialOrg || additionalSpaces.get(account.user.id)?.some(space=>space.organization_id===org && space.role==="member"));
    const canReadOrg=canRead(scopedOrg);
    if (pathname==="/rest/v1/studio_quote_listing" && method==="GET") {
      const idFilter=searchParams.get("id");
      const filter=searchParams.get("status")?.slice(3);
      const rows=canReadOrg?[...savedDocuments.values()].filter(quote=>quote.quote_details&&quote.organization_id===scopedOrg&&
        matchesFilter(idFilter,quote.id)&&matchesFilter(searchParams.get("contact_id"),quote.contact_id)&&
        (!filter||quoteStatus(quote)===filter)).sort((a,b)=>b.created_at.localeCompare(a.created_at)):[];
      return sendRows(response,method,searchParams,rows.map(quote=>({...quote,status:quoteStatus(quote),
        client_name:quote.snapshot.client_name,expires_on:quote.snapshot.expires_on,total_cents:quote.snapshot.amount_cents})));
    }
    if (pathname==="/rest/v1/rpc/save_studio_quote" && method==="POST") {
      const {org,document,expected,request:requestId,contact,asset,title,expires_on,lines}=await read(request);
      if (!canWriteStudio(org)) return send(response,403,{code:"42501"});
      const person=studioContacts.get(contact), vehicle=customerAssets.get(asset);
      if (person?.organization_id!==org||vehicle?.organization_id!==org||vehicle.contact_id!==contact) return send(response,404,{code:"P0002"});
      const studio=[...workspaces.values()].find(space=>space.organizationId===org);
      const catalog=organizationCatalogs.organization_service_catalog;
      if (lines.some(line=>!catalog.get(line.service)?.active||catalog.get(line.service).organization_id!==org)) return send(response,404,{code:"P0002"});
      const previous=savedDocuments.get(document);
      if (document&&previous?.organization_id!==org) return send(response,404,{code:"P0002"});
      if (previous&&(previous.quote_sent_at||previous.current_version!==expected)) return send(response,409,{code:"40001"});
      const requestKey=`${org}:${requestId}`;
      if (studioQuoteRequests.has(requestKey)) return send(response,200,studioQuoteRequests.get(requestKey));
      const id=document??randomUUID(), version=(previous?.current_version??0)+1;
      const total=lines.reduce((sum,line)=>sum+line.quantity*line.unit_cents,0);
      const expiration=new Date(Date.parse(expires_on)+86_400_000).toISOString();
      const quote_details={studio:studio.name,vehicle:{brand:vehicle.brand,model:vehicle.model,plate:vehicle.identifier},
        lines:lines.map(line=>({...line,name:catalog.get(line.service).name}))};
      savedDocuments.set(id,{id,organization_id:org,kind:"quote",title,contact_id:contact,created_at:previous?.created_at??new Date().toISOString(),
        current_version:version,version,approved_version:null,quote_asset_id:asset,quote_expires_at:expiration,
        quote_sent_at:null,quote_decided_at:null,quote_details,snapshot:{title,client_name:person.name,amount_cents:total,expires_on}});
      studioQuoteRequests.set(requestKey,id);
      return send(response,200,id);
    }
    if (pathname==="/rest/v1/rpc/issue_studio_quote_link" && method==="POST") {
      const {org,document,expected,require_phone}=await read(request);
      if (!canWriteStudio(org)) return send(response,403,{code:"42501"});
      const quote=savedDocuments.get(document);
      if (quote?.organization_id!==org||!quote.quote_details) return send(response,404,{code:"P0002"});
      if (quote.current_version!==expected||!["draft","sent"].includes(quoteStatus(quote))) return send(response,409,{code:"40001"});
      const phone=studioContacts.get(quote.contact_id)?.phone;
      if(require_phone&&!phone) return send(response,422,{code:"P0422"});
      const secret=randomBytes(32).toString("hex");
      studioQuoteLinks.set(quoteHash(secret),{id:document,version:expected});
      quote.quote_sent_at??=new Date().toISOString();
      return send(response,200,{token:secret,phone});
    }
    if (pathname === "/rest/v1/rpc/read_studio_quote_receipt" && method === "POST") {
      const { p_org, p_document_id } = await read(request);
      if (!canRead(p_org) || !studios.has(p_org)) return send(response, 403, { code: "42501" });
      const quote = typeof p_document_id === "string" ? savedDocuments.get(p_document_id) : null;
      if (!quote || quote.organization_id !== p_org || !quote.quote_asset_id || quoteStatus(quote) !== "approved") {
        return send(response, 200, null);
      }
      return send(response, 200, approvedQuoteReceipt(p_org, quote.id));
    }
    const catalog = organizationCatalogs[pathname.slice("/rest/v1/".length)];
    if (pathname.startsWith("/rest/v1/") && catalog instanceof Map) {
      if (method==="GET") {
        const active = searchParams.get("active")==="eq.true";
        const idFilter = searchParams.get("id");
        const rows = canReadOrg && studios.has(scopedOrg) ? [...catalog.values()].filter(row=>
          row.organization_id===scopedOrg && matchesFilter(idFilter,row.id) && (row.active || (!active && scopedOrg===commercialOrg)),
        ) : [];
        const activeFirst = searchParams.get("order")?.startsWith("active.desc");
        rows.sort((a,b)=>(activeFirst?Number(b.active)-Number(a.active):0)
          || (a.display_order??0)-(b.display_order??0) || a.name.localeCompare(b.name));
        return sendRows(response,method,searchParams,rows);
      }
      const input = await read(request);
      const org = input.organization_id??scopedOrg;
      if (!studios.has(org) || org!==commercialOrg) return send(response,403,{code:"42501"});
      const id = method==="POST"?randomUUID():searchParams.get("id")?.slice(3);
      const previous = catalog.get(id);
      if (method==="PATCH" && (previous?.organization_id!==org || searchParams.get("revision")!==`eq.${previous.revision}`)) {
        return send(response,200,[]);
      }
      if (input.name && [...catalog.values()].some(row=>
        row.id!==id && row.organization_id===org && row.name.toLowerCase()===input.name.toLowerCase())) {
        return send(response,409,{code:"23505"});
      }
      const isServiceCatalog = pathname === "/rest/v1/organization_service_catalog";
      if (isServiceCatalog) {
        const validIntCents = value => Number.isInteger(value) && value >= 0 && value <= 999999999;
        if ((method === "POST" || Object.hasOwn(input, "base_price_cents")) && !validIntCents(input.base_price_cents)) {
          return send(response, 400, { code: "23514" });
        }
        for (const field of ["price_hatch_cents", "price_sedan_cents", "price_suv_cents", "price_picape_cents"]) {
          if (Object.hasOwn(input, field) && input[field] !== null && !validIntCents(input[field])) {
            return send(response, 400, { code: "23514" });
          }
        }
        if (Object.hasOwn(input, "is_package") && typeof input.is_package !== "boolean") {
          return send(response, 400, { code: "23514" });
        }
        if (Object.hasOwn(input, "package_items") && (typeof input.package_items !== "string" || input.package_items.length > 400)) {
          return send(response, 400, { code: "23514" });
        }
      }
      const serviceDefaults = isServiceCatalog ? {
        is_package: false,
        package_items: "",
        price_hatch_cents: null,
        price_sedan_cents: null,
        price_suv_cents: null,
        price_picape_cents: null,
      } : {};
      catalog.set(id,{active:true,revision:1,...serviceDefaults,...previous,...input,id});
      return method==="POST"?send(response,201,{id}):send(response,200,[{id}]);
    }
    if (pathname==="/rest/v1/rpc/create_commercial_contact" && method==="POST") {
      const {org,person_name,address,telephone,as_customer} = await read(request);
      if (!(org===commercialOrg || canWriteStudio(org))) return send(response,403,{code:"42501"});
      const id = randomUUID();
      studioContacts.set(id,{id,organization_id:org,name:person_name,email:address,phone:telephone,
        customer_at:as_customer?new Date().toISOString():null,archived_at:null,notes:"",company_id:null,favorite:false});
      return send(response,200,id);
    }
    if (pathname==="/rest/v1/commercial_contacts" && method==="GET" && (studios.has(scopedOrg) || [...studioContacts.values()].some(contact=>contact.organization_id===scopedOrg))) {
      const idFilter = searchParams.get("id");
      const activeOnly = searchParams.get("archived_at")==="is.null";
      const rows = canReadOrg ? [...studioContacts.values()].filter(contact=>
        contact.organization_id===scopedOrg && matchesFilter(idFilter,contact.id) && (!activeOnly || !contact.archived_at),
      ).sort((a,b)=>a.name.localeCompare(b.name)) : [];
      return sendRows(response,method,searchParams,rows);
    }
    if (pathname==="/rest/v1/rpc/search_vehicle_contacts" && method==="POST") {
      const {org,term,include_archived,only_favorites,only_customers,company,page_offset,row_limit} = await read(request);
      const plate = term.toUpperCase().replace(/[\s-]/g,"");
      const digits = phone=>phone.replace(/[^0-9]/g,"").replace(/^55(?=\d{10,11}$)/,"");
      const matches = contact => contact.name.toLowerCase().includes(term.toLowerCase())
        || (/^[+0-9().\s-]+$/.test(term) && Boolean(digits(term)) && digits(contact.phone)===digits(term))
        || [...customerAssets.values()].some(asset=>asset.organization_id===org && asset.contact_id===contact.id && asset.identifier===plate);
      const rows = canRead(org) && studios.has(org) ? [...studioContacts.values()].filter(contact=>
        contact.organization_id===org && Boolean(contact.archived_at)===include_archived &&
        (!only_favorites || contact.favorite) && (!only_customers || contact.customer_at) &&
        (!company || contact.company_id===company) && matches(contact)) : [];
      return send(response,200,rows.slice(page_offset,page_offset+row_limit));
    }
    if (pathname==="/rest/v1/customer_assets" && method==="GET") {
      const contactFilter = searchParams.get("contact_id");
      const idFilter = searchParams.get("id");
      const rows = canReadOrg ? [...customerAssets.values()].filter(asset=>
        asset.organization_id===scopedOrg && matchesFilter(contactFilter,asset.contact_id) && matchesFilter(idFilter,asset.id),
      ).sort((left,right)=>left.identifier.localeCompare(right.identifier)) : [];
      return sendRows(response,method,searchParams,rows);
    }
    if (pathname==="/rest/v1/organization_resource_reservations" && method==="GET") {
      const idFilter = searchParams.get("id");
      const resourceFilter = searchParams.get("resource_id");
      const quoteDocumentIdFilter = searchParams.get("quote_document_id");
      const kindFilter = searchParams.get("kind");
      const statusFilter = searchParams.get("status");
      const startsLt = searchParams.get("starts_at")?.startsWith("lt.") ? Date.parse(searchParams.get("starts_at").slice(3)) : null;
      const endsGt = searchParams.get("ends_at")?.startsWith("gt.") ? Date.parse(searchParams.get("ends_at").slice(3)) : null;
      const rows = canReadOrg && studios.has(scopedOrg)
        ? [...resourceReservations.values()]
            .filter(item =>
              item.organization_id === scopedOrg &&
              matchesFilter(idFilter, item.id) &&
              matchesFilter(resourceFilter, item.resource_id) &&
              matchesFilter(quoteDocumentIdFilter, item.quote_document_id) &&
              matchesFilter(kindFilter, item.kind) &&
              matchesFilter(statusFilter, item.status) &&
              (startsLt === null || Date.parse(item.starts_at) < startsLt) &&
              (endsGt === null || Date.parse(item.ends_at) > endsGt),
            )
            .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id))
        : [];
      return sendRows(response, method, searchParams, rows);
    }
    if (pathname==="/rest/v1/organization_resource_reservation_events" && method==="GET") {
      const resFilter = searchParams.get("reservation_id");
      const rows = canReadOrg && studios.has(scopedOrg)
        ? [...resourceReservationEvents.values()]
            .filter(item => item.organization_id === scopedOrg && matchesFilter(resFilter, item.reservation_id))
            .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        : [];
      return sendRows(response, method, searchParams, rows);
    }
    if (pathname==="/rest/v1/organization_service_attendances" && method==="GET") {
      const idFilter = searchParams.get("id");
      const resFilter = searchParams.get("reservation_id");
      const stageFilter = searchParams.get("stage");
      const rows = canReadOrg && studios.has(scopedOrg)
        ? [...serviceAttendances.values()]
            .filter(item =>
              item.organization_id === scopedOrg &&
              matchesFilter(idFilter, item.id) &&
              matchesFilter(resFilter, item.reservation_id) &&
              matchesFilter(stageFilter, item.stage),
            )
            .sort((a, b) => a.arrived_at.localeCompare(b.arrived_at) || a.id.localeCompare(b.id))
        : [];
      return sendRows(response, method, searchParams, rows);
    }
    if (pathname==="/rest/v1/organization_maintenance_returns" && method==="GET") {
      const idFilter = searchParams.get("id");
      const attFilter = searchParams.get("attendance_id");
      const statusFilter = searchParams.get("status");
      const rows = canReadOrg && studios.has(scopedOrg)
        ? [...maintenanceReturns.values()]
            .filter(item =>
              item.organization_id === scopedOrg &&
              matchesFilter(idFilter, item.id) &&
              matchesFilter(attFilter, item.attendance_id) &&
              matchesFilter(statusFilter, item.status),
            )
            .sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id.localeCompare(b.id))
        : [];
      return sendRows(response, method, searchParams, rows);
    }
    if (pathname==="/rest/v1/rpc/start_service_attendance" && method==="POST") {
      const { org, reservation } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      if (!reservation) return send(response, 400, { code: "23514" });
      const res = resourceReservations.get(reservation);
      if (!res || res.organization_id !== org) return send(response, 404, { code: "P0002" });
      const existing = [...serviceAttendances.values()].find(
        item => item.organization_id === org && item.reservation_id === reservation,
      );
      if (existing) return send(response, 200, existing.id);
      if (res.kind !== "reservation") return send(response, 400, { code: "23514" });
      if (res.status !== "confirmed") return send(response, 409, { code: "P0409" });
      const service = organizationCatalogs.organization_service_catalog.get(res.service_id);
      if (!service || service.organization_id !== org) return send(response, 404, { code: "P0002" });
      const id = randomUUID();
      const stamp = new Date().toISOString();
      serviceAttendances.set(id, {
        id,
        organization_id: org,
        reservation_id: res.id,
        resource_id: res.resource_id,
        contact_id: res.contact_id,
        asset_id: res.asset_id,
        service_id: res.service_id,
        service_name: service.name,
        service_description: res.service_description,
        stage: "arrived",
        arrived_at: stamp,
        started_at: null,
        ready_at: null,
        delivered_at: null,
        next_maintenance_on: null,
        skip_maintenance_reason: "",
        pre_existing_damage_notes: "",
        promo_consent: false,
        promo_consent_at: null,
        revision: 1,
        created_by: account.user.id,
        created_at: stamp,
        updated_at: stamp,
      });
      return send(response, 200, id);
    }
    if (pathname==="/rest/v1/organization_service_attendance_photos" && method==="GET") {
      const idFilter = searchParams.get("id");
      const attFilter = searchParams.get("attendance_id");
      const phaseFilter = searchParams.get("phase");
      const rows = canReadOrg && studios.has(scopedOrg)
        ? [...serviceAttendancePhotos.values()]
            .filter(item =>
              item.organization_id === scopedOrg &&
              matchesFilter(idFilter, item.id) &&
              matchesFilter(attFilter, item.attendance_id) &&
              matchesFilter(phaseFilter, item.phase),
            )
            .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        : [];
      return sendRows(response, method, searchParams, rows);
    }
    if (pathname==="/rest/v1/rpc/update_attendance_checklist" && method==="POST") {
      const { org, attendance, expected_revision, damage_notes = null, consent = null } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      const hasNotes = damage_notes !== null && damage_notes !== undefined;
      const hasConsent = consent !== null && consent !== undefined;
      if (!attendance || !Number.isInteger(expected_revision) || expected_revision < 1 || (!hasNotes && !hasConsent)) {
        return send(response, 400, { code: "23514" });
      }
      const current = serviceAttendances.get(attendance);
      if (!current || current.organization_id !== org) return send(response, 404, { code: "P0002" });
      if (current.revision !== expected_revision) return send(response, 409, { code: "40001" });
      const nextNotes = hasNotes ? String(damage_notes).trim() : current.pre_existing_damage_notes;
      if (nextNotes.length > 1200) return send(response, 400, { code: "23514" });
      const stamp = new Date().toISOString();
      const nextConsent = hasConsent ? Boolean(consent) : current.promo_consent;
      const nextConsentAt = !hasConsent
        ? current.promo_consent_at
        : nextConsent
          ? (current.promo_consent_at ?? stamp)
          : null;
      const nextRevision = current.revision + 1;
      serviceAttendances.set(current.id, {
        ...current,
        pre_existing_damage_notes: nextNotes,
        promo_consent: nextConsent,
        promo_consent_at: nextConsentAt,
        revision: nextRevision,
        updated_at: stamp,
      });
      return send(response, 200, {
        id: current.id,
        revision: nextRevision,
        pre_existing_damage_notes: nextNotes,
        promo_consent: nextConsent,
        promo_consent_at: nextConsentAt,
      });
    }
    if (pathname==="/rest/v1/rpc/add_service_attendance_photo" && method==="POST") {
      const { org, attendance, phase, storage_path, file_name, mime_type, size_bytes } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      const cleanName = String(file_name ?? "").trim();
      if (
        !attendance ||
        !["entrada", "entrega"].includes(phase) ||
        !ALLOWED_PHOTO_MIMES.has(mime_type) ||
        !Number.isInteger(size_bytes) ||
        size_bytes < 1 ||
        size_bytes > 5_242_880 ||
        !cleanName ||
        cleanName.length > 180 ||
        !String(storage_path ?? "").startsWith(`${org}/${attendance}/${phase}/`) ||
        !PHOTO_PATH_PATTERN.test(String(storage_path ?? ""))
      ) {
        return send(response, 400, { code: "23514" });
      }
      const current = serviceAttendances.get(attendance);
      if (!current || current.organization_id !== org) return send(response, 404, { code: "P0002" });
      const count = [...serviceAttendancePhotos.values()].filter(
        item => item.organization_id === org && item.attendance_id === attendance && item.phase === phase,
      ).length;
      if (count >= 6) return send(response, 422, { code: "P0422" });
      const id = randomUUID();
      const stamp = new Date().toISOString();
      serviceAttendancePhotos.set(id, {
        id,
        organization_id: org,
        attendance_id: attendance,
        phase,
        storage_path,
        file_name: cleanName,
        mime_type,
        size_bytes,
        created_by: account.user.id,
        created_at: stamp,
      });
      return send(response, 200, id);
    }
    if (pathname==="/rest/v1/rpc/delete_service_attendance_photo" && method==="POST") {
      const { org, attendance, photo_id } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      if (!attendance || !photo_id) return send(response, 400, { code: "23514" });
      const current = serviceAttendances.get(attendance);
      if (!current || current.organization_id !== org) return send(response, 404, { code: "P0002" });
      const photo = serviceAttendancePhotos.get(photo_id);
      if (!photo || photo.organization_id !== org || photo.attendance_id !== attendance) {
        return send(response, 404, { code: "P0002" });
      }
      serviceAttendancePhotos.delete(photo_id);
      return send(response, 200, photo.storage_path);
    }
    if (pathname.startsWith(`/storage/v1/object/${PHOTO_BUCKET}/`) && (method==="POST" || method==="PUT")) {
      const storagePath = decodeStoragePath(pathname.slice(`/storage/v1/object/${PHOTO_BUCKET}/`.length));
      if (!storagePath || !PHOTO_PATH_PATTERN.test(storagePath)) {
        return send(response, 400, { statusCode: "400", error: "InvalidKey", message: "Invalid storage path" });
      }
      const org = storagePath.split("/")[0];
      if (!canWriteStudio(org)) {
        return send(response, 403, { statusCode: "403", error: "Unauthorized", message: "Forbidden" });
      }
      const upsert = request.headers["x-upsert"] === "true";
      if (method === "POST" && !upsert && attendancePhotoBlobs.has(storagePath)) {
        return send(response, 409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
      }
      const bytes = await readBinary(request);
      const mimeType = String(request.headers["content-type"] ?? "").split(";")[0].trim() || "application/octet-stream";
      if (!ALLOWED_PHOTO_MIMES.has(mimeType)) {
        return send(response, 415, { statusCode: "415", error: "InvalidMimeType", message: "Unsupported MIME type" });
      }
      if (bytes.byteLength < 1 || bytes.byteLength > 5_242_880) {
        return send(response, 413, { statusCode: "413", error: "EntityTooLarge", message: "File exceeds limit" });
      }
      attendancePhotoBlobs.set(storagePath, { bytes, mimeType });
      return send(response, 200, { Id: randomUUID(), Key: `${PHOTO_BUCKET}/${storagePath}` });
    }
    if (pathname===`/storage/v1/object/${PHOTO_BUCKET}` && method==="DELETE") {
      const { prefixes } = await read(request);
      const list = Array.isArray(prefixes) ? prefixes : [];
      const deleted = [];
      for (const entry of list) {
        const target = typeof entry === "string" ? entry : typeof entry?.path === "string" ? entry.path : null;
        if (!target) continue;
        const org = target.split("/")[0];
        if (!canWriteStudio(org)) {
          return send(response, 403, { statusCode: "403", error: "Unauthorized", message: "Forbidden" });
        }
        if (attendancePhotoBlobs.delete(target)) deleted.push({ name: target });
      }
      return send(response, 200, deleted);
    }
    if (pathname.startsWith(`/storage/v1/object/${PHOTO_BUCKET}/`) && method==="DELETE") {
      const storagePath = decodeStoragePath(pathname.slice(`/storage/v1/object/${PHOTO_BUCKET}/`.length));
      if (!storagePath) return send(response, 400, { statusCode: "400", error: "InvalidKey", message: "Invalid storage path" });
      const org = storagePath.split("/")[0];
      if (!canWriteStudio(org)) {
        return send(response, 403, { statusCode: "403", error: "Unauthorized", message: "Forbidden" });
      }
      attendancePhotoBlobs.delete(storagePath);
      return send(response, 200, { message: "Successfully deleted" });
    }
    if (pathname===`/storage/v1/object/sign/${PHOTO_BUCKET}` && method==="POST") {
      const { expiresIn = 300, paths = [] } = await read(request);
      const results = (Array.isArray(paths) ? paths : []).map(rawPath => {
        const storagePath = typeof rawPath === "string" ? rawPath : "";
        const org = storagePath.split("/")[0];
        if (!storagePath || !canRead(org) || !studios.has(org) || !attendancePhotoBlobs.has(storagePath)) {
          return { error: "Object not found", path: storagePath, signedURL: null };
        }
        const { signedURL } = issueSignedPhotoToken(storagePath, expiresIn);
        return { error: null, path: storagePath, signedURL };
      });
      return send(response, 200, results);
    }
    if (pathname.startsWith(`/storage/v1/object/sign/${PHOTO_BUCKET}/`) && method==="POST") {
      const storagePath = decodeStoragePath(pathname.slice(`/storage/v1/object/sign/${PHOTO_BUCKET}/`.length));
      const org = storagePath?.split("/")[0];
      if (!storagePath || !canRead(org) || !studios.has(org) || !attendancePhotoBlobs.has(storagePath)) {
        return send(response, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
      }
      const { expiresIn = 300 } = await read(request);
      const { signedURL } = issueSignedPhotoToken(storagePath, expiresIn);
      return send(response, 200, { signedURL });
    }
    if (pathname==="/rest/v1/rpc/advance_service_attendance" && method==="POST") {
      const {
        org,
        attendance,
        expected_revision,
        next_stage,
        next_maintenance_on = null,
        skip_reason = null,
      } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      if (!attendance || !expected_revision || expected_revision < 1 || !["in_progress", "ready", "delivered"].includes(next_stage)) {
        return send(response, 400, { code: "23514" });
      }
      const skipTrimmed = (skip_reason ?? "").trim();
      if (skipTrimmed.length > 400) return send(response, 400, { code: "23514" });
      const current = serviceAttendances.get(attendance);
      if (!current || current.organization_id !== org) return send(response, 404, { code: "P0002" });
      if (current.revision !== expected_revision) return send(response, 409, { code: "40001" });
      const validNext =
        (current.stage === "arrived" && next_stage === "in_progress") ||
        (current.stage === "in_progress" && next_stage === "ready") ||
        (current.stage === "ready" && next_stage === "delivered");
      if (!validNext) return send(response, 409, { code: "P0409" });

      const stamp = new Date().toISOString();
      const nextRevision = current.revision + 1;
      let maintenanceReturnId = null;

      if (next_stage === "in_progress") {
        serviceAttendances.set(current.id, {
          ...current, stage: "in_progress", started_at: stamp, revision: nextRevision, updated_at: stamp,
        });
      } else if (next_stage === "ready") {
        serviceAttendances.set(current.id, {
          ...current, stage: "ready", ready_at: stamp, revision: nextRevision, updated_at: stamp,
        });
      } else {
        const nextMaint = next_maintenance_on || null;
        if (!nextMaint && !skipTrimmed) {
          return send(response, 422, { code: "P0422" });
        }
        const finalSkip = nextMaint ? "" : skipTrimmed;
        serviceAttendances.set(current.id, {
          ...current,
          stage: "delivered",
          delivered_at: stamp,
          next_maintenance_on: nextMaint,
          skip_maintenance_reason: finalSkip,
          revision: nextRevision,
          updated_at: stamp,
        });
        const res = resourceReservations.get(current.reservation_id);
        if (res && res.organization_id === org && res.status !== "completed") {
          const prevStatus = res.status;
          resourceReservations.set(res.id, {
            ...res, status: "completed", revision: res.revision + 1, updated_at: stamp,
          });
          const eventId = randomUUID();
          resourceReservationEvents.set(eventId, {
            id: eventId, organization_id: org, reservation_id: res.id, action: "completed",
            actor_id: account.user.id, previous_status: prevStatus, next_status: "completed",
            previous_resource_id: null, next_resource_id: null,
            previous_starts_at: null, previous_ends_at: null, next_starts_at: null, next_ends_at: null,
            note: "Entrega registrada na operação do dia.", created_at: stamp,
          });
        }
        const asset = customerAssets.get(current.asset_id);
        if (asset && asset.organization_id === org && asset.contact_id === current.contact_id) {
          customerAssets.set(asset.id, {
            ...asset,
            last_service_name: current.service_name,
            last_service_at: stamp,
            next_maintenance_on: nextMaint,
          });
        }
        if (nextMaint) {
          maintenanceReturnId = randomUUID();
          maintenanceReturns.set(maintenanceReturnId, {
            id: maintenanceReturnId,
            organization_id: org,
            attendance_id: current.id,
            contact_id: current.contact_id,
            asset_id: current.asset_id,
            service_id: current.service_id,
            service_name: current.service_name,
            due_on: nextMaint,
            status: "pending",
            contacted_at: null,
            completed_at: null,
            generated_reservation: false,
            generated_reservation_id: null,
            notes: "",
            revision: 1,
            created_at: stamp,
            updated_at: stamp,
          });
        }
      }

      return send(response, 200, {
        id: current.id,
        stage: next_stage,
        revision: nextRevision,
        maintenance_return_id: maintenanceReturnId,
      });
    }
    if (pathname==="/rest/v1/rpc/update_maintenance_return" && method==="POST") {
      const {
        org,
        return_id,
        expected_revision,
        action,
        generated_reservation = false,
        generated_reservation_id = null,
        notes = null,
      } = await read(request);
      if (!canWriteStudio(org)) return send(response, 403, { code: "42501" });
      if (!return_id || !expected_revision || expected_revision < 1 || !["mark_contacted", "complete"].includes(action)) {
        return send(response, 400, { code: "23514" });
      }
      const current = maintenanceReturns.get(return_id);
      if (!current || current.organization_id !== org) return send(response, 404, { code: "P0002" });
      if (current.revision !== expected_revision) return send(response, 409, { code: "40001" });
      if (current.status === "completed") return send(response, 409, { code: "P0409" });

      const nextNotes = notes === null ? current.notes : String(notes).trim();
      if (nextNotes.length > 800) return send(response, 400, { code: "23514" });
      const stamp = new Date().toISOString();
      const nextRevision = current.revision + 1;

      if (action === "mark_contacted") {
        maintenanceReturns.set(current.id, {
          ...current,
          status: "contacted",
          contacted_at: current.contacted_at ?? stamp,
          notes: nextNotes,
          revision: nextRevision,
          updated_at: stamp,
        });
        return send(response, 200, {
          id: current.id,
          status: "contacted",
          revision: nextRevision,
          generated_reservation: false,
        });
      }

      const genRes = Boolean(generated_reservation);
      const genResId = generated_reservation_id || null;
      if (genResId) {
        if (!genRes) return send(response, 400, { code: "23514" });
        const targetRes = resourceReservations.get(genResId);
        if (!targetRes || targetRes.organization_id !== org || targetRes.kind !== "reservation") {
          return send(response, 404, { code: "P0002" });
        }
      }

      maintenanceReturns.set(current.id, {
        ...current,
        status: "completed",
        contacted_at: current.contacted_at ?? stamp,
        completed_at: stamp,
        generated_reservation: genRes,
        generated_reservation_id: genResId,
        notes: nextNotes,
        revision: nextRevision,
        updated_at: stamp,
      });
      return send(response, 200, {
        id: current.id,
        status: "completed",
        revision: nextRevision,
        generated_reservation: genRes,
      });
    }
    if (pathname==="/rest/v1/rpc/create_resource_reservation" && method==="POST") {
      const {
        p_org, p_resource_id, p_kind, p_starts_at, p_ends_at,
        p_contact_id, p_asset_id, p_service_id, p_quote_document_id,
        p_service_description = "", p_operational_notes = "", p_block_reason = "",
        p_initial_status = "pending_confirmation",
      } = await read(request);
      if (!canWriteStudio(p_org)) return send(response, 403, { code: "42501" });
      if (!p_resource_id || !p_starts_at || !p_ends_at || Date.parse(p_ends_at) <= Date.parse(p_starts_at)) {
        return send(response, 400, { code: "23514" });
      }
      const box = organizationCatalogs.organization_schedulable_resources.get(p_resource_id);
      if (!box || box.organization_id !== p_org || !box.active) return send(response, 404, { code: "P0002" });
      const desc = (p_service_description ?? "").trim();
      const notes = (p_operational_notes ?? "").trim();
      const reason = (p_block_reason ?? "").trim();
      let status;
      if (p_kind === "block") {
        if (p_contact_id || p_asset_id || p_service_id || p_quote_document_id || !reason || reason.length > 400 || notes.length > 1200) {
          return send(response, 400, { code: "23514" });
        }
        status = "blocked";
      } else if (p_kind === "reservation") {
        if (!p_contact_id || !p_asset_id || !p_service_id || !desc || desc.length > 1200 || notes.length > 1200 || !["pending_confirmation", "confirmed"].includes(p_initial_status)) {
          return send(response, 400, { code: "23514" });
        }
        const contact = studioContacts.get(p_contact_id);
        const asset = customerAssets.get(p_asset_id);
        const service = organizationCatalogs.organization_service_catalog.get(p_service_id);
        if (!contact || contact.organization_id !== p_org || contact.archived_at) return send(response, 404, { code: "P0002" });
        if (!asset || asset.organization_id !== p_org || asset.contact_id !== p_contact_id) return send(response, 404, { code: "P0002" });
        if (!service || service.organization_id !== p_org || !service.active) return send(response, 404, { code: "P0002" });
        if (p_quote_document_id) {
          const quote = savedDocuments.get(p_quote_document_id);
          if (!quote || quote.organization_id !== p_org || !quote.quote_details) return send(response, 404, { code: "P0002" });
          if (quote.quote_decision !== "approved") return send(response, 422, { code: "P0422" });
          if (quote.contact_id !== p_contact_id || quote.quote_asset_id !== p_asset_id) return send(response, 400, { code: "23514" });
        }
        status = p_initial_status;
      } else {
        return send(response, 400, { code: "23514" });
      }
      if (hasSlotOverlap(p_org, p_resource_id, p_starts_at, p_ends_at)) {
        return send(response, 409, { code: "23P01", message: "exclusion_violation" });
      }
      const id = randomUUID();
      const stamp = new Date().toISOString();
      resourceReservations.set(id, {
        id, organization_id: p_org, resource_id: p_resource_id, kind: p_kind, status,
        starts_at: new Date(Date.parse(p_starts_at)).toISOString(),
        ends_at: new Date(Date.parse(p_ends_at)).toISOString(),
        contact_id: p_kind === "block" ? null : p_contact_id,
        asset_id: p_kind === "block" ? null : p_asset_id,
        service_id: p_kind === "block" ? null : p_service_id,
        quote_document_id: p_kind === "block" ? null : (p_quote_document_id ?? null),
        service_description: p_kind === "block" ? "" : desc,
        operational_notes: notes,
        block_reason: p_kind === "block" ? reason : "",
        rescheduled_from_id: null,
        revision: 1,
        created_by: account.user.id,
        created_at: stamp,
        updated_at: stamp,
      });
      const eventId = randomUUID();
      resourceReservationEvents.set(eventId, {
        id: eventId, organization_id: p_org, reservation_id: id, action: "created", actor_id: account.user.id,
        previous_status: null, next_status: status, previous_resource_id: null, next_resource_id: p_resource_id,
        previous_starts_at: null, previous_ends_at: null,
        next_starts_at: new Date(Date.parse(p_starts_at)).toISOString(),
        next_ends_at: new Date(Date.parse(p_ends_at)).toISOString(),
        note: p_kind === "block" ? reason : "", created_at: stamp,
      });
      return send(response, 200, id);
    }
    if (pathname==="/rest/v1/rpc/transition_resource_reservation" && method==="POST") {
      const {
        p_org, p_reservation_id, p_action, p_expected_revision,
        p_resource_id = null, p_starts_at = null, p_ends_at = null,
        p_service_description = null, p_operational_notes = null, p_block_reason = null, p_note = "",
      } = await read(request);
      if (!canWriteStudio(p_org)) return send(response, 403, { code: "42501" });
      const current = resourceReservations.get(p_reservation_id);
      if (!current || current.organization_id !== p_org) return send(response, 404, { code: "P0002" });
      if (current.revision !== p_expected_revision || !activeSlotStatuses.has(current.status)) {
        return send(response, 409, { code: "40001" });
      }
      const note = (p_note ?? "").trim();
      const stamp = new Date().toISOString();
      if (p_action === "reschedule") {
        if (!p_starts_at || !p_ends_at || Date.parse(p_ends_at) <= Date.parse(p_starts_at)) {
          return send(response, 400, { code: "23514" });
        }
        const targetResource = p_resource_id ?? current.resource_id;
        const box = organizationCatalogs.organization_schedulable_resources.get(targetResource);
        if (!box || box.organization_id !== p_org || !box.active) return send(response, 404, { code: "P0002" });
        if (hasSlotOverlap(p_org, targetResource, p_starts_at, p_ends_at, current.id)) {
          return send(response, 409, { code: "23P01", message: "exclusion_violation" });
        }
        const prevStatus = current.status;
        const nextStartsIso = new Date(Date.parse(p_starts_at)).toISOString();
        const nextEndsIso = new Date(Date.parse(p_ends_at)).toISOString();
        resourceReservations.set(current.id, { ...current, status: "rescheduled", revision: current.revision + 1, updated_at: stamp });
        const oldEventId = randomUUID();
        resourceReservationEvents.set(oldEventId, {
          id: oldEventId, organization_id: p_org, reservation_id: current.id, action: "rescheduled", actor_id: account.user.id,
          previous_status: prevStatus, next_status: "rescheduled",
          previous_resource_id: current.resource_id, next_resource_id: targetResource,
          previous_starts_at: current.starts_at, previous_ends_at: current.ends_at,
          next_starts_at: nextStartsIso, next_ends_at: nextEndsIso, note, created_at: stamp,
        });
        const newId = randomUUID();
        const nextStatus = current.kind === "block" ? "blocked" : "pending_confirmation";
        resourceReservations.set(newId, {
          ...current, id: newId, resource_id: targetResource, status: nextStatus,
          starts_at: nextStartsIso, ends_at: nextEndsIso, rescheduled_from_id: current.id,
          revision: 1, created_by: account.user.id, created_at: stamp, updated_at: stamp,
        });
        const newEventId = randomUUID();
        resourceReservationEvents.set(newEventId, {
          id: newEventId, organization_id: p_org, reservation_id: newId, action: "created", actor_id: account.user.id,
          previous_status: null, next_status: nextStatus,
          previous_resource_id: current.resource_id, next_resource_id: targetResource,
          previous_starts_at: current.starts_at, previous_ends_at: current.ends_at,
          next_starts_at: nextStartsIso, next_ends_at: nextEndsIso, note, created_at: stamp,
        });
        return send(response, 200, { id: newId, previous_id: current.id, status: nextStatus, revision: 1 });
      }
      if (p_action === "update_details") {
        const nextDesc = current.kind === "block" ? "" : (p_service_description === null ? current.service_description : p_service_description.trim());
        const nextNotes = p_operational_notes === null ? current.operational_notes : p_operational_notes.trim();
        const nextReason = current.kind === "block" ? (p_block_reason === null ? current.block_reason : p_block_reason.trim()) : "";
        if ((current.kind === "block" && !nextReason) || (current.kind === "reservation" && !nextDesc)) {
          return send(response, 400, { code: "23514" });
        }
        const nextRevision = current.revision + 1;
        resourceReservations.set(current.id, {
          ...current, service_description: nextDesc, operational_notes: nextNotes, block_reason: nextReason,
          revision: nextRevision, updated_at: stamp,
        });
        const eventId = randomUUID();
        resourceReservationEvents.set(eventId, {
          id: eventId, organization_id: p_org, reservation_id: current.id, action: "details_updated", actor_id: account.user.id,
          previous_status: current.status, next_status: current.status,
          previous_resource_id: null, next_resource_id: null,
          previous_starts_at: null, previous_ends_at: null, next_starts_at: null, next_ends_at: null,
          note, created_at: stamp,
        });
        return send(response, 200, { id: current.id, status: current.status, revision: nextRevision });
      }
      const transitions = {
        confirm: current.kind === "reservation" && current.status === "pending_confirmation" ? ["confirmed", "confirmed"] : null,
        no_show: current.kind === "reservation" ? ["no_show", "no_show"] : null,
        complete: current.kind === "reservation" ? ["completed", "completed"] : null,
        cancel: ["cancelled", "cancelled"],
      };
      const mapped = transitions[p_action];
      if (!mapped) return send(response, 409, { code: "40001" });
      const [nextStatus, eventAction] = mapped;
      const nextRevision = current.revision + 1;
      resourceReservations.set(current.id, { ...current, status: nextStatus, revision: nextRevision, updated_at: stamp });
      const eventId = randomUUID();
      resourceReservationEvents.set(eventId, {
        id: eventId, organization_id: p_org, reservation_id: current.id, action: eventAction, actor_id: account.user.id,
        previous_status: current.status, next_status: nextStatus,
        previous_resource_id: null, next_resource_id: null,
        previous_starts_at: null, previous_ends_at: null, next_starts_at: null, next_ends_at: null,
        note, created_at: stamp,
      });
      return send(response, 200, { id: current.id, status: nextStatus, revision: nextRevision });
    }
    if (pathname==="/rest/v1/customer_assets" && method==="POST") {
      const asset = await read(request);
      const contact = studioContacts.get(asset.contact_id);
      if (!canWriteStudio(asset.organization_id) || contact?.organization_id!==asset.organization_id) {
        return send(response,403,{code:"42501"});
      }
      if ([...customerAssets.values()].some(row=>row.organization_id===asset.organization_id && row.identifier===asset.identifier)) {
        return send(response,409,{code:"23505"});
      }
      const id = randomUUID();
      customerAssets.set(id, {
        last_service_name: null, last_service_at: null, next_maintenance_on: null,
        ...asset, id,
      });
      return send(response,201,searchParams.get("select")==="id"?{id}:undefined);
    }
    if (pathname === "/rest/v1/rpc/record_ai_simulator_use" && method === "POST") {
      const { p_organization_id: organizationId } = await read(request);
      if (organizationId !== commercialOrg) return send(response, 403, { code: "42501", message: "Forbidden" });
      if (businessProfiles.has(organizationId)) simulatedOrganizations.add(organizationId);
      return send(response, 200, null);
    }
    if (pathname === "/rest/v1/connection_channel_states" && method === "GET") {
      const organizationId = searchParams.get("organization_id")?.slice(3);
      if (organizationId !== commercialOrg && !additionalSpaces.get(account.user.id)?.some(space => space.organization_id === organizationId)) {
        return send(response, 200, []);
      }
      const row = connectionStates.get(organizationId);
      if (row?.status === "unavailable") return send(response, 503, { code: "57014", message: "Test provider timeout" });
      if (row?.status === "missing") return send(response, 404, { code: "PGRST205", message: "Missing test relation" });
      return send(response, 200, row ? [row] : []);
    }
    if (pathname === "/rest/v1/capture_pages" && method === "GET") {
      const page = searchParams.get("organization_id") === "eq." + commercialOrg ? capturePages.get(commercialOrg) : null;
      return send(response, 200, page ? [page] : []);
    }
    if (pathname === "/rest/v1/rpc/read_capture_totals" && method === "POST") {
      const { requested_org } = await read(request);
      const totals = requested_org === commercialOrg ? captureTotals.get(commercialOrg) : null;
      return send(response, 200, totals ?? { visits: 0, whatsapp_clicks: 0 });
    }
    if (pathname === "/rest/v1/commercial_prospect_previews" && method === "GET") {
      if (searchParams.get("organization_id") !== "eq." + commercialOrg) return send(response, 200, []);
      const seeded = captureProspects.get(commercialOrg);
      return seeded ? send(response, 200, seeded) : send(response, 404, { code: "PGRST205" });
    }
    if (pathname === "/rest/v1/rpc/change_capture_page" && method === "POST") {
      const { requested_org, operation, expected_page, expected_profile, candidate_slug } = await read(request);
      if (requested_org !== commercialOrg) return send(response, 403, { code: "42501" });
      const profile = businessProfiles.get(commercialOrg);
      const page = capturePages.get(commercialOrg) ?? { slug: null, status: "draft", revision: 0, approved_revision: null };
      if (page.revision !== expected_page || (operation !== "withdraw" && profile?.capture_revision !== expected_profile)) {
        return send(response, 409, { code: "40001" });
      }
      if (operation === "approve") {
        page.approved_revision = profile.capture_revision;
        page.approved_snapshot = Object.fromEntries(captureFields.map(key => [key, profile[key]]));
        if (page.status === "draft") page.status = "approved";
      } else if (operation === "publish") {
        if (page.approved_revision !== expected_profile || !page.approved_snapshot.whatsapp_number) {
          return send(response, 400, { code: "22023" });
        }
        page.slug ??= candidate_slug;
        page.status = "published";
        page.published_revision = page.approved_revision;
        page.published_snapshot = page.approved_snapshot;
        page.published_at = new Date().toISOString();
      } else if (operation === "withdraw") {
        page.status = "withdrawn";
        page.published_snapshot = null;
      }
      page.revision++;
      capturePages.set(commercialOrg, page);
      return send(response, 200, page);
    }
    const actorRoleInOrg = org => {
      if (!org) return null;
      if (org === commercialOrg) return "owner";
      return additionalSpaces.get(account.user.id)?.find(space => space.organization_id === org)?.role ?? null;
    };
    if (pathname === "/rest/v1/organization_ai_tool_audits") {
      if (method === "DELETE") return send(response, 403, { code: "42501" });
      if (method === "GET" || method === "HEAD") {
        const idFilter = searchParams.get("id");
        const statusFilter = searchParams.get("status");
        const rows = canReadOrg
          ? [...aiToolAudits.values()]
              .filter(
                row =>
                  row.organization_id === scopedOrg &&
                  matchesFilter(idFilter, row.id) &&
                  matchesFilter(statusFilter, row.status),
              )
              .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
          : [];
        if (request.headers.accept?.includes("application/vnd.pgrst.object+json")) {
          return sendPostgrest(request, response, 200, rows);
        }
        return sendRows(response, method, searchParams, rows);
      }
      if (method === "POST") {
        const input = await read(request);
        const org = input.organization_id;
        const role = actorRoleInOrg(org);
        if (!role || input.actor_id !== account.user.id || input.actor_role !== role) {
          return send(response, 403, { code: "42501" });
        }
        const readOrHelp = input.action_kind === "read" || input.action_kind === "help";
        if (!readOrHelp && !["owner", "admin", "member"].includes(role)) {
          return send(response, 403, { code: "42501" });
        }
        if (input.owner_only && role !== "owner") {
          return send(response, 403, { code: "42501" });
        }
        const row = {
          id: randomUUID(),
          organization_id: org,
          actor_id: input.actor_id,
          actor_role: input.actor_role,
          action_kind: input.action_kind,
          tool_name: input.tool_name,
          status: input.status,
          summary: input.summary ?? "",
          payload: input.payload ?? {},
          before_snapshot: input.before_snapshot ?? null,
          after_snapshot: input.after_snapshot ?? null,
          result_summary: input.result_summary ?? null,
          owner_only: Boolean(input.owner_only),
          confirmed_by: null,
          expires_at: input.expires_at ?? null,
          decided_at: null,
          created_at: new Date().toISOString(),
        };
        aiToolAudits.set(row.id, row);
        return sendPostgrest(request, response, 201, [row]);
      }
      if (method === "PATCH") {
        const changes = await read(request);
        const idFilter = searchParams.get("id")?.slice(3);
        const statusFilter = searchParams.get("status")?.slice(3);
        const role = actorRoleInOrg(scopedOrg);
        if (!role || !["owner", "admin", "member"].includes(role)) {
          return send(response, 403, { code: "42501" });
        }
        const target = aiToolAudits.get(idFilter);
        if (
          !target ||
          target.organization_id !== scopedOrg ||
          target.status !== "pending_confirmation" ||
          (statusFilter && target.status !== statusFilter) ||
          (target.owner_only && role !== "owner")
        ) {
          return sendPostgrest(request, response, 200, []);
        }
        const updated = {
          ...target,
          ...(changes.status !== undefined ? { status: changes.status } : {}),
          ...(changes.result_summary !== undefined ? { result_summary: changes.result_summary } : {}),
          ...(changes.confirmed_by !== undefined ? { confirmed_by: changes.confirmed_by } : {}),
          ...(changes.decided_at !== undefined ? { decided_at: changes.decided_at } : {}),
        };
        aiToolAudits.set(target.id, updated);
        return sendPostgrest(request, response, 200, [updated]);
      }
    }
    if (pathname === "/rest/v1/organization_ai_media_assets") {
      if (method === "DELETE") return send(response, 403, { code: "42501" });
      if (method === "GET" || method === "HEAD") {
        const idFilter = searchParams.get("id");
        const savedFilter = searchParams.get("saved_to_library");
        const createdGte = searchParams.get("created_at")?.startsWith("gte.") ? Date.parse(searchParams.get("created_at").slice(4)) : null;
        const rows = canReadOrg
          ? [...aiMediaAssets.values()]
              .filter(
                row =>
                  row.organization_id === scopedOrg &&
                  matchesFilter(idFilter, row.id) &&
                  (savedFilter !== "eq.true" || row.saved_to_library === true) &&
                  (createdGte === null || Date.parse(row.created_at) >= createdGte),
              )
              .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
          : [];
        if (request.headers.accept?.includes("application/vnd.pgrst.object+json")) {
          return sendPostgrest(request, response, 200, rows);
        }
        return sendRows(response, method, searchParams, rows);
      }
      if (method === "POST") {
        const input = await read(request);
        const org = input.organization_id;
        const role = actorRoleInOrg(org);
        if (!role || !["owner", "admin", "member"].includes(role) || input.actor_id !== account.user.id) {
          return send(response, 403, { code: "42501" });
        }
        const row = {
          id: randomUUID(),
          organization_id: org,
          actor_id: input.actor_id,
          kind: input.kind,
          prompt: input.prompt,
          title: input.title ?? "",
          aspect_ratio: input.aspect_ratio ?? "1:1",
          provider_mode: input.provider_mode,
          provider_label: input.provider_label ?? "",
          mime_type: input.mime_type,
          data_uri: input.data_uri,
          poster_uri: input.poster_uri ?? null,
          notice: input.notice ?? "",
          saved_to_library: Boolean(input.saved_to_library),
          created_at: new Date().toISOString(),
        };
        aiMediaAssets.set(row.id, row);
        return sendPostgrest(request, response, 201, [row]);
      }
      if (method === "PATCH") {
        const changes = await read(request);
        const idFilter = searchParams.get("id")?.slice(3);
        const role = actorRoleInOrg(scopedOrg);
        if (!role || !["owner", "admin", "member"].includes(role)) {
          return send(response, 403, { code: "42501" });
        }
        const target = aiMediaAssets.get(idFilter);
        if (!target || target.organization_id !== scopedOrg) {
          return sendPostgrest(request, response, 200, []);
        }
        const updated = {
          ...target,
          ...(changes.saved_to_library !== undefined ? { saved_to_library: Boolean(changes.saved_to_library) } : {}),
          ...(changes.title !== undefined ? { title: changes.title } : {}),
        };
        aiMediaAssets.set(target.id, updated);
        return sendPostgrest(request, response, 200, [updated]);
      }
    }
    if (pathname === "/rest/v1/organization_business_profiles") {
      const input=method==="GET"?{}:await read(request);
      const org=input.organization_id??searchParams.get("organization_id")?.slice(3);
      if (method==="GET" ? !canRead(org) : org!==commercialOrg) return send(response,403,{code:"42501",message:"Forbidden"});
      const existing=businessProfiles.get(org);
      const columns=searchParams.get("select");
      const project=row=>columns&&columns!=="*" ? Object.fromEntries(columns.split(",").map(key=>[key,row[key]])) : row;
      if (method==="GET") return send(response,200,existing?[project(existing)]:[]);
      if (method==="PATCH"&&!existing) return send(response,200,[]);
      if (method==="POST"&&existing) return send(response,409,{code:"23505"});
      const row={
        pix_key:"",location:"",scheduling:"",whatsapp_number:"",whatsapp_message:"",
        google_review_url:"",google_reviews_enabled:false,google_reviews_min_interval_days:30,google_reviews_auto_on_won:false,
        ...existing,...input,organization_id:org,
      };
      row.capture_revision = existing ? existing.capture_revision + Number(captureFields.some(field => row[field] !== existing[field])) : 1;
      if (row.google_review_url && !validGoogleReviewUrl(row.google_review_url)) {
        return send(response,400,{code:"23514",message:"Invalid Google review URL"});
      }
      if (row.google_reviews_enabled && !row.google_review_url) {
        return send(response,400,{code:"23514",message:"Google review URL required"});
      }
      businessProfiles.set(org,row);
      return send(response,method==="POST"?201:200,[project(row)]);
    }
    if (pathname === "/rest/v1/google_review_invites" && method === "GET") {
      if (!canReadOrg) return send(response, 200, []);
      const opp = searchParams.get("opportunity_id")?.slice(3);
      const rows = [...reviewInvites.values()]
        .filter(item => item.organization_id === scopedOrg && (!opp || item.opportunity_id === opp))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return send(response, 200, rows);
    }
    if (pathname === "/rest/v1/google_review_private_feedback" && method === "GET") {
      if (!canReadOrg) return send(response, 200, []);
      const rows = [...reviewFeedbacks.values()]
        .filter(item => item.organization_id === scopedOrg)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return send(response, 200, rows);
    }
    if (pathname === "/rest/v1/google_review_snapshots" && method === "GET") {
      if (!canReadOrg) return send(response, 200, []);
      const rows = [...reviewSnapshots.values()]
        .filter(item => item.organization_id === scopedOrg)
        .sort((a, b) => b.recorded_on.localeCompare(a.recorded_on));
      return send(response, 200, rows);
    }
    if (pathname === "/rest/v1/google_review_opt_outs" && method === "GET") {
      if (!canReadOrg) return send(response, 200, []);
      const rows = [...reviewOptOuts.values()].filter(item => item.organization_id === scopedOrg);
      return send(response, 200, rows);
    }
    if (pathname === "/rest/v1/rpc/create_google_review_invite" && method === "POST") {
      const input = await read(request);
      const { p_org, p_crm_id, p_opportunity_id, p_idempotency_key, p_channel, p_status, p_invite_text, p_failure_reason, p_public_token } = input;
      if (p_org !== commercialOrg) return send(response, 403, { code: "42501" });
      const deal = opportunities.get(p_opportunity_id);
      if (!deal || deal.organization_id !== p_org || deal.crm_id !== p_crm_id) return send(response, 404, { code: "P0002" });
      if (deal.outcome !== "won") return send(response, 400, { code: "23514" });
      const byIdem = [...reviewInvites.values()].find(item => item.organization_id === p_org && item.idempotency_key === p_idempotency_key);
      if (byIdem) return byIdem.opportunity_id === p_opportunity_id ? send(response, 200, byIdem) : send(response, 409, { code: "23505" });
      const active = [...reviewInvites.values()].find(item => item.organization_id === p_org && item.opportunity_id === p_opportunity_id && item.status !== "cancelled");
      if (active) return send(response, 200, active);
      const profile = businessProfiles.get(p_org);
      if (!profile?.google_reviews_enabled || !validGoogleReviewUrl(profile.google_review_url)) return send(response, 400, { code: "23514" });
      if (deal.contact_id) {
        if (reviewOptOuts.has(`${p_org}:${deal.contact_id}`)) return send(response, 400, { code: "23514" });
        const cutoff = Date.now() - (profile.google_reviews_min_interval_days ?? 30) * 86_400_000;
        const recent = [...reviewInvites.values()].find(item =>
          item.organization_id === p_org && item.contact_id === deal.contact_id && item.status !== "cancelled" && Date.parse(item.created_at) > cutoff,
        );
        if (recent) return send(response, 400, { code: "23514" });
      }
      const owner = workspaces.get(account.user.id);
      const nowIso = new Date().toISOString();
      const row = {
        id: randomUUID(), organization_id: p_org, crm_id: p_crm_id, opportunity_id: p_opportunity_id,
        contact_id: deal.contact_id ?? null, contact_label: (deal.contact ?? "").slice(0, 90), opportunity_title: deal.title.slice(0, 120),
        idempotency_key: p_idempotency_key, public_token: p_public_token || randomBytes(24).toString("hex"),
        channel: p_channel, status: p_status, invite_text: p_invite_text.trim(), destination_url: profile.google_review_url,
        confirmed_by: account.user.id, confirmed_by_label: owner?.display_name ?? "Equipe", confirmed_at: nowIso,
        sent_at: p_status === "sent" ? nowIso : null,
        failure_reason: p_status === "failed" ? (p_failure_reason || "Falha simulada no envio.") : "",
        click_count: 0, last_clicked_at: null, created_at: nowIso, updated_at: nowIso,
      };
      reviewInvites.set(row.id, row);
      return send(response, 200, row);
    }
    if (pathname === "/rest/v1/rpc/update_google_review_invite_status" && method === "POST") {
      const { p_org, p_invite_id, p_next_status, p_channel, p_failure_reason } = await read(request);
      if (p_org !== commercialOrg) return send(response, 403, { code: "42501" });
      const invite = reviewInvites.get(p_invite_id);
      if (!invite || invite.organization_id !== p_org) return send(response, 404, { code: "P0002" });
      if (!["pending", "failed"].includes(invite.status)) return send(response, 400, { code: "23514" });
      const nowIso = new Date().toISOString();
      const updated = {
        ...invite, status: p_next_status, channel: p_channel ?? invite.channel,
        confirmed_at: nowIso, sent_at: p_next_status === "sent" ? nowIso : invite.sent_at,
        failure_reason: p_next_status === "failed" ? (p_failure_reason || "Falha simulada no envio.") : "",
        updated_at: nowIso,
      };
      reviewInvites.set(invite.id, updated);
      return send(response, 200, updated);
    }
    if (pathname === "/rest/v1/rpc/set_google_review_opt_out" && method === "POST") {
      const { p_org, p_contact_id, p_enabled, p_reason } = await read(request);
      if (p_org !== commercialOrg) return send(response, 403, { code: "42501" });
      const contact = reviewContacts.get(p_contact_id);
      if (!contact || contact.organization_id !== p_org) return send(response, 404, { code: "P0002" });
      const keyId = `${p_org}:${p_contact_id}`;
      if (p_enabled) reviewOptOuts.set(keyId, { organization_id: p_org, contact_id: p_contact_id, reason: p_reason ?? "", opted_out_at: new Date().toISOString() });
      else reviewOptOuts.delete(keyId);
      return send(response, 200, Boolean(p_enabled));
    }
    if (pathname === "/rest/v1/rpc/delete_contact_review_history" && method === "POST") {
      const { p_org, p_contact_id } = await read(request);
      if (p_org !== commercialOrg) return send(response, 403, { code: "42501" });
      for (const [id, fb] of reviewFeedbacks) if (fb.organization_id === p_org && fb.contact_id === p_contact_id) reviewFeedbacks.delete(id);
      let removed = 0;
      for (const [id, inv] of reviewInvites) if (inv.organization_id === p_org && inv.contact_id === p_contact_id) { reviewInvites.delete(id); removed++; }
      reviewOptOuts.delete(`${p_org}:${p_contact_id}`);
      return send(response, 200, removed);
    }
    if (pathname === "/rest/v1/rpc/record_google_review_snapshot" && method === "POST") {
      const { p_org, p_recorded_on, p_public_review_count, p_source_note } = await read(request);
      if (p_org !== commercialOrg) return send(response, 403, { code: "42501" });
      const keyId = `${p_org}:${p_recorded_on}`;
      const existing = reviewSnapshots.get(keyId);
      const row = {
        id: existing?.id ?? randomUUID(), organization_id: p_org, recorded_on: p_recorded_on,
        public_review_count: p_public_review_count, source_note: p_source_note || "Perfil da Empresa no Google",
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      reviewSnapshots.set(keyId, row);
      return send(response, 200, row);
    }
    const commercialContext = commercialContexts.get(commercialOrg);
    const kanbanFixture=kanbanOrganizations.has(commercialOrg);
    if (pathname==="/rest/v1/commercial_leads" && searchParams.has("converted") && method==="GET") {
      if (canReadOrg&&dashboardFailures.has(scopedOrg)) return send(response,503,{code:"57014"});
      const date=searchParams.get("next_contact")?.slice(4);
      const rows=canReadOrg?(dashboardLeads.get(scopedOrg)??[]).filter(lead=>lead.next_contact<=date &&
        ![...opportunities.values()].some(item=>item.organization_id===scopedOrg&&item.lead_id===lead.id)):[];
      return sendRows(response,method,searchParams,rows);
    }
    if (pathname==="/rest/v1/rpc/save_commercial_document" && method==="POST") {
      const {org,deal,document_kind,content}=await read(request);
      if (org!==commercialOrg || (deal && opportunities.get(deal)?.organization_id!==org)) return send(response,403,{code:"42501"});
      if (["proposal","quote"].includes(document_kind) && !["scope","items","terms","expires_on"].every(key=>content?.[key]?.trim())) {
        return send(response,400,{code:"23514"});
      }
      const id=randomUUID();
      savedDocuments.set(id,{id,title:content.title,kind:document_kind,organization_id:org,opportunity_id:deal,
        contact_id:null,current_version:1,approved_version:null,version:1,snapshot:content,created_at:new Date().toISOString()});
      return send(response,200,id);
    }
    if (!commercialContext && method==="GET" && /\/rest\/v1\/commercial_document(s|_versions)$/u.test(pathname)) {
      const docId=(searchParams.get("document_id")??searchParams.get("id"))?.slice(3);
      let docs=canReadOrg?[...savedDocuments.values()].filter(doc=>doc.organization_id===scopedOrg&&(!docId||doc.id===docId)):[];
      if (searchParams.has("commercial_documents.kind")) {
        docs=docs.filter(doc=>["proposal","quote"].includes(doc.kind)&&["scope","items","terms","expires_on"].every(key=>doc.snapshot[key]?.trim()));
      }
      const rows=pathname.endsWith("_versions") ? docs.map(doc=>({...doc,document_id:doc.id})) : docs;
      return sendRows(response,method,searchParams,rows);
    }
    if (kanbanFixture && pathname==="/rest/v1/rpc/commercial_deal_totals" && method==="POST") {
      const {org,funnel,selected_stage,status,owner,tag,favorites,archived,search_term}=await read(request);
      const groups=new Map();
      for (const item of opportunities.values()) {
        if (org!==commercialOrg || item.organization_id!==org || (item.archived_at!==null)!==archived
          || (funnel && item.crm_id!==funnel) || (selected_stage && item.stage!==selected_stage) || (status && item.outcome!==status)
          || (owner && item.owner_id!==owner) || (tag&&!item.tags.includes(tag)) || (favorites&&!item.favorite)
          || (search_term&&!item.title.toLowerCase().includes(search_term.toLowerCase()))) continue;
        const key=item.stage+":"+item.outcome;
        const group=groups.get(key)??{stage:item.stage,outcome:item.outcome,deals:0,amount_cents:0,confirmed_deals:0,confirmed_cents:0};
        group.deals++;
        group.amount_cents+=item.amount_cents??0;
        if (item.amount_confirmed_cents!==null) {
          group.confirmed_deals++;
          group.confirmed_cents+=item.amount_confirmed_cents;
        }
        groups.set(key,group);
      }
      return send(response,200,[...groups.values()]);
    }
    if ((account.user.email.startsWith("essential-") || kanbanFixture || account.user.email.includes("-day1-")) && !commercialContext) {
      if (pathname==="/rest/v1/rpc/commercial_members" && method==="POST") return send(response,200,[]);
      if (pathname === "/rest/v1/commercial_contacts" && ["GET", "HEAD"].includes(method)) {
        const isOwn = searchParams.get("organization_id") === "eq." + commercialOrg;
        const contactIdFilter = searchParams.get("id")?.slice(3);
        const rows = isOwn ? [...reviewContacts.values()].filter(item => item.organization_id === commercialOrg && (!contactIdFilter || item.id === contactIdFilter)) : [];
        return sendRows(response, method, searchParams, rows);
      }
      const emptyCommercial=/^\/rest\/v1\/commercial_(leads|documents|contacts|companies|activities|views|document_templates|score_settings)$/u.test(pathname);
      if (emptyCommercial && ["GET","HEAD"].includes(method)) {
        const isOwn=searchParams.get("organization_id")==="eq."+commercialOrg;
        if (!isOwn) return send(response,200,[]);
        response.writeHead(200,{"Content-Type":"application/json","Content-Range":"*/0"});
        return response.end(method==="HEAD"?undefined:"[]");
      }
    }
    if (commercialContext && pathname === "/rest/v1/rpc/commercial_members" && method === "POST") return send(response,200,[]);
    if (commercialContext && method === "GET" && pathname.startsWith("/rest/v1/")) {
      const table = pathname.slice("/rest/v1/".length);
      if (Object.hasOwn(commercialContext,table)) {
        if (searchParams.get("organization_id") !== `eq.${commercialOrg}`) return send(response,200,[]);
        const filtered = commercialContext[table].filter(row=>[...searchParams].every(([field,condition])=>{
          if (field==="organization_id"||!Object.hasOwn(row,field)) return true;
          if (condition==="is.null") return row[field]===null;
          if (condition.startsWith("eq.")) return row[field]===condition.slice(3);
          if (condition.startsWith("in.(")) return condition.slice(4,-1).split(",").includes(row[field]);
          return true;
        }));
        const offset = Number(searchParams.get("offset")??0);
        const limit = Number(searchParams.get("limit")??filtered.length);
        return send(response,200,filtered.slice(offset,offset+limit));
      }
    }
    if (pathname === "/rest/v1/workspace_preferences") {
      const user=account.user.id;
      const input=method==="GET"?{}:await read(request);
      const org=input.organization_id??searchParams.get("organization_id")?.slice(3);
      const key=`${user}:${org}`;
      const current=workspacePreferences.get(key);
      if(method==="GET")return send(response,200,current?[current]:[]);
      if(method==="POST"&&current)return send(response,409,{code:"23505"});
      if(method==="PATCH"&&searchParams.get("revision")!==`eq.${current?.revision}`)return send(response,200,[]);
      const updated={preferences:input.preferences,revision:input.revision??1};
      workspacePreferences.set(key,updated);
      return send(response,method==="POST"?201:200,[updated]);
    }
    if(pathname==="/rest/v1/rpc/workspace_search"&&method==="POST"){
      const {org,term,search_kind,page_offset}=await read(request);
      const owner=workspaces.get(account.user.id)?.organizationId;
      const normalize=value=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
      const records=org===owner?[...opportunities.values()].filter(item=>item.organization_id===org).flatMap(item=>[
        {kind:"budget",title:item.title,resource_id:item.id,model_id:item.crm_id},
        {kind:"contact",title:item.contact,resource_id:item.id,model_id:item.crm_id},
      ]):[];
      return send(response,200,records.filter(row=>(search_kind==="all"||row.kind===search_kind)&&normalize(row.title).includes(normalize(term))).slice(page_offset,page_offset+13));
    }
    if(pathname==="/rest/v1/workspace_notifications"){
      const user=account.user.id;
      const org=searchParams.get("organization_id")?.slice(3);
      const filter=searchParams.get("event_id")?.slice(3);
      const rows=[...followUps.values()].filter(event=>event.actor_id===user&&event.organization_id===org&&(!filter||event.id===filter));
      if(method==="PATCH"){
        const {read_at}=await read(request);
        for(const event of rows)notificationReads.set(event.id,notificationReads.get(event.id)??read_at);
        return send(response,204);
      }
      return send(response,200,rows.filter(event=>searchParams.get("read_at")!=="is.null"||!notificationReads.has(event.id)).map(event=>({event_id:event.id,created_at:event.occurred_at,read_at:notificationReads.get(event.id)??null,crm_follow_up_events:{crm_id:event.crm_id,opportunity_id:event.opportunity_id,kind:event.kind}})));
    }
    if(pathname==="/rest/v1/rpc/record_crm_follow_up"&&method==="POST"){
      const input=await read(request);
      const owner=workspaces.get(account.user.id);
      const item=opportunities.get(input.opportunity);
      if(!owner||item?.organization_id!==owner.organizationId||input.org!==owner.organizationId||input.model!==item.crm_id)return send(response,403,{code:"42501"});
      if(followUps.has(input.request_id))return send(response,204);
      if(item.revision!==input.expected_revision)return send(response,409,{code:"40001"});
      const kind=input.event_kind;
      const outcome=["won","lost"].includes(kind)?kind:"open";
      opportunities.set(item.id,{...item,outcome,next_contact:input.next_date,revision:item.revision+1});
      followUps.set(input.request_id,{id:input.request_id,organization_id:input.org,crm_id:item.crm_id,opportunity_id:item.id,
        actor_id:account.user.id,actor_name:owner.display_name,kind,note:input.event_note,next_contact:input.next_date,occurred_at:new Date().toISOString()});
      return send(response,204);
    }
    if(pathname==="/rest/v1/crm_offers"||pathname==="/rest/v1/crm_follow_up_events"){
      const org=workspaces.get(account.user.id)?.organizationId;
      const key=searchParams.get("opportunity_id")?.slice(3);
      if(method==="POST"&&pathname.endsWith("/crm_offers")){
        const item=await read(request);
        if(!org||item.organization_id!==org||opportunities.get(item.opportunity_id)?.organization_id!==org)return send(response,403,{code:"42501"});
        if(offers.has(item.opportunity_id))return send(response,409,{code:"23505"});
        offers.set(item.opportunity_id,{...item,id:randomUUID()});
        return send(response,201);
      }
      if(!org||searchParams.get("organization_id")!=="eq."+org)return send(response,200,[]);
      const model=searchParams.get("crm_id");
      const store=pathname.endsWith("/crm_offers")?offers:followUps;
      const items=[...store.values()].filter(item=>item.organization_id===org&&(!model||model==="eq."+item.crm_id)&&(!key||item.opportunity_id===key));
      if(method==="PATCH"&&items[0]){
        offers.set(key,{...items[0],...await read(request)});
      }
      return send(response,200,items);
    }
    if (pathname === "/rest/v1/crm_opportunities") {
      const organization=workspaces.get(account.user.id)?.organizationId;
      if(method==="POST"){
        const values=await read(request);
        const model=configurations.get(values.crm_id);
        if(!organization || values.organization_id!==organization || model?.organization_id!==organization) return send(response,403,{code:"42501"});
        if(!model.configuration.stages.includes(values.stage))return send(response,400,{code:"23514"});
        if(values.creation_request&&[...opportunities.values()].some(item=>item.organization_id===organization&&item.crm_id===values.crm_id&&item.creation_request===values.creation_request))return send(response,409,{code:"23505"});
        const item={contact_id:null,amount_cents:null,owner_id:null,expected_close:null,next_action:"",loss_reason:"",
          notes:"",tags:[],custom_fields:{},favorite:false,archived_at:null,lead_id:null,updated_at:new Date().toISOString(),
          ...values,id:randomUUID(),revision:1,outcome:"open"};
        opportunities.set(item.id,item);
        return send(response,201,item);
      }
      if (!canReadOrg) return sendRows(response,method,searchParams,[]);
      const crm=searchParams.get("crm_id");
      const id=searchParams.get("id");
      const creation=searchParams.get("creation_request");
      const dates=searchParams.getAll("next_contact");
      const outcome=searchParams.get("outcome");
      const archive=searchParams.get("archived_at");
      const items=[...opportunities.values()].filter(item=>item.organization_id===scopedOrg&&
        (!outcome||outcome==="eq."+item.outcome)&&
        (archive!=="is.null"||!item.archived_at)&&(archive!=="not.is.null"||Boolean(item.archived_at))&&
        (!crm||crm==="eq."+item.crm_id)&&(!id||id==="eq."+item.id)&&(!creation||creation==="eq."+item.creation_request)&&
        dates.every(date=>{
          if(date==="is.null")return item.next_contact===null;
          if(date==="not.is.null")return item.next_contact!=null;
          if(!item.next_contact)return false;
          const [operator,...value]=date.split(".");
          const target=value.join(".");
          if(operator==="lt")return item.next_contact<target;
          if(operator==="lte")return item.next_contact<=target;
          if(operator==="gt")return item.next_contact>target;
          return operator==="eq"&&item.next_contact===target;
        }));
      if(method==="GET") {
        if (!kanbanFixture) return sendRows(response,method,searchParams,items);
        const stage=searchParams.get("stage")?.slice(3);
        const term=searchParams.get("title")?.slice(7,-1).toLowerCase();
        const offset=Number(searchParams.get("offset")??0);
        const limit=Number(searchParams.get("limit")??items.length);
        return send(response,200,items.filter(item=>(!stage||item.stage===stage)
          && (!term||item.title.toLowerCase().includes(term))).slice(offset,offset+limit));
      }
      if (method==="HEAD") return sendRows(response,method,searchParams,items);
      if(method==="PATCH"){
        if (organization!==scopedOrg) return send(response,403,{code:"42501"});
        const item=items.find(value=>searchParams.get("revision")==="eq."+value.revision);
        if(!item)return send(response,200,[]);
        const values=await read(request);
        const updated={...item,...values,revision:item.revision+1};
        opportunities.set(item.id,updated);
        return send(response,200,[updated]);
      }
    }
    if (pathname === "/rest/v1/crm_configurations") {
      const organization = workspaces.get(account.user.id)?.organizationId;
      const filter = searchParams.get("organization_id");
      const id = searchParams.get("id")?.replace(/^eq\./,"");
      const records = [...configurations.values()].filter(item=>item.organization_id===organization);
      if (method === "POST") {
        const body = await read(request);
        if (!organization || body.organization_id!==organization) return send(response,403,{code:"42501"});
        if (records.some(item=>item.name.toLowerCase()===body.name.toLowerCase())) return send(response,409,{code:"23505"});
        const record = { ...body,id:randomUUID(),revision:1,updated_at:new Date().toISOString() };
        configurations.set(record.id,record);
        return send(response,201,record);
      }
      if (!organization || filter!=="eq."+organization) return send(response,200,[]);
      if (method==="GET") {
        const offset=Number(searchParams.get("offset")??0);
        const limit=Number(searchParams.get("limit")??20);
        return send(response,200,id?records.filter(item=>item.id===id):records.slice(offset,offset+limit));
      }
      const record=records.find(item=>item.id===id&&searchParams.get("revision")==="eq."+item.revision);
      if(!record) return send(response,200,[]);
      if(method==="DELETE"){
        configurations.delete(record.id);
        for(const collection of [opportunities,offers,followUps])
          for(const [id,item] of collection)if(item.crm_id===record.id)collection.delete(id);
        return send(response,200,[{id:record.id}]);
      }
      if(method==="PATCH"){
        const changes=await read(request);
        const updated={...record,...changes,revision:record.revision+1,updated_at:new Date().toISOString()};
        configurations.set(record.id,updated);
        return send(response,200,[updated]);
      }
    }
    if (pathname === "/rest/v1/personal_workspaces") {
      const id = account.user.id;
      const workspace = workspaces.get(id);
      if (method !== "POST" && searchParams.get("owner_id") !== "eq." + id) return send(response, 200, []);
      if (method === "GET") return send(response, 200, workspace ? [workspace] : []);
      if (method === "PATCH") {
        const changes = await read(request);
        if (!workspace) return send(response, 200, []);
        workspaces.set(id, { ...workspace, ...changes, owner_id: id });
        return send(response, 200, [{ owner_id: id }]);
      }
      if (method === "POST") {
        if (workspace) return send(response, 409, { code: "23505" });
        const record = await read(request);
        const organizationId = supportFixture ? await supportFixture.createWorkspace(id, record) : randomUUID();
        workspaces.set(id, { ...record, owner_id: id, organizationId });
        if (automotiveDefault) studios.add(organizationId);
        return send(response, 201);
      }
    }
    return send(response, 404, { code: "unexpected_test_request", msg: method + " " + pathname });
  } catch {
    return send(response, 500, { code: "test_fixture_error", msg: "Invalid test request" });
  }
});
server.listen(fixturePort, "127.0.0.1");
