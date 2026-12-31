import { accessed, CALLBACK, CLEAR_FLOW, finish, heartbeat, mac, OIDC_COOKIE, same, signIn, start } from "./auth";
import { adminKey } from "./catcher";
import { LANGS, type Lang, pick } from "./i18n";
import { type Answer, Catcher, running } from "./object";
import {
  afterSave,
  enteredPage,
  failedPage,
  historyPage,
  ITEMS,
  type Item,
  keyPage,
  lockedPage,
  loginPage,
  misconfiguredPage,
  notifyPage,
  open,
  readFilter,
  SLIDER_HASH,
  savedNotice,
  serversPage,
  signedOutPage,
  signInFailedPage,
  statusPage,
  stepPage,
  tokenPage,
} from "./page";
import { runtime } from "./runtime";
import { draftCatch, type Form } from "./wizard";

export { Catcher };

const COOKIE = "__Host-session";
const LANG_COOKIE = "lang";
const YEAR = 365 * 86_400;
const SESSION_SECONDS = 12 * 3600;
const ACTIONS = ["preflight", "arm", "disarm", "reset", "rehearsal"] as const;
type Action = (typeof ACTIONS)[number];
/** Actions that spend money ask for a ticked box, and the Worker checks it too. */
const CONFIRMED: readonly Action[] = ["arm", "rehearsal"];

const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": `default-src 'none'; script-src '${SLIDER_HASH}'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  // Not "no-referrer": with it a browser posts the forms of this very page with "Origin: null".
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

/** A page; extra headers as pairs when a name comes twice, like two cookies. */
function html(status: number, body: string, headers: Record<string, string> | [string, string][] = {}): Response {
  const all = new Headers({ ...HEADERS, "Content-Type": "text/html; charset=utf-8" });
  for (const [name, value] of Array.isArray(headers) ? headers : Object.entries(headers)) all.append(name, value);
  return new Response(body, { status, headers: all });
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
}

function redirect(headers: Record<string, string> = {}, location = "/"): Response {
  return new Response(null, { status: 303, headers: { ...HEADERS, Location: location, ...headers } });
}

