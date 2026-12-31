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
import { ADMIN_KEY, CONFIG } from "./helpers";
import { call, signIn } from "./http";
import { seed } from "./seed";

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
    const wrong = await call("/login", { form: { key: "x".repeat(ADMIN_KEY.length) } });
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toContain("That is not the password.");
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
    expect((await call("/login", { form: { key: ADMIN_KEY }, origin: "https://evil.example" })).status).toBe(403);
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
  beforeEach(() => seed());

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
    for (const expected of [
      "Ready to start watching",
      "cx43",
      "limit 16.00 EUR",
      "Stock appears after the first check.",
      "deploy-key",
      // A first search is tested before it can start.
      'action="/preflight"',
    ]) {
      expect(page).toContain(expected);
    }
    for (const secret of [CONFIG.token, "bot-secret", ADMIN_KEY, "cloud-config"]) {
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
      setUp: true,
      errors: [],
    });
    expect(fake.beyondHome()).toEqual([]);
  });

  it("arms, shows the stock and disarms", async () => {
    const cookie = await signIn();
    let page = await (await call("/arm", { cookie, form: { confirm: "yes" } })).text();
    expect(page).toContain("Watching. The start checks run now");
    expect(page).toContain('<meta http-equiv="refresh" content="5;url=/">');
    expect(page).toContain("Running the start checks.");

    expect(await runDurableObjectAlarm(env.CATCHER.getByName("catcher"))).toBe(true);
    clock += 7_000;
    page = await (await call("/", { cookie })).text();
    for (const expected of [
      "Looking for cx43 / cax31 for you",
      "nbg1 · sold out",
      "15.99 EUR",
      "Checked 1 times, last 7 s ago.",
      'action="/disarm"',
    ]) {
      expect(page).toContain(expected);
    }
    expect(page).not.toContain('action="/arm"');

    page = await (await call("/disarm", { cookie, form: {} })).text();
    expect(page).toContain("Paused.");
    expect(page).toContain('action="/arm"');
    expect((await call("/reset", { cookie, form: {} })).status).toBe(200);
  });

  it("runs the preflight and shows its report", async () => {
    const cookie = await signIn();
    fake.sshKeys = [];
    const page = await (await call("/preflight", { cookie, form: {} })).text();
    expect(page).toContain("Test failed");
    expect(page).toContain('<span class="fail">FAIL SSH key deploy-key exists</span>');
    expect(fake.orders()).toEqual([]);
  });

  it("starts the rehearsal only with the ticked box", async () => {
    const cookie = await signIn();
    const page = await (await call("/rehearsal", { cookie, form: { confirm: "yes" } })).text();
    expect(page).toContain("Paid test order started");
    expect(page).toContain("Placing a paid test order");
    expect(page).not.toContain('action="/preflight"');
  });

  it("lists the errors of the settings instead of the actions", async () => {
    const cookie = await signIn();
    await seed({ HETZNER_CATCHER_TYPES: "cx43", HETZNER_CATCHER_EXTRA: "<b>x</b>" });
    const page = await (await call("/", { cookie })).text();
    expect(page).toContain("unknown setting HETZNER_CATCHER_EXTRA");
    expect(page).toContain("HETZNER_CATCHER_TYPES needs pairs");
    expect(page).not.toContain('action="/arm"');
    expect(page).not.toContain('action="/preflight"');
    expect(page).toContain('<span class="fail">Every type needs a limit: a price like 4.99.</span>');
    expect(page.split("Technical details")[0]).not.toContain("HETZNER_CATCHER_");
    const status = (await (await call("/status.json", { cookie })).json()) as { errors: string[]; setUp: boolean };
    expect(status.errors).toHaveLength(2);
    expect(status.setUp).toBe(true);
  });

  it("speaks the language of the browser, and the one chosen with a link for a year", async () => {
    const cookie = await signIn();
    const german = await call("/", { cookie, headers: { "Accept-Language": "fr-CH, de;q=0.8, en;q=0.5" } });
    expect(await german.text()).toContain('<html lang="de">');
    expect(await (await call("/", { headers: { "Accept-Language": "ru-RU,ru;q=0.9" } })).text()).toContain("Войти");
    expect(await (await call("/", { headers: { "Accept-Language": "fr" } })).text()).toContain('<html lang="en">');

    const chosen = await call("/servers?arch=arm&lang=ru");
    expect(chosen.status).toBe(303);
    expect(chosen.headers.get("Location")).toBe("/servers?arch=arm");
    expect(chosen.headers.get("Set-Cookie")).toBe("lang=ru; Path=/; Max-Age=31536000; Secure; SameSite=Lax");
    const page = await (await call("/", { cookie: `${cookie}; lang=ru`, headers: { "Accept-Language": "de" } })).text();
    expect(page).toContain('<html lang="ru">');
    expect(page).toContain("Готов начать слежение");
    const unknown = await call("/?lang=xx");
    expect(unknown.headers.get("Location")).toBe("/");
    expect(unknown.headers.get("Set-Cookie")).toBeNull();
    // A path with two leading slashes must not become a link to another site.
    const away = await call("//evil.example/x?lang=en");
    expect(away.headers.get("Location")).toBe("/evil.example/x");
    expect(fake.beyondHome()).toEqual([]);
  });

  it("keeps the history of every search", async () => {
    const cookie = await signIn();
    expect(await (await call("/history", { cookie })).text()).toContain("No search yet.");
    await call("/arm", { cookie, form: { confirm: "yes" } });
    await runDurableObjectAlarm(env.CATCHER.getByName("catcher"));
    clock += 60_000;
    let page = await (await call("/history", { cookie })).text();
    expect(page).toContain('<span class="tag now">watching</span>');
    await call("/disarm", { cookie, form: {} });
    page = await (await call("/history", { cookie })).text();
    expect(page).toContain('<span class="tag off">paused</span>');
    expect(page).toContain("cx43 ≤ 16.00, cax31 ≤ 21.00");
    expect(page).toContain('<td class="num">60 s</td><td class="num">1</td>');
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
    await seed();
    await catcher.arm();
    await runInDurableObject(catcher, (_instance, state) => state.storage.deleteAlarm());
    await worker.scheduled(createScheduledController(), env as Env);
    expect((await catcher.view()).alarmAt).toBe(clock);
  });
});
