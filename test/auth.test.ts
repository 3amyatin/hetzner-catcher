import { createScheduledController, listDurableObjectIds, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, describe as suite, vi } from "vitest";
import { heartbeat, signIn as signInMode } from "../src/auth";
import { leftovers } from "../src/catcher";
import worker from "../src/index";
import { runtime } from "../src/runtime";
import { cloud } from "./fake-cloud";
import { ADMIN_KEY } from "./helpers";
import { call, ORIGIN, signIn } from "./http";
import { seed } from "./seed";

const ISSUER = "https://id.example/";
const TEAM = "team.cloudflareaccess.com";
const OIDC = {
  HETZNER_CATCHER_OIDC_ISSUER: ISSUER,
  HETZNER_CATCHER_OIDC_CLIENT_ID: "client-1",
  HETZNER_CATCHER_OIDC_CLIENT_SECRET: "client-secret-value",
  HETZNER_CATCHER_OIDC_ALLOWED: "owner-subject",
};
const ACCESS = { HETZNER_CATCHER_ACCESS_TEAM_DOMAIN: TEAM, HETZNER_CATCHER_ACCESS_AUDIENCE: "audience-tag" };

const original = { ...runtime };
let clock: number;
/** What the identity provider answers, and what it was sent. */
let provider: {
  issuer: string;
  claims: (body: URLSearchParams) => Record<string, unknown>;
  tokenStatus: number;
  down: boolean;
  bodies: URLSearchParams[];
  requests: string[];
  certsStatus: number;
  keys: JsonWebKey[];
};