function cookieValue(request: Request, name: string): string | undefined {
  return (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

async function formOf(request: Request): Promise<Form> {
  const fields = new Map<string, string[]>();
  for (const [name, value] of await request.formData()) {
    if (typeof value !== "string") continue;
    const values = fields.get(name) ?? [];
    values.push(value);
    fields.set(name, values);
  }
  return Object.fromEntries(fields);
}

const STEP_ITEMS: Record<2 | 4 | 6, Item> = { 2: "types", 4: "server", 6: "checks" };

/** The Catcher page: the catcher, the servers of the project and the last searches. */
async function homePage(lang: Lang, catcher: DurableObjectStub<Catcher>, notice?: Answer): Promise<string> {
  const [view, yours, runs] = await Promise.all([catcher.view(), catcher.yours(), catcher.history()]);
  return statusPage(lang, view, { yours, runs }, notice);
}

/**
 * The editors of the checklist. Save and Cancel lead home, or on
 * a first setup to the next item still to be done. While the catcher runs they answer "Pause
 * first", and nothing is read from Hetzner; only the notifications stay open.
 */
async function setup(
  request: Request,
  lang: Lang,
  path: string,
  catcher: DurableObjectStub<Catcher>,
  zone: string | undefined,
): Promise<Response> {
  const post = request.method === "POST";
  let notice: Answer | undefined;
  // A save that has more to say than "saved", such as prices dropped with a new currency or the
  // old channel told of the change, shows it on the Catcher page instead of going on silently.
  const onward = async (item: Item, answer: Answer, extra = ""): Promise<Response> => {
    const view = await catcher.view();
    if (answer.say.length > 1) return html(200, await homePage(lang, catcher, answer));
    return redirect({}, afterSave(view, item, extra));
  };

  if (path === "/setup/notify") {
    if (post) {
      const form = await formOf(request);
      notice = await catcher.saveNotify(form);
      if (notice.ok && !form.find && form.go) {
        const channel = (await catcher.known()).values.NOTIFY;
        return onward("notify", notice, channel && channel !== "none" ? `&sent=${channel}` : "");
      }
    }
    const view = await catcher.view();
    return html(200, notifyPage(lang, await catcher.known(), running(view.state), notice));
  }
  // The test and the start were steps of their own, and all settings had a page of their own;
  // all of it is on the Catcher page now. The locations are edited with the types.
  if ((path === "/setup/step/7" || path === "/setup/step/8") && !post) return redirect({}, "/");
  if (path === "/setup") return redirect({}, "/");
  if (path === "/setup/step/3" && !post) return redirect({}, "/setup/step/2");
  const view = await catcher.view();
  if (running(view.state)) return html(409, lockedPage(lang));
  if (path === "/setup/steps" && !post) {
    const first = open(view)[0];
    return redirect({}, ITEMS.find((item) => item.id === first)?.href ?? "/");
  }
  if (post && path === "/setup/delete") {
    const confirmed = (await request.formData()).get("confirm") === "yes";
    const message = "Tick the box to confirm.";
    const answer: Answer = confirmed
      ? await catcher.deleteSettings()
      : { ok: false, message, say: [{ text: message }] };
    return html(200, await homePage(lang, catcher, answer));
  }
  const saved = view.settings.present;
  if (!post && path === "/setup/token") return html(200, tokenPage(lang, saved));
  let step: 2 | 4 | 6 | undefined;
  const numbered = /^\/setup\/step\/([246])$/.exec(path);
  if (numbered) step = Number(numbered[1]) as 2 | 4 | 6;
  if (post && path === "/setup/token") {
    const token = (await request.formData()).get("token");
    notice = await catcher.setupToken(typeof token === "string" ? token : "");
    if (!notice.ok) return html(200, tokenPage(lang, saved, notice));
    return onward("token", notice);
  }
  let draft: Form | undefined;
  if (post && step) {
    const form = await formOf(request);
    // A button of the lists of what to catch: the same editor shows again with the change, unsaved.
    if (step === 2 && form.press) draft = form;
    else {
      notice = await catcher.saveStep(step, form);
      if (notice.ok) return onward(STEP_ITEMS[step], notice);
    }
  } else if (post || !step) {
    return text(404, "not found");
  }
  const data = await catcher.setup();
  if (data.step === "locked") return html(409, lockedPage(lang));
  if (data.step === "failed") return html(502, failedPage(lang, path, data.say));
  if (data.step === "token") return html(200, tokenPage(lang, saved, data.notice ?? notice));
  const values = draft ? { ...withoutCatch(data.values), ...draftCatch(draft, data.project) } : data.values;
  return html(200, stepPage(lang, step, { ...data, values, zone }, notice, Boolean(draft)));
}

/** The stored values without what to catch, which a draft of its editor replaces. */
function withoutCatch(values: Record<string, string>): Record<string, string> {
  const { TYPES: _types, LOCATIONS: _locations, ...rest } = values;
  return rest;
}

/** The server list, and its buttons that put a type on the catch list, take it off, or empty it. */
async function servers(request: Request, lang: Lang, url: URL, catcher: DurableObjectStub<Catcher>): Promise<Response> {
  if (request.method === "GET") {
    if (url.pathname !== "/servers") return text(404, "not found");
    return html(200, serversPage(lang, await catcher.servers(), readFilter(url.searchParams), url.search));
  }
  const change = url.pathname.slice("/servers/".length);
  if (change !== "add" && change !== "remove" && change !== "clear") return text(404, "not found");
  const form = await request.formData();
  const type = form.get("type");
  const back = form.get("back");
  let answer: Answer;
  const location = form.get("location");
  if (change !== "clear") {
    const where = typeof location === "string" ? location : "";
    answer = await catcher.catchList(typeof type === "string" ? type : "", change === "add", where);
  } else if (form.get("confirm") === "yes") answer = await catcher.clearCatchList();
  else {
    const message = "Tick the box to confirm.";
    answer = { ok: false, message, say: [{ text: message }] };
  }
  // Back to the same filters: only the query string of this page is taken from the form.
  const search = typeof back === "string" && back.startsWith("?") ? back : "";
  const query = new URLSearchParams(search);
  return html(200, serversPage(lang, await catcher.servers(), readFilter(query), search, answer));
}

function sign(key: string, expires: number): Promise<string> {
  return mac(key, `session:${expires}`);
}

/** A new session cookie for the operator. */
async function session(key: string): Promise<string> {
  const expires = Math.floor(runtime.now() / 1000) + SESSION_SECONDS;
  return cookie(`${expires}.${await sign(key, expires)}`, SESSION_SECONDS);
}

/** Request the ping URL of the heartbeat. A failing ping is logged and never stops the watchdog. */
async function ping(url: string): Promise<void> {
  try {
    const response = await runtime.fetch(url, { method: "GET" });
    if (!response.ok) console.error(`heartbeat: the ping answered ${response.status}`);
  } catch (error) {
    console.error(`heartbeat: the ping failed with ${(error as Error).constructor.name}`);
  }
}

/** The session is a signed expiry time: nothing is stored, so checking it needs no Durable Object. */
async function signedIn(request: Request, key: string): Promise<boolean> {
  const value = cookieValue(request, COOKIE);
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
    const post = request.method === "POST";
    if (!post && request.method !== "GET") return text(405, "method not allowed");
    // The language link of every page: keep the choice for a year and show the same page again.
    const chosen = url.searchParams.get("lang");
    if (!post && chosen !== null) {
      url.searchParams.delete("lang");
      const known = (LANGS as readonly string[]).includes(chosen);
      const set: Record<string, string> = known
        ? { "Set-Cookie": `${LANG_COOKIE}=${chosen}; Path=/; Max-Age=${YEAR}; Secure; SameSite=Lax` }
        : {};
      // One leading slash only: "//other.example/" would send the browser to another site.
      return redirect(set, `${url.pathname.replace(/^\/+/, "/")}${url.search}`);
    }
    const lang = pick(cookieValue(request, LANG_COOKIE), request.headers.get("Accept-Language"));
    const key = adminKey(settings);
    if (!key) return html(503, keyPage(lang));
    const mode = signIn(settings);
    if ("errors" in mode) return html(503, misconfiguredPage(lang, mode.errors));

    // For an outside check, without a session: it answers when the Durable Object does.
    if (!post && url.pathname === "/healthz") {
      try {
        await env.CATCHER.getByName("catcher").ping();
        return text(200, "ok");
      } catch (error) {
        return text(503, `the Durable Object did not answer: ${(error as Error).constructor.name}`);
      }
    }

    // Behind Cloudflare Access every request carries the token of the signed-in person.
    if (mode.kind === "access") {
      let valid: boolean;
      try {
        valid = await accessed(mode, request);
      } catch {
        return text(502, "the Cloudflare Access certificates could not be read");
      }
      if (!valid) return text(403, "a valid Cloudflare Access token is required");
    }

    // A form on another site must not be able to press a button here.
    if (post && request.headers.get("Origin") !== url.origin) return text(403, "cross-site request refused");

    // The admin key also signs in when OpenID Connect is set, so that a script can sign in.
    if (post && url.pathname === "/login" && mode.kind !== "access") {
      const given = (await request.formData()).get("key");
      if (typeof given !== "string" || !(await same(given.trim(), key))) {
        return mode.kind === "key" ? html(401, loginPage(lang, true)) : text(401, "that is not the admin key");
      }
      return redirect({ "Set-Cookie": await session(key) });
    }

    if (mode.kind === "oidc" && !post && url.pathname === CALLBACK) {
      let result: "admitted" | "refused" | "failed";
      try {
        result = await finish(mode, key, url, cookieValue(request, OIDC_COOKIE));
      } catch {
        return html(502, signInFailedPage(lang, "down"), { "Set-Cookie": CLEAR_FLOW });
      }
      if (result !== "admitted") {
        return html(result === "refused" ? 403 : 401, signInFailedPage(lang, result), { "Set-Cookie": CLEAR_FLOW });
      }
      // A page, not a redirect: a browser that arrived from the provider's site would not send
      // the SameSite=Strict session cookie along a redirect, and would be sent back there.
      return html(200, enteredPage(lang), [
        ["Set-Cookie", await session(key)],
        ["Set-Cookie", CLEAR_FLOW],
      ]);
    }

    // Everything below this line is for the operator. Without a session the Durable Object is
    // never touched, so a stranger cannot spend its daily quota.
    if (mode.kind !== "access" && !(await signedIn(request, key))) {
      if (post || url.pathname !== "/") return text(401, "sign in first");
      if (mode.kind === "key") return html(200, loginPage(lang, false));
      try {
        const flow = await start(mode, key, url.origin);
        return redirect({ "Set-Cookie": flow.cookie }, flow.location);
      } catch {
        return html(502, signInFailedPage(lang, "down"));
      }
    }
    if (post && url.pathname === "/logout") {
      if (mode.kind === "access") return redirect({}, "/cdn-cgi/access/logout");
      if (mode.kind === "oidc") return html(200, signedOutPage(lang), { "Set-Cookie": cookie("", 0) });
      return redirect({ "Set-Cookie": cookie("", 0) });
    }

    const catcher = env.CATCHER.getByName("catcher");
    if (!post && url.pathname === "/") return html(200, await homePage(lang, catcher, savedNotice(url.searchParams)));
    if (!post && url.pathname === "/history")
      return html(200, historyPage(lang, await catcher.history(), runtime.now()));
    if (url.pathname === "/servers" || url.pathname.startsWith("/servers/"))
      return servers(request, lang, url, catcher);
    if (!post && url.pathname === "/status.json") {
      const { state, alarmAt, now, settings: stored } = await catcher.view();
      return Response.json({ state, alarmAt, now, setUp: stored.present, errors: stored.errors }, { headers: HEADERS });
    }
    if (url.pathname === "/setup" || url.pathname.startsWith("/setup/")) {
      const zone = (request.cf as { timezone?: unknown } | undefined)?.timezone;
      return setup(request, lang, url.pathname, catcher, typeof zone === "string" ? zone : undefined);
    }
    const action = ACTIONS.find((name) => post && url.pathname === `/${name}`);
    if (!action) return text(404, "not found");
    const confirmed = !CONFIRMED.includes(action) || (await request.formData()).get("confirm") === "yes";
    const refused: Answer = {
      ok: false,
      message: "Tick the box to confirm an action that spends money.",
      say: [{ text: "Tick the box to confirm an action that spends money." }],
    };
    const answer = confirmed ? await act(catcher, action) : refused;
    return html(200, await homePage(lang, catcher, answer));
  },

  /** Every five minutes: restart a lost alarm, then tell the heartbeat check, if one is set. */
  async scheduled(_controller, env): Promise<void> {
    const beat = heartbeat(env as unknown as Record<string, unknown>);
    if (typeof beat === "object") console.error(`heartbeat: ${beat.error}`);
    const url = typeof beat === "string" ? beat : undefined;
    try {
      await env.CATCHER.getByName("catcher").watchdog();
    } catch (error) {
      if (url) await ping(`${url}/fail`);
      throw error;
    }
    if (url) await ping(url);
  },
} satisfies ExportedHandler<Env>;
