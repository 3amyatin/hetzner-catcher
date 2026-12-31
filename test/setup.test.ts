import { listDurableObjectIds, reset, runDurableObjectAlarm } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, describe as suite, vi } from "vitest";
import { loadConfig, Transient } from "../src/catcher";
import { SLIDER_HASH } from "../src/page";
import { runtime } from "../src/runtime";
import { cloud, type Failure, type FakeCloud, LOCATIONS, serverType } from "./fake-cloud";
import { ADMIN_KEY, CONFIG, SETTINGS } from "./helpers";
import { call, signIn } from "./http";
import { bind, catcher, seed, storage } from "./seed";

const original = { ...runtime };
let fake: FakeCloud;
let clock: number;
let cookie: string;

beforeEach(async () => {
  fake = cloud();
  clock = Date.now() + 86_400_000;
  runtime.fetch = fake.fetch;
  runtime.sleep = async () => {};
  runtime.now = () => clock;
  cookie = await signIn();
});

afterEach(async () => {
  Object.assign(runtime, original);
  vi.restoreAllMocks();
  await reset();
});

/** The second form as a browser posts it: every field, the unused ones empty. */
const FORM: [string, string][] = [
  ["name", "target"],
  ["type:cx43", "1"],
  ["cap:cx43", "16.00"],
  ["type:cax31", "2"],
  ["cap:cax31", "21.00"],
  ["location:nbg1", "1"],
  ["location:fsn1", "2"],
  ["location:hel1", "3"],
  ["image", "ubuntu-24.04"],
  ["key", "deploy-key"],
  ["marker", "marker"],
  ["interval", "15"],
  ["daily_report", "on"],
  ["server_details", "on"],
  ["report_time", ""],
  ["time_zone", ""],
  ["overcap_remind", ""],
  ["notify", "telegram"],
  ["telegram_bot_token", "bot-secret"],
  ["telegram_chat_id", "42"],
  ["ntfy_url", ""],
  ["ntfy_token", ""],
  ["pushover_token", ""],
  ["pushover_user", ""],
  ["email_api_token", ""],
  ["email_account_id", ""],
  ["email_from", ""],
  ["email_to", ""],
  ["user_data", "#cloud-config\r\n"],
];

const form = (change: Record<string, string>): [string, string][] => [
  ...FORM.filter(([name]) => !(name in change)),
  ...Object.entries(change),
];

/** A page as a browser shows it: a redirect after a save is followed to the page it leads to. */
const page = async (path: string, posted?: Record<string, string> | [string, string][]): Promise<string> => {
  const response = await call(path, { cookie, form: posted });
  const next = response.headers.get("Location");
  return response.status === 303 && next ? page(next) : response.text();
};

/** The editors that read the project, as one text: what to catch, the new server, notifications, checks. */
const EDITORS = ["/setup/step/2", "/setup/step/4", "/setup/notify", "/setup/step/6"];
const editors = async (cf?: Record<string, string>): Promise<string> => {
  let all = "";
  for (const path of EDITORS) all += await (await call(path, { cookie, cf })).text();
  return all;
};

/**
 * A whole form saved through the editors, each taking its own part, without following where they
 * lead. The notifications go last: before them nothing is in force, so nobody is told of the others.
 */
const saveAll = async (posted: [string, string][]): Promise<void> => {
  for (const path of ["/setup/step/2", "/setup/step/4", "/setup/step/6", "/setup/notify"]) {
    await call(path, { cookie, form: [...posted, ["go", "next"]] });
  }
};
const TESTED = "hetzner-catcher: test message. Notifications arrive here from now on.";

const hetzner = (): string[] => fake.requests.map(([method, path]) => `${method} ${path}`);
const ROUTES: [string, Record<string, string> | undefined][] = [
  ["/setup/step/6", undefined],
  ["/setup/token", undefined],
  ["/setup/step/6", { interval: "30", go: "next" }],
  ["/setup/token", { token: "another-token" }],
  ["/setup/delete", {}],
  ["/setup/steps", undefined],
  ["/setup/step/2", undefined],
  ["/setup/step/4", { name: "other", go: "next" }],
  ["/setup/step/2", { press: "location:add:hel1" }],
];

/** Open while the catcher watches: they read nothing from the Hetzner project. */
const OPEN: [string, Record<string, string> | undefined][] = [
  ["/setup/notify", undefined],
  ["/setup/notify", { notify: "none" }],
  ["/setup/step/7", undefined],
  ["/setup/step/8", undefined],
];

// First in this file: an object that an earlier test created stays listed after the reset.
suite("without a session, or from another site", () => {
  it("answers no setup route, touches no object and asks nobody", async () => {
    for (const [path, posted] of [...ROUTES, ...OPEN]) {
      expect((await call(path, { form: posted })).status).toBe(401);
      expect((await call(path, { form: posted, cookie: "__Host-session=1.abc" })).status).toBe(401);
    }
    expect(await listDurableObjectIds(env.CATCHER)).toHaveLength(0);
    expect(fake.seen).toEqual([]);
  });

  it("refuses a post from another origin, also with a session", async () => {
    for (const [path, posted] of ROUTES.filter((route) => route[1])) {
      expect((await call(path, { cookie, form: posted, origin: "https://evil.example" })).status).toBe(403);
      expect((await call(path, { cookie, form: posted, origin: null })).status).toBe(403);
    }
    expect(await listDurableObjectIds(env.CATCHER)).toHaveLength(0);
    expect(fake.seen).toEqual([]);
  });
});

