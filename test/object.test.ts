import { listDurableObjectIds, reset, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, describe as suite } from "vitest";
import { REHEARSAL_NAME } from "../src/catcher";
import type { View } from "../src/object";
import { runtime } from "../src/runtime";
import { cloud, type FakeCloud, LOCATIONS, OURS, serverType } from "./fake-cloud";
import { ADMIN_KEY, CONFIG, SETTINGS } from "./helpers";
import { catcher, seed as settings, storage } from "./seed";

const original = { ...runtime };
let fake: FakeCloud;
/** The catcher's clock. It starts a day ahead, so no alarm fires unless a test runs it. */
let clock: number;

beforeEach(async () => {
  await settings();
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

async function alarm(times = 1): Promise<View> {
  for (let count = 0; count < times; count += 1) expect(await runDurableObjectAlarm(catcher())).toBe(true);
  return catcher().view();
}

const stock = (): void => {
  fake.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
};

const lines = (view: View): string[] => view.events.map((entry) => entry.line);

suite("arming and polling", () => {
  it("is idle until it is armed", async () => {
    const view = await catcher().view();
    expect(view).toMatchObject({ state: { phase: "idle", polls: 0 }, events: [], alarmAt: null });
    expect(await runDurableObjectAlarm(catcher())).toBe(false);
    expect(fake.requests).toEqual([]);
  });

  it("runs the start checks once, then polls with two requests", async () => {
    expect(await catcher().arm()).toMatchObject({ ok: true });
    expect(await catcher().view()).toMatchObject({ state: { phase: "armed", run: 1, polls: 0 }, alarmAt: clock });

    let view = await alarm();
    expect(fake.requests).toHaveLength(8);
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]).toContain("armed");
    expect(view.state).toMatchObject({ phase: "armed", polls: 1, lastPollAt: clock });
    expect(view.state.picture).toHaveLength(6);
    // Eight requests at two seconds each outweigh the interval of fifteen seconds.
    expect(view.alarmAt).toBe(clock + 16_000);

    clock += 16_000;
    view = await alarm();
    expect(fake.requests).toHaveLength(10);
    expect(fake.messages).toHaveLength(1);
    expect(view.alarmAt).toBe(clock + 15_000);
    expect(view.state.polls).toBe(2);
    expect(lines(view).filter((line) => line.startsWith("poll "))).toEqual([
      "poll 1: cx43@nbg1=no cx43@fsn1=no cx43@hel1=no cax31@nbg1=no cax31@fsn1=no cax31@hel1=no",
    ]);
  });

  it("logs an unchanged picture again after an hour", async () => {
    await catcher().arm();
    await alarm(2);
    clock += 3_600_000;
    expect(lines(await alarm()).filter((line) => line.startsWith("poll "))).toHaveLength(2);
  });

  it("never polls faster than two seconds per request, however short the interval", async () => {
    await settings({ HETZNER_CATCHER_INTERVAL: "4" });
    await catcher().arm();
    expect((await alarm()).alarmAt).toBe(clock + 16_000);
    expect((await alarm()).alarmAt).toBe(clock + 4_000);
  });

  it("keeps a failed poll for the page and tries again", async () => {
    await catcher().arm();
    await alarm();
    fake.failures = { "GET /server_types": [503, "service_error"] };
    let view = await alarm();
    expect(view.state).toMatchObject({ phase: "armed", polls: 2, lastError: "503 service_error" });
    expect(view.alarmAt).toBe(clock + 15_000);
    fake.failures = {};
    view = await alarm();
    expect(view.state.lastError).toBeUndefined();
  });

  it("tells about a wanted type in stock above its cap, reminds every hour, and orders nothing", async () => {
    await catcher().arm();
    await alarm();
    fake.types.set("cx43", serverType("cx43", "x86", "17.504", ["nbg1", "hel1"]));
    let view = await alarm(3);
    expect(view.state).toMatchObject({ phase: "armed", polls: 4 });
    expect(fake.orders()).toEqual([]);
    expect(fake.messages).toHaveLength(2);
    expect(fake.messages[1]).toBe(
      "Hetzner catcher: in stock, but above your price cap\n" +
        "cx43 (8 vCPU, 16 GB RAM, 160 GB disk, x86)@nbg1: 17.50 EUR per month net, cap 16.00\n" +
        "cx43 (8 vCPU, 16 GB RAM, 160 GB disk, x86)@hel1: 17.50 EUR per month net, cap 16.00\n" +
        "Nothing was ordered and the catcher keeps waiting. To take it, disarm, raise the cap under Set up " +
        "and arm again. A reminder follows every 1 h while it lasts.",
    );
    expect(lines(view)).toContain("in stock above the price cap; the owner was told");

    // An hour later it is still there: a reminder.
    clock += 3_600_000;
    view = await alarm();
    expect(fake.messages).toHaveLength(3);
    expect(fake.messages[2]).toMatch(/^Hetzner catcher: still in stock, but above your price cap\n/);

    // A new Arm tells again at once.
    await catcher().disarm();
    await catcher().arm();
    view = await alarm(2);
    expect(fake.messages.filter((text) => text.includes("in stock, but above"))).toHaveLength(3);
  });

  it("tells at once when an offer above the cap appears anew, and never reminds when set to 0", async () => {
    // No daily report: five hours later it could fall due, depending on the hour the tests run.
    await settings({
      HETZNER_CATCHER_OVERCAP_REMIND: "0",
      HETZNER_CATCHER_SERVER_DETAILS: "off",
      HETZNER_CATCHER_DAILY_REPORT: "off",
    });
    await catcher().arm();
    await alarm();
    fake.types.set("cx43", serverType("cx43", "x86", "17.50", ["nbg1"]));
    await alarm();
    expect(fake.messages[1]).toBe(
      "Hetzner catcher: in stock, but above your price cap\n" +
        "cx43@nbg1: 17.50 EUR per month net, cap 16.00\n" +
        "Nothing was ordered and the catcher keeps waiting. To take it, disarm, raise the cap under Set up " +
        "and arm again. Each offer is told once per Arm.",
    );
    clock += 5 * 3_600_000;
    await alarm();
    expect(fake.messages).toHaveLength(2);
    // Another location appears: told at once.
    fake.types.set("cx43", serverType("cx43", "x86", "17.50", ["nbg1", "fsn1"]));
    await alarm();
    expect(fake.messages).toHaveLength(3);
    expect(fake.messages[2]).toContain("cx43@fsn1");
  });

  it("tells about a flapping offer at most once per reminder period, and once per Arm with no reminders", async () => {
    await catcher().arm();
    await alarm();
    const flap = async (times: number): Promise<void> => {
      for (let count = 0; count < times; count += 1) {
        fake.types.set("cx43", serverType("cx43", "x86", "17.50", ["nbg1"]));
        await alarm();
        fake.types.set("cx43", serverType("cx43", "x86", "17.50", []));
        await alarm();
      }
    };
    const count = (text: string): number => fake.messages.filter((message) => message.includes(text)).length;
    await flap(5);
    expect(count("above your price cap")).toBe(1);
    expect(count("no longer in stock")).toBe(1);
    clock += 3_600_000;
    await flap(3);
    expect(count("above your price cap")).toBe(2);
    expect(count("no longer in stock")).toBe(2);

    await catcher().disarm();
    await settings({ HETZNER_CATCHER_OVERCAP_REMIND: "0" });
    await catcher().arm();
    await alarm();
    await flap(2);
    clock += 10 * 3_600_000;
    await flap(2);
    expect(count("above your price cap")).toBe(3);
    expect(count("no longer in stock")).toBe(3);
  });

  it("tells when an offer that was in stock is gone, within the cap or above it", async () => {
    await catcher().arm();
    await alarm();
    fake.types.set("cx43", serverType("cx43", "x86", "17.50", ["nbg1"]));
    fake.types.set("cax31", serverType("cax31", "arm", "20.99", ["hel1"]));
    // cax31 within its cap is ordered at once, unless Hetzner refuses it as out of stock.
    fake.refusals["cax31@hel1"] = [412, "resource_unavailable"];
    await alarm();
    const told = fake.messages.length;
    fake.types.set("cx43", serverType("cx43", "x86", "17.50", []));
    fake.types.set("cax31", serverType("cax31", "arm", "20.99", []));
    const view = await alarm();
    expect(fake.messages.slice(told)).toEqual([
      "Hetzner catcher: no longer in stock\n" +
        "cx43 (8 vCPU, 16 GB RAM, 160 GB disk, x86)@nbg1: 17.50 EUR per month net, above your cap 16.00\n" +
        "cax31 (8 vCPU, 16 GB RAM, 160 GB disk, arm)@hel1: 20.99 EUR per month net, within your cap\n" +
        "The catcher keeps waiting.",
    ]);
    expect(lines(view)).toContain("no longer in stock; the owner was told");
    await alarm();
    expect(fake.messages).toHaveLength(told + 1);
  });

  it("reports once a day at the report time while armed, and not at all when switched off", async () => {
    await settings({ HETZNER_CATCHER_REPORT_TIME: "08:00", HETZNER_CATCHER_TIME_ZONE: "Europe/Berlin" });
    // 11:00 in Berlin; the report is due at 08:00 there, 07:00 UTC.
    clock = Date.UTC(2026, 11, 14, 10, 0);
    await catcher().arm();
    await alarm();
    clock = Date.UTC(2026, 11, 15, 6, 59);
    await alarm();
    expect(fake.messages).toHaveLength(1);
    clock = Date.UTC(2026, 11, 15, 7, 0, 30);
    let view = await alarm();
    expect(fake.messages).toHaveLength(2);
    expect(fake.messages[1]).toBe(
      "Hetzner catcher: daily report\n" +
        "Still armed, for 21 h, 3 polls. Nothing was ordered yet.\n" +
        `Now: ${view.state.picture?.map((offer) => `${offer.type}@${offer.location}=no`).join(" ")}\n` +
        "Types: cx43: 8 vCPU, 16 GB RAM, 160 GB disk, x86; cax31: 8 vCPU, 16 GB RAM, 160 GB disk, arm\n" +
        "The last poll went through.\n" +
        "Change its time or switch it off under Set up.",
    );
    expect(lines(view)).toContain("daily report sent");
    expect(view.state.dailyReportAt).toBe(clock);

    // The next one is due at the next 08:00, and a failed poll is named.
    clock += 3_600_000;
    await alarm();
    expect(fake.messages).toHaveLength(2);
    clock = Date.UTC(2026, 11, 16, 7, 5);
    fake.failures = { "GET /server_types": [503, "service_error"] };
    view = await alarm();
    expect(fake.messages).toHaveLength(3);
    expect(fake.messages[2]).toContain("Still armed, for 1 d 21 h, 5 polls.");
    expect(fake.messages[2]).toContain("Last poll failed: 503 service_error");

    // A failed delivery waits for the next day.
    fake.failures = {};
    fake.notifyStatus = 500;
    clock += 86_400_000;
    view = await alarm(2);
    expect(lines(view)).toContain("daily report could not be sent");
    expect(lines(view).filter((line) => line.startsWith("daily report"))).toHaveLength(3);

    await catcher().disarm();
    fake.notifyStatus = 200;
    await settings({ HETZNER_CATCHER_DAILY_REPORT: "off" });
    await catcher().arm();
    const sent = fake.messages.length;
    await alarm();
    clock += 2 * 86_400_000;
    view = await alarm();
    expect(fake.messages.slice(sent).filter((text) => text.includes("daily report"))).toEqual([]);
  });

  it("does not tell again after a failed delivery", async () => {
    await catcher().arm();
    await alarm();
    fake.types.set("cx43", serverType("cx43", "x86", "17.50", ["nbg1"]));
    fake.notifyStatus = 500;
    const view = await alarm(2);
    expect(lines(view)).toContain("in stock above the price cap; the owner could not be told");
    expect(lines(view).filter((line) => line.startsWith("in stock above"))).toHaveLength(1);
  });

  it("runs the start checks again when the settings change", async () => {
    await catcher().arm();
    await alarm(2);
    await settings({ HETZNER_CATCHER_INTERVAL: "30" });
    const view = await alarm();
    expect(fake.messages).toHaveLength(2);
    expect(fake.messages[1]).toContain("every 30 s");
    expect(view.alarmAt).toBe(clock + 30_000);
  });
});

