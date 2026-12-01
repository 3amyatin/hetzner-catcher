import { adminKey, loadConfig } from "./catcher";
import { type Answer, Catcher } from "./object";
import { loginPage, setupPage, statusPage } from "./page";
import { runtime } from "./runtime";

export { Catcher };

const COOKIE = "__Host-session";
const SESSION_SECONDS = 12 * 3600;
const ACTIONS = ["preflight", "arm", "disarm", "reset", "rehearsal"] as const;
type Action = (typeof ACTIONS)[number];
/** Actions that spend money ask for a ticked box, and the Worker checks it too. */
const CONFIRMED: readonly Action[] = ["arm", "rehearsal"];

const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // Not "no-referrer": with it a browser posts the forms of this very page with "Origin: null".
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

function html(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8", ...headers },
  });
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
}

function redirect(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { ...HEADERS, Location: "/", ...headers } });
}

const encoder = new TextEncoder();

async function digest(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", encoder.encode(value));
}

/** Compare two secrets without telling by the time taken where they differ. */
async function same(left: string, right: string): Promise<boolean> {
  return crypto.subtle.timingSafeEqual(await digest(left), await digest(right));
}

async function sign(key: string, expires: number): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", secret, encoder.encode(`session:${expires}`));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The session is a signed expiry time: nothing is stored, so checking it needs no Durable Object. */
async function signedIn(request: Request, key: string): Promise<boolean> {
  const cookies = request.headers.get("Cookie") ?? "";
  const value = cookies
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const [expires = "", signature = ""] = value?.split(".") ?? [];
  if (!/^\d{1,12}$/.test(expires) || Number(expires) * 1000 <= runtime.now()) return false;
  return same(signature, await sign(key, Number(expires)));
}

function cookie(value: string, age: number): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}

function act(catcher: DurableObjectStub<Catcher>, action: Action): Promise<Answer> {
  if (action === "preflight") return catcher.preflight();
  if (action === "arm") return catcher.arm();
  if (action === "disarm") return catcher.disarm();
  if (action === "reset") return catcher.reset();
  return catcher.rehearse();
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const settings = env as unknown as Record<string, unknown>;
    const key = adminKey(settings);
    if (!key) return html(503, setupPage());

    const post = request.method === "POST";
    if (!post && request.method !== "GET") return text(405, "method not allowed");
    // A form on another site must not be able to press a button here.
    if (post && request.headers.get("Origin") !== url.origin) return text(403, "cross-site request refused");

    if (post && url.pathname === "/login") {
      const given = (await request.formData()).get("key");
      if (typeof given !== "string" || !(await same(given.trim(), key))) return html(401, loginPage(true));
      const expires = Math.floor(runtime.now() / 1000) + SESSION_SECONDS;
      return redirect({ "Set-Cookie": cookie(`${expires}.${await sign(key, expires)}`, SESSION_SECONDS) });
    }

    // Everything below this line is for the operator. Without a session the Durable Object is
    // never touched, so a stranger cannot spend its daily quota.
    if (!(await signedIn(request, key))) {
      return !post && url.pathname === "/" ? html(200, loginPage(false)) : text(401, "sign in first");
    }
    if (post && url.pathname === "/logout") return redirect({ "Set-Cookie": cookie("", 0) });

    const catcher = env.CATCHER.getByName("catcher");
    const loaded = loadConfig(settings);
    const shown = "config" in loaded ? { config: loaded.config, errors: [] } : { errors: loaded.errors };

    if (!post && url.pathname === "/") return html(200, statusPage(await catcher.view(), shown));
    if (!post && url.pathname === "/status.json") {
      const { state, alarmAt, now } = await catcher.view();
      return Response.json({ state, alarmAt, now, errors: shown.errors }, { headers: HEADERS });
    }
    const action = ACTIONS.find((name) => post && url.pathname === `/${name}`);
    if (!action) return text(404, "not found");
    const confirmed = !CONFIRMED.includes(action) || (await request.formData()).get("confirm") === "yes";
    const answer = confirmed
      ? await act(catcher, action)
      : { ok: false, message: "Tick the box to confirm an action that spends money." };
    return html(200, statusPage(await catcher.view(), shown, answer));
  },

  async scheduled(_controller, env): Promise<void> {
    await env.CATCHER.getByName("catcher").watchdog();
  },
} satisfies ExportedHandler<Env>;
