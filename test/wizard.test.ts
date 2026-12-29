import { expect, it, describe as suite } from "vitest";
import { Hetzner, loadConfig, MalformedAnswer } from "../src/catcher";
import { capFor, kinds, readProject, telegramChat, toRecord } from "../src/wizard";
import { cloud, FakeCloud, serverType } from "./fake-cloud";
import { CONFIG, SETTINGS } from "./helpers";

const P = "HETZNER_CATCHER_";

suite("what the form offers", () => {
  it("proposes the price as the cap, rounded up to cents", () => {
    expect(capFor("15.9900")).toBe("15.99");
    expect(capFor("15.991")).toBe("16.00");
    expect(capFor("4.494")).toBe("4.50");
    expect(capFor("0.004")).toBe("0.01");
    expect(capFor("7")).toBe("7.00");
  });

  it("lists the types that can still be ordered, cheapest first", () => {
    const found = kinds([
      { ...serverType("cax31", "arm", "20.9900", [], ["fsn1", "hel1"]), cores: 8, memory: 16, disk: 160 },
      serverType("old", "x86", "1.00", ["nbg1"], ["nbg1"], { announced: "2026-01-01" }),
      serverType("cx23", "x86", "4.4900", ["hel1"]),
      { name: "bare" },
      { name: "odd", prices: [{ price_monthly: { net: "n/a" } }, {}], locations: [{ name: 5 }] },
    ]);
    expect(found.map((kind) => kind.name)).toEqual(["bare", "odd", "cx23", "cax31"]);
    expect(found[2]).toEqual({
      name: "cx23",
      size: "8 vCPU, 16 GB RAM, 160 GB disk, x86",
      price: "4.4900",
      locations: ["nbg1", "fsn1", "hel1"],
      inStock: true,
    });
    expect(found[3]).toMatchObject({ size: "8 vCPU, 16 GB RAM, 160 GB disk, arm", inStock: false });
    expect(found[0]).toEqual({ name: "bare", size: "", price: "0", locations: [], inStock: false });
    expect(found[1]).toMatchObject({ price: "0", locations: [] });
  });

  it("reads the project with five listings and nothing else", async () => {
    const fake = cloud({ cx43: ["nbg1"], servers: ["marker", "db-1"] });
    fake.sshKeys = ["deploy-key", "laptop"];
    const project = await readProject(new Hetzner(CONFIG.token, fake.transport));
    expect(project).toEqual({
      kinds: [
        expect.objectContaining({ name: "cx43", price: "15.9900", inStock: true }),
        expect.objectContaining({ name: "cax31", inStock: false }),
      ],
      locations: ["nbg1", "fsn1", "hel1"],
      images: ["debian-13", "ubuntu-24.04"],
      sshKeys: ["deploy-key", "laptop"],
      servers: ["marker", "db-1"],
      places: [
        { name: "nbg1", city: "Nuremberg", country: "DE", zone: "eu-central" },
        { name: "fsn1", city: "Falkenstein", country: "DE", zone: "eu-central" },
        { name: "hel1", city: "Helsinki", country: "FI", zone: "eu-central" },
      ],
    });
    expect(fake.requests.map(([method, path]) => `${method} ${path}`)).toEqual([
      "GET /server_types",
      "GET /ssh_keys",
      "GET /servers",
      "GET /images",
      "GET /locations",
    ]);
    expect(fake.seen.at(-2)?.url).toContain("type=system&status=available&per_page=50&page=1");
  });

  it("follows the pages of a listing, and gives up instead of showing a part of it", async () => {
    const fake = cloud();
    fake.listPage = 1;
    const api = new Hetzner(CONFIG.token, fake.transport);
    expect((await readProject(api)).images).toEqual(["debian-13", "ubuntu-24.04"]);
    // Two names for two architectures: four pages of one image each.
    expect(fake.requests.filter(([, path]) => path === "/images")).toHaveLength(4);
    fake.imageNames.push("fedora-43");
    await expect(readProject(api)).rejects.toBeInstanceOf(MalformedAnswer);
  });
});

suite("the chat of the bot", () => {
  it("is the one of the latest message", async () => {
    const fake = cloud();
    fake.updates = [{ message: { chat: { id: 7 } } }, { message: { chat: { id: -42 } } }];
    expect(await telegramChat(fake.transport, "bot-secret")).toBe("-42");
    fake.updates.push({ channel_post: { chat: { id: 9 } } });
    expect(await telegramChat(fake.transport, "bot-secret")).toBe("-42");
    fake.seen.length = 1;
    expect(fake.seen).toEqual([{ url: "https://api.telegram.org/botbot-secret/getUpdates", headers: {} }]);
    expect(fake.messages).toEqual([]);
  });

  it("is unknown when there is none to read, whatever the reason", async () => {
    const fake = cloud();
    expect(await telegramChat(fake.transport, "bot-secret")).toBeUndefined();
    fake.updates = [{ channel_post: { chat: { id: 9 } } }];
    expect(await telegramChat(fake.transport, "bot-secret")).toBeUndefined();
    expect(await telegramChat(async () => ({ status: 401, body: '{"ok":false}' }), "x")).toBeUndefined();
    expect(await telegramChat(async () => ({ status: 200, body: "<html>" }), "x")).toBeUndefined();
    const broken = async (): Promise<never> => {
      throw new TypeError("network");
    };
    expect(await telegramChat(broken, "x")).toBeUndefined();
  });
});