const encode = (value: unknown): string =>
  btoa(typeof value === "string" ? value : JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const bytes = (data: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

beforeEach(() => {
  clock = Date.now();
  const fake = cloud();
  provider = {
    issuer: ISSUER,
    claims: () => ({}),
    tokenStatus: 200,
    down: false,
    bodies: [],
    requests: [],
    certsStatus: 200,
    keys: [],
  };
  runtime.now = () => clock;
  runtime.fetch = async (url, init) => {
    provider.requests.push(`${init.method ?? "GET"} ${url}`);
    if (url.startsWith("https://id.example/") || url.startsWith(`https://${TEAM}/`)) {
      if (provider.down) throw new TypeError("network down");
    }
    if (url === "https://id.example/.well-known/openid-configuration") {
      return Response.json({
        issuer: provider.issuer,
        authorization_endpoint: "https://id.example/login/oauth/authorize",
        token_endpoint: "https://id.example/api/login/oauth/access_token",
      });
    }
    if (url === "https://id.example/api/login/oauth/access_token") {
      const body = new URLSearchParams(init.body as string);
      provider.bodies.push(body);
      if (provider.tokenStatus !== 200) return new Response("no", { status: provider.tokenStatus });
      return Response.json({ id_token: `${encode({ alg: "RS256" })}.${encode(provider.claims(body))}.signature` });
    }
    if (url === `https://${TEAM}/cdn-cgi/access/certs`) {
      return provider.certsStatus === 200
        ? Response.json({ keys: provider.keys })
        : new Response("no", { status: provider.certsStatus });
    }
    if (url.startsWith("https://hc-ping.example/")) {
      if (url.includes("broken")) throw new TypeError("ping failed");
      return new Response("OK", { status: url.includes("refused") ? 404 : 200 });
    }
    return fake.fetch(url, init);
  };
});

afterEach(async () => {
  Object.assign(runtime, original);
  vi.restoreAllMocks();
  await reset();
});

const objects = async (): Promise<number> => (await listDurableObjectIds(env.CATCHER)).length;

/** A binding that fails the test when the Worker reaches for the Durable Object. */
const untouchable = {
  getByName: () => {
    throw new Error("the Durable Object was touched");
  },
};

const cookies = (response: Response): string[] => response.headers.getSetCookie();

suite("the settings of the sign-in", () => {
  it("chooses the admin key, OpenID Connect or Cloudflare Access", () => {
    expect(signInMode({})).toEqual({ kind: "key" });
    expect(signInMode({ HETZNER_CATCHER_OIDC_ISSUER: "  " })).toEqual({ kind: "key" });
    expect(signInMode(OIDC)).toEqual({
      kind: "oidc",
      issuer: ISSUER,
      clientId: "client-1",
      clientSecret: "client-secret-value",
      allowed: "owner-subject",
    });
    expect(signInMode(ACCESS)).toEqual({ kind: "access", team: TEAM, audience: "audience-tag" });
  });

  it("says what is missing or wrong", () => {
    const missing = (name: string) => ({ text: "{name} is missing", values: { name } });
    expect(signInMode({ HETZNER_CATCHER_OIDC_ISSUER: "http://id.example" })).toEqual({
      errors: [
        missing("HETZNER_CATCHER_OIDC_CLIENT_ID"),
        missing("HETZNER_CATCHER_OIDC_CLIENT_SECRET"),
        missing("HETZNER_CATCHER_OIDC_ALLOWED"),
        { text: "{name} must be an https URL", values: { name: "HETZNER_CATCHER_OIDC_ISSUER" } },
      ],
    });
    expect(signInMode({ ...OIDC, HETZNER_CATCHER_OIDC_ISSUER: "not a url" })).toEqual({
      errors: [{ text: "{name} must be an https URL", values: { name: "HETZNER_CATCHER_OIDC_ISSUER" } }],
    });
    expect(signInMode({ HETZNER_CATCHER_ACCESS_TEAM_DOMAIN: "https://team.example" })).toEqual({
      errors: [
        missing("HETZNER_CATCHER_ACCESS_AUDIENCE"),
        {
          text: "{name} must be a host name like team.cloudflareaccess.com",
          values: { name: "HETZNER_CATCHER_ACCESS_TEAM_DOMAIN" },
        },
      ],
    });
    expect(signInMode({ ...OIDC, ...ACCESS })).toEqual({
      errors: [{ text: "Set the secrets of OpenID Connect or of Cloudflare Access, not both" }],
    });
  });

  it("does not count them as leftovers of old settings", () => {
    expect(leftovers({ ...OIDC, ...ACCESS, HETZNER_CATCHER_HEARTBEAT_URL: "https://hc-ping.example/x" })).toEqual([]);
  });

  it("closes the page while they do not fit together", async () => {
    const response = await call("/", { settings: { HETZNER_CATCHER_OIDC_ISSUER: ISSUER } });
    expect(response.status).toBe(503);
    const page = await response.text();
    expect(page).toContain("The sign-in settings are wrong");
    expect(page).toContain("HETZNER_CATCHER_OIDC_CLIENT_ID is missing");
    const german = await call("/", {
      settings: { HETZNER_CATCHER_OIDC_ISSUER: ISSUER },
      headers: { "Accept-Language": "de" },
    });
    expect(await german.text()).toContain("HETZNER_CATCHER_OIDC_CLIENT_ID fehlt");
    expect((await call("/healthz", { settings: { ...OIDC, ...ACCESS } })).status).toBe(503);
    expect(await objects()).toBe(0);
  });
});

suite("/healthz", () => {
  it("answers 200 without a session when the Durable Object answers", async () => {
    const response = await call("/healthz");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
    expect((await call("/healthz", { settings: ACCESS })).status).toBe(200);
    expect((await call("/healthz", { settings: OIDC })).status).toBe(200);
    expect(provider.requests).toEqual([]);
  });

  it("answers 503 with the class name when the Durable Object does not", async () => {
    const broken = {
      getByName: () => ({
        ping: async () => {
          throw new RangeError("the secret reason");
        },
      }),
    };
    const response = await call("/healthz", { settings: { CATCHER: broken } });
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("the Durable Object did not answer: RangeError");
  });

  it("is closed while the admin key is missing", async () => {
    expect((await call("/healthz", { settings: { HETZNER_CATCHER_ADMIN_KEY: undefined } })).status).toBe(503);
  });
});

suite("OpenID Connect", () => {
  /** Start a sign-in and come back from the provider with the claims it puts in the ID token. */
  async function roundTrip(
    claims: Record<string, unknown> = {},
    change: (query: URLSearchParams) => void = () => {},
  ): Promise<Response> {
    const started = await call("/", { settings: OIDC });
    expect(started.status).toBe(303);
    const location = new URL(started.headers.get("Location") as string);
    const flow = (cookies(started)[0] as string).split(";")[0] as string;
    const nonce = location.searchParams.get("nonce");
    provider.claims = () => ({
      iss: ISSUER,
      aud: "client-1",
      sub: "owner-subject",
      exp: Math.floor(clock / 1000) + 300,
      nonce,
      ...claims,
    });
    const query = new URLSearchParams({ code: "the-code", state: location.searchParams.get("state") as string });
    change(query);
    return call(`/login/callback?${query}`, { settings: OIDC, cookie: flow });
  }

  it("sends a stranger to the provider without touching the Durable Object", async () => {
    const response = await call("/", { settings: OIDC });
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("Location") as string);
    expect(location.origin + location.pathname).toBe("https://id.example/login/oauth/authorize");
    const query = Object.fromEntries(location.searchParams);
    expect(query).toMatchObject({
      response_type: "code",
      client_id: "client-1",
      redirect_uri: `${ORIGIN}/login/callback`,
      scope: "openid email",
      code_challenge_method: "S256",
    });
    for (const name of ["state", "nonce", "code_challenge"]) expect(query[name]).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(location.search).not.toContain("client-secret-value");
    expect(cookies(response)[0]).toMatch(
      /^__Host-oidc=[A-Za-z0-9_-]+\.[0-9a-f]{64}; Path=\/; Max-Age=600; HttpOnly; Secure; SameSite=Lax$/,
    );
    const stranger = { ...OIDC, CATCHER: untouchable };
    expect(await (await call("/", { settings: stranger })).text()).not.toContain('action="/login"');
    expect((await call("/history", { settings: stranger })).status).toBe(401);
    expect((await call("/arm", { settings: stranger, form: { confirm: "yes" } })).status).toBe(401);
  });

  it("admits the allowed subject with a session and a page that opens the status page", async () => {
    await seed();
    const response = await roundTrip();
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<meta http-equiv="refresh" content="0;url=/">');
    const [session, cleared] = cookies(response);
    expect(session).toMatch(/^__Host-session=\d+\.[0-9a-f]{64}; .*SameSite=Strict$/);
    expect(cleared).toMatch(/^__Host-oidc=; Path=\/; Max-Age=0;/);
    const body = provider.bodies[0] as URLSearchParams;
    expect(Object.fromEntries(body)).toMatchObject({
      grant_type: "authorization_code",
      code: "the-code",
      redirect_uri: `${ORIGIN}/login/callback`,
      client_id: "client-1",
      client_secret: "client-secret-value",
    });
    const page = await call("/", { settings: OIDC, cookie: (session as string).split(";")[0] as string });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Ready to start watching");
  });

  it("checks the verifier against the challenge it sent", async () => {
    let challenge: string | null = null;
    const response = await roundTrip({}, () => {
      // roundTrip has started its attempt: its challenge is in the location it followed.
    });
    expect(response.status).toBe(200);
    const started = await call("/", { settings: OIDC });
    const location = new URL(started.headers.get("Location") as string);
    challenge = location.searchParams.get("code_challenge");
    const query = new URLSearchParams({ code: "c", state: location.searchParams.get("state") as string });
    const flow = (cookies(started)[0] as string).split(";")[0] as string;
    await call(`/login/callback?${query}`, { settings: OIDC, cookie: flow });
    const verifier = (provider.bodies[1] as URLSearchParams).get("code_verifier") as string;
    expect(bytes(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))).toBe(challenge);
    expect(verifier).not.toBe((provider.bodies[0] as URLSearchParams).get("code_verifier"));
  });

  it("admits the allowed e-mail address only when it is verified", async () => {
    const settings = { ...OIDC, HETZNER_CATCHER_OIDC_ALLOWED: "owner@example.org" };
    const trip = async (claims: Record<string, unknown>): Promise<number> => {
      const started = await call("/", { settings });
      const location = new URL(started.headers.get("Location") as string);
      provider.claims = () => ({
        iss: ISSUER,
        aud: ["client-1", "other"],
        sub: "someone",
        exp: Math.floor(clock / 1000) + 300,
        nonce: location.searchParams.get("nonce"),
        ...claims,
      });
      const query = new URLSearchParams({ code: "c", state: location.searchParams.get("state") as string });
      const flow = (cookies(started)[0] as string).split(";")[0] as string;
      return (await call(`/login/callback?${query}`, { settings, cookie: flow })).status;
    };
    expect(await trip({ email: "owner@example.org", email_verified: true })).toBe(200);
    expect(await trip({ email: "owner@example.org" })).toBe(403);
    expect(await trip({ email: "owner@example.org", email_verified: "true" })).toBe(403);
  });

  it("refuses another account", async () => {
    const response = await roundTrip({ sub: "stranger" });
    expect(response.status).toBe(403);
    expect(await response.text()).toContain("This account may not use this catcher.");
    expect(cookies(response)).toEqual([expect.stringMatching(/^__Host-oidc=; /)]);
  });

  it("fails on an answer that does not hold up", async () => {
    const failures: [Record<string, unknown>, (query: URLSearchParams) => void][] = [
      [{ iss: "https://other.example/" }, () => {}],
      [{ aud: "other-client" }, () => {}],
      [{ exp: Math.floor(clock / 1000) - 1 }, () => {}],
      [{ exp: "later" }, () => {}],
      [{ nonce: "another-nonce" }, () => {}],
      [{ nonce: undefined }, () => {}],
      [{}, (query) => query.set("state", "forged")],
      [{}, (query) => query.delete("state")],
      [{}, (query) => query.delete("code")],
    ];
    for (const [claims, change] of failures) {
      const response = await roundTrip(claims, change);
      expect(response.status).toBe(401);
      expect(await response.text()).toContain("The sign-in did not work. Try again.");
    }
  });

  it("fails without the cookie of the attempt, with a forged one and after ten minutes", async () => {
    const started = await call("/", { settings: OIDC });
    const location = new URL(started.headers.get("Location") as string);
    const query = new URLSearchParams({ code: "c", state: location.searchParams.get("state") as string });
    const flow = (cookies(started)[0] as string).split(";")[0] as string;
    const [payload] = flow.slice("__Host-oidc=".length).split(".");
    for (const cookie of [undefined, `__Host-oidc=${payload}.${"0".repeat(64)}`, `__Host-oidc=.${"0".repeat(64)}`]) {
      expect((await call(`/login/callback?${query}`, { settings: OIDC, cookie })).status).toBe(401);
    }
    clock += 601_000;
    expect((await call(`/login/callback?${query}`, { settings: OIDC, cookie: flow })).status).toBe(401);
    expect(provider.bodies).toEqual([]);
  });

  it("fails when the token endpoint refuses or sends no ID token", async () => {
    provider.tokenStatus = 400;
    expect((await roundTrip()).status).toBe(401);
    provider.tokenStatus = 200;
    for (const token of ["not-a-token", `${encode({})}.${encode("[1]")}.x`, `${encode({})}.%%%.x`]) {
      const original = runtime.fetch;
      runtime.fetch = async (url, init) =>
        url.endsWith("/access_token") ? Response.json({ id_token: token }) : original(url, init);
      expect((await roundTrip()).status).toBe(401);
      runtime.fetch = original;
    }
  });

  it("says so when the provider does not answer or names another issuer", async () => {
    provider.down = true;
    const response = await call("/", { settings: OIDC });
    expect(response.status).toBe(502);
    expect(await response.text()).toContain("The identity provider did not answer.");
    provider.down = false;
    provider.issuer = "https://other.example/";
    expect((await call("/", { settings: OIDC })).status).toBe(502);
    provider.issuer = ISSUER;
    const original = runtime.fetch;
    for (const document of [
      { status: 500 },
      { authorization_endpoint: "http://id.example/a" },
      { token_endpoint: 3 },
    ]) {
      runtime.fetch = async (url, init) =>
        url.endsWith("/openid-configuration")
          ? "status" in document
            ? new Response("no", { status: 500 })
            : Response.json({
                issuer: ISSUER,
                authorization_endpoint: "https://id.example/a",
                token_endpoint: "https://id.example/t",
                ...document,
              })
          : original(url, init);
      expect((await call("/", { settings: OIDC })).status).toBe(502);
    }
    runtime.fetch = original;
    const started = await call("/", { settings: OIDC });
    const location = new URL(started.headers.get("Location") as string);
    const query = new URLSearchParams({ code: "c", state: location.searchParams.get("state") as string });
    provider.down = true;
    const callback = await call(`/login/callback?${query}`, {
      settings: OIDC,
      cookie: (cookies(started)[0] as string).split(";")[0],
    });
    expect(callback.status).toBe(502);
  });

  it("still lets a script sign in with the admin key", async () => {
    const response = await call("/login", { settings: OIDC, form: { key: ADMIN_KEY } });
    expect(response.status).toBe(303);
    expect(cookies(response)[0]).toMatch(/^__Host-session=/);
    const wrong = await call("/login", { settings: OIDC, form: { key: "wrong" } });
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toBe("that is not the admin key");
  });

  it("signs out to a page that does not start a new sign-in", async () => {
    const cookie = await signIn();
    const response = await call("/logout", { settings: OIDC, cookie, form: {} });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Signed out");
    expect(cookies(response)[0]).toMatch(/^__Host-session=; Path=\/; Max-Age=0;/);
  });
});

