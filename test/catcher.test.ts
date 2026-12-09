import { expect, it, describe as suite } from "vitest";
import {
  ApiError,
  CLOSING,
  describe,
  Hetzner,
  httpSend,
  listTypes,
  Notifier,
  type Notify,
  preflight,
  REHEARSAL_NAME,
  Transient,
} from "../src/catcher";
import { cloud, type Failure, FakeCloud, LOCATIONS, OURS, serverType } from "./fake-cloud";
import { CONFIG, everything, harness, rehearse, run } from "./helpers";

const bought = (messages: string[]): string[] => messages.filter((message) => message.includes("bought target"));

suite("polling and ordering", () => {
  it("sends no order without stock and keeps polling with two requests per poll", async () => {
    const h = harness(cloud());
    const counts: number[] = [];
    const end = await run(h, { polls: 3, between: () => counts.push(h.cloud.requests.length) });
    expect(end.status).toBe("polling");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.sleeps).toEqual([15, 15, 15]);
    expect(h.records).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(h.cloud.messages[0]).toContain("armed");
    expect((counts[1] as number) - (counts[0] as number)).toBe(2);
    expect((counts[2] as number) - (counts[1] as number)).toBe(2);
    expect(h.cloud.requests.slice(-2).map(([method, path]) => `${method} ${path}`)).toEqual([
      "GET /servers",
      "GET /server_types",
    ]);
  });

  it("orders the first type in its first orderable location, once", async () => {
    const h = harness(cloud({ cx43: ["fsn1", "hel1"], cax31: LOCATIONS }));
    const end = await run(h);
    expect(h.cloud.orders()).toEqual([
      {
        name: "target",
        server_type: "cx43",
        location: "fsn1",
        image: 111,
        ssh_keys: ["deploy-key"],
        user_data: "#cloud-config\n",
        labels: OURS,
        start_after_create: true,
      },
    ]);
    expect(end).toMatchObject({ status: "bought", result: { status: "bought", action: "success" } });
  });

  it("leaves user data out of the order when none is configured", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }), { ...CONFIG, userData: undefined });
    await run(h);
    expect(h.cloud.orders()[0]).not.toHaveProperty("user_data");
  });

  it("orders the arm type with the arm image when only that is orderable", async () => {
    const h = harness(cloud({ cax31: ["hel1"] }));
    await run(h);
    expect(h.cloud.orders()).toMatchObject([{ server_type: "cax31", location: "hel1", image: 222 }]);
  });

  it("moves to the next candidate on an out-of-stock answer", async () => {
    const h = harness(cloud({ cx43: ["nbg1", "fsn1"], cax31: ["nbg1"] }));
    h.cloud.refusals = { "cx43@nbg1": [412, "resource_unavailable"], "cx43@fsn1": [422, "placement_error"] };
    const end = await run(h);
    expect(h.cloud.orders().map((order) => `${order.server_type}@${order.location}`)).toEqual([
      "cx43@nbg1",
      "cx43@fsn1",
      "cax31@nbg1",
    ]);
    expect(end).toMatchObject({ result: { server_type: "cax31" } });
  });

  it("keeps polling without a result when every order is out of stock", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.refusals = { "cx43@nbg1": [412, "resource_unavailable"] };
    const end = await run(h, { polls: 2 });
    expect(end.status).toBe("polling");
    expect(h.cloud.orders()).toHaveLength(2);
    expect(h.records).toEqual([]);
  });

  it("resolves the image once per architecture in a poll", async () => {
    const types = [serverType("cx43", "x86", "15.99", ["nbg1"]), serverType("cx53", "x86", "15.99", ["nbg1"])];
    const h = harness(new FakeCloud(types), {
      ...CONFIG,
      types: [
        { name: "cx43", cap: "16" },
        { name: "cx53", cap: "16" },
      ],
    });
    h.cloud.refusals = { "cx43@nbg1": [412, "resource_unavailable"] };
    await run(h, { verified: true });
    expect(h.cloud.orders()).toHaveLength(2);
    expect(h.cloud.requests.filter(([, path]) => path === "/images")).toHaveLength(1);
  });

  it("follows every page of the server type list", async () => {
    const h = harness(cloud({ cax31: ["hel1"] }));
    h.cloud.pageSize = 1;
    expect(await listTypes(h.deps.api)).toHaveLength(2);
    expect(h.cloud.requests).toHaveLength(2);
    expect(await run(h)).toMatchObject({ status: "bought", result: { server_type: "cax31" } });
  });

  it("stops on a pagination that never ends", async () => {
    const h = harness(cloud());
    h.cloud.failures = {
      "GET /server_types": JSON.stringify({ server_types: [], meta: { pagination: { next_page: 2 } } }),
    };
    expect(await run(h)).toMatchObject({ status: "stopped", reason: "unexpected MalformedAnswer" });
  });

  it("skips a location that does not carry the type", async () => {
    const types = [serverType("cx43", "x86", "15.99", ["fsn1"], ["fsn1"]), serverType("cax31", "arm", "20.99")];
    const h = harness(new FakeCloud(types));
    await run(h);
    expect(h.cloud.orders()).toMatchObject([{ location: "fsn1" }]);
  });
});

