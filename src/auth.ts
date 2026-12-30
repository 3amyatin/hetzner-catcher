import type { Phrase } from "./i18n";
import { runtime } from "./runtime";

/**
 * How the operator signs in, read from the Worker's environment. Without the secrets of a
 * provider the admin key is the password of the page. With OpenID Connect the page sends the
 * browser to the provider and admits one subject or e-mail address; with Cloudflare Access every
 * request must carry a valid Access token. The admin key stays required in every mode: it signs
 * the session cookie, and with OpenID Connect a script may still sign in with it at POST /login.
 */
const PREFIX = "HETZNER_CATCHER_";
const OIDC = {
  issuer: `${PREFIX}OIDC_ISSUER`,
  clientId: `${PREFIX}OIDC_CLIENT_ID`,
  clientSecret: `${PREFIX}OIDC_CLIENT_SECRET`,
  allowed: `${PREFIX}OIDC_ALLOWED`,
} as const;
const ACCESS = { team: `${PREFIX}ACCESS_TEAM_DOMAIN`, audience: `${PREFIX}ACCESS_AUDIENCE` } as const;
const HEARTBEAT = `${PREFIX}HEARTBEAT_URL`;

/** Every Worker setting besides the admin key that this file reads. */
export const WORKER_KEYS: readonly string[] = [...Object.values(OIDC), ...Object.values(ACCESS), HEARTBEAT];

export interface Oidc {
  kind: "oidc";
  issuer: string;
  clientId: string;
  clientSecret: string;
  allowed: string;
}
export interface Access {
  kind: "access";
  team: string;
  audience: string;
}
export type SignIn = { kind: "key" } | Oidc | Access;

function value(environment: Record<string, unknown>, name: string): string | undefined {
  const raw = environment[name];
  if (typeof raw !== "string") return undefined;
  return raw.trim() || undefined;
}