suite("Cloudflare Access", () => {
  let keys: CryptoKeyPair;
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

  beforeEach(async () => {
    keys = (await crypto.subtle.generateKey(
      { ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    provider.keys = [
      { ...((await crypto.subtle.exportKey("jwk", keys.publicKey)) as JsonWebKey), kid: "key-1" } as JsonWebKey,
    ];
  });

  async function token(
    claims: Record<string, unknown> = {},
    header: Record<string, unknown> = {},
    signer = keys.privateKey,
  ): Promise<string> {
    const head = encode({ alg: "RS256", kid: "key-1", ...header });
    const body = encode({
      iss: `https://${TEAM}`,
      aud: ["audience-tag"],
      exp: Math.floor(clock / 1000) + 300,
      ...claims,
    });
    const signature = await crypto.subtle.sign(algorithm, signer, new TextEncoder().encode(`${head}.${body}`));
    return `${head}.${body}.${bytes(signature)}`;
  }

  const visit = (
    path: string,
    assertion?: string,
    form?: Record<string, string>,
    settings: Record<string, unknown> = ACCESS,
  ): Promise<Response> =>
    call(path, {
      settings,
      form,
      headers: assertion ? { "Cf-Access-Jwt-Assertion": assertion } : {},
    });

  it("admits a request with a valid Access token, without a session", async () => {
    await seed();
    const response = await visit("/", await token());
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Ready to start watching");
    // The Catcher page also lists the project's servers, which goes to Hetzner, not to Access.
    expect(provider.requests.filter((line) => line.includes(TEAM))).toEqual([
      `GET https://${TEAM}/cdn-cgi/access/certs`,
    ]);
  });

  it("refuses a request without a valid Access token", async () => {
    const other = (await crypto.subtle.generateKey(
      { ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const refused = [
      undefined,
      "garbage",
      await token({ aud: ["another-application"] }),
      await token({ aud: "another-application" }),
      await token({ iss: "https://other.cloudflareaccess.com" }),
      await token({ exp: Math.floor(clock / 1000) - 1 }),
      await token({}, { kid: "unknown" }),
      await token({}, { kid: 7 }),
      await token({}, { alg: "HS256" }),
      await token({}, {}, other.privateKey),
      `${(await token()).split(".").slice(0, 2).join(".")}.`,
      `${(await token()).split(".").slice(0, 2).join(".")}.!!!`,
    ];
    for (const assertion of refused) {
      const response = await visit("/", assertion, undefined, { ...ACCESS, CATCHER: untouchable });
      expect(response.status).toBe(403);
      expect(await response.text()).toBe("a valid Cloudflare Access token is required");
    }
    expect((await visit("/arm", undefined, { confirm: "yes" }, { ...ACCESS, CATCHER: untouchable })).status).toBe(403);
  });

  it("says so when the certificates cannot be read", async () => {
    provider.certsStatus = 500;
    expect((await visit("/", await token())).status).toBe(502);
    provider.certsStatus = 200;
    provider.down = true;
    expect((await visit("/", await token())).status).toBe(502);
  });

  it("has no password sign-in, and signs out through Access", async () => {
    const valid = await token();
    expect((await visit("/login", valid, { key: ADMIN_KEY })).status).toBe(404);
    const out = await visit("/logout", valid, {});
    expect(out.status).toBe(303);
    expect(out.headers.get("Location")).toBe("/cdn-cgi/access/logout");
  });
});

suite("the heartbeat of the watchdog", () => {
  const run = (url?: string, catcher?: unknown): Promise<void> =>
    worker.scheduled(createScheduledController(), {
      ...env,
      HETZNER_CATCHER_HEARTBEAT_URL: url,
      ...(catcher ? { CATCHER: catcher } : {}),
    } as unknown as Env);

  it("reads its setting", () => {
    expect(heartbeat({})).toBeUndefined();
    expect(heartbeat({ HETZNER_CATCHER_HEARTBEAT_URL: "https://hc-ping.example/abc/" })).toBe(
      "https://hc-ping.example/abc",
    );
    expect(heartbeat({ HETZNER_CATCHER_HEARTBEAT_URL: "http://hc-ping.example/abc" })).toEqual({
      error: "HETZNER_CATCHER_HEARTBEAT_URL must be an https URL without a query",
    });
    expect(heartbeat({ HETZNER_CATCHER_HEARTBEAT_URL: "https://hc-ping.example/abc?create=1" })).toEqual({
      error: "HETZNER_CATCHER_HEARTBEAT_URL must be an https URL without a query",
    });
  });

  it("pings after the watchdog ran, and nothing without a URL", async () => {
    await run();
    expect(provider.requests).toEqual([]);
    await run("https://hc-ping.example/abc");
    expect(provider.requests).toEqual(["GET https://hc-ping.example/abc"]);
  });

  it("pings /fail when the watchdog fails, and still fails", async () => {
    const broken = {
      getByName: () => ({
        watchdog: async () => {
          throw new RangeError("down");
        },
      }),
    };
    await expect(run("https://hc-ping.example/abc", broken)).rejects.toThrow(RangeError);
    expect(provider.requests).toEqual(["GET https://hc-ping.example/abc/fail"]);
    await expect(run(undefined, broken)).rejects.toThrow(RangeError);
  });

  it("never lets a failing ping or a wrong URL stop the watchdog", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await run("https://hc-ping.example/broken");
    await run("https://hc-ping.example/refused");
    await run("http://hc-ping.example/abc");
    expect(errors.mock.calls.map(([line]) => line)).toEqual([
      "heartbeat: the ping failed with TypeError",
      "heartbeat: the ping answered 404",
      "heartbeat: HETZNER_CATCHER_HEARTBEAT_URL must be an https URL without a query",
    ]);
  });
});