suite("the duplicate guard", () => {
  it("sends no order when a foreign server has the name", async () => {
    const h = harness(cloud({ cx43: LOCATIONS, servers: ["marker", "target"] }));
    const end = await run(h);
    expect(end.status).toBe("stopped");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(h.cloud.messages[0]).toContain("already exists");
    expect(h.cloud.messages[0]).toContain("without an order");
  });

  it("reports a lost order answer as the purchase it was", async () => {
    const h = harness(cloud({ cx43: ["fsn1"] }));
    h.cloud.loseOrderAnswer = true;
    const end = await run(h);
    expect(h.cloud.orders()).toHaveLength(1);
    expect(end).toMatchObject({
      status: "bought",
      result: { server_type: "cx43", location: "fsn1", price_monthly_net: "15.99", currency: "EUR" },
    });
    expect(end.status === "bought" && end.result.action).toContain("order answer was lost");
    expect(bought(h.cloud.messages)).toHaveLength(1);
    expect(h.cloud.messages.join(" ")).not.toContain("without an order");
  });

  it("retries a server error on the order without a second server", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.failures = { "POST /servers": [504, "timeout"] };
    const end = await run(h, {
      between: () => {
        h.cloud.failures = {};
      },
    });
    expect(h.cloud.names().filter((name) => name === "target")).toHaveLength(1);
    expect(end.status).toBe("bought");
  });

  it("reports a garbled order answer as a purchase", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.garbledOrderAnswer = true;
    const end = await run(h);
    expect(h.cloud.orders()).toHaveLength(1);
    expect(end).toMatchObject({ status: "bought", result: { server_type: "cx43" } });
    expect(bought(h.cloud.messages)).toHaveLength(1);
    expect(h.cloud.messages.join(" ")).not.toContain("without an order");
  });

  it("adopts its own server when the result was never recorded", async () => {
    const h = harness(cloud());
    h.cloud.addServer("target", h.cloud.types.get("cax31"), "hel1", OURS);
    const end = await run(h);
    expect(h.cloud.orders()).toEqual([]);
    expect(end).toMatchObject({ status: "bought", result: { server_type: "cax31" } });
    expect(h.cloud.messages[0]).toContain("bought target");
    expect(h.cloud.messages[0]).toContain("type cax31 (8 vCPU, 16 GB RAM, 160 GB disk, arm), location hel1");
  });

  it("names the type alone when the server details are switched off", async () => {
    const h = harness(cloud(), { ...CONFIG, serverDetails: false });
    h.cloud.addServer("target", h.cloud.types.get("cax31"), "hel1", OURS);
    await run(h);
    expect(h.cloud.messages[0]).toContain("type cax31, location hel1");
  });
});

suite("the purchase", () => {
  it("is reported before it is recorded, and recorded before the create action is followed", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    let seen: string[] | undefined;
    await run(h, {
      record: () => {
        seen ??= [...h.cloud.messages];
      },
    });
    expect(bought(seen ?? [])).toHaveLength(1);
    expect(seen?.join(" ")).not.toContain("create action");
    expect(h.records[0]).not.toHaveProperty("action");
    expect(h.records.at(-1)).toMatchObject({ action: "success" });
  });

  it("names the server in one message and the create action in the next", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    await run(h);
    const [armed, purchase, action] = h.cloud.messages as [string, string, string];
    for (const expected of ["armed", "target", "cx43 up to 16.00", "EUR", "nbg1, fsn1, hel1", "every 15 s"]) {
      expect(armed).toContain(expected);
    }
    for (const expected of [
      "bought target",
      "cx43",
      "nbg1",
      "id 1001",
      "203.0.113.7",
      "2001:db8::/64",
      "15.99 EUR",
      CLOSING,
    ]) {
      expect(purchase).toContain(expected);
    }
    expect(action).toContain("create action: success");
    expect(h.cloud.messages).toHaveLength(3);
  });

  it("keeps the purchase and says so when it cannot be recorded", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    const end = await run(h, {
      record: () => {
        throw new Error("disk full");
      },
    });
    expect(end.status).toBe("bought");
    expect(h.cloud.orders()).toHaveLength(1);
    expect(bought(h.cloud.messages)).toHaveLength(1);
    expect(h.cloud.messages.at(-1)).toContain("unexpected Error. Check the Hetzner console");
  });

  it("reports a failed create action without a second order", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.actionStatus = "error";
    const end = await run(h);
    expect(h.cloud.orders()).toHaveLength(1);
    expect(end).toMatchObject({ status: "bought", result: { action: "error (action_failed)" } });
    expect(h.cloud.messages.at(-1)).toContain("error (action_failed)");
  });

  it("reports a create action that is still running after five minutes", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.actionStatus = "running";
    const end = await run(h);
    expect(end).toMatchObject({ result: { action: "still running" } });
    expect(h.sleeps.reduce((sum, seconds) => sum + seconds, 0)).toBe(300);
  });

  it("does not lose the purchase over a failed action check", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.failures = { "GET /actions/5": [503, "service_error"] };
    const end = await run(h);
    expect(end).toMatchObject({ status: "bought", result: { action: "still running" } });
    expect(h.logs.join("\n")).toContain("action check failed: 503 service_error");
  });

  it("keeps the bought result when the action answer is malformed", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.failures = { "GET /actions/5": "{}" };
    const end = await run(h);
    expect(end).toMatchObject({ status: "bought", result: { action: "unknown (unexpected MalformedAnswer)" } });
    expect(h.cloud.orders()).toHaveLength(1);
    expect(bought(h.cloud.messages)).toHaveLength(1);
  });

  it("settles at once when the order answer says the action is over", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    const route = h.cloud.route.bind(h.cloud);
    h.cloud.route = (method, path, query, payload) => {
      const [status, answer] = route(method, path, query, payload);
      if (method === "POST") (answer.action as Record<string, unknown>).status = "success";
      return [status, answer];
    };
    const end = await run(h);
    expect(end).toMatchObject({ result: { action: "success" } });
    expect(end.outcomes.at(-1)).not.toHaveProperty("follow");
    expect(h.cloud.requests.filter(([, path]) => path.startsWith("/actions/"))).toEqual([]);
  });

  it("survives an incomplete server description", () => {
    const server = {
      id: 7,
      server_type: { name: "cx43", prices: [{ location: "nbg1", price_monthly: { net: "not a number" } }] },
      location: { name: "nbg1" },
    };
    expect(describe(CONFIG, server)).toMatchObject({ server_id: 7, price_monthly_net: "unknown", ipv4: undefined });
    expect(describe(CONFIG, {})).toMatchObject({ status: "bought", price_monthly_net: "unknown" });
  });
});