suite("the setup, from nothing to a passing preflight", () => {
  it("takes the token, offers what the project has, and saves what the catcher reads", async () => {
    let shown = await page("/");
    expect(shown).toContain("Set up what to buy");
    expect(shown).toContain('<a class="btn small main" href="/setup/token">Edit</a>');
    expect(shown).not.toContain('action="/arm"');

    // The wizard begins with the token while none is stored.
    const begin = await call("/setup/steps", { cookie });
    expect(begin.status).toBe(303);
    expect(begin.headers.get("Location")).toBe("/setup/token");
    shown = await page("/setup/token");
    expect(shown).toContain('<h1 class="step-title">Hetzner token</h1>');
    expect(shown).toContain('<form method="post" action="/setup/token">');
    expect(shown).toContain('type="password" name="token"');
    expect(fake.seen).toEqual([]);
    expect((await storage()).settings).toBeUndefined();

    shown = await page("/setup/token", { token: " hetzner-secret " });
    // The wizard goes on with its second step: what to catch, a recommended type marked.
    expect(shown).toContain('<h1 class="step-title">What to catch</h1>');
    expect(shown).toContain('<form method="post" action="/setup/step/2"');
    expect(shown).toContain("Recommended: cheapest");
    expect(hetzner()).toEqual([
      "GET /pricing",
      "GET /server_types",
      "GET /ssh_keys",
      "GET /servers",
      "GET /images",
      "GET /locations",
    ]);
    expect(await storage()).toMatchObject({
      settings: { HETZNER_CATCHER_HCLOUD_TOKEN: "hetzner-secret", HETZNER_CATCHER_CURRENCY: "EUR" },
    });
    shown = await editors();
    for (const offered of [
      'value="type:add:cx43"',
      'value="type:add:cax31"',
      'value="location:add:hel1"',
      'name="image" value="ubuntu-24.04" checked><span>ubuntu-24.04 ★</span>',
      'name="key" value="deploy-key"',
      'name="marker" value="" checked><span>none</span>',
      'name="marker" value="marker">',
      'value="https://ntfy.sh/hetzner-catcher-',
      "net in EUR",
      "sold out",
    ]) {
      expect(shown).toContain(offered);
    }
    // Nothing was saved in the editors yet, so there is nothing to complain about.
    expect(shown).not.toContain('class="notice no"');

    fake.requests = [];
    await saveAll(FORM);
    shown = await page("/?saved=notify");
    expect(shown).toContain("The notifications are saved.");
    // A first search is tested before it can start.
    expect(shown).toContain('action="/preflight"');
    expect(shown).toContain("cx43 up to 16.00, cax31 up to 21.00");
    expect(hetzner().filter((call) => call !== "GET /locations" && call !== "GET /servers")).toEqual([]);
    const { settings } = await storage();
    expect(settings).toEqual(SETTINGS);
    expect(loadConfig(settings ?? {})).toEqual({ config: CONFIG });
    // Until here the catcher only read, and sent nothing but the test of the new channel.
    expect(fake.messages).toEqual([TESTED]);

    expect(await page("/preflight", {})).toContain("Test passed.");
    expect(fake.messages).toEqual([TESTED, "Hetzner catcher preflight: notifications work."]);
    expect(fake.orders()).toEqual([]);
  });

  it("proposes the time zone of the browser until one is stored, and those of the locations", async () => {
    await seed({ HETZNER_CATCHER_INTERVAL: undefined });
    const at = async (timezone?: string): Promise<string> =>
      (await call("/setup/step/6", { cookie, cf: timezone ? { timezone } : undefined })).text();
    const proposed = await at("Europe/Paris");
    expect(proposed).toContain('name="time_zone" value="Europe/Paris" checked><span>Europe/Paris, your browser</span>');
    for (const zone of ["", "Europe/Berlin", "Europe/Helsinki"]) {
      expect(proposed).toContain(`name="time_zone" value="${zone}">`);
    }
    expect(proposed).toContain('name="report_time" value=""');
    expect(await at()).toContain('name="time_zone" value="" checked><span>UTC</span>');
    // After a save without a zone, UTC stays chosen whatever the browser's place.
    await seed({ HETZNER_CATCHER_INTERVAL: "15" });
    const saved = await at("Europe/Paris");
    expect(saved).toContain('name="time_zone" value="" checked>');
    expect(saved).toContain('name="time_zone" value="Europe/Paris">');
    await seed({ HETZNER_CATCHER_TIME_ZONE: "Asia/Tokyo", HETZNER_CATCHER_REPORT_TIME: "07:30" });
    const stored = await at("Europe/Paris");
    expect(stored).toContain('name="time_zone" value="Asia/Tokyo" checked>');
    expect(stored).toContain('name="report_time" value="07:30"');
    // The full list is behind "another zone", and what is chosen there wins.
    expect(stored).toContain('<summary>Another zone</summary><select name="time_zone_other">');
    await call("/setup/step/6", {
      cookie,
      form: { interval: "15", time_zone: "Europe/Berlin", time_zone_other: "America/Chicago", go: "next" },
    });
    expect((await storage()).settings?.HETZNER_CATCHER_TIME_ZONE).toBe("America/Chicago");
    await call("/setup/step/6", {
      cookie,
      form: { interval: "15", time_zone: "Europe/Berlin", time_zone_other: "", go: "next" },
    });
    expect((await storage()).settings?.HETZNER_CATCHER_TIME_ZONE).toBe("Europe/Berlin");
  });

  it("chooses with buttons: no dropdown in the editors but the full list of time zones", async () => {
    await seed();
    const selects = [...(await editors()).matchAll(/<select name="([^"]+)"/g)].map(([, name]) => name);
    expect(selects).toEqual(["time_zone_other"]);
  });

  it("shows the stored choices again, and no stored secret", async () => {
    await seed({
      HETZNER_CATCHER_NTFY_URL: "https://ntfy.example/quiet-topic",
      HETZNER_CATCHER_NTFY_TOKEN: "tk_x",
      HETZNER_CATCHER_PUSHOVER_USER: "quietuserquietuserquietuser123",
    });
    fake.types.set("cx23", serverType("cx23", "x86", "4.4900", LOCATIONS));
    const shown = await editors();
    expect(hetzner()).toHaveLength(15);
    for (const kept of [
      'name="name" value="target"',
      '<input type="hidden" name="type:cx43" value="1">',
      '<input type="hidden" name="type:cax31" value="2">',
      'name="cap:cx43" value="16.00"',
      'value="type:add:cx23">+ cx23 <span class="small">8 vCPU, 16 GB RAM, 160 GB disk, x86 · 4.49</span>',
      '<input type="hidden" name="location:hel1" value="3">',
      'name="image" value="ubuntu-24.04" checked>',
      'name="marker" value="marker" checked>',
      'name="key" value="deploy-key" checked',
      'name="notify" value="telegram" checked',
      'name="telegram_chat_id" value="42"',
      'name="interval" value="15"',
      'name="daily_report" value="on" checked',
      'name="server_details" value="on" checked',
      'name="overcap_remind" value=""',
      'name="remove:ntfy_token"',
      'name="remove:user_data"',
      'name="notify" value="pushover"',
      'placeholder="saved: leave empty to keep it"',
    ]) {
      expect(shown).toContain(kept);
    }
    for (const secret of [
      CONFIG.token,
      "bot-secret",
      "quiet-topic",
      "tk_x",
      "quietuser",
      "cloud-config",
      "https://ntfy.sh/",
    ]) {
      expect(shown).not.toContain(secret);
    }
  });

  it("offers a stored choice that the project no longer has, so that saving does not drop it", async () => {
    await seed({ HETZNER_CATCHER_IMAGE: "rocky-10", HETZNER_CATCHER_PROJECT_MARKER: "gone" });
    fake.sshKeys = [];
    const shown = await page("/setup/step/4");
    expect(shown).toContain('name="image" value="rocky-10" checked>');
    expect(shown).toContain('name="marker" value="gone" checked>');
    expect(shown).toContain("This project has no SSH key yet.");
  });

  it("stores a form that is not usable yet and lists what is wrong, in the words of the catcher", async () => {
    await page("/setup/token", { token: "hetzner-secret" });
    let shown = await page("/setup/step/4", form({ name: "Not A Name", go: "next" }));
    expect(shown).toContain("Saved, but this is not complete yet: The name must be a lowercase hostname, like web-2.");
    expect(shown).not.toContain("HETZNER_CATCHER_");
    expect(shown).toContain('name="name" value="Not A Name"');
    shown = await page("/setup/step/2", form({ "cap:cx43": "", go: "next" }));
    expect(shown).toContain("Every type needs a limit: a price like 4.99.");
    expect((await storage()).settings).toMatchObject({ HETZNER_CATCHER_NAME: "Not A Name" });

    const status = await page("/");
    expect(status).toContain("HETZNER_CATCHER_NAME is not a lowercase hostname");
    expect(status).toContain('<span class="fail">The name must be a lowercase hostname, like web-2.</span>');
    expect(status).not.toContain('action="/arm"');
  });

  it("refuses the editors before the token", async () => {
    const shown = await page("/setup/step/4", form({ go: "next" }));
    expect(shown).toContain("Enter the Hetzner API token first.");
    expect(shown).toContain('<h1 class="step-title">Hetzner token</h1>');
    expect((await storage()).settings).toBeUndefined();
    expect(fake.seen).toEqual([]);
  });

  it("knows no other setup path", async () => {
    expect((await call("/setup/other", { cookie })).status).toBe(404);
    expect((await call("/setup/other", { cookie, form: {} })).status).toBe(404);
    expect((await call("/setup/delete", { cookie })).status).toBe(404);
    expect((await call("/setupx", { cookie })).status).toBe(404);
    // All settings had a page of their own, and the locations an editor of their own: both lead on.
    for (const [path, to] of [
      ["/setup", "/"],
      ["/setup/step/3", "/setup/step/2"],
    ]) {
      const response = await call(path as string, { cookie });
      expect([response.status, response.headers.get("Location")]).toEqual([303, to]);
    }
    expect((await call("/setup", { cookie, form: FORM })).headers.get("Location")).toBe("/");
    expect((await call("/setup/step/3", { cookie, form: {} })).status).toBe(404);
  });
});