suite("the purchase", () => {
  it("is recorded, followed by alarms and then left alone", async () => {
    await catcher().arm();
    await alarm();
    stock();
    fake.actionStatus = "running";
    let view = await alarm();
    expect(view.state).toMatchObject({ phase: "bought", result: { server_type: "cx43", location: "nbg1" } });
    expect(view.state.result).not.toHaveProperty("action");
    expect(view.state.follow).toMatchObject({ id: 5, status: "running", waited: 0 });
    expect(view.alarmAt).toBe(clock + 5_000);
    expect(fake.messages).toHaveLength(2);
    expect(await catcher().reset()).toMatchObject({ ok: false, message: "The new server is still being created." });

    view = await alarm();
    expect(view.state.follow).toMatchObject({ waited: 5 });
    fake.actionStatus = "success";
    view = await alarm();
    expect(view.state).toMatchObject({ phase: "bought", result: { action: "success" } });
    expect(view.state.follow).toBeUndefined();
    expect(view.alarmAt).toBeNull();
    expect(fake.messages.at(-1)).toContain("create action: success");
    expect(fake.orders()).toHaveLength(1);
    // The token has no use any more: it went with the last message. The rest fills the next search.
    expect(view.settings.present).toBe(true);
    expect(view.settings.errors.join()).toContain("HETZNER_CATCHER_HCLOUD_TOKEN");
    // The purchase has its own log: the order, the new server, the token deleted. The search keeps its polls.
    const bought = view.purchases.map((entry) => entry.line);
    expect(bought[0]).toBe("Hetzner token deleted: the purchase is settled");
    expect(bought.some((line) => line.startsWith("bought cx43@nbg1 id="))).toBe(true);
    expect(lines(view).some((line) => line.startsWith("bought") || line.startsWith("Hetzner token"))).toBe(false);
    expect(lines(view).some((line) => line.startsWith("poll "))).toBe(true);
    const kept = (await storage()).settings;
    expect(kept).not.toHaveProperty("HETZNER_CATCHER_HCLOUD_TOKEN");
    expect(kept).toMatchObject({
      HETZNER_CATCHER_NAME: "target-2",
      HETZNER_CATCHER_TYPES: SETTINGS.HETZNER_CATCHER_TYPES,
    });
    // History keeps the purchase with its run.
    const [run] = await catcher().history();
    expect(run).toMatchObject({ run: 1, outcome: "bought", result: { server_type: "cx43", location: "nbg1" } });
    expect(run?.wanted).toEqual(CONFIG.types);

    const before = fake.requests.length;
    expect(await runDurableObjectAlarm(catcher())).toBe(false);
    await catcher().watchdog();
    expect(await catcher().arm()).toMatchObject({ ok: false, message: "A server was bought: clear the result first." });
    expect(fake.requests).toHaveLength(before);
    expect((await catcher().view()).alarmAt).toBeNull();
  });

  it("counts when the operator disarms while the order is on its way", async () => {
    await catcher().arm();
    await alarm();
    stock();
    runtime.fetch = async (url, init) => {
      if (init.method === "POST" && url.endsWith("/servers")) await catcher().disarm();
      return fake.fetch(url, init);
    };
    const view = await alarm();
    expect(view.state).toMatchObject({ phase: "bought", result: { server_type: "cx43" } });
    expect(lines(view)).toContain("disarmed");
  });

  it("adopts its own server after the result was lost", async () => {
    fake.addServer("target", fake.types.get("cax31"), "hel1", OURS);
    await catcher().arm();
    const view = await alarm();
    expect(view.state).toMatchObject({ phase: "bought", result: { server_type: "cax31" } });
    expect(view.state.result?.action).toContain("order answer was lost");
    expect(fake.orders()).toEqual([]);
    expect(view.alarmAt).toBeNull();
  });

  it("can be forgotten, and an Arm afterwards finds the server again", async () => {
    await catcher().arm();
    stock();
    await alarm(2);
    expect(await catcher().reset()).toMatchObject({ ok: true, message: "Cleared. Ready for the next search." });
    expect((await catcher().view()).state).toMatchObject({ phase: "idle" });
    expect((await catcher().view()).state.result).toBeUndefined();
    // The token went with the purchase, so an Arm needs it again.
    expect(await catcher().arm()).toMatchObject({
      ok: false,
      message: expect.stringContaining("not complete yet"),
    });
    await settings({
      HETZNER_CATCHER_HCLOUD_TOKEN: SETTINGS.HETZNER_CATCHER_HCLOUD_TOKEN,
      HETZNER_CATCHER_NAME: "target",
    });
    await catcher().arm();
    expect((await alarm()).state).toMatchObject({ phase: "bought" });
    expect(fake.orders()).toHaveLength(1);
  });
});

