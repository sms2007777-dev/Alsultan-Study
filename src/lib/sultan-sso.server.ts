// Server-only helpers for "الدخول بحساب منصة السلطان الذكية" (external OIDC, PKCE, DCR).
const ISSUER = "https://mwozndozzjugbcadqihh.supabase.co/auth/v1";
const SCOPES = "openid email profile";
export const STATE_COOKIE = "sultan_sso_state";
export const SESSION_COOKIE = "sultan_sso_session";

type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; userinfo_endpoint?: string; registration_endpoint?: string };

export async function discover(): Promise<Discovery> {
  const res = await fetch(`${ISSUER}/.well-known/openid-configuration`);
  if (!res.ok) throw new Error(`discovery_failed_${res.status}`);
  const doc = (await res.json()) as Discovery;
  if (doc.issuer !== ISSUER) throw new Error("issuer_mismatch");
  return doc;
}

export function originOf(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export const redirectUriFor = (origin: string) => `${origin}/api/public/sso/sultan/callback`;

export async function getOrRegisterClient(doc: Discovery, redirectUri: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const existing = await supabaseAdmin.from("sso_oauth_clients").select("client_id, client_secret").eq("redirect_uri", redirectUri).maybeSingle();
  if (existing.data) return existing.data;
  if (!doc.registration_endpoint) throw new Error("dcr_unavailable");
  const res = await fetch(doc.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "منصة إدارة المدرسة", redirect_uris: [redirectUri], grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPES }),
  });
  if (!res.ok) { console.error("DCR failed", res.status, await res.text()); throw new Error("dcr_failed"); }
  const reg = (await res.json()) as { client_id: string; client_secret?: string };
  const row = { redirect_uri: redirectUri, client_id: reg.client_id, client_secret: reg.client_secret ?? null };
  const saved = await supabaseAdmin.from("sso_oauth_clients").insert(row);
  if (saved.error) console.error("save client failed", saved.error.message);
  return row;
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export async function pkceChallenge(verifier: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

export function buildAuthorizeUrl(doc: Discovery, clientId: string, redirectUri: string, state: string, nonce: string, challenge: string) {
  const u = new URL(doc.authorization_endpoint);
  u.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, scope: SCOPES, state, nonce, code_challenge: challenge, code_challenge_method: "S256" }).toString();
  return u.toString();
}

export function readCookie(request: Request, name: string) {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function cookie(name: string, value: string, opts: { maxAge: number; path: string; secure: boolean }) {
  return `${name}=${encodeURIComponent(value)}; Path=${opts.path}; Max-Age=${opts.maxAge}; HttpOnly; SameSite=Lax${opts.secure ? "; Secure" : ""}`;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const p = jwt.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(p + "===".slice((p.length + 3) % 4)))));
  } catch { return null; }
}

export async function exchangeAndGetIdentity(doc: Discovery, client: { client_id: string; client_secret: string | null }, code: string, verifier: string, redirectUri: string, nonce: string) {
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: client.client_id, code_verifier: verifier });
  if (client.client_secret) body.set("client_secret", client.client_secret);
  const res = await fetch(doc.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
  if (!res.ok) { console.error("token exchange failed", res.status, await res.text()); throw new Error("token_failed"); }
  const tok = (await res.json()) as { access_token?: string; id_token?: string };
  let email: string | null = null; let name: string | null = null;
  if (tok.id_token) {
    const claims = decodeJwtPayload(tok.id_token);
    if (claims) {
      if (claims["iss"] !== ISSUER) throw new Error("issuer_mismatch");
      if (claims["nonce"] && claims["nonce"] !== nonce) throw new Error("nonce_mismatch");
      email = typeof claims["email"] === "string" ? claims["email"] : null;
      name = typeof claims["name"] === "string" ? claims["name"] : null;
    }
  }
  if ((!email || !name) && tok.access_token && doc.userinfo_endpoint) {
    const info = await fetch(doc.userinfo_endpoint, { headers: { Authorization: `Bearer ${tok.access_token}` } });
    if (info.ok) {
      const u = (await info.json()) as { email?: string; name?: string };
      email ??= u.email ?? null; name ??= u.name ?? null;
    }
  }
  if (!email) throw new Error("no_email");
  return { email: email.trim().toLowerCase(), name };
}

/** Finds or creates the local account for this email and returns a one-time magic-link token hash. */
export async function issueLocalLoginToken(email: string, name: string | null) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const prof = await supabaseAdmin.from("profiles").select("id, is_active").ilike("email", email).maybeSingle();
  if (prof.data && !prof.data.is_active) throw new Error("inactive");
  let userId = prof.data?.id ?? null;
  if (!userId) {
    const created = await supabaseAdmin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: name ?? email, sso: "sultan" } });
    if (created.data.user) userId = created.data.user.id;
    else {
      for (let page = 1; page <= 20 && !userId; page++) {
        const list = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
        const hit = list.data?.users.find((u) => u.email?.toLowerCase() === email);
        if (hit) userId = hit.id;
        if (!list.data || list.data.users.length < 200) break;
      }
      if (!userId) throw new Error("create_failed");
    }
    const school = await supabaseAdmin.from("schools").select("id").limit(1).maybeSingle();
    const ins = await supabaseAdmin.from("profiles").insert({ id: userId, school_id: school.data?.id ?? null, username: email, full_name: name ?? email.split("@")[0]!, email, is_active: true, must_change_password: false });
    if (ins.error) console.error("profile insert failed", ins.error.message);
  }
  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  const hash = link.data?.properties?.hashed_token;
  if (!hash) { console.error("generateLink failed", link.error?.message); throw new Error("session_failed"); }
  return hash;
}