function https(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** The sign-in of this Worker, or what is wrong with its settings. */
export function signIn(environment: Record<string, unknown>): SignIn | { errors: Phrase[] } {
  const errors: Phrase[] = [];
  const missing = (name: string): Phrase => ({ text: "{name} is missing", values: { name } });
  const oidc = Object.values(OIDC).filter((name) => value(environment, name));
  const access = Object.values(ACCESS).filter((name) => value(environment, name));
  if (oidc.length && access.length) {
    return { errors: [{ text: "Set the secrets of OpenID Connect or of Cloudflare Access, not both" }] };
  }
  if (oidc.length) {
    for (const name of Object.values(OIDC)) if (!oidc.includes(name)) errors.push(missing(name));
    const issuer = value(environment, OIDC.issuer);
    if (issuer && !https(issuer)) errors.push({ text: "{name} must be an https URL", values: { name: OIDC.issuer } });
    if (errors.length) return { errors };
    return {
      kind: "oidc",
      issuer: issuer as string,
      clientId: value(environment, OIDC.clientId) as string,
      clientSecret: value(environment, OIDC.clientSecret) as string,
      allowed: value(environment, OIDC.allowed) as string,
    };
  }
  if (access.length) {
    for (const name of Object.values(ACCESS)) if (!access.includes(name)) errors.push(missing(name));
    const team = value(environment, ACCESS.team);
    if (team && !HOSTNAME.test(team))
      errors.push({ text: "{name} must be a host name like team.cloudflareaccess.com", values: { name: ACCESS.team } });
    if (errors.length) return { errors };
    return { kind: "access", team: team as string, audience: value(environment, ACCESS.audience) as string };
  }
  return { kind: "key" };
}

/** The ping URL of a heartbeat check, when one is set; an unusable one is an error. */
export function heartbeat(environment: Record<string, unknown>): string | undefined | { error: string } {
  const url = value(environment, HEARTBEAT);
  if (url === undefined) return undefined;
  // No query: `/fail` is added to the end, and after a query it would be a success ping.
  return https(url) && !new URL(url).search
    ? url.replace(/\/+$/, "")
    : { error: `${HEARTBEAT} must be an https URL without a query` };
}

// ---------------------------------------------------------------------------------------------
// Encoding and signing

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function unbase64url(text: string): Uint8Array {
  const padded = text
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function random(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** The JSON object of one part of a JSON Web Token, or undefined when it is not one. */
function part(text: string | undefined): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(unbase64url(text ?? "")));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

async function digest(text: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", encoder.encode(text));
}

/** Compare two secrets without telling by the time taken where they differ. */
export async function same(left: string, right: string): Promise<boolean> {
  return crypto.subtle.timingSafeEqual(await digest(left), await digest(right));
}

/** HMAC-SHA-256 of a message, in hex, keyed with the admin key. */
export async function mac(key: string, message: string): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", secret, encoder.encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function audienceOf(claims: Record<string, unknown>): unknown[] {
  return Array.isArray(claims.aud) ? claims.aud : [claims.aud];
}

function seconds(): number {
  return Math.floor(runtime.now() / 1000);
}

// ---------------------------------------------------------------------------------------------
// OpenID Connect: authorization code flow with PKCE, for a confidential client

export const OIDC_COOKIE = "__Host-oidc";
export const CALLBACK = "/login/callback";
const FLOW_SECONDS = 600;

interface Provider {
  authorization: string;
  token: string;
}

/** The two endpoints the flow uses, from the provider's discovery document. */
async function discover(config: Oidc): Promise<Provider> {
  const base = config.issuer.replace(/\/+$/, "");
  const response = await runtime.fetch(`${base}/.well-known/openid-configuration`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`the discovery document answered ${response.status}`);
  const document = (await response.json()) as Record<string, unknown>;
  const { issuer, authorization_endpoint: authorization, token_endpoint: token } = document;
  if (issuer !== config.issuer) throw new Error("the discovery document names another issuer");
  if (typeof authorization !== "string" || !https(authorization)) throw new Error("no authorization endpoint");
  if (typeof token !== "string" || !https(token)) throw new Error("no token endpoint");
  return { authorization, token };
}

interface Flow {
  state: string;
  nonce: string;
  verifier: string;
  expires: number;
}

function flowCookie(value: string, age: number): string {
  // Lax, not Strict: the provider sends the browser back with a top-level GET from its own site.
  return `${OIDC_COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}

export const CLEAR_FLOW = flowCookie("", 0);

/** Where to send the browser to sign in, and the cookie that remembers this attempt. */
export async function start(config: Oidc, key: string, origin: string): Promise<{ location: string; cookie: string }> {
  const provider = await discover(config);
  const flow: Flow = { state: random(), nonce: random(), verifier: random(), expires: seconds() + FLOW_SECONDS };
  const challenge = base64url(new Uint8Array(await digest(flow.verifier)));
  const location = new URL(provider.authorization);
  for (const [name, setting] of Object.entries({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: origin + CALLBACK,
    scope: "openid email",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })) {
    location.searchParams.set(name, setting);
  }
  const payload = base64url(encoder.encode(JSON.stringify(flow)));
  return {
    location: location.toString(),
    cookie: flowCookie(`${payload}.${await mac(key, `oidc:${payload}`)}`, FLOW_SECONDS),
  };
}

async function readFlow(cookie: string | undefined, key: string): Promise<Flow | undefined> {
  const [payload = "", signature = ""] = cookie?.split(".") ?? [];
  if (!payload || !(await same(signature, await mac(key, `oidc:${payload}`)))) return undefined;
  const flow = part(payload) as Flow | undefined;
  if (!flow || typeof flow.state !== "string" || typeof flow.expires !== "number") return undefined;
  return flow.expires > seconds() ? flow : undefined;
}

/**
 * The end of a sign-in: "admitted" for the allowed account, "refused" for another one, "failed"
 * when the answer of the provider does not hold up. The ID token comes straight from the token
 * endpoint over TLS, in exchange for the client secret, so its claims are checked and its
 * signature is not (OpenID Connect Core 1.0, section 3.1.3.7).
 */
export async function finish(
  config: Oidc,
  key: string,
  url: URL,
  cookie: string | undefined,
): Promise<"admitted" | "refused" | "failed"> {
  const flow = await readFlow(cookie, key);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (!flow || !code || !(await same(state, flow.state))) return "failed";
  const provider = await discover(config);
  const response = await runtime.fetch(provider.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: url.origin + CALLBACK,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code_verifier: flow.verifier,
    }).toString(),
  });
  if (!response.ok) return "failed";
  const { id_token: token } = (await response.json()) as Record<string, unknown>;
  const claims = typeof token === "string" ? part(token.split(".")[1]) : undefined;
  if (!claims) return "failed";
  const fresh = typeof claims.exp === "number" && claims.exp > seconds();
  if (claims.iss !== config.issuer || !audienceOf(claims).includes(config.clientId) || !fresh) return "failed";
  if (typeof claims.nonce !== "string" || !(await same(claims.nonce, flow.nonce))) return "failed";
  const subject = claims.sub === config.allowed;
  const email = claims.email_verified === true && claims.email === config.allowed;
  return subject || email ? "admitted" : "refused";
}

// ---------------------------------------------------------------------------------------------
// Cloudflare Access

export const ACCESS_HEADER = "Cf-Access-Jwt-Assertion";

/** Whether the request carries an Access token signed for this application and not expired. */
export async function accessed(config: Access, request: Request): Promise<boolean> {
  const token = request.headers.get(ACCESS_HEADER);
  const [head, body, signature] = token?.split(".") ?? [];
  const header = part(head);
  const claims = part(body);
  if (!header || !claims || !signature || header.alg !== "RS256" || typeof header.kid !== "string") return false;
  let signed: Uint8Array;
  try {
    signed = unbase64url(signature);
  } catch {
    return false;
  }
  const fresh = typeof claims.exp === "number" && claims.exp > seconds();
  if (claims.iss !== `https://${config.team}` || !audienceOf(claims).includes(config.audience) || !fresh) return false;
  const response = await runtime.fetch(`https://${config.team}/cdn-cgi/access/certs`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`the Access certificates answered ${response.status}`);
  const { keys } = (await response.json()) as { keys?: JsonWebKey[] };
  const jwk = keys?.find((candidate) => (candidate as { kid?: unknown }).kid === header.kid);
  if (!jwk) return false;
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const publicKey = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
  return crypto.subtle.verify(algorithm, publicKey, signed, encoder.encode(`${head}.${body}`));
}