suite("stopping", () => {
  it("stops with a reason and without a further alarm, and can be armed again", async () => {
    fake.addServer("target");
    await catcher().arm();
    const view = await alarm();
    expect(view.state.phase).toBe("stopped");
    expect(view.state.reason).toContain("already exists");
    expect(view.alarmAt).toBeNull();
    expect(fake.orders()).toEqual([]);
    expect(await catcher().disarm()).toMatchObject({ ok: false, message: "The catcher is not watching." });
    expect(await catcher().arm()).toMatchObject({ ok: true });
    expect((await catcher().view()).state).toMatchObject({ phase: "armed", run: 2 });
    expect((await catcher().view()).state.reason).toBeUndefined();
  });

  it("forgets a stop on request", async () => {
    expect(await catcher().reset()).toMatchObject({ ok: false, message: "There is no result to clear." });
    fake.addServer("target");
    await catcher().arm();
    await alarm();
    expect(await catcher().reset()).toMatchObject({ ok: true });
    expect((await catcher().view()).state.phase).toBe("idle");
  });

  it("disarms: no alarm is left and nothing more is asked", async () => {
    await catcher().arm();
    await alarm();
    expect(await catcher().disarm()).toMatchObject({ ok: true });
    expect(await catcher().view()).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(await runDurableObjectAlarm(catcher())).toBe(false);
  });

  it("orders nothing when the operator disarms while the stock is being read", async () => {
    await catcher().arm();
    await alarm();
    stock();
    runtime.fetch = async (url, init) => {
      if (url.includes("/server_types")) await catcher().disarm();
      return fake.fetch(url, init);
    };
    const view = await alarm();
    expect(view).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(fake.orders()).toEqual([]);
    expect(lines(view)).toContain("disarmed during the poll: no order sent");
  });

  it("says so when the settings turn invalid while the create action is followed", async () => {
    await catcher().arm();
    await alarm();
    stock();
    fake.actionStatus = "running";
    await alarm();
    await settings({ HETZNER_CATCHER_CURRENCY: "euro" });
    const view = await alarm();
    expect(view.state).toMatchObject({
      phase: "bought",
      result: { action: expect.stringContaining("unknown: the settings") },
    });
    expect(view.state.follow).toBeUndefined();
    expect(view.alarmAt).toBeNull();
  });

  it("drops a poll that outlives a disarm", async () => {
    await catcher().arm();
    await alarm();
    runtime.fetch = async (url, init) => {
      if (url.includes("/server_types")) await catcher().disarm();
      return fake.fetch(url, init);
    };
    const view = await alarm();
    expect(view).toMatchObject({ state: { phase: "idle", polls: 1 }, alarmAt: null });
  });

  it("stops when the settings turn invalid while it is armed", async () => {
    await catcher().arm();
    await alarm();
    const before = fake.requests.length;
    await settings({ HETZNER_CATCHER_NAME: "Not A Name" });
    const view = await alarm();
    expect(view.state).toMatchObject({
      phase: "stopped",
      reason: expect.stringContaining("settings became incomplete"),
    });
    expect(view.alarmAt).toBeNull();
    expect(fake.requests).toHaveLength(before);
  });

  it("refuses every action that needs the settings while they are invalid", async () => {
    await settings({ HETZNER_CATCHER_TYPES: "cx43" });
    for (const answer of [await catcher().arm(), await catcher().preflight(), await catcher().rehearse()]) {
      expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("not complete yet") });
    }
    expect(await catcher().view()).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(fake.requests).toEqual([]);
  });
});