suite("the price cap", () => {
  it("never orders a type above its cap", async () => {
    const h = harness(cloud({ cx43: LOCATIONS, cax31: ["fsn1"], cx43Price: "16.0100" }));
    await run(h);
    expect(h.cloud.orders()).toMatchObject([{ server_type: "cax31", location: "fsn1" }]);
  });

  it("stops before the first poll when every type is above its cap", async () => {
    const h = harness(cloud({ cx43: LOCATIONS, cax31: LOCATIONS, cx43Price: "19.99", cax31Price: "25.99" }));
    const end = await run(h);
    expect(end.status).toBe("stopped");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(h.cloud.messages[0]).toContain("price cap");
  });

  it("stops with one message when the prices rise above every cap later", async () => {
    const h = harness(cloud());
    const end = await run(h, {
      between: () => {
        h.cloud.types.set("cx43", serverType("cx43", "x86", "19.99", LOCATIONS));
        h.cloud.types.set("cax31", serverType("cax31", "arm", "25.99", LOCATIONS));
      },
    });
    expect(end).toMatchObject({ status: "stopped" });
    expect(end.status === "stopped" && end.reason).toContain("every wanted type is above its price cap");
    expect(end.status === "stopped" && end.reason).toContain("cx43@nbg1=yes(19.99>16.00)");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(2);
  });
});

