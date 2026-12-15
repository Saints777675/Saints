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
const commercialContexts = new Map();
const savedDocuments = new Map();
const dashboardLeads = new Map();
const dashboardFailures = new Set();
const kanbanOrganizations = new Set();
const businessProfiles = new Map();
const connectionStates = new Map();
const simulatorAudits = new Map();
const simulatedOrganizations = new Set();
let signupAutoConfirm = false;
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
    const { email,secondFunnel } = await read(request);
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
    if (secondFunnel) {
      const other=randomUUID();
      const custom={...configuration,name:"Vistorias",stages:["Vistoria técnica","Proposta, revisão"]};
      configurations.set(other,{id:other,organization_id:org,configuration:custom,revision:1,name:custom.name});
      const id=randomUUID();
      opportunities.set(id,{...item,id,crm_id:other,title:"Vistoria em andamento",stage:"Proposta, revisão"});
    }
    kanbanOrganizations.add(org);
    return send(response,200,{org,deal:deal.id});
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
      return send(response,200,memberships.filter(row=>!filter||filter==="eq."+row.organization_id));
    }
    const commercialOrg = workspaces.get(account.user.id)?.organizationId;
    const scopedOrg=searchParams.get("organization_id")?.slice(3);
    const canReadOrg=scopedOrg && (scopedOrg===commercialOrg || additionalSpaces.get(account.user.id)?.some(space=>space.organization_id===scopedOrg));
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
    if (pathname === "/rest/v1/organization_business_profiles") {
      const input=method==="GET"?{}:await read(request);
      const org=input.organization_id??searchParams.get("organization_id")?.slice(3);
      if (org!==commercialOrg) return send(response,403,{code:"42501",message:"Forbidden"});
      const existing=businessProfiles.get(org);
      const columns=searchParams.get("select");
      const project=row=>columns&&columns!=="*" ? Object.fromEntries(columns.split(",").map(key=>[key,row[key]])) : row;
      if (method==="GET") return send(response,200,existing?[project(existing)]:[]);
      if (method==="PATCH"&&!existing) return send(response,200,[]);
      if (method==="POST"&&existing) return send(response,409,{code:"23505"});
      const row={pix_key:"",location:"",scheduling:"",...existing,...input,organization_id:org};
      businessProfiles.set(org,row);
      return send(response,method==="POST"?201:200,[project(row)]);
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
      const opportunity=searchParams.get("opportunity_id")?.slice(3);
      const kinds=searchParams.get("kind")?.slice(4,-1).split(",");
      let docs=canReadOrg?[...savedDocuments.values()].filter(doc=>doc.organization_id===scopedOrg&&(!docId||doc.id===docId)
        &&(!opportunity||doc.opportunity_id===opportunity)&&(!kinds||kinds.includes(doc.kind))):[];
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
      const emptyCommercial=/^\/rest\/v1\/commercial_(leads|documents|contacts|views|document_templates|score_settings|activities)$/u.test(pathname);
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
      const stage=searchParams.get("stage");
      const stages=stage?.startsWith("in.(")?JSON.parse("["+stage.slice(4,-1)+"]"):null;
      const grouped=searchParams.get("or")?.match(/^\(and\(outcome\.eq\.open,stage\.in\.\((.+)\)\),outcome\.eq\.(won|lost)\)$/u);
      const groupedStages=grouped?JSON.parse("["+grouped[1]+"]"):null;
      const term=searchParams.get("title")?.slice(7,-1).toLowerCase();
      const archive=searchParams.get("archived_at");
      const items=[...opportunities.values()].filter(item=>item.organization_id===scopedOrg&&
        (!outcome||outcome==="eq."+item.outcome)&&(!stage|| (stages?stages.includes(item.stage):stage==="eq."+item.stage))&&
        (!grouped||item.outcome===grouped[2]||(item.outcome==="open"&&groupedStages.includes(item.stage)))&&
        (!term||item.title.toLowerCase().includes(term))&&id!=="is.null"&&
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
      if(method==="GET") return sendRows(response,method,searchParams,items);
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
        return send(response, 201);
      }
    }
    return send(response, 404, { code: "unexpected_test_request", msg: method + " " + pathname });
  } catch {
    return send(response, 500, { code: "test_fixture_error", msg: "Invalid test request" });
  }
});
server.listen(fixturePort, "127.0.0.1");