suite("the alarm chain", () => {
  it("goes on after an unexpected error in the alarm itself", async () => {
    await catcher().arm();
    await alarm();
    let explode = false;
    fake.hook = (_method, path) => {
      explode = path === "/server_types";
    };
    runtime.now = () => {
      if (explode) {
        explode = false;
        throw new Error("the clock broke");
      }
      return clock;
    };
    const view = await alarm();
    expect(view.state.phase).toBe("armed");
    expect(view.alarmAt).toBe(clock + 15_000);
    expect(lines(view)).toContain("alarm failed: unexpected Error");
  });

  it("is restarted by the watchdog when the alarm is missing, and only then", async () => {
    await catcher().watchdog();
    expect((await catcher().view()).alarmAt).toBeNull();

    await catcher().arm();
    await alarm();
    const scheduled = (await catcher().view()).alarmAt;
    await catcher().watchdog();
    expect((await catcher().view()).alarmAt).toBe(scheduled);

    await runInDurableObject(catcher(), (_instance, state) => state.storage.deleteAlarm());
    await catcher().watchdog();
    const view = await catcher().view();
    expect(view.alarmAt).toBe(clock);
    expect(lines(view)).toContain("the alarm was missing; restarted");
  });

  it("does not let the watchdog interfere with a running alarm", async () => {
    await catcher().arm();
    await alarm();
    runtime.fetch = async (url, init) => {
      await catcher().watchdog();
      return fake.fetch(url, init);
    };
    const view = await alarm();
    expect(lines(view)).not.toContain("the alarm was missing; restarted");
    expect(view.alarmAt).toBe(clock + 15_000);
  });
});

