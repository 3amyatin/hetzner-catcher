import { expect, it, describe as suite } from "vitest";
import { loadConfig, PREFIX } from "../src/catcher";
import { type Answers, envFile, type Terminal, wizard } from "../src/wizard";
import { cloud, type FakeCloud, serverType } from "./fake-cloud";

/** A terminal that answers from a script: the first entry whose key is part of the question. */
function scripted(script: [string, ...string[]][]) {
  const said: string[] = [];
  const asked: { question: string; secret: boolean; fallback?: string }[] = [];
  const left = script.map(([key, ...answers]) => ({ key, answers }));
  const terminal: Terminal = {
    say: (line) => said.push(line),
    ask: async (question, options = {}) => {
      asked.push({ question, secret: options.secret === true, fallback: options.fallback });
      const entry = left.find((candidate) => question.includes(candidate.key) && candidate.answers.length > 0);
      return entry?.answers.shift() || options.fallback || "";
    },
  };
  return { terminal, said, asked };
}

const random = (length: number): string => "r".repeat(length);
const prefixed = (answers: Answers) => Object.fromEntries(Object.entries(answers).map(([k, v]) => [PREFIX + k, v]));

function project(): FakeCloud {
  const fake = cloud({ cx43: ["nbg1"], cx43Price: "15.9940" });
  fake.types.set("cx99", serverType("cx99", "x86", "99.00", [], ["nbg1"], { announced: "2026-01-01" }));
  return fake;
}