suite("failures", () => {
  it("stops and reports a rejected token", async () => {
    const h = harness(cloud({ cx43: LOCATIONS }));
    h.cloud.failures = { "GET /servers": [401, "unauthorized"] };
    const end = await run(h);
    expect(end.status).toBe("stopped");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(h.cloud.messages[0]).toContain("without an order: 401 unauthorized");
    expect(h.logs.join("\n")).toContain("lookup after the error failed: ApiError");
  });

  it("stops and reports a refused order that is not about stock", async () => {
    const h = harness(cloud({ cx43: LOCATIONS }));
    h.cloud.refusals = { "cx43@nbg1": [403, "resource_limit_exceeded"] };
    const end = await run(h);
    expect(h.cloud.orders()).toHaveLength(1);
    expect(end.status).toBe("stopped");
    expect(h.cloud.messages.at(-1)).toContain("resource_limit_exceeded");
  });

  const transient: [string, Failure][] = [
    ["a network error", new Transient("network: TypeError")],
    ["503", [503, "service_error"]],
    ["429", [429, "rate_limit_exceeded"]],
    ["409 conflict", [409, "conflict"]],
    ["423 locked", [423, "locked"]],
    ["a JSON array", "[]"],
    ["HTML", "<html>"],
  ];
  it.each(transient)("retries after %s", async (_name, failure) => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.failures = { "GET /server_types": failure };
    const end = await run(h, {
      between: () => {
        h.cloud.failures = {};
      },
    });
    expect(end.outcomes[0]).toMatchObject({ kind: "retry" });
    expect(end.status).toBe("bought");
    expect(h.cloud.orders()).toHaveLength(1);
    expect(h.sleeps[0]).toBe(15);
  });

  it("stops on an unexpected answer with its class name only", async () => {
    const h = harness(cloud({ cx43: LOCATIONS }));
    h.cloud.failures = { "GET /server_types": "{}" };
    const end = await run(h);
    expect(end).toMatchObject({ status: "stopped", reason: "unexpected MalformedAnswer" });
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(h.cloud.messages[0]).toContain("unexpected MalformedAnswer");
    expect(h.cloud.messages[0]).toContain("Check the Hetzner console");
  });

  it("stops before any poll when Telegram does not take the armed message", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.notifyStatus = 500;
    const end = await run(h);
    expect(end).toMatchObject({ status: "stopped", reason: "the armed message could not be delivered by telegram" });
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(6);
    expect(h.sleeps).toEqual([5, 5, 5, 5]);
  });

  it("sends no order when the operator disarmed during the poll", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    const end = await run(h, { polls: 1, live: () => false });
    expect(end.status).toBe("polling");
    expect(h.cloud.orders()).toEqual([]);
    expect(h.logs).toContain("disarmed during the poll: no order sent");
  });

  it("keeps the purchase when Telegram fails later", async () => {
    const h = harness(cloud());
    const end = await run(h, {
      between: () => {
        h.cloud.notifyStatus = 500;
        h.cloud.types.set("cx43", serverType("cx43", "x86", "15.99", ["nbg1"]));
      },
    });
    expect(end).toMatchObject({ status: "bought", result: { action: "success" } });
    expect(h.cloud.orders()).toHaveLength(1);
    expect(h.cloud.messages).toHaveLength(7);
    expect(h.logs).toContain("the purchase message was NOT delivered");
    expect(h.logs.join("\n")).toContain("telegram attempt 3 failed: HTTP 500");
  });

  it("stops on an unknown type or image", async () => {
    const missing = harness(new FakeCloud([serverType("cx43", "x86", "15.99", ["nbg1"])]));
    expect(await run(missing)).toMatchObject({ reason: expect.stringContaining("server type cax31 exists") });
    const later = harness(new FakeCloud([serverType("cx43", "x86", "15.99", ["nbg1"])]));
    expect(await run(later, { verified: true })).toMatchObject({ reason: "server type cax31 does not exist" });

    const image = harness(cloud({ cx43: ["nbg1"] }));
    image.cloud.images = {};
    expect(await run(image)).toMatchObject({ reason: expect.stringContaining("image ubuntu-24.04 exists for x86") });
    const imageLater = harness(cloud({ cx43: ["nbg1"] }));
    imageLater.cloud.images = {};
    expect(await run(imageLater, { verified: true })).toMatchObject({
      reason: "image ubuntu-24.04 for x86 does not exist",
    });
    expect(imageLater.cloud.orders()).toEqual([]);
  });

  it("stops when the account currency is not the configured one", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    h.cloud.currency = "USD";
    const end = await run(h);
    expect(end).toMatchObject({ status: "stopped", reason: "checks failed: account currency is EUR" });
    expect(h.cloud.orders()).toEqual([]);
  });

  it("stops when the token belongs to another project", async () => {
    const h = harness(cloud({ cx43: ["nbg1"], servers: [] }));
    expect(await run(h)).toMatchObject({ reason: expect.stringContaining("the project that holds marker") });
    expect(h.cloud.orders()).toEqual([]);
  });

  it("says so when no project marker is configured", async () => {
    const h = harness(cloud({ cx43: ["nbg1"], servers: [] }), { ...CONFIG, projectMarker: undefined });
    expect((await run(h)).status).toBe("bought");
    expect(h.logs.join("\n")).toContain("project not verified");
  });
});

suite("secrets", () => {
  it("never reach a log line, a record or a message", async () => {
    const failing = harness(cloud({ cx43: ["nbg1"] }));
    failing.cloud.notifyStatus = 500;
    const unexpected = harness(cloud({ cx43: ["nbg1"] }));
    unexpected.cloud.failures = { "GET /servers": new TypeError("Invalid header value Bearer hetzner-secret") };
    const fine = harness(cloud({ cx43: ["nbg1"] }));
    for (const h of [failing, unexpected, fine]) {
      const text = everything(h, await run(h));
      for (const secret of [CONFIG.token, "bot-secret"]) expect(text).not.toContain(secret);
    }
    expect(await run(harness(unexpected.cloud))).toMatchObject({ reason: "unexpected TypeError" });
  });

  it("are sent only where they belong", async () => {
    const h = harness(cloud({ cx43: ["nbg1"] }));
    await run(h);
    for (const { url, headers } of h.cloud.seen) {
      const telegram = url.startsWith("https://api.telegram.org/");
      expect(url.startsWith("https://api.hetzner.cloud/v1/") || telegram).toBe(true);
      expect(headers.Authorization).toBe(telegram ? undefined : `Bearer ${CONFIG.token}`);
      expect(url.includes("bot-secret")).toBe(telegram);
      expect(url).not.toContain(CONFIG.token);
    }
  });
});

