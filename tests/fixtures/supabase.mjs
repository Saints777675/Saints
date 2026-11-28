import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

const accounts = new Map();
const emails = new Map();
const tokens = new Map();
const codes = new Map();
const access = new Map();
const refresh = new Map();
const workspaces = new Map();
const configurations = new Map();
const key = randomBytes(32);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function session(account, expiresIn = 3600) {
  const user = account.user;
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: user.id, aud: "authenticated", role: "authenticated", iat: now, exp: now + expiresIn, session_id: randomUUID() };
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
  if (pathname === "/test/latest-email") return send(response, 200, emails.get(searchParams.get("address")) ?? null);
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

  try {
    if (pathname === "/auth/v1/signup" && method === "POST") {
      const { email, password, data, code_challenge } = await read(request);
      if (accounts.has(email)) return send(response, 422, { code: "user_already_exists" });
      const user = { id: randomUUID(), email, aud: "authenticated", role: "authenticated", created_at: new Date().toISOString(), user_metadata: data, app_metadata: { provider: "email" } };
      const newAccount = { user, password, confirmed: false };
      accounts.set(email, newAccount);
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
    if (!account) return send(response, 401, { code: "session_not_found", msg: "Session not found" });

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
      if (!workspace || (filter && filter !== "eq." + workspace.organizationId)) return send(response, 200, []);
      return send(response, 200,[{organization_id:workspace.organizationId,role:"owner",organizations:{name:workspace.name}}]);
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
      if(method==="DELETE"){configurations.delete(record.id);return send(response,200,[{id:record.id}]);}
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
        workspaces.set(id, { ...await read(request), owner_id: id, organizationId:randomUUID() });
        return send(response, 201);
      }
    }
    return send(response, 404, { code: "unexpected_test_request", msg: method + " " + pathname });
  } catch {
    return send(response, 500, { code: "test_fixture_error", msg: "Invalid test request" });
  }
});
server.listen(3182, "127.0.0.1");