suite("preflight and rehearsal", () => {
  it("keeps the preflight report", async () => {
    expect(await catcher().preflight()).toMatchObject({ ok: true, message: "Test passed." });
    const view = await catcher().view();
    expect(view.state.report).toMatchObject({ title: "Preflight", passed: true, at: clock });
    expect(view.state.report?.lines).toContain("ok   SSH key deploy-key exists");
    expect(fake.messages).toHaveLength(1);
    fake.sshKeys = [];
    expect(await catcher().preflight()).toMatchObject({ ok: false, message: "Test failed; see the report." });
  });

  it("rehearses in stages, one alarm each, and keeps the report", async () => {
    fake.types.set("cx23", serverType("cx23", "x86", "5.49", LOCATIONS));
    expect(await catcher().rehearse()).toMatchObject({ ok: true });
    expect(await catcher().rehearse()).toMatchObject({ ok: false, message: "The paid test order is still running." });
    expect(await catcher().arm()).toMatchObject({ ok: false, message: "The paid test order is still running." });
    expect(await catcher().preflight()).toMatchObject({ ok: false, message: "The paid test order is still running." });

    let view = await alarm();
    expect(view.state.job).toMatchObject({ stage: "follow", server: 1001 });
    expect(fake.names()).toContain(REHEARSAL_NAME);
    expect(view.alarmAt).toBe(clock + 5_000);
    view = await alarm();
    expect(view.state.job).toMatchObject({ stage: "cleanup", action: "success", attempt: 0 });
    expect(view.alarmAt).toBe(clock);
    view = await alarm();
    expect(view.state.job).toMatchObject({ stage: "cleanup", attempt: 1, left: [1001] });
    expect(view.alarmAt).toBe(clock + 15_000);
    view = await alarm(3);
    expect(view.state.job).toBeUndefined();
    expect(view.state.report).toMatchObject({ title: "Rehearsal", passed: true });
    expect(view).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(fake.names()).toEqual(["marker"]);
    expect(fake.messages.at(-1)).toContain("rehearsal passed");
  });

  it("refuses a rehearsal while the catcher is armed", async () => {
    await catcher().arm();
    expect(await catcher().rehearse()).toMatchObject({ ok: false, message: expect.stringContaining("Pause first") });
  });

  it("drops a rehearsal when the settings turn invalid", async () => {
    fake.types.set("cx23", serverType("cx23", "x86", "5.49", LOCATIONS));
    await catcher().rehearse();
    await settings({ HETZNER_CATCHER_CURRENCY: "euro" });
    const view = await alarm();
    expect(view.state.job).toBeUndefined();
    expect(view).toMatchObject({ state: { phase: "idle" }, alarmAt: null });
    expect(view.state.report).toMatchObject({ title: "Rehearsal", passed: false });
    expect(view.state.report?.lines.join(" ")).toContain(REHEARSAL_NAME);
  });
});