suite("the clients", () => {
  it("retries a Telegram network error", async () => {
    const attempts: string[] = [];
    const logs: string[] = [];
    const telegram = new Notifier(
      { channel: "telegram", botToken: "bot-secret", chatId: "42" },
      async (_method, url) => {
        attempts.push(url);
        if (attempts.length < 2) throw new Transient("network: TypeError");
        if (attempts.length < 3) throw new RangeError("https://api.telegram.org/botbot-secret/");
        return { status: 200, body: "{}" };
      },
      async () => {},
      (line) => logs.push(line),
    );
    expect(await telegram.send("hello")).toBe(true);
    expect(attempts).toHaveLength(3);
    expect(logs).toEqual(["telegram attempt 1 failed: network: TypeError", "telegram attempt 2 failed: RangeError"]);
  });

  it("maps answers and network errors of fetch", async () => {
    const send = httpSend(async () => new Response("{}", { status: 412 }));
    expect(await send("GET", "https://example.invalid", {})).toEqual({ status: 412, body: "{}" });
    const down = httpSend(async () => {
      throw new TypeError("fetch failed for https://example.invalid/?token=secret");
    });
    await expect(down("GET", "https://example.invalid", {})).rejects.toThrow(new Transient("network: TypeError"));
    const odd = httpSend(() => Promise.reject("not an error"));
    await expect(odd("GET", "https://example.invalid", {})).rejects.toThrow("network: Error");
  });

  it("treats an unreadable error body as a refusal, not a crash", async () => {
    const api = new Hetzner("t", async () => ({ status: 403, body: "<html>" }));
    const refusal = await api.call("GET", "/servers").catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(ApiError);
    expect(refusal).toMatchObject({ status: 403, code: "unknown", message: "403 unknown" });
    const empty = new Hetzner("t", async () => ({ status: 204, body: "" }));
    expect(await empty.call("DELETE", "/servers/1")).toEqual({});
    expect(api.requests).toBe(1);
  });
});