suite("a posted form", () => {
  const stored = { [`${P}HCLOUD_TOKEN`]: "hetzner-secret", [`${P}CURRENCY`]: "EUR" };
  const form = {
    name: [" target "],
    "type:cax31": ["2"],
    "cap:cax31": ["21.00"],
    "type:cx43": ["1"],
    "cap:cx43": ["16.00"],
    "type:cx23": [""],
    "cap:cx23": ["4.49"],
    "location:hel1": ["3"],
    "location:nbg1": ["1"],
    "location:fsn1": ["2"],
    image: ["ubuntu-24.04"],
    key: ["deploy-key"],
    marker: ["marker"],
    interval: ["15"],
    daily_report: ["on"],
    server_details: ["on"],
    notify: ["telegram"],
    telegram_bot_token: ["bot-secret"],
    telegram_chat_id: ["42"],
    ntfy_url: [""],
    email_to: [""],
    user_data: ["#cloud-config\r\n"],
  };

  it("becomes the settings that the catcher reads", () => {
    const record = toRecord(form, stored);
    expect(record).toEqual(SETTINGS);
    expect(loadConfig(record)).toEqual({ config: CONFIG });
  });

  it("keeps the token and the currency of the first step, whatever is posted", () => {
    const record = toRecord({ ...form, hcloud_token: ["other"], currency: ["USD"] }, stored);
    expect(record[`${P}HCLOUD_TOKEN`]).toBe("hetzner-secret");
    expect(record[`${P}CURRENCY`]).toBe("EUR");
    // A form without any field is one with every box unticked.
    expect(toRecord({}, {})).toEqual({ [`${P}DAILY_REPORT`]: "off", [`${P}SERVER_DETAILS`]: "off" });
  });

  it("orders by rank, with a rank that is no number last", () => {
    const record = toRecord(
      { "type:a": ["2"], "cap:a": ["1"], "type:b": ["x"], "type:c": ["1"], "cap:c": ["3"], "location:x": ["9"] },
      stored,
    );
    expect(record[`${P}TYPES`]).toBe("c=3,a=1,b=");
    expect(record[`${P}LOCATIONS`]).toBe("x");
    expect("errors" in loadConfig(record)).toBe(true);
  });

  it("stores the daily report only when it is switched off", () => {
    expect(toRecord(form, stored)).not.toHaveProperty(`${P}DAILY_REPORT`);
    const { daily_report: _, ...unticked } = form;
    expect(toRecord(unticked, stored)[`${P}DAILY_REPORT`]).toBe("off");
  });

  it("stores every ticked SSH key", () => {
    expect(toRecord({ key: ["a", "b"] }, stored)[`${P}SSH_KEYS`]).toBe("a,b");
  });

  it("keeps a stored secret when its field is empty, replaces it when typed, drops it when asked", () => {
    const before = {
      ...stored,
      [`${P}TELEGRAM_BOT_TOKEN`]: "old-bot",
      [`${P}NTFY_TOKEN`]: "old-ntfy",
      [`${P}USER_DATA`]: "old-data\n",
      [`${P}NAME`]: "old-name",
    };
    const record = toRecord(
      {
        telegram_bot_token: ["  "],
        ntfy_token: ["new-ntfy"],
        "remove:ntfy_token": ["yes"],
        user_data: [""],
        email_api_token: [" typed "],
        daily_report: ["on"],
        server_details: ["on"],
      },
      before,
    );
    expect(record).toEqual({
      ...stored,
      [`${P}TELEGRAM_BOT_TOKEN`]: "old-bot",
      [`${P}USER_DATA`]: "old-data\n",
      [`${P}EMAIL_API_TOKEN`]: "typed",
    });
    expect(toRecord({ "remove:user_data": ["yes"] }, before)).not.toHaveProperty(`${P}USER_DATA`);
  });

  it("stores user data with the line ends that cloud-init wants, and otherwise as typed", () => {
    const record = toRecord({ user_data: ["#cloud-config\r\nruncmd:\r  - echo hi\n\n"] }, stored);
    expect(record[`${P}USER_DATA`]).toBe("#cloud-config\nruncmd:\n  - echo hi\n\n");
  });
});

suite("the fake project", () => {
  it("lists images by name only when no architecture is asked for", async () => {
    const fake = new FakeCloud([]);
    const api = new Hetzner("t", fake.transport);
    expect((await api.call("GET", "/images", { name: "x", architecture: "arm" })).images).toEqual([{ id: 222 }]);
    expect((await api.call("GET", "/images")).images).toHaveLength(4);
  });
});