suite("what is stored", () => {
  it("holds the secrets in the settings and nowhere else, and only the latest events", async () => {
    for (let count = 0; count < 13; count += 1) await catcher().preflight();
    await catcher().arm();
    fake.actionStatus = "running";
    stock();
    const view = await alarm();
    const stored = await storage();
    expect(stored.settings).toEqual(SETTINGS);
    expect(stored.state).toMatchObject({ phase: "bought", follow: { id: 5 } });
    // Each kind keeps its own last 200 lines, so the polls of a long search never push out a purchase.
    const kinds = (stored.events as { kind: string }[]).map((entry) => entry.kind);
    expect(kinds.filter((kind) => kind === "search")).toHaveLength(200);
    expect(kinds.filter((kind) => kind === "purchase").length).toBeGreaterThan(0);
    expect(view.events).toHaveLength(60);
    expect(view.purchases.some((entry) => entry.line.startsWith("bought cx43@nbg1 id="))).toBe(true);
    const text = JSON.stringify([stored.state, stored.events, view]);
    for (const secret of [CONFIG.token, "bot-secret", ADMIN_KEY, "cloud-config"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("is one object per deployment", async () => {
    await catcher().view();
    expect(await listDurableObjectIds(env.CATCHER)).toHaveLength(1);
  });
});
