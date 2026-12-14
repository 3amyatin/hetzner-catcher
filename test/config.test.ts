import { expect, it, describe as suite } from "vitest";
import {
  adminKey,
  compareDecimal,
  describeConfig,
  fingerprint,
  lastOccurrence,
  leftovers,
  loadConfig,
  money,
  REHEARSAL_NAME,
} from "../src/catcher";
import { ADMIN_KEY, CONFIG, SETTINGS } from "./helpers";

/** The usual settings with some changed; `undefined` removes one. */
function load(change: Record<string, unknown>): ReturnType<typeof loadConfig> {
  const settings: Record<string, unknown> = { ...SETTINGS, ...change };
  for (const [key, value] of Object.entries(settings)) if (value === undefined) delete settings[key];
  return loadConfig(settings);
}

function errors(change: Record<string, unknown>): string[] {
  const loaded = load(change);
  return "errors" in loaded ? loaded.errors : [];
}

suite("configuration", () => {
  it("reads every setting from the stored record and ignores other names", () => {
    expect(loadConfig({ ...SETTINGS, CATCHER: {}, OTHER: "x" })).toEqual({ config: CONFIG });
  });

  it("names every missing required setting, also when it is only blank", () => {
    const required = ["HCLOUD_TOKEN", "NOTIFY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "NAME", "TYPES"];
    for (const name of [...required, "CURRENCY", "LOCATIONS", "IMAGE", "SSH_KEYS"]) {
      expect(errors({ [`HETZNER_CATCHER_${name}`]: undefined })).toEqual([`HETZNER_CATCHER_${name} is missing`]);
      expect(errors({ [`HETZNER_CATCHER_${name}`]: "  " })).toEqual([`HETZNER_CATCHER_${name} is missing`]);
    }
    expect(loadConfig({})).toMatchObject({ errors: expect.arrayContaining(["HETZNER_CATCHER_NAME is missing"]) });
    expect("errors" in loadConfig({}) && (loadConfig({}) as { errors: string[] }).errors).toHaveLength(8);
  });

  it("treats a blank optional setting as unset and uses the default interval", () => {
    const loaded = loadConfig({
      ...SETTINGS,
      HETZNER_CATCHER_PROJECT_MARKER: "",
      HETZNER_CATCHER_INTERVAL: " ",
      HETZNER_CATCHER_USER_DATA: "",
    });
    expect(loaded).toEqual({ config: { ...CONFIG, projectMarker: undefined, userData: undefined, interval: 15 } });
  });

  it("refuses an unknown setting and a value that is not text", () => {
    expect(errors({ HETZNER_CATCHER_LOCATION: "nbg1" })).toEqual(["unknown setting HETZNER_CATCHER_LOCATION"]);
    expect(errors({ HETZNER_CATCHER_INTERVAL: 15 })).toEqual(["HETZNER_CATCHER_INTERVAL is not text"]);
  });

  it("reads only the settings of the chosen notification channel", () => {
    const without = { HETZNER_CATCHER_TELEGRAM_BOT_TOKEN: undefined, HETZNER_CATCHER_TELEGRAM_CHAT_ID: undefined };
    expect(load({ ...without, HETZNER_CATCHER_NOTIFY: "none" })).toMatchObject({
      config: { notify: { channel: "none" } },
    });
    // Left over from another channel: not read, also when it would be malformed.
    expect(errors({ HETZNER_CATCHER_NOTIFY: "none", HETZNER_CATCHER_TELEGRAM_CHAT_ID: "me" })).toEqual([]);

    const ntfy = {
      ...without,
      HETZNER_CATCHER_NOTIFY: "ntfy",
      HETZNER_CATCHER_NTFY_URL: "https://ntfy.example/my-topic",
    };
    expect(load({ ...ntfy })).toMatchObject({
      config: { notify: { channel: "ntfy", url: "https://ntfy.example/my-topic", token: undefined } },
    });
    expect(load({ ...ntfy, HETZNER_CATCHER_NTFY_TOKEN: "tk_abc" })).toMatchObject({
      config: { notify: { token: "tk_abc" } },
    });
    expect(errors({ ...ntfy, HETZNER_CATCHER_NTFY_TOKEN: "tk abc" })).toEqual([
      "HETZNER_CATCHER_NTFY_TOKEN has whitespace or control characters",
    ]);
    expect(errors({ ...without, HETZNER_CATCHER_NOTIFY: "ntfy" })).toEqual(["HETZNER_CATCHER_NTFY_URL is missing"]);
    for (const url of ["http://ntfy.example/topic", "https://ntfy.example/", "https://ntfy.example/a/b"]) {
      expect(errors({ ...ntfy, HETZNER_CATCHER_NTFY_URL: url })).toEqual([
        "HETZNER_CATCHER_NTFY_URL is not an https address of one topic",
      ]);
    }

    const pushover = {
      ...without,
      HETZNER_CATCHER_NOTIFY: "pushover",
      HETZNER_CATCHER_PUSHOVER_TOKEN: "azGDORePK8gMaC0QOYAMyEEuzJnyUi",
      HETZNER_CATCHER_PUSHOVER_USER: "uQiRzpo4DXghDmr9QzzfQu27cmVRsG",
    };
    expect(load(pushover)).toMatchObject({
      config: {
        notify: {
          channel: "pushover",
          appToken: "azGDORePK8gMaC0QOYAMyEEuzJnyUi",
          userKey: "uQiRzpo4DXghDmr9QzzfQu27cmVRsG",
        },
      },
    });
    expect(errors({ ...without, HETZNER_CATCHER_NOTIFY: "pushover" })).toEqual([
      "HETZNER_CATCHER_PUSHOVER_TOKEN is missing",
      "HETZNER_CATCHER_PUSHOVER_USER is missing",
    ]);
    for (const key of ["short", "azGDORePK8gMaC0QOYAMyEEuzJnyU!", "azGDORePK8gMaC0QOYAMyEEuzJnyUiX"]) {
      expect(errors({ ...pushover, HETZNER_CATCHER_PUSHOVER_USER: key })).toEqual([
        "HETZNER_CATCHER_PUSHOVER_USER is not 30 letters and digits",
      ]);
    }

    const email = {
      ...without,
      HETZNER_CATCHER_NOTIFY: "email",
      HETZNER_CATCHER_EMAIL_API_TOKEN: "mail-secret",
      HETZNER_CATCHER_EMAIL_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
      HETZNER_CATCHER_EMAIL_FROM: "catcher@example.org",
      HETZNER_CATCHER_EMAIL_TO: "owner@example.org",
    };
    expect(load({ ...email })).toMatchObject({
      config: {
        notify: { channel: "email", apiToken: "mail-secret", from: "catcher@example.org", to: "owner@example.org" },
      },
    });
    expect(errors({ ...without, HETZNER_CATCHER_NOTIFY: "email" })).toHaveLength(4);
    expect(errors({ ...email, HETZNER_CATCHER_EMAIL_ACCOUNT_ID: "mine", HETZNER_CATCHER_EMAIL_TO: "owner" })).toEqual([
      "HETZNER_CATCHER_EMAIL_ACCOUNT_ID is not a Cloudflare account id",
      "HETZNER_CATCHER_EMAIL_TO is not an e-mail address",
    ]);
  });

  it("trims secrets and refuses whitespace inside them without printing the value", () => {
    const loaded = loadConfig({
      ...SETTINGS,
      HETZNER_CATCHER_HCLOUD_TOKEN: "token\n",
      HETZNER_CATCHER_TELEGRAM_BOT_TOKEN: " 1:b ",
      HETZNER_CATCHER_TELEGRAM_CHAT_ID: "-100",
    });
    expect(loaded).toMatchObject({
      config: { token: "token", notify: { channel: "telegram", botToken: "1:b", chatId: "-100" } },
    });
    for (const broken of ["to\nken", "to ken", "to\tken"]) {
      const found = errors({ HETZNER_CATCHER_HCLOUD_TOKEN: broken, HETZNER_CATCHER_TELEGRAM_BOT_TOKEN: broken });
      expect(found).toHaveLength(2);
      expect(found[0]).toContain("HETZNER_CATCHER_HCLOUD_TOKEN");
      expect(found.join(" ")).not.toContain("ken");
    }
  });

  it("keeps user data as it is and refuses more than 32 KiB", () => {
    const text = "#cloud-config\nruncmd:\n  - echo hi\n";
    expect(loadConfig({ ...SETTINGS, HETZNER_CATCHER_USER_DATA: text })).toMatchObject({ config: { userData: text } });
    expect(errors({ HETZNER_CATCHER_USER_DATA: "x".repeat(32 * 1024 + 1) })).toEqual([
      "HETZNER_CATCHER_USER_DATA is larger than 32 KiB",
    ]);
  });

  const malformed: [string, string][] = [
    ["TELEGRAM_CHAT_ID", "me"],
    ["NOTIFY", "pigeon"],
    ["NAME", "Target"],
    ["NAME", "-target"],
    ["NAME", REHEARSAL_NAME],
    ["CURRENCY", "eur"],
    ["LOCATIONS", "nbg1,nbg1"],
    ["LOCATIONS", "nbg1,,fsn1"],
    ["SSH_KEYS", "a,,b"],
    ["SSH_KEYS", "a,a"],
    ["SSH_KEYS", "a,b,c,d,e,f,g"],
    ["TYPES", "t1=1,t2=1,t3=1,t4=1,t5=1,t6=1,t7=1,t8=1,t9=1"],
    ["TYPES", "cx43"],
    ["TYPES", "cx43=16,cx43=17"],
    ["TYPES", "cx43=0"],
    ["TYPES", "cx43=16.00001"],
    ["TYPES", "cx43=-1"],
    ["TYPES", "cx43=1=2"],
    ["PROJECT_MARKER", "Not A Name"],
    ["PROJECT_MARKER", "target"],
    ["INTERVAL", "3"],
    ["INTERVAL", "3601"],
    ["INTERVAL", "fast"],
    ["INTERVAL", "15.5"],
    ["DAILY_REPORT", "yes"],
    ["REPORT_TIME", "8:00"],
    ["REPORT_TIME", "24:00"],
    ["TIME_ZONE", "Mars/Olympus"],
    ["SERVER_DETAILS", "yes"],
    ["OVERCAP_REMIND", "169"],
    ["OVERCAP_REMIND", "-1"],
    ["OVERCAP_REMIND", "1.5"],
  ];
  it.each(malformed)("refuses %s = %s and names only the setting", (name, value) => {
    const found = errors({ [`HETZNER_CATCHER_${name}`]: value });
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(`HETZNER_CATCHER_${name} `);
  });

  it("sends the daily report unless it is switched off", () => {
    expect(load({ HETZNER_CATCHER_DAILY_REPORT: undefined })).toMatchObject({ config: { dailyReport: true } });
    expect(load({ HETZNER_CATCHER_DAILY_REPORT: "on" })).toMatchObject({ config: { dailyReport: true } });
    expect(load({ HETZNER_CATCHER_DAILY_REPORT: "off" })).toMatchObject({ config: { dailyReport: false } });
    expect(JSON.stringify(describeConfig({ ...CONFIG, dailyReport: false }))).toContain('["Daily report","off"]');
  });

  it("reminds every hour and names the server details unless set otherwise", () => {
    expect(load({})).toMatchObject({ config: { overCapRemind: 1, serverDetails: true } });
    expect(load({ HETZNER_CATCHER_OVERCAP_REMIND: "0", HETZNER_CATCHER_SERVER_DETAILS: "off" })).toMatchObject({
      config: { overCapRemind: 0, serverDetails: false },
    });
    expect(load({ HETZNER_CATCHER_OVERCAP_REMIND: "168", HETZNER_CATCHER_SERVER_DETAILS: "on" })).toMatchObject({
      config: { overCapRemind: 168, serverDetails: true },
    });
    const rows = JSON.stringify(describeConfig({ ...CONFIG, overCapRemind: 0, serverDetails: false }));
    expect(rows).toContain('["Reminder about types above their cap","off: each offer told once per Arm"]');
    expect(rows).toContain('["Server details in messages","off"]');
    expect(JSON.stringify(describeConfig(CONFIG))).toContain("every 1 h while in stock");
  });

  it("sends the daily report at 08:00 UTC unless told another time and zone", () => {
    expect(load({})).toMatchObject({ config: { reportTime: "08:00", timeZone: "UTC" } });
    expect(load({ HETZNER_CATCHER_REPORT_TIME: "23:59", HETZNER_CATCHER_TIME_ZONE: "Europe/Berlin" })).toMatchObject({
      config: { reportTime: "23:59", timeZone: "Europe/Berlin" },
    });
    expect(JSON.stringify(describeConfig(CONFIG))).toContain('["Daily report","at 08:00 UTC"]');
  });

  it("finds the last report time in the zone, across daylight saving time", () => {
    const berlin = (now: number): string => new Date(lastOccurrence(now, "08:00", "Europe/Berlin")).toISOString();
    expect(berlin(Date.UTC(2026, 11, 14, 10))).toBe("2026-12-14T07:00:00.000Z");
    expect(berlin(Date.UTC(2026, 11, 14, 6, 59))).toBe("2026-12-13T07:00:00.000Z");
    expect(berlin(Date.UTC(2026, 11, 14, 7))).toBe("2026-12-14T07:00:00.000Z");
    expect(berlin(Date.UTC(2026, 2, 29, 12))).toBe("2026-03-29T06:00:00.000Z");
    expect(berlin(Date.UTC(2026, 2, 29, 5))).toBe("2026-03-28T07:00:00.000Z");
    expect(berlin(Date.UTC(2026, 9, 25, 12))).toBe("2026-10-25T07:00:00.000Z");
    expect(new Date(lastOccurrence(Date.UTC(2026, 0, 1, 3), "23:30", "America/New_York")).toISOString()).toBe(
      "2025-12-31T04:30:00.000Z",
    );
    expect(new Date(lastOccurrence(Date.UTC(2026, 0, 1), "00:00", "UTC")).toISOString()).toBe(
      "2026-01-01T00:00:00.000Z",
    );
    // 02:30 does not exist in New York on 8 March 2026: the report goes right after the gap, at 03:30.
    const york = (now: number, time: string): string =>
      new Date(lastOccurrence(now, time, "America/New_York")).toISOString();
    expect(york(Date.UTC(2026, 2, 8, 12), "02:30")).toBe("2026-03-08T07:30:00.000Z");
    // 01:30 occurs twice on 1 November 2026: the first one counts.
    expect(york(Date.UTC(2026, 10, 1, 12), "01:30")).toBe("2026-11-01T05:30:00.000Z");
  });

  it("accepts the edges", () => {
    expect(errors({ HETZNER_CATCHER_INTERVAL: "4" })).toEqual([]);
    expect(errors({ HETZNER_CATCHER_INTERVAL: "3600" })).toEqual([]);
    expect(errors({ HETZNER_CATCHER_TELEGRAM_CHAT_ID: "@my_channel" })).toEqual([]);
    expect(errors({ HETZNER_CATCHER_NAME: "web-1.example.com" })).toEqual([]);
    expect(loadConfig({ ...SETTINGS, HETZNER_CATCHER_TYPES: " cx43 = 16 , cax31=21.0000 " })).toMatchObject({
      config: {
        types: [
          { name: "cx43", cap: "16" },
          { name: "cax31", cap: "21.0000" },
        ],
      },
    });
    expect(loadConfig({ ...SETTINGS, HETZNER_CATCHER_TYPES: "CX43=16" })).toMatchObject({
      errors: [expect.stringContaining("HETZNER_CATCHER_TYPES")],
    });
    expect(loadConfig({ ...SETTINGS, HETZNER_CATCHER_SSH_KEYS: "a b, c@d" })).toMatchObject({
      config: { sshKeys: ["a b", "c@d"] },
    });
  });

  it("describes itself without a secret", () => {
    const text = JSON.stringify(describeConfig(CONFIG));
    for (const secret of [CONFIG.token, "bot-secret", CONFIG.userData as string]) {
      expect(text).not.toContain(JSON.stringify(secret).slice(1, -1));
    }
    expect(text).toContain("cx43 up to 16.00, cax31 up to 21.00");
    expect(text).toContain("Telegram, bot token and chat id set");
    const none = JSON.stringify(describeConfig({ ...CONFIG, notify: { channel: "none" } }));
    expect(none).toContain("none: this page is the only place to look");
    expect(JSON.stringify(describeConfig({ ...CONFIG, projectMarker: undefined, userData: undefined }))).toContain(
      "project not verified",
    );
  });

  it("has a fingerprint that follows every setting", async () => {
    const mark = await fingerprint(CONFIG);
    expect(mark).toMatch(/^[0-9a-f]{64}$/);
    expect(await fingerprint({ ...CONFIG })).toBe(mark);
    expect(await fingerprint({ ...CONFIG, token: "another" })).not.toBe(mark);
    expect(await fingerprint({ ...CONFIG, interval: 16 })).not.toBe(mark);
  });

  it("finds a usable admin key on its own", () => {
    expect(adminKey({ HETZNER_CATCHER_ADMIN_KEY: ` ${ADMIN_KEY}\n` })).toBe(ADMIN_KEY);
    expect(adminKey({ HETZNER_CATCHER_ADMIN_KEY: "short" })).toBeUndefined();
    expect(adminKey({ HETZNER_CATCHER_ADMIN_KEY: "with a space inside it, long enough" })).toBeUndefined();
    expect(adminKey({ HETZNER_CATCHER_ADMIN_KEY: 5 })).toBeUndefined();
    expect(adminKey({})).toBeUndefined();
  });

  it("is no setting of the catcher, and names every other one that is still on the Worker", () => {
    expect(loadConfig({ ...SETTINGS, HETZNER_CATCHER_ADMIN_KEY: ADMIN_KEY })).toEqual({
      errors: ["unknown setting HETZNER_CATCHER_ADMIN_KEY"],
    });
    expect(leftovers({ HETZNER_CATCHER_ADMIN_KEY: ADMIN_KEY, CATCHER: {} })).toEqual([]);
    expect(leftovers({ ...SETTINGS, HETZNER_CATCHER_ADMIN_KEY: ADMIN_KEY })).toHaveLength(Object.keys(SETTINGS).length);
    expect(leftovers({ HETZNER_CATCHER_NAME: "target", HETZNER_CATCHER_HCLOUD_TOKEN: "secret-value" })).toEqual([
      "HETZNER_CATCHER_HCLOUD_TOKEN is still set on the Worker and is no longer read: delete it there",
      "HETZNER_CATCHER_NAME is still set on the Worker and is no longer read: delete it there",
    ]);
  });
});

suite("decimals", () => {
  it("compares prices exactly", () => {
    expect(compareDecimal("16.0100", "16.00")).toBe(1);
    expect(compareDecimal("16", "16.0000")).toBe(0);
    expect(compareDecimal("15.9900", "16")).toBe(-1);
    expect(compareDecimal("9.99", "10")).toBe(-1);
    expect(compareDecimal("0.1", "0.09")).toBe(1);
  });

  it("rounds half up to two places", () => {
    expect(money("15.9900")).toBe("15.99");
    expect(money("15.995")).toBe("16.00");
    expect(money("0.004")).toBe("0.00");
    expect(money("7")).toBe("7.00");
    expect(money("3.5")).toBe("3.50");
  });
});
