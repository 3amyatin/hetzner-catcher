import {
  createScheduledController,
  listDurableObjectIds,
  reset,
  runDurableObjectAlarm,
  runInDurableObject,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, describe as suite } from "vitest";
import worker from "../src/index";
import { runtime } from "../src/runtime";
import { cloud, type FakeCloud } from "./fake-cloud";
import { CONFIG } from "./helpers";

const ORIGIN = "https://catcher.example";
const original = { ...runtime };
let fake: FakeCloud;
let clock: number;

beforeEach(() => {
  fake = cloud();
  clock = Date.now() + 86_400_000;
  runtime.fetch = fake.fetch;
  runtime.sleep = async () => {};
  runtime.now = () => clock;
});

afterEach(async () => {
  Object.assign(runtime, original);
  await reset();
});

interface Options {
  method?: string;
  cookie?: string;
  origin?: string | null;
  form?: Record<string, string>;
  settings?: Record<string, unknown>;
}

function call(path: string, options: Options = {}): Promise<Response> {
  const headers = new Headers();
  if (options.cookie) headers.set("Cookie", options.cookie);
  const method = options.method ?? (options.form ? "POST" : "GET");
  if (method !== "GET" && options.origin !== null) headers.set("Origin", options.origin ?? ORIGIN);
  const body = options.form ? new URLSearchParams(options.form) : undefined;
  const request = new Request(ORIGIN + path, { method, headers, body, redirect: "manual" });
  return worker.fetch(request as never, { ...env, ...options.settings } as Env);
}

async function signIn(): Promise<string> {
  const response = await call("/login", { form: { key: CONFIG.adminKey } });
  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toBe("/");
  const cookie = response.headers.get("Set-Cookie") as string;
  expect(cookie).toMatch(
    /^__Host-session=\d+\.[0-9a-f]{64}; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$/,
  );
  return cookie.split(";")[0] as string;
}

const objects = async (): Promise<number> => (await listDurableObjectIds(env.CATCHER)).length;

suite("without a session", () => {
  it("shows the sign-in form and never touches the Durable Object", async () => {
    const page = await call("/");
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('action="/login"');
    for (const action of ["arm", "disarm", "preflight", "rehearsal", "reset", "logout"]) {
      const response = await call(`/${action}`, { form: { confirm: "yes" } });
      expect(response.status).toBe(401);
    }
    expect((await call("/status.json")).status).toBe(401);
    expect((await call("/anything")).status).toBe(401);
    expect(await objects()).toBe(0);
    expect(fake.seen).toEqual([]);
  });

  it("refuses a wrong key, a forged session and an expired one", async () => {
    const wrong = await call("/login", { form: { key: "x".repeat(CONFIG.adminKey.length) } });
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toContain("That is not the admin key.");
    expect((await call("/login", { form: {} })).status).toBe(401);

    const cookie = await signIn();
    const [, expires = ""] = /=(\d+)\./.exec(cookie) ?? [];
    for (const forged of [
      `__Host-session=${Number(expires) + 1}.${cookie.split(".")[1]}`,
      `__Host-session=${expires}.${"0".repeat(64)}`,
      `__Host-session=${expires}`,
      "__Host-session=never.abc",
      "other=1",
    ]) {
      expect(await (await call("/", { cookie: forged })).text()).toContain('action="/login"');
    }
    clock += 12 * 3600 * 1000;
    expect(await (await call("/", { cookie })).text()).toContain('action="/login"');
    expect(await objects()).toBe(0);
  });

  it("refuses a post from another site, also with a valid session", async () => {
    const cookie = await signIn();
    expect((await call("/arm", { cookie, form: { confirm: "yes" }, origin: "https://evil.example" })).status).toBe(403);
    expect((await call("/arm", { cookie, form: { confirm: "yes" }, origin: null })).status).toBe(403);
    expect((await call("/login", { form: { key: CONFIG.adminKey }, origin: "https://evil.example" })).status).toBe(403);
    expect(await objects()).toBe(0);
  });

  it("is closed until a usable admin key is set", async () => {
    for (const key of [undefined, "short", "with spaces in it, but long enough"]) {
      const response = await call("/", { settings: { HETZNER_CATCHER_ADMIN_KEY: key } });
      expect(response.status).toBe(503);
      expect(await response.text()).toContain("HETZNER_CATCHER_ADMIN_KEY");
    }
    expect((await call("/login", { form: { key: "" }, settings: { HETZNER_CATCHER_ADMIN_KEY: "" } })).status).toBe(503);
    expect(await objects()).toBe(0);
  });

  it("allows only GET and POST", async () => {
    expect((await call("/", { method: "DELETE" })).status).toBe(405);
  });
});