suite("the notification channel", () => {
  const NTFY: Notify = { channel: "ntfy", url: "https://ntfy.example/topic-secret", token: "ntfy-secret" };
  const PUSHOVER: Notify = {
    channel: "pushover",
    appToken: "appSecretappSecretappSecret123",
    userKey: "userSecretuserSecretuserSecre1",
  };
  const EMAIL: Notify = {
    channel: "email",
    apiToken: "mail-secret",
    accountId: "0123456789abcdef0123456789abcdef",
    from: "catcher@example.org",
    to: "owner@example.org",
  };
  const using = (notify: Notify, stock: string[] = ["nbg1"]) => harness(cloud({ cx43: stock }), { ...CONFIG, notify });
  const sent = (h: ReturnType<typeof harness>) =>
    h.cloud.seen.filter(({ url }) => !url.startsWith("https://api.hetzner.cloud/"));

  it("is ntfy: the text goes to the topic, with the access token when there is one", async () => {
    const h = using(NTFY);
    expect(await run(h)).toMatchObject({ status: "bought", result: { action: "success" } });
    expect(h.cloud.messages).toHaveLength(3);
    expect(h.cloud.messages[1]).toContain("Hetzner catcher: bought target");
    for (const { url, headers } of sent(h)) {
      expect(url).toBe("https://ntfy.example/topic-secret");
      expect(headers).toEqual({ "Content-Type": "text/plain; charset=utf-8", Authorization: "Bearer ntfy-secret" });
    }
    const open = using({ channel: "ntfy", url: "https://ntfy.example/topic-secret" });
    await run(open);
    expect(sent(open)[0]?.headers).toEqual({ "Content-Type": "text/plain; charset=utf-8" });
  });

  it("is Pushover: one form post, the first line as the title, within Pushover's limits", async () => {
    const h = using(PUSHOVER);
    expect(await run(h)).toMatchObject({ status: "bought", result: { action: "success" } });
    expect(h.cloud.messages).toHaveLength(3);
    expect(h.cloud.messages[1]).toMatch(/^Hetzner catcher: bought target/);
    for (const { url, headers } of sent(h)) {
      expect(url).toBe("https://api.pushover.net/1/messages.json");
      expect(headers).toEqual({ "Content-Type": "application/x-www-form-urlencoded" });
    }

    const bodies: URLSearchParams[] = [];
    const notifier = new Notifier(
      PUSHOVER,
      async (_method, _url, _headers, body) => {
        bodies.push(new URLSearchParams(body as string));
        return { status: 200, body: '{"status":1}' };
      },
      async () => {},
      () => {},
    );
    expect(await notifier.send(`${"t".repeat(300)}\n${"ü".repeat(2000)}`)).toBe(true);
    expect(await notifier.send("one line only")).toBe(true);
    const [long, short] = bodies;
    expect(long?.get("token")).toBe("appSecretappSecretappSecret123");
    expect(long?.get("user")).toBe("userSecretuserSecretuserSecre1");
    expect(long?.get("title")).toBe("t".repeat(250));
    expect(long?.get("message")).toBe("ü".repeat(1024));
    expect([short?.get("title"), short?.get("message")]).toEqual(["one line only", "one line only"]);
  });

  it("is e-mail: one message through the Cloudflare API, its first line as the subject", async () => {
    const h = using(EMAIL);
    const bodies: Record<string, string>[] = [];
    const transport = h.cloud.transport;
    h.deps.notifier = new Notifier(
      EMAIL,
      (method, url, headers, body) => {
        if (url.startsWith("https://api.cloudflare.com/")) bodies.push(JSON.parse(body as string));
        return transport(method, url, headers, body);
      },
      h.deps.sleep,
      h.deps.log,
    );
    expect(await run(h)).toMatchObject({ status: "bought" });
    expect(bodies).toHaveLength(3);
    expect(bodies[1]).toMatchObject({
      from: "catcher@example.org",
      to: "owner@example.org",
      subject: "Hetzner catcher: bought target",
      text: expect.stringContaining("IPv4 203.0.113.7"),
    });
    for (const { url, headers } of sent(h)) {
      expect(url).toBe(
        "https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/email/sending/send",
      );
      expect(headers.Authorization).toBe("Bearer mail-secret");
    }
  });

  const refusals: [string, (h: ReturnType<typeof harness>) => void, string][] = [
    [
      "an HTTP error",
      (h) => {
        h.cloud.notifyStatus = 403;
      },
      "HTTP 403",
    ],
    [
      "an answer without success",
      (h) => {
        h.cloud.emailAnswer = { success: false, errors: [{ code: 10001 }] };
      },
      "the answer does not say success",
    ],
    [
      "a bounced recipient",
      (h) => {
        h.cloud.emailAnswer = { success: true, result: { permanent_bounces: ["owner@example.org"] } };
      },
      "the recipient is refused",
    ],
    [
      "a suppressed recipient",
      (h) => {
        h.cloud.emailAnswer = { success: true, result: { suppressed_recipients: ["owner@example.org"] } };
      },
      "the recipient is refused",
    ],
    [
      "an answer that is not JSON",
      (h) => {
        h.cloud.emailAnswer = undefined as never;
      },
      "SyntaxError",
    ],
  ];
  it.each(refusals)("stops before any poll when the e-mail meets %s", async (_name, arrange, failure) => {
    const h = using(EMAIL);
    arrange(h);
    expect(await run(h)).toMatchObject({ reason: "the armed message could not be delivered by email" });
    expect(h.cloud.orders()).toEqual([]);
    expect(h.logs).toContain(`email attempt 3 failed: ${failure}`);
  });

  it("is none: nothing is sent, and the catcher still checks, buys and stops", async () => {
    const h = using({ channel: "none" });
    expect(await run(h)).toMatchObject({ status: "bought", result: { action: "success" } });
    expect(sent(h)).toEqual([]);
    expect(h.cloud.messages).toEqual([]);
    expect(h.logs).toContain("armed");
    expect(h.logs).not.toContain("the purchase message was NOT delivered");

    const report = await preflight(using({ channel: "none" }, []).deps, { ...CONFIG, notify: { channel: "none" } });
    expect(report.passed).toBe(true);
    expect(report.lines.at(-1)).toBe("     notifications are off: nothing is sent, watch the status page");
  });

  it("keeps its secrets out of every log line, record and message", async () => {
    for (const notify of [NTFY, PUSHOVER, EMAIL]) {
      const failing = using(notify);
      failing.cloud.notifyStatus = 500;
      for (const h of [failing, using(notify)]) {
        const text = everything(h, await run(h));
        for (const secret of ["ntfy-secret", "topic-secret", "mail-secret", "Secret"])
          expect(text).not.toContain(secret);
      }
    }
  });
});

suite("preflight", () => {
  it("passes on a ready project without ordering", async () => {
    const h = harness(cloud());
    const report = await preflight(h.deps, h.config);
    expect(report.passed).toBe(true);
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.messages).toHaveLength(1);
    expect(report.lines.filter((line) => line.startsWith("FAIL"))).toEqual([]);
    expect(report.lines).toContain("     cx43@nbg1: orderable=no 15.99 EUR net (cap 16.00)");
    expect(h.logs).toEqual(report.lines);
  });

  it("reports every problem", async () => {
    const types = [serverType("cx43", "x86", "17.00", [], ["nbg1"]), serverType("cax31", "arm", "20.99")];
    const h = harness(new FakeCloud(types, ["other", "target"]), { ...CONFIG, locations: [...LOCATIONS, "ash"] });
    h.cloud.sshKeys = [];
    h.cloud.images = { x86: 111 };
    h.cloud.notifyStatus = 403;
    h.cloud.currency = "USD";
    const report = await preflight(h.deps, h.config);
    expect(report.passed).toBe(false);
    expect(report.lines.filter((line) => line.startsWith("FAIL"))).toEqual([
      "FAIL no server named target yet",
      "FAIL account currency is EUR",
      "FAIL token belongs to the project that holds marker",
      "FAIL SSH key deploy-key exists",
      "FAIL location ash carries a wanted type",
      "FAIL image ubuntu-24.04 exists for arm",
      "FAIL test message delivered by telegram",
    ]);
  });

  it("fails on a type that no wanted location carries, or that does not exist", async () => {
    const types = [serverType("cx43", "x86", "15.99", [], ["ash"]), serverType("cax31", "arm", "25.00")];
    const h = harness(new FakeCloud(types), { ...CONFIG, types: [...CONFIG.types, { name: "cx99", cap: "1" }] });
    const failed = (await preflight(h.deps, h.config)).lines.filter((line) => line.startsWith("FAIL"));
    expect(failed).toEqual([
      "FAIL cx43 is carried in a wanted location",
      "FAIL server type cx99 exists",
      "FAIL a wanted type is within its price cap",
    ]);
  });

  it("turns a refusal or an unexpected error into one line", async () => {
    const refused = harness(cloud());
    refused.cloud.failures = { "GET /server_types": [401, "unauthorized"] };
    expect((await preflight(refused.deps, refused.config)).lines.at(-1)).toBe("FAIL 401 unauthorized");
    const broken = harness(cloud());
    broken.cloud.failures = { "GET /pricing": new TypeError("Bearer hetzner-secret") };
    const report = await preflight(broken.deps, broken.config);
    expect(report).toMatchObject({ passed: false });
    expect(report.lines.at(-1)).toBe("FAIL unexpected TypeError");
  });
});