suite("the token", () => {
  it("is not stored when Hetzner refuses it", async () => {
    fake.failures = { "GET /pricing": [401, "unauthorized"] };
    const shown = await page("/setup/token", { token: "refused-token" });
    expect(shown).toContain("Hetzner refused the token: 401 unauthorized.");
    expect(shown).toContain('<h1 class="step-title">Hetzner token</h1>');
    expect(shown).not.toContain("refused-token");
    expect((await storage()).settings).toBeUndefined();
    expect(hetzner()).toEqual(["GET /pricing"]);
  });

  it("is not stored when Hetzner cannot be reached or answers nonsense", async () => {
    fake.failures = { "GET /pricing": new Transient("network: TimeoutError") };
    expect(await page("/setup/token", { token: "some-token" })).toContain("Hetzner could not be reached: network");
    fake.failures = { "GET /pricing": '{"pricing": {"currency": "some-token"}}' };
    const shown = await page("/setup/token", { token: "some-token" });
    expect(shown).toContain("The token could not be checked: unexpected MalformedAnswer.");
    expect(shown).not.toContain("some-token");
    expect((await storage()).settings).toBeUndefined();
  });

  it("is not sent anywhere when it cannot be a token", async () => {
    for (const token of ["", "two words", "line\nbreak"]) {
      expect(await page("/setup/token", { token })).toContain("That is not a token");
    }
    expect((await call("/setup/token", { cookie, form: {} })).status).toBe(200);
    expect(fake.seen).toEqual([]);
  });

  it("can be replaced, and the other settings stay", async () => {
    await seed();
    expect(await page("/setup/token")).toContain('<h1 class="step-title">Hetzner token</h1>');
    const shown = await page("/setup/token", { token: "second-token" });
    expect(shown).toContain("Your account is billed in EUR.");
    expect(shown).not.toContain("were removed");
    expect((await storage()).settings).toEqual({ ...SETTINGS, HETZNER_CATCHER_HCLOUD_TOKEN: "second-token" });
  });

  it("takes the highest prices along only within one currency", async () => {
    await seed();
    fake.currency = "USD";
    const shown = await page("/setup/token", { token: "second-token" });
    expect(shown).toContain("Your account is billed in USD. The highest prices were in EUR and were removed");
    expect(await page("/")).toContain("TYPES is missing");
    const { HETZNER_CATCHER_TYPES: _prices, ...rest } = SETTINGS;
    expect((await storage()).settings).toEqual({
      ...rest,
      HETZNER_CATCHER_HCLOUD_TOKEN: "second-token",
      HETZNER_CATCHER_CURRENCY: "USD",
    });
    expect((await catcher().arm()).ok).toBe(false);
  });

  it("is asked for again when Hetzner refuses the stored one", async () => {
    await seed();
    fake.failures = { "GET /server_types": [401, "unauthorized"] };
    const shown = await page("/setup/step/2");
    expect(shown).toContain("Hetzner refuses the stored token: 401 unauthorized. Enter a new one.");
    expect(shown).toContain('<h1 class="step-title">Hetzner token</h1>');
    expect((await storage()).settings).toEqual(SETTINGS);
  });

  it("stays when the project cannot be read, and nothing is changed", async () => {
    await seed();
    const failures: [Failure, string][] = [
      [[503, "service_error"], "503 service_error"],
      [new TypeError("boom"), "network: TypeError"],
      ["<html>", "200 with an unreadable body"],
      ['{"keys": []}', "unexpected MalformedAnswer"],
    ];
    for (const [failure, text] of failures) {
      fake.failures = { "GET /ssh_keys": failure };
      const response = await call("/setup/step/4", { cookie });
      expect(response.status).toBe(502);
      const shown = await response.text();
      expect(shown).toContain(`The project could not be read from Hetzner: ${text}. Nothing was changed.`);
    }
    expect((await storage()).settings).toEqual(SETTINGS);
  });
});

suite("secrets", () => {
  it("are in the stored settings and nowhere else", async () => {
    const logged = vi.spyOn(console, "log");
    const pages: string[] = [await page("/setup/token", { token: "MARKED-hetzner" })];
    await saveAll(
      form({
        telegram_bot_token: "MARKED-bot",
        ntfy_url: "https://ntfy.example/MARKED-topic",
        ntfy_token: "MARKED-ntfy",
        pushover_token: "MARKED-pushover",
        pushover_user: "MARKED-pushuser",
        email_api_token: "MARKED-email",
        user_data: "#cloud-config\n# MARKED-userdata\n",
      }),
    );
    pages.push(await editors());
    for (const path of ["/", "/setup/token", "/status.json"]) pages.push(await page(path));
    pages.push(await page("/preflight", {}));
    pages.push(await page("/arm", { confirm: "yes" }));
    fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
    fake.actionStatus = "running";
    expect(await runDurableObjectAlarm(catcher())).toBe(true);
    pages.push(await page("/"), await editors(), await page("/status.json"));

    const stored = await storage();
    expect(stored.state?.phase).toBe("bought");
    expect(fake.messages.length).toBeGreaterThan(2);
    const everything = JSON.stringify([
      pages,
      await catcher().view(),
      stored.state,
      stored.events,
      logged.mock.calls,
      fake.messages,
    ]);
    expect(everything).not.toContain("MARKED");
    expect(everything).not.toContain(ADMIN_KEY);
    for (const secret of ["hetzner", "bot", "topic", "ntfy", "pushover", "pushuser", "email", "userdata"]) {
      expect(JSON.stringify(stored.settings)).toContain(`MARKED-${secret}`);
    }
    // The token went to Hetzner only, the bot token to Telegram only.
    for (const { url, headers } of fake.seen) {
      const sent = url + JSON.stringify(headers);
      if (sent.includes("MARKED-hetzner")) expect(url).toMatch(/^https:\/\/api\.hetzner\.cloud\//);
      if (sent.includes("MARKED-bot")) expect(url).toMatch(/^https:\/\/api\.telegram\.org\//);
      expect(sent).not.toMatch(/MARKED-(topic|ntfy|pushover|pushuser|email|userdata)/);
    }
  });

  it("stay as stored when their fields are left empty, and go when asked", async () => {
    await seed({ HETZNER_CATCHER_NTFY_TOKEN: "tk_x" });
    await saveAll(form({ telegram_bot_token: "", user_data: "" }));
    expect((await storage()).settings).toEqual({ ...SETTINGS, HETZNER_CATCHER_NTFY_TOKEN: "tk_x" });
    await saveAll(form({ telegram_bot_token: "", user_data: "", "remove:ntfy_token": "yes" }));
    expect((await storage()).settings).toEqual(SETTINGS);
    await saveAll(form({ telegram_bot_token: "", "remove:user_data": "yes" }));
    expect((await storage()).settings).not.toHaveProperty("HETZNER_CATCHER_USER_DATA");
  });

  it("store user data with LF line ends", async () => {
    await seed();
    await page("/setup/step/6", form({ user_data: "#cloud-config\r\npackages:\r\n  - htop\r\n" }));
    expect((await storage()).settings?.HETZNER_CATCHER_USER_DATA).toBe("#cloud-config\npackages:\n  - htop\n");
  });
});

suite("while the catcher runs", () => {
  async function refusesEverything(): Promise<void> {
    const before = fake.seen.length;
    const { settings } = await storage();
    for (const [path, posted] of ROUTES) {
      const response = await call(path, { cookie, form: posted });
      expect(response.status).toBe(409);
      expect(await response.text()).toContain("Pause first");
    }
    expect(await catcher().setup()).toEqual({ step: "locked" });
    for (const answer of [
      await catcher().setupToken("another-token"),
      await catcher().saveStep(4, { name: ["other"] }),
      await catcher().deleteSettings(),
    ]) {
      expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("Pause first") });
    }
    expect((await storage()).settings).toEqual(settings);
    expect(fake.seen).toHaveLength(before);
    // No button leads into an editor, except the notifications while the catcher only watches.
    const status = await page("/");
    expect(status).not.toMatch(/class="btn[^"]*" href="\/setup\/(?!notify)/);
    expect(status).not.toContain('action="/setup/delete"');
  }

  beforeEach(() => seed());

  it("refuses every setup route while it is armed", async () => {
    await catcher().arm();
    await refusesEverything();
    expect(await runDurableObjectAlarm(catcher())).toBe(true);
    await refusesEverything();
  });

  it("stores nothing when it was armed while Hetzner or Telegram was asked", async () => {
    const { settings } = await storage();
    for (const [asked, save] of [["/pricing", () => catcher().setupToken("another-token")]] as const) {
      fake.updates = [{ message: { chat: { id: 4711 } } }];
      runtime.fetch = async (url, init) => {
        if (url.endsWith(asked)) expect(await catcher().arm()).toMatchObject({ ok: true });
        return fake.fetch(url, init);
      };
      expect(await save()).toMatchObject({ ok: false, message: expect.stringContaining("Pause first") });
      expect((await storage()).settings).toEqual(settings);
      expect((await storage()).state?.phase).toBe("armed");
      runtime.fetch = fake.fetch;
      await catcher().disarm();
    }
  });

  it("refuses every setup route during a rehearsal", async () => {
    await catcher().rehearse();
    await refusesEverything();
  });

  it("refuses every setup route while a create action is followed, and opens up afterwards", async () => {
    await catcher().arm();
    fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
    fake.actionStatus = "running";
    expect(await runDurableObjectAlarm(catcher())).toBe(true);
    expect((await catcher().view()).state).toMatchObject({ phase: "bought", follow: { id: 5 } });
    await refusesEverything();

    fake.actionStatus = "success";
    expect(await runDurableObjectAlarm(catcher())).toBe(true);
    const status = await page("/");
    expect(status).toContain("The Hetzner token was deleted; your other settings are kept for the next search.");
    expect(status).toContain('<a class="btn small main" href="/setup/token">Edit</a>');
    expect((await call("/setup/step/4", { cookie })).status).toBe(200);
  });
});