suite("with a session", () => {
  it("shows the status page with protective headers and without a secret", async () => {
    const cookie = await signIn();
    const response = await call("/", { cookie });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    // A browser sends "Origin: null" from a page with "no-referrer", and every button would be refused.
    expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    const page = await response.text();
    for (const expected of ["idle", "cx43", "up to 16.00", "not polled yet", "deploy-key", 'action="/arm"']) {
      expect(page).toContain(expected);
    }
    for (const secret of [CONFIG.token, "bot-secret", CONFIG.adminKey, "cloud-config"]) {
      expect(page).not.toContain(secret);
    }
    expect(page).not.toContain("http-equiv");
    expect(page).not.toContain("<script");
  });

  it("asks for the ticked box before an action that spends money", async () => {
    const cookie = await signIn();
    for (const action of ["arm", "rehearsal"]) {
      const page = await (await call(`/${action}`, { cookie, form: {} })).text();
      expect(page).toContain("Tick the box");
    }
    expect((await (await call("/status.json", { cookie })).json()) as object).toMatchObject({
      state: { phase: "idle" },
      alarmAt: null,
      errors: [],
    });
    expect(fake.seen).toEqual([]);
  });

  it("arms, shows the stock and disarms", async () => {
    const cookie = await signIn();
    let page = await (await call("/arm", { cookie, form: { confirm: "yes" } })).text();
    expect(page).toContain("Armed. The start checks run now");
    expect(page).toContain('<meta http-equiv="refresh" content="5;url=/">');
    expect(page).toContain("running the start checks");

    expect(await runDurableObjectAlarm(env.CATCHER.getByName("catcher"))).toBe(true);
    clock += 7_000;
    page = await (await call("/", { cookie })).text();
    for (const expected of [
      "armed",
      "out of stock",
      "15.99 EUR",
      "last poll <b>7 s ago",
      "next in <b>9 s",
      'action="/disarm"',
    ]) {
      expect(page).toContain(expected);
    }
    expect(page).not.toContain('action="/arm"');

    page = await (await call("/disarm", { cookie, form: {} })).text();
    expect(page).toContain("Disarmed.");
    expect(page).toContain('action="/arm"');
    expect((await call("/reset", { cookie, form: {} })).status).toBe(200);
  });

  it("runs the preflight and shows its report", async () => {
    const cookie = await signIn();
    fake.sshKeys = [];
    const page = await (await call("/preflight", { cookie, form: {} })).text();
    expect(page).toContain("Preflight failed");
    expect(page).toContain('<span class="fail">FAIL SSH key deploy-key exists</span>');
    expect(fake.orders()).toEqual([]);
  });

  it("starts the rehearsal only with the ticked box", async () => {
    const cookie = await signIn();
    const page = await (await call("/rehearsal", { cookie, form: { confirm: "yes" } })).text();
    expect(page).toContain("Rehearsal started");
    expect(page).toContain("rehearsal running");
    expect(page).toContain("Wait for the rehearsal to finish.");
  });

  it("lists the errors of the settings instead of the actions", async () => {
    const cookie = await signIn();
    const settings = { HETZNER_CATCHER_TYPES: "cx43", HETZNER_CATCHER_EXTRA: "<b>x</b>" };
    const page = await (await call("/", { cookie, settings })).text();
    expect(page).toContain("unknown setting HETZNER_CATCHER_EXTRA");
    expect(page).toContain("HETZNER_CATCHER_TYPES needs pairs");
    expect(page).not.toContain('action="/arm"');
    expect(page).not.toContain('action="/preflight"');
    const status = (await (await call("/status.json", { cookie, settings })).json()) as { errors: string[] };
    expect(status.errors).toHaveLength(2);
  });

  it("signs out and knows no other path", async () => {
    const cookie = await signIn();
    expect((await call("/nothing", { cookie })).status).toBe(404);
    expect((await call("/arm", { cookie })).status).toBe(404);
    const out = await call("/logout", { cookie, form: {} });
    expect(out.status).toBe(303);
    expect(out.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});

suite("the cron trigger", () => {
  it("restarts a lost alarm", async () => {
    const catcher = env.CATCHER.getByName("catcher");
    await catcher.arm();
    await runInDurableObject(catcher, (_instance, state) => state.storage.deleteAlarm());
    await worker.scheduled(createScheduledController(), env as Env);
    expect((await catcher.view()).alarmAt).toBe(clock);
  });
});