suite("rehearsal", () => {
  const small = (orderable: string[] = ["nbg1"]): FakeCloud =>
    new FakeCloud([
      serverType("cx23", "x86", "5.49", orderable),
      serverType("cx43", "x86", "15.99"),
      serverType("cax31", "arm", "20.99"),
    ]);

  it("orders the cheapest matching type and deletes it", async () => {
    const h = harness(
      new FakeCloud([
        serverType("cx23", "x86", "5.49", ["nbg1", "hel1"]),
        serverType("cax11", "arm", "4.49", ["hel1"]),
        serverType("cx22", "x86", "3.99", LOCATIONS, LOCATIONS, { announced: "2026-01-01" }),
        serverType("ccx13", "x86", "3.00", ["ash"], ["ash"]),
        serverType("cx43", "x86", "15.99", LOCATIONS),
        serverType("cax31", "arm", "20.99"),
      ]),
    );
    const report = await rehearse(h);
    expect(report.passed).toBe(true);
    expect(h.cloud.orders()).toMatchObject([{ name: REHEARSAL_NAME, server_type: "cax11", location: "hel1" }]);
    expect(h.cloud.names()).toEqual(["marker"]);
    expect(h.records).toEqual([]);
    const [purchase, action, verdict] = h.cloud.messages as [string, string, string];
    expect(purchase).toContain(`bought ${REHEARSAL_NAME}`);
    expect(purchase).toContain("This is the rehearsal");
    expect(purchase).not.toContain(CLOSING);
    expect(action).toContain("create action: success");
    expect(verdict).toContain("rehearsal passed");
    expect(report.lines).toEqual([
      "rehearsal with cax11@hel1, 4.49 EUR per month net",
      "order: success; rehearsal server deleted: yes",
    ]);
  });

  it("skips a type that is deprecated in the location, or of another architecture", async () => {
    const leaving = serverType("cx23", "x86", "5.49", ["nbg1"]);
    (leaving.locations as { deprecation: unknown }[])[0] = { name: "nbg1", available: true, deprecation: {} } as never;
    const h = harness(
      new FakeCloud([
        leaving,
        serverType("cax11", "arm", "4.49", ["hel1"]),
        serverType("cx43", "x86", "15.99", ["fsn1"]),
      ]),
      { ...CONFIG, types: [{ name: "cx43", cap: "16.00" }] },
    );
    await rehearse(h);
    expect(h.cloud.orders()).toMatchObject([{ server_type: "cx43", location: "fsn1" }]);
  });

  it("deletes the server after a lost order answer", async () => {
    const h = harness(small());
    h.cloud.loseOrderAnswer = true;
    const report = await rehearse(h);
    expect(report.passed).toBe(false);
    expect(report.lines).toContain("FAIL network: TimeoutError");
    expect(h.cloud.orders()).toHaveLength(1);
    expect(h.cloud.names()).toEqual(["marker"]);
    expect(h.cloud.messages.at(-1)).toContain("FAILED: order unknown, server deleted. Reason: network: TimeoutError.");
  });

  it("finds a server that appears after the first empty listing", async () => {
    const h = harness(small());
    h.cloud.loseOrderAnswer = true;
    h.cloud.appearsAfterListings = 2;
    await rehearse(h);
    expect(h.cloud.pending).toBeUndefined();
    expect(h.cloud.names()).toEqual(["marker"]);
  });

  const cleanup = { stage: "cleanup", lines: [], action: "success", attempt: 0, empty: 0, left: ["unknown"] } as const;

  it("needs three empty listings in a row to call the server gone", async () => {
    const h = harness(small());
    const report = await rehearse(h, { ...cleanup, lines: [], left: ["unknown"] });
    expect(report.passed).toBe(true);
    expect(h.cloud.requests).toHaveLength(3);
    expect(h.sleeps).toEqual([15, 15]);
  });

  it("reports unknown when the cleanup never gets an answer", async () => {
    const h = harness(small());
    h.cloud.failures = { "GET /servers": [503, "service_error"] };
    const report = await rehearse(h, { ...cleanup, lines: [], left: ["unknown"] });
    expect(report.passed).toBe(false);
    expect(h.cloud.requests).toHaveLength(14);
    expect(report.lines).toContain("FAIL rehearsal server not deleted, ids: unknown");
    expect(h.cloud.messages[0]).toContain("could NOT be deleted (ids unknown)");
  });

  it("counts a malformed listing as a failed attempt", async () => {
    const h = harness(small());
    h.cloud.failures = { "GET /servers": "{}" };
    const report = await rehearse(h, { ...cleanup, lines: [], left: ["unknown"] });
    expect(report.passed).toBe(false);
    expect(h.logs).toContain("rehearsal cleanup attempt 14 failed: MalformedAnswer");
  });

  it("never deletes a namesake without the label, even when the API lists it", async () => {
    const h = harness(small());
    h.cloud.addServer(REHEARSAL_NAME);
    h.cloud.ignoresLabels = true;
    const report = await rehearse(h);
    expect(report.passed).toBe(false);
    expect(h.cloud.names()).toContain(REHEARSAL_NAME);
    expect(h.cloud.requests.filter(([method]) => method === "DELETE")).toEqual([]);
    expect(h.cloud.orders()).toEqual([]);
  });

  it("retries a locked deletion", async () => {
    const h = harness(small());
    h.cloud.lockedDeletes = 3;
    expect((await rehearse(h)).passed).toBe(true);
    expect(h.cloud.names()).toEqual(["marker"]);
  });

  it("reports a server it could not delete", async () => {
    const h = harness(small());
    h.cloud.lockedDeletes = 99;
    const report = await rehearse(h);
    expect(report.passed).toBe(false);
    expect(h.cloud.names()).toContain(REHEARSAL_NAME);
    expect(h.cloud.messages.some((message) => message.includes("could NOT be deleted (ids 1001)"))).toBe(true);
    expect(report.lines).toContain("FAIL rehearsal server not deleted, ids: 1001");
    expect(h.cloud.messages.at(-1)).toContain("server NOT deleted");
  });

  it("never deletes a server without the label", async () => {
    const h = harness(small());
    h.cloud.addServer("target");
    h.cloud.addServer(REHEARSAL_NAME);
    const report = await rehearse(h);
    expect(report.passed).toBe(false);
    expect(report.lines.join("\n")).toContain("already exists and is not the catcher's");
    expect(h.cloud.names()).toEqual(["marker", "target", REHEARSAL_NAME]);
    expect(h.cloud.orders()).toEqual([]);
  });

  it("adopts a labelled rehearsal server instead of ordering a second one", async () => {
    const h = harness(small());
    h.cloud.addServer(REHEARSAL_NAME, h.cloud.types.get("cx23"), "nbg1", OURS);
    const report = await rehearse(h);
    expect(h.cloud.orders()).toEqual([]);
    expect(h.cloud.names()).toEqual(["marker"]);
    expect(report.lines.at(-1)).toContain("order: not tracked");
  });

  it("fails on a failed action, without stock and on a refused order", async () => {
    const failed = harness(small());
    failed.cloud.actionStatus = "error";
    expect((await rehearse(failed)).passed).toBe(false);
    expect(failed.cloud.names()).toEqual(["marker"]);

    const empty = harness(new FakeCloud([serverType("cx43", "x86", "15.99"), serverType("cax31", "arm", "20.99")]));
    expect((await rehearse(empty)).lines).toContain("FAIL no orderable type at or below 16.00 EUR");

    const dear = harness(
      new FakeCloud([serverType("cx43", "x86", "15.99"), serverType("cax31", "arm", "20.99", LOCATIONS)]),
    );
    expect((await rehearse(dear)).lines).toContain("FAIL no orderable type at or below 16.00 EUR");

    const refused = harness(small());
    refused.cloud.refusals = { "cx23@nbg1": [412, "resource_unavailable"] };
    expect((await rehearse(refused)).passed).toBe(false);
    expect(refused.cloud.messages.at(-1)).toContain("FAILED: order no order");
  });

  it("reports an action it could not read", async () => {
    const h = harness(small());
    h.cloud.failures = { "GET /actions/5": "{}" };
    const report = await rehearse(h);
    expect(report.lines.at(-1)).toBe("order: unknown (unexpected MalformedAnswer); rehearsal server deleted: yes");
  });

  it("turns a refusal or an unexpected error into one line without a secret", async () => {
    const refused = harness(small());
    refused.cloud.failures = { "GET /server_types": [401, "unauthorized"] };
    expect((await rehearse(refused)).lines).toContain("FAIL 401 unauthorized");
    const broken = harness(small());
    broken.cloud.failures = { "GET /server_types": new TypeError("Bearer hetzner-secret") };
    const report = await rehearse(broken);
    expect(report.lines).toContain("FAIL unexpected TypeError");
    expect(everything(broken, report)).not.toContain("hetzner-secret");
  });
});