suite("settings that block the catcher", () => {
  async function blocked(text: string): Promise<void> {
    const status = await page("/");
    expect(status).toContain(text);
    expect(status).not.toContain('action="/arm"');
    for (const action of ["arm", "preflight", "rehearsal"]) {
      expect(await page(`/${action}`, { confirm: "yes" })).toContain("not complete yet");
    }
    expect(await catcher().view()).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(fake.beyondHome()).toEqual([]);
  }

  it("blocks while there are none", async () => {
    await blocked("Set up what to buy");
  });

  it("blocks while they are invalid", async () => {
    await seed({ HETZNER_CATCHER_TYPES: "cx43" });
    await blocked("HETZNER_CATCHER_TYPES needs pairs");
  });

  it("blocks while an old secret is still on the Worker, and reads none of them", async () => {
    await seed();
    await bind({ HETZNER_CATCHER_NAME: "from-the-worker", HETZNER_CATCHER_HCLOUD_TOKEN: "old-worker-secret" });
    await blocked("HETZNER_CATCHER_NAME is still set on the Worker and is no longer read: delete it there");
    const status = await page("/");
    expect(status).toContain("HETZNER_CATCHER_HCLOUD_TOKEN is still set on the Worker");
    expect(status).not.toContain("from-the-worker");
    expect(status).not.toContain("old-worker-secret");
    expect(status).toContain(
      "An old setting is still set on the Worker: Technical details on the Catcher page say which.",
    );
  });

  it("names an old secret also before the setup", async () => {
    await bind({ HETZNER_CATCHER_NAME: "from-the-worker" });
    const status = await page("/");
    expect(status).toContain("HETZNER_CATCHER_NAME is still set on the Worker");
    expect(status).toContain('<a class="btn small main" href="/setup/token">Edit</a>');
  });
});

suite("deleting and changing", () => {
  it("deletes every setting on request", async () => {
    await seed();
    await catcher().preflight();
    expect(await page("/")).toContain('action="/setup/delete"');
    const unticked = await page("/setup/delete", {});
    expect(unticked).toContain("Tick the box to confirm.");
    expect((await storage()).settings).toBeDefined();
    const shown = await page("/setup/delete", { confirm: "yes" });
    expect(shown).toContain("Settings deleted, the Hetzner token included.");
    expect(shown).toContain("Set up what to buy");
    const stored = await storage();
    expect(stored.settings).toBeUndefined();
    expect(stored.state?.report).toBeUndefined();
    expect(JSON.stringify(stored.events)).toContain("settings deleted");
    expect(await page("/setup/delete", { confirm: "yes" })).toContain("There are no settings to delete.");
  });

  it("forgets what was checked against the old settings", async () => {
    await seed();
    await catcher().preflight();
    expect((await catcher().view()).state.report).toMatchObject({ passed: true });
    await page("/setup/step/6", form({ user_data: "", interval: "30" }));
    const view = await catcher().view();
    expect(view.state.report).toBeUndefined();
    expect(view.events[0]?.line).toBe("settings saved");
    expect(view.settings.shown?.rows).toContainEqual({ name: "Poll interval", value: "30 s" });
  });

  it("tells the channel that was in force, once", async () => {
    await seed();
    fake.messages = [];
    let shown = await page("/setup/step/4", form({ name: "other", go: "next" }));
    expect(shown).toContain("Saved. The telegram channel that was in force was told.");
    expect(fake.messages).toEqual(["hetzner-catcher: the settings were changed on the status page."]);

    // Nothing is in force any more, so nobody is told.
    await page("/setup/notify", { notify: "none", telegram_chat_id: "42", go: "next" });
    const told = fake.messages.length;
    shown = await page("/setup/step/4", form({ name: "target", go: "next" }));
    expect(shown).toContain("The new server is saved.");
    expect(fake.messages).toHaveLength(told);

    // Saved again as they are: nothing changed, so nobody is told.
    shown = await page("/setup/step/4", form({ go: "next" }));
    expect(shown).toContain("The new server is saved.");
    expect(fake.messages).toHaveLength(told);
    expect((await catcher().view()).events[0]?.line).toBe("settings saved, unchanged");

    await seed(SETTINGS);
    fake.notifyStatus = 500;
    const before = fake.beyondHome().length;
    shown = await page("/setup/token", { token: "second-token" });
    expect(shown).toContain("The telegram channel that was in force could not be told.");
    // The token check and one attempt to tell: the notice is shown on the Catcher page, whose server list is not counted.
    expect(fake.beyondHome()).toHaveLength(before + 2);
  });
});