suite("the setup wizard", () => {
  it("reads the choices from the project and returns settings the catcher accepts", async () => {
    const fake = project();
    fake.updates = [{ message: { chat: { id: 1 } } }, { message: { chat: { id: 4242 } } }];
    const { terminal, said, asked } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43, cax31"],
      ["Notification", "telegram"],
      ["Token of your bot", "bot-secret"],
    ]);
    const answers = await wizard(terminal, fake.fetch, random);
    expect(answers).toEqual({
      HCLOUD_TOKEN: "hetzner-secret",
      CURRENCY: "EUR",
      NAME: "web-2",
      TYPES: "cx43=16.00,cax31=20.99",
      LOCATIONS: "nbg1,fsn1,hel1",
      IMAGE: "ubuntu-24.04",
      SSH_KEYS: "deploy-key",
      PROJECT_MARKER: "marker",
      NOTIFY: "telegram",
      TELEGRAM_BOT_TOKEN: "bot-secret",
      TELEGRAM_CHAT_ID: "4242",
      ADMIN_KEY: "r".repeat(32),
    });
    expect(loadConfig(prefixed(answers))).toHaveProperty("config");

    const text = said.join("\n");
    expect(text).toContain("Your account is billed in EUR.");
    expect(text).toMatch(/cx43 +15\.99 +in stock now +x86/);
    expect(text).toMatch(/cax31 +20\.99 +sold out now +arm/);
    expect(text).not.toContain("cx99");
    expect(text).toContain("SSH keys in this project: deploy-key");
    expect(text).toContain("Found your chat: 4242");
    for (const secret of ["hetzner-secret", "bot-secret"]) expect(text).not.toContain(secret);
    expect(asked.filter((entry) => entry.secret).map((entry) => entry.question)).toEqual([
      "Hetzner API token",
      "Token of your bot",
    ]);
    // It only reads: no order, no message.
    expect(fake.requests.every(([method]) => method === "GET")).toBe(true);
    expect(fake.messages).toEqual([]);
  });

  it("asks for the token again until Hetzner accepts it", async () => {
    const fake = project();
    let refused = 2;
    const { terminal, said } = scripted([
      ["Hetzner API token", "wrong", "wrong-again", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43"],
      ["Notification", "none"],
    ]);
    const fetcher: typeof fake.fetch = async (url, init) => {
      if (url.endsWith("/pricing") && refused-- > 0) {
        if (refused === 1) throw new TypeError("offline");
        return new Response(JSON.stringify({ error: { code: "unauthorized", message: "" } }), { status: 401 });
      }
      return fake.fetch(url, init);
    };
    const answers = await wizard(terminal, fetcher, random);
    expect(answers).toMatchObject({ HCLOUD_TOKEN: "hetzner-secret", NOTIFY: "none", TYPES: "cx43=16.00" });
    expect(said.filter((line) => line.startsWith("Hetzner did not accept it"))).toEqual([
      "Hetzner did not accept it (network: TypeError). Try again.",
      "Hetzner did not accept it (401 unauthorized). Try again.",
    ]);
  });

  it("proposes an ntfy topic nobody can guess, and takes an account token", async () => {
    const { terminal, said } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43"],
      ["Notification", "ntfy"],
      ["Access token", "tk_abc"],
    ]);
    const answers = await wizard(terminal, project().fetch, random);
    expect(answers).toMatchObject({
      NOTIFY: "ntfy",
      NTFY_URL: `https://ntfy.sh/hetzner-catcher-${"r".repeat(20)}`,
      NTFY_TOKEN: "tk_abc",
    });
    expect(said.join("\n")).toContain("subscribe to the topic below");
    expect(loadConfig(prefixed(answers))).toHaveProperty("config");
  });

  it("asks the four things an e-mail needs", async () => {
    const { terminal } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43"],
      ["Notification", "email"],
      ["Cloudflare API token", "mail-secret"],
      ["Cloudflare account id", "0123456789abcdef0123456789abcdef"],
      ["Sender address", "catcher@example.org"],
      ["Your address", "owner@example.org"],
    ]);
    const answers = await wizard(terminal, project().fetch, random);
    expect(answers).toMatchObject({
      NOTIFY: "email",
      EMAIL_FROM: "catcher@example.org",
      EMAIL_TO: "owner@example.org",
    });
    expect(loadConfig(prefixed(answers))).toHaveProperty("config");
  });

  it("asks again for whatever the catcher would refuse", async () => {
    const fake = project();
    fake.sshKeys = [];
    fake.servers.clear();
    const { terminal, said } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "Web 2", "web-2"],
      ["Which types", "cx43,cx7"],
      ["Highest price you accept for cx7", "5"],
      ["SSH keys", "", "my-key"],
      ["Notification", "pigeon", "telegram"],
      ["Token of your bot", "", "bot-secret"],
      ["Telegram chat id", "me", "@my_channel"],
    ]);
    const answers = await wizard(terminal, fake.fetch, random);
    expect(answers).toMatchObject({
      NAME: "web-2",
      TYPES: "cx43=16.00,cx7=5",
      SSH_KEYS: "my-key",
      NOTIFY: "telegram",
      TELEGRAM_CHAT_ID: "@my_channel",
    });
    expect(answers).not.toHaveProperty("PROJECT_MARKER");
    const text = said.join("\n");
    expect(text).toContain("This project has no SSH key yet.");
    expect(text).toContain("No message found.");
    expect(text).toContain("Not usable: HETZNER_CATCHER_NAME is not a lowercase hostname");
    expect(text).toContain("Not usable: HETZNER_CATCHER_SSH_KEYS is missing");
    expect(text).toContain("Not usable: HETZNER_CATCHER_TELEGRAM_BOT_TOKEN is missing");
    expect(text).toContain("Not usable: HETZNER_CATCHER_TELEGRAM_CHAT_ID is not a number or @name");
    expect(loadConfig(prefixed(answers))).toHaveProperty("config");
  });

  it("gives up on a problem that no question can fix", async () => {
    const fake = project();
    fake.currency = "euro";
    const { terminal } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43"],
      ["Notification", "none"],
    ]);
    await expect(wizard(terminal, fake.fetch, random)).rejects.toThrow(
      "HETZNER_CATCHER_CURRENCY is not a three-letter currency code",
    );
  });

  it("falls back to asking for the chat when Telegram cannot be read", async () => {
    const fake = project();
    fake.notifyStatus = 401;
    const { terminal } = scripted([
      ["Hetzner API token", "hetzner-secret"],
      ["Name of the server", "web-2"],
      ["Which types", "cx43"],
      ["Notification", "telegram"],
      ["Token of your bot", "bot-secret"],
      ["Telegram chat id", "-100"],
    ]);
    const fetcher: typeof fake.fetch = async (url, init) =>
      url.includes("/getUpdates") ? new Response("not json", { status: 401 }) : fake.fetch(url, init);
    expect(await wizard(terminal, fetcher, random)).toMatchObject({ TELEGRAM_CHAT_ID: "-100" });
  });
});

suite("the settings file", () => {
  it("holds every setting in single quotes, where nothing is read as syntax", () => {
    expect(envFile({ NAME: "web-2", TYPES: "cx43=16.00,cax31=21.00", SSH_KEYS: "my key #1" })).toBe(
      "# Settings of hetzner-catcher, written by npm run setup. Never commit this file.\n" +
        "HETZNER_CATCHER_NAME='web-2'\n" +
        "HETZNER_CATCHER_TYPES='cx43=16.00,cax31=21.00'\n" +
        "HETZNER_CATCHER_SSH_KEYS='my key #1'\n",
    );
  });

  it("refuses a value it cannot write safely, without printing it", () => {
    expect(() => envFile({ SSH_KEYS: "it's" })).toThrow("HETZNER_CATCHER_SSH_KEYS holds a quote, a dollar sign or");
    expect(() => envFile({ SSH_KEYS: "a$b" })).toThrow("HETZNER_CATCHER_SSH_KEYS");
    expect(() => envFile({ USER_DATA: "a\nb" })).toThrow("HETZNER_CATCHER_USER_DATA");
  });
});