suite("the chat of the bot", () => {
  it("is not asked for when no bot token is known", async () => {
    await seed();
    fake.updates = [{ message: { chat: { id: 4711 } } }];
    const before = fake.seen.length;
    const shown = await page("/setup/notify", {
      notify: "telegram",
      telegram_bot_token: "",
      "remove:telegram_bot_token": "yes",
      telegram_chat_id: "",
      find: "chat",
    });
    expect(shown).toContain('<h1 class="step-title">Notifications</h1>');
    expect(shown).not.toContain('value="4711"');
    expect(fake.seen).toHaveLength(before);
  });
});

suite("every page of the setup", () => {
  it("has no script and the same protective headers", async () => {
    await seed();
    const responses = [await call("/setup/token", { cookie })];
    for (const path of EDITORS) responses.push(await call(path, { cookie }));
    responses.push(await call("/setup/step/2", { cookie, form: { press: "location:add:hel1" } }));
    responses.push(await call("/setup/step/6", { cookie, form: [...FORM, ["go", "next"]] }));
    responses.push(await call("/setup/delete", { cookie, form: { confirm: "yes" } }));
    await seed(SETTINGS);
    await catcher().rehearse();
    responses.push(await call("/setup/step/4", { cookie }));
    for (const response of responses) {
      expect(response.headers.get("Content-Security-Policy")).toBe(
        `default-src 'none'; script-src '${SLIDER_HASH}'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      );
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const shown = await response.text();
      expect(shown).not.toContain("<script");
      expect(shown).not.toMatch(/\son[a-z]+\s*=/i);
      expect(shown).not.toContain("javascript:");
    }
  });

  it("saves on Enter, keeps the find button second, and takes a field of any name", async () => {
    await seed();
    for (const path of EDITORS) {
      const shown = await page(path);
      const form = shown.slice(shown.indexOf(`<form method="post" action="${path}"`));
      const buttons = [...form.matchAll(/<button[^>]*>/g)].map(([tag]) => tag);
      expect(buttons[0]).toBe('<button class="enter" tabindex="-1" aria-hidden="true" name="go" value="next">');
    }
    expect(await page("/setup/notify")).toContain('<button class="btn small" name="find" value="chat">');
    const response = await call("/setup/step/4", { cookie, form: [...FORM, ["__proto__", "x"], ["go", "next"]] });
    expect(response.status).toBe(303);
    expect((await storage()).settings).toEqual(SETTINGS);
  });

  it("escapes what the project and the owner supply", async () => {
    await seed({ HETZNER_CATCHER_NAME: '"><b>x', HETZNER_CATCHER_TELEGRAM_CHAT_ID: "<i>" });
    fake.sshKeys = ['key"><img src=x>'];
    fake.addServer("<u>server</u>");
    const shown = await editors();
    for (const raw of ["<b>x", "<i>", "<img", "<u>"]) expect(shown).not.toContain(raw);
    expect(shown).toContain("&#60;u&#62;server&#60;/u&#62;");
  });
});

suite("the server list and the catch list", () => {
  it("asks for the token before it reads anything", async () => {
    const shown = await page("/servers");
    expect(shown).toContain('href="/setup/token"');
    expect(fake.seen).toEqual([]);
    expect(await catcher().catchList("cx43", true)).toMatchObject({
      ok: false,
      message: "Enter the Hetzner API token first.",
    });
  });

  it("lists every type in every location with GET requests only", async () => {
    await seed();
    const shown = await (await call("/servers?location=hel1&lang=en", { cookie })).text();
    expect(hetzner()).toEqual([]);
    const listed = await page("/servers?location=hel1");
    expect(hetzner()).toEqual(["GET /server_types", "GET /locations", "GET /servers"]);
    expect(listed).toContain("Helsinki, FI");
    expect(listed).toContain('<tr class="watched"><td class="lead"><b class="mono">cx43</b>');
    expect(listed.slice(listed.indexOf("What Hetzner offers"))).not.toContain('<span class="mono">nbg1</span>');
    expect(shown).toBe("");
  });

  it("adds a type with today's price as its limit and its location, removes it again, and keeps the filters", async () => {
    await seed({ HETZNER_CATCHER_LOCATIONS: "fsn1" });
    fake.types.set("cx23", serverType("cx23", "x86", "4.491", ["nbg1", "fsn1"]));
    fake.messages = [];
    expect(await page("/servers")).toContain(
      '<input type="hidden" name="type" value="cx23"><input type="hidden" name="location" value="nbg1">',
    );
    let shown = await page("/servers/add", { type: "cx23", location: "nbg1", back: "?arch=x86" });
    expect(shown).toContain(
      "cx23 is added, up to 4.50 EUR per month, and nbg1 is added to your locations. Change both under What to catch.",
    );
    expect(shown).toContain("The telegram channel that was in force was told.");
    expect(shown).toContain('<input type="hidden" name="back" value="?arch=x86">');
    expect(shown).toContain('<a href="/setup/step/2">Order the catch list and set its limits</a>');
    expect((await storage()).settings).toMatchObject({
      HETZNER_CATCHER_TYPES: "cx43=16.00,cax31=21.00,cx23=4.50",
      HETZNER_CATCHER_LOCATIONS: "fsn1,nbg1",
    });
    // A type on the list already changes nothing, wherever it is added from.
    expect(await catcher().catchList("cx23", true, "fsn1")).toMatchObject({
      message: "cx23 is already on the catch list.",
    });
    expect(await catcher().catchList("nope", true, "fsn1")).toMatchObject({
      message: "Hetzner offers no type nope that can be ordered.",
    });
    expect(await catcher().catchList("cax31", false)).toMatchObject({ ok: true });
    expect(await catcher().catchList("cax31", true, "mars1")).toMatchObject({
      ok: false,
      message: "Hetzner offers no cax31 in mars1.",
    });
    expect(await catcher().catchList("cax31", true, "fsn1")).toMatchObject({
      message: expect.stringContaining(
        "cax31 is added, up to 20.99 EUR per month; fsn1 is among your locations already. Change the limit under What to catch.",
      ),
    });
    expect((await storage()).settings?.HETZNER_CATCHER_LOCATIONS).toBe("fsn1,nbg1");

    shown = await page("/servers/remove", { type: "cx43", back: "https://evil.example/" });
    expect(shown).toContain("cx43 is off the catch list.");
    expect(shown).toContain('<input type="hidden" name="back" value="">');
    expect(await catcher().catchList("cx43", false)).toMatchObject({ message: "cx43 is not on the catch list." });
    await catcher().catchList("cx23", false);
    expect(await catcher().catchList("cax31", false)).toMatchObject({
      ok: false,
      message: "cax31 is the only type on the catch list: add another before removing it.",
    });
    expect((await storage()).settings?.HETZNER_CATCHER_TYPES).toBe("cax31=20.99");
  });

  it("empties the catch list after a confirmation, keeps the view, and lets a type be added again", async () => {
    await seed();
    fake.types.set("cx23", serverType("cx23", "x86", "4.49", ["nbg1"]));
    let shown = await page("/servers/clear", { back: "?hide=traffic" });
    expect(shown).toContain("Tick the box to confirm.");
    expect((await storage()).settings?.HETZNER_CATCHER_TYPES).toBe("cx43=16.00,cax31=21.00");

    fake.messages = [];
    shown = await page("/servers/clear", { confirm: "yes", back: "?hide=traffic" });
    expect(shown).toContain("The catch list is empty now.");
    expect(shown).toContain("The telegram channel that was in force was told.");
    expect(shown).toContain('<a class="switch" href="/servers" role="switch" aria-checked="false">Traffic</a>');
    expect(shown).not.toContain('action="/servers/clear"');
    expect((await storage()).settings).not.toHaveProperty("HETZNER_CATCHER_TYPES");
    expect(await catcher().arm()).toMatchObject({ ok: false });
    expect(await catcher().clearCatchList()).toMatchObject({ message: "The catch list is already empty." });

    expect(await catcher().catchList("cx23", true, "nbg1")).toMatchObject({ ok: true });
    expect((await storage()).settings?.HETZNER_CATCHER_TYPES).toBe("cx23=4.49");
  });

  it("does not empty the catch list while the catcher watches", async () => {
    await seed();
    await catcher().arm();
    expect(await page("/servers/clear", { confirm: "yes" })).toContain("Pause first");
    expect((await storage()).settings?.HETZNER_CATCHER_TYPES).toBe("cx43=16.00,cax31=21.00");
  });

  it("counts the checks of the running search in the history", async () => {
    await seed();
    await catcher().arm();
    await runDurableObjectAlarm(catcher());
    await runDurableObjectAlarm(catcher());
    const { polls } = (await catcher().view()).state;
    expect(polls).toBeGreaterThan(0);
    expect((await catcher().history())[0]).toMatchObject({ outcome: "watching", polls });
  });

  it("does not bring back settings that were deleted while Hetzner was asked", async () => {
    await seed();
    fake.types.set("cx23", serverType("cx23", "x86", "4.49", ["nbg1"]));
    const fetch = runtime.fetch;
    runtime.fetch = async (url, init) => {
      if (String(url).includes("/server_types")) await catcher().deleteSettings();
      return fetch(url, init);
    };
    expect(await catcher().catchList("cx23", true, "nbg1")).toMatchObject({
      ok: false,
      message: "Enter the Hetzner API token first.",
    });
    expect((await storage()).settings).toBeUndefined();
  });

  it("changes nothing while the catcher watches, and says why Hetzner could not be read", async () => {
    await seed();
    await catcher().arm();
    expect(await page("/servers")).toContain('disabled title="Pause first"');
    expect(await catcher().catchList("cx23", true)).toMatchObject({
      ok: false,
      message: expect.stringContaining("Pause first"),
    });
    await catcher().disarm();
    fake.failures = { "GET /locations": new Transient("network: TimeoutError") };
    expect(await page("/servers")).toContain("The server list could not be read from Hetzner: network: Transient.");
    fake.types.set("cx23", serverType("cx23", "x86", "4.49", ["nbg1"]));
    expect(await catcher().catchList("cx23", true, "nbg1")).toMatchObject({ ok: true });
    fake.failures = { "GET /server_types": [401, "unauthorized"] };
    expect(await page("/servers")).toContain("Hetzner refuses the stored token: 401 unauthorized.");
    expect(await catcher().catchList("cx33", true)).toMatchObject({
      message: expect.stringContaining("401 unauthorized"),
    });
    fake.failures = { "GET /server_types": new Error("boom") };
    expect(await page("/servers")).toContain("could not be read from Hetzner: network: Error.");
    expect(await catcher().catchList("cx33", true)).toMatchObject({
      message: expect.stringContaining("network: Error"),
    });
    expect((await call("/servers/other", { cookie })).status).toBe(404);
    expect((await call("/servers/other", { cookie, form: {} })).status).toBe(404);
  });

  it("fills the next search from the last one after a purchase", async () => {
    await seed();
    await catcher().arm();
    fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
    await runDurableObjectAlarm(catcher());
    await runDurableObjectAlarm(catcher());
    expect((await catcher().view()).state.phase).toBe("bought");
    let shown = await page("/setup/step/4");
    expect(shown).toContain("Your earlier choices are kept.");
    shown = await page("/setup/token", { token: "hetzner-secret" });
    // Everything else is kept, so the token was the only item left: the editor leads home.
    expect(shown).toContain("The Hetzner token is saved.");
    shown = await editors();
    expect(shown).toContain('name="name" value="target-2"');
    expect(shown).toContain('name="cap:cx43" value="16.00"');
    const history = await page("/history");
    expect(history).toContain('<span class="tag ok">bought</span>');
  });

  it("lists the project's servers on the Catcher page, the purchase marked, and reads nothing while watching", async () => {
    await seed();
    let home = await page("/");
    expect(home).toContain('<section class="card" id="yours"><h2>Your servers</h2>');
    expect(home).toContain('<table class="cards plain">');
    expect(home).toContain('<td class="lead"><b class="mono">marker</b></td>');
    expect(home).not.toContain("caught by the catcher");
    expect(home).not.toContain("Recent searches");
    // The server list moved here: Servers shows the offers only.
    expect(await page("/servers")).not.toContain("Your servers");

    await catcher().arm();
    fake.requests = [];
    home = await page("/");
    expect(home).toContain("They are read from Hetzner again once the catcher is paused");
    expect(hetzner()).toEqual([]);
    expect(home).toContain("Recent searches");

    fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
    await runDurableObjectAlarm(catcher());
    await runDurableObjectAlarm(catcher());
    expect((await catcher().view()).state.phase).toBe("bought");
    // The token is deleted after a purchase: the purchase is shown from the history.
    const marked =
      /<b class="mono">target<\/b><div><span class="tag now">caught by the catcher<\/span><\/div><\/td><td class="mono">cx43<\/td>/;
    home = await page("/");
    expect(home).toMatch(marked);
    expect(home).toContain("The other servers of the project are listed once a Hetzner token is saved.");
    expect(home).not.toContain('<b class="mono">marker</b>');
    expect(home).toContain('<a href="/history">Every search and every purchase in History</a>');
    expect(home).toContain('<a href="/history#bought-1">target: cx43 in nbg1</a>');
    expect(home).toContain('<span class="tag ok">bought</span>');
    await page("/setup/token", { token: "hetzner-secret" });
    home = await page("/");
    expect(home).toMatch(marked);
    expect(home).toContain('<td class="lead"><b class="mono">marker</b></td>');
    expect(home).not.toContain("once a Hetzner token is saved");

    fake.failures = { "GET /servers": new Transient("network: TimeoutError") };
    home = await page("/");
    expect(home).toContain("Your servers could not be read from Hetzner: network: Transient.");
    expect(home).toMatch(marked);
    fake.failures = { "GET /locations": [401, "unauthorized"] };
    expect(await page("/")).toContain("Your servers could not be read from Hetzner: 401 unauthorized.");
  });
});

suite("the wizard, one step per page", () => {
  const go = async (path: string, posted: Record<string, string> | [string, string][]): Promise<string | null> => {
    const response = await call(path, { cookie, form: posted });
    expect(response.status).toBe(303);
    return response.headers.get("Location");
  };
  const stored = async (): Promise<Record<string, string>> => (await storage()).settings ?? {};

  it("walks from the token to the start, and every step saves only its own settings", async () => {
    let shown = await page("/setup/token", { token: "hetzner-secret" });
    expect(shown).toContain('<h1 class="step-title">What to catch</h1>');
    expect(shown).toContain('<p class="back"><a href="/">← Catcher</a></p>');
    expect(shown).toContain('<a class="btn" href="/">Cancel</a>');
    // No type is in stock: the cheapest, cx43, is recommended.
    expect(shown).toContain(
      'cx43 <span class="small">8 vCPU, 16 GB RAM, 160 GB disk, x86 · 15.99 · sold out</span> <span class="tag now">Recommended: cheapest</span>',
    );
    expect(shown).toContain("No type yet: add at least one.");
    expect(shown).toContain("No location yet: add at least one.");
    // Enter presses Save, not Cancel or a button of the lists.
    expect(shown.slice(shown.indexOf('action="/setup/step/2"')).match(/<button[^>]*>/)?.[0]).toBe(
      '<button class="enter" tabindex="-1" aria-hidden="true" name="go" value="next">',
    );

    // The buttons of the lists change the page, not the settings, until Save.
    const press = async (posted: Record<string, string>, cf?: Record<string, string>): Promise<string> =>
      (await call("/setup/step/2", { cookie, form: posted, cf })).text();
    shown = await press({ press: "type:add:cx43" }, { timezone: "Europe/Berlin" });
    expect(shown).toContain('<input type="hidden" name="type:cx43" value="1">');
    expect(shown).toContain('name="cap:cx43" value="15.99"');
    expect(shown).toContain("Not saved yet: Save keeps these changes, Cancel drops them.");
    expect(shown).toContain(
      '<button class="btn small add" name="press" value="location:add:fsn1">+ fsn1 <span class="small">Falkenstein</span> <span class="tag now">near you</span></button>',
    );
    shown = await press({ "type:cx43": "1", "cap:cx43": "16.00", press: "type:add:cax31" });
    expect(shown).toContain('name="cap:cx43" value="16.00"');
    expect(shown).toContain('aria-label="Move cx43 up" disabled');
    shown = await press({
      "type:cx43": "1",
      "cap:cx43": "16.00",
      "type:cax31": "2",
      "cap:cax31": "20.99",
      press: "type:up:cax31",
    });
    expect(shown).toContain('<input type="hidden" name="type:cax31" value="1">');
    shown = await press({
      "type:cax31": "1",
      "cap:cax31": "20.99",
      "type:cx43": "2",
      "cap:cx43": "16.00",
      press: "type:remove:cax31",
    });
    expect(shown).not.toContain('name="type:cax31"');
    shown = await press({ "type:cx43": "1", "cap:cx43": "16.00", press: "location:add:fsn1" });
    shown = await press({ "type:cx43": "1", "cap:cx43": "16.00", "location:fsn1": "1", press: "location:add:nbg1" });
    shown = await press({
      "type:cx43": "1",
      "cap:cx43": "16.00",
      "location:fsn1": "1",
      "location:nbg1": "2",
      press: "location:up:nbg1",
    });
    expect(shown).toContain('<input type="hidden" name="location:nbg1" value="1">');
    shown = await press({
      "type:cx43": "1",
      "cap:cx43": "16.00",
      "location:nbg1": "1",
      "location:fsn1": "2",
      press: "location:remove:fsn1",
    });
    expect(shown).not.toContain('name="location:fsn1"');
    // An unknown name or a move past the end changes nothing.
    shown = await press({ "type:cx43": "1", "cap:cx43": "16.00", "location:nbg1": "1", press: "location:add:mars1" });
    expect(shown).toContain('<input type="hidden" name="location:nbg1" value="1">');
    expect(shown).not.toContain("mars1");
    expect(await stored()).toEqual({ HETZNER_CATCHER_HCLOUD_TOKEN: "hetzner-secret", HETZNER_CATCHER_CURRENCY: "EUR" });

    expect(await go("/setup/step/2", { "type:cx43": "1", "cap:cx43": "16.00", "location:nbg1": "1", go: "next" })).toBe(
      "/setup/step/4",
    );
    expect(await stored()).toEqual({
      HETZNER_CATCHER_HCLOUD_TOKEN: "hetzner-secret",
      HETZNER_CATCHER_CURRENCY: "EUR",
      HETZNER_CATCHER_TYPES: "cx43=16.00",
      HETZNER_CATCHER_LOCATIONS: "nbg1",
    });

    shown = await page("/setup/step/4");
    expect(shown).toContain('name="image" value="ubuntu-24.04" checked>');
    expect(shown).toContain("the newest Ubuntu with long-term support");
    expect(await go("/setup/step/4", { name: "target", image: "ubuntu-24.04", key: "deploy-key", go: "next" })).toBe(
      "/setup/notify",
    );

    shown = await page("/setup/notify");
    expect(shown).toContain('<h1 class="step-title">Notifications</h1>');
    expect(shown).toContain("Recommended");
    const channel = { notify: "telegram", telegram_bot_token: "bot-secret", telegram_chat_id: "42" };
    expect(await go("/setup/notify", { ...channel, go: "next" })).toBe("/?saved=notify&sent=telegram");
    expect(fake.messages).toEqual(["hetzner-catcher: test message. Notifications arrive here from now on."]);

    // Checks and reports are optional and stay one click from home. The settings were complete since
    // the channel was saved, so the channel in force is told of the change, and home says so.
    shown = await page("/setup/step/6", { interval: "15", daily_report: "on", server_details: "on", go: "next" });
    expect(shown).toContain("Saved. The telegram channel that was in force was told.");
    const settings = await stored();
    expect(loadConfig(settings)).toMatchObject({
      config: { types: [{ name: "cx43", cap: "16.00" }], locations: ["nbg1"] },
    });
    expect(settings).not.toHaveProperty("HETZNER_CATCHER_PROJECT_MARKER");

    expect(shown).toContain(
      '<form method="post" action="/preflight" class="go"><button class="btn main">Test</button>',
    );
    expect(shown).not.toContain('action="/arm"');
    shown = await page("/preflight", {});
    expect(shown).toContain("Test passed.");
    expect(shown).toContain('action="/arm"');
    expect(shown).toContain("Watching for cx43. Nothing is ordered until you start.");
    expect(fake.orders()).toEqual([]);
    // Once everything is done, an editor leads home with a notice.
    expect(await go("/setup/step/4", { name: "target", image: "ubuntu-24.04", key: "deploy-key", go: "next" })).toBe(
      "/?saved=server",
    );
    expect(await page("/?saved=server")).toContain("The new server is saved.");
    // A save that has more to say shows it at home: here the channel in force was told of the change.
    shown = await page("/setup/step/2", { "type:cx43": "1", "cap:cx43": "15.00", "location:nbg1": "1", go: "next" });
    expect(shown).toContain("Saved. The telegram channel that was in force was told.");
    expect(shown).toContain("<h2>Your catcher</h2>");
  });

  it("leads to the first step that is not done, and refuses what it does not know", async () => {
    await seed();
    expect(await go("/setup/steps", undefined as never)).toBe("/");
    await call("/setup/delete", { cookie, form: { confirm: "yes" } });
    await page("/setup/token", { token: "hetzner-secret" });
    expect((await call("/setup/steps", { cookie })).headers.get("Location")).toBe("/setup/step/2");
    expect((await call("/setup/step/5", { cookie })).status).toBe(404);
    expect((await call("/setup/step/9", { cookie, form: {} })).status).toBe(404);
    // A refused save stays on its editor and says why, in words.
    const refused = await page("/setup/step/2", {
      "type:cx43": "1",
      "cap:cx43": "much",
      "location:nbg1": "1",
      go: "next",
    });
    expect(refused).toContain('<h1 class="step-title">What to catch</h1>');
    expect(refused).toContain("Saved, but this is not complete yet: Every type needs a limit: a price like 4.99.");
    expect(refused).not.toContain("HETZNER_CATCHER_");
    expect(refused).toContain('value="much"');
  });

  it("leads the old test and start steps home, where both are", async () => {
    for (const path of ["/setup/step/7", "/setup/step/8"]) {
      const response = await call(path, { cookie });
      expect(response.status).toBe(303);
      expect(response.headers.get("Location")).toBe("/");
    }
    expect((await call("/setup/step/7", { cookie, form: {} })).status).toBe(404);
    await call("/setup/delete", { cookie, form: { confirm: "yes" } });
    expect(await page("/")).toContain("Complete the items above first.");
  });
});

suite("the notifications, also while watching", () => {
  beforeEach(() => seed());

  it("change only after a test message arrives, and the search goes on", async () => {
    await catcher().arm();
    await runDurableObjectAlarm(catcher());
    const watching = await catcher().view();
    const checked = (await storage()).state?.verified;
    expect(checked).toBeDefined();
    let shown = await page("/setup/step/2");
    expect(shown).toContain('<a href="/setup/notify">Change the notifications</a>');
    expect(await page("/")).toContain('<a class="btn small" href="/setup/notify">Edit</a>');
    shown = await page("/setup/notify");
    expect(shown).toContain("The catcher keeps watching while you change this.");
    expect(shown).toContain('name="notify" value="telegram" checked');

    fake.messages = [];
    fake.notifyStatus = 500;
    shown = await page("/setup/notify", {
      notify: "ntfy",
      ntfy_url: "https://ntfy.example/new-topic",
      telegram_chat_id: "42",
      go: "next",
    });
    expect(shown).toContain("The test message could not be sent by ntfy; nothing was changed.");
    expect(await storage()).toMatchObject({ settings: SETTINGS });

    shown = await page("/setup/notify", {
      notify: "pushover",
      pushover_token: "",
      pushover_user: "",
      telegram_chat_id: "42",
      go: "next",
    });
    expect(shown).toContain(
      "The notification settings are not complete; nothing was changed: Pushover needs the API token of your application. Pushover needs your user key.",
    );
    expect(fake.messages).toHaveLength(1);

    fake.notifyStatus = 200;
    shown = await page("/setup/notify", {
      notify: "ntfy",
      ntfy_url: "https://ntfy.example/new-topic",
      telegram_chat_id: "42",
    });
    expect(shown).toContain("Saved. A test message was sent by ntfy.");
    const after = await catcher().view();
    expect(after.state).toMatchObject({ phase: "armed", run: watching.state.run });
    // The start checks stay passed: only the channel changed.
    const kept = (await storage()).state?.verified;
    expect(kept).toBeDefined();
    expect(kept).not.toBe(checked);
    expect((await storage()).settings).toMatchObject({
      ...SETTINGS,
      HETZNER_CATCHER_NOTIFY: "ntfy",
      HETZNER_CATCHER_NTFY_URL: "https://ntfy.example/new-topic",
    });
    expect(after.events[0]?.line).toBe("notification channel saved: ntfy");
    // The next look needs no new start checks: the token and the project stay as checked.
    fake.requests = [];
    await runDurableObjectAlarm(catcher());
    expect(hetzner()).not.toContain("GET /pricing");
    expect(hetzner()).not.toContain("GET /ssh_keys");
    expect(hetzner()).toContain("GET /server_types");

    // Saved with the Save button, the editor leads home and says the same.
    const response = await call("/setup/notify", {
      cookie,
      form: { notify: "ntfy", ntfy_url: "https://ntfy.example/new-topic", telegram_chat_id: "42", go: "next" },
    });
    expect(response.headers.get("Location")).toBe("/?saved=notify&sent=ntfy");
    expect(await page("/?saved=notify&sent=ntfy")).toContain(
      "The notifications are saved. A test message was sent by ntfy.",
    );
    expect(await page("/?saved=nothing&sent=ntfy")).not.toContain("are saved");
    shown = await page("/setup/notify", { notify: "none" });
    expect(shown).toContain("Saved. Nothing is sent from now on.");
    expect((await storage()).settings).toMatchObject({ HETZNER_CATCHER_NOTIFY: "none" });
  });

  it("finds the chat of the bot, and is refused while an order runs", async () => {
    fake.updates = [{ message: { chat: { id: 4711 } } }];
    let shown = await page("/setup/notify", {
      notify: "telegram",
      telegram_bot_token: "",
      telegram_chat_id: "",
      find: "chat",
    });
    expect(shown).toContain('name="telegram_chat_id" value="4711"');
    fake.updates = [];
    shown = await page("/setup/notify", {
      notify: "telegram",
      telegram_bot_token: "",
      telegram_chat_id: "",
      find: "chat",
    });
    expect(shown).toContain("No message to your bot was found");

    await catcher().arm();
    fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
    fake.actionStatus = "running";
    await runDurableObjectAlarm(catcher());
    await runDurableObjectAlarm(catcher());
    expect((await catcher().view()).state.follow).toBeDefined();
    shown = await page("/setup/notify", { notify: "none" });
    expect(shown).toContain("An order is running; try again in a minute.");
    expect((await storage()).settings?.HETZNER_CATCHER_NOTIFY).not.toBe("none");
  });
});

suite("review fixes", () => {
  it("refuses a new channel while a poll runs, because an order may be on its way", async () => {
    await seed();
    await catcher().arm();
    let during: unknown;
    runtime.fetch = async (url, init) => {
      // The owner saves a new channel while this poll waits for Hetzner.
      if (during === undefined && String(url).includes("/server_types")) {
        during = await catcher().saveNotify({ notify: ["none"], telegram_chat_id: ["42"] });
      }
      return fake.fetch(url, init);
    };
    await runDurableObjectAlarm(catcher());
    expect(during).toMatchObject({ ok: false, message: "An order is running; try again in a minute." });
    expect((await storage()).settings).toMatchObject({ HETZNER_CATCHER_NOTIFY: "telegram" });
    // Between polls it is open again.
    runtime.fetch = fake.fetch;
    expect(await catcher().saveNotify({ notify: ["none"], telegram_chat_id: ["42"] })).toMatchObject({ ok: true });
  });

  it("saves the channel that was tested, and keeps what another editor saved meanwhile", async () => {
    await seed({ HETZNER_CATCHER_NOTIFY: "ntfy", HETZNER_CATCHER_NTFY_URL: "https://ntfy.example/tested" });
    let during = false;
    runtime.fetch = async (url, init) => {
      if (!during && String(url).includes("ntfy.example/tested")) {
        during = true;
        // Another tab saves the new server while the test message is on its way.
        const other = form({ name: "changed" });
        await catcher().saveStep(4, Object.fromEntries(other.map(([name, value]) => [name, [value]])));
      }
      return fake.fetch(url, init);
    };
    // The stored topic is kept by an empty field, and it is the one tested.
    const answer = await catcher().saveNotify({ notify: ["ntfy"], ntfy_url: [""], telegram_chat_id: ["42"] });
    expect(answer).toMatchObject({ ok: true });
    expect(during).toBe(true);
    expect((await storage()).settings).toMatchObject({
      HETZNER_CATCHER_NAME: "changed",
      HETZNER_CATCHER_NOTIFY: "ntfy",
      HETZNER_CATCHER_NTFY_URL: "https://ntfy.example/tested",
    });
  });

  it("keeps the editor of what to catch open when it gives too many combinations", async () => {
    await page("/setup/token", { token: "hetzner-secret" });
    const posted: Record<string, string> = { go: "next" };
    for (let index = 0; index < 9; index += 1) {
      fake.types.set(`cx${index}`, serverType(`cx${index}`, "x86", "4.49", LOCATIONS));
      posted[`type:cx${index}`] = String(index + 1);
      posted[`cap:cx${index}`] = "5.00";
    }
    const shown = await page("/setup/step/2", {
      ...posted,
      "location:nbg1": "1",
      "location:fsn1": "2",
      "location:hel1": "3",
    });
    expect(shown).toContain('<h1 class="step-title">What to catch</h1>');
    expect(shown).toContain("Too many types times locations for one check: remove some types or locations.");
  });
});
