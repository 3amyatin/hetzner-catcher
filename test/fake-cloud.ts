import { type Fetch, type Json, type Reply, Transient, type Transport } from "../src/catcher";

export const LOCATIONS = ["nbg1", "fsn1", "hel1"];
export const OURS = { "managed-by": "hetzner-catcher" };
/** The locations as GET /locations describes them. */
export const PLACES: Json[] = [
  { name: "nbg1", city: "Nuremberg", country: "DE", network_zone: "eu-central" },
  { name: "fsn1", city: "Falkenstein", country: "DE", network_zone: "eu-central" },
  { name: "hel1", city: "Helsinki", country: "FI", network_zone: "eu-central" },
];

export function serverType(
  name: string,
  architecture: string,
  price: string,
  orderable: string[] = [],
  locations: string[] = LOCATIONS,
  deprecation: unknown = null,
): Json {
  return {
    name,
    architecture,
    cores: 8,
    memory: 16,
    disk: 160,
    cpu_type: "shared",
    storage_type: "local",
    deprecation,
    locations: locations.map((place) => ({ name: place, available: orderable.includes(place), deprecation: null })),
    prices: locations.map((place) => ({
      location: place,
      price_monthly: { net: price },
      price_hourly: { net: (Number(price) / 730).toFixed(4) },
      included_traffic: 20_000_000_000_000,
    })),
  };
}

/** An HTTP status with an error code, a raw body answered with 200, or an error to throw. */
export type Failure = [number, string] | string | Error;

/** Answers the calls the catcher makes to Hetzner Cloud and to the notification services, and records every request. */
export class FakeCloud {
  types = new Map<string, Json>();
  servers = new Map<number, Json>();
  requests: [string, string, Json | undefined][] = [];
  /** Every request with its headers, to check where a secret was sent. */
  seen: { url: string; headers: Record<string, string> }[] = [];
  /** The requests besides the two the Catcher page sends to list the project's servers. */
  beyondHome(): { url: string; headers: Record<string, string> }[] {
    return this.seen.filter(({ url }) => !/\/v1\/(locations|servers)\?per_page=/.test(url));
  }
  messages: string[] = [];
  refusals: Record<string, [number, string]> = {};
  failures: Record<string, Failure> = {};
  /** What the bot has received, as Telegram's getUpdates lists it. */
  updates: Json[] = [];
  /** The HTTP status every notification service answers with. */
  notifyStatus = 200;
  /** What the Cloudflare e-mail API answers with status 200. */
  emailAnswer: Json = { success: true, result: { delivered: ["owner@example.org"], permanent_bounces: [] } };
  actionStatus = "success";
  images: Record<string, number> = { x86: 111, arm: 222 };
  /** The system images a listing without a filter names, each once per architecture. */
  imageNames = ["ubuntu-24.04", "debian-13"];
  /** Entries per page of the listings that the setup reads: 0 lists everything at once. */
  listPage = 0;
  sshKeys = ["deploy-key"];
  currency = "EUR";
  pageSize = 50;
  loseOrderAnswer = false;
  garbledOrderAnswer = false;
  appearsAfterListings = 0;
  pending: Json | undefined;
  lockedDeletes = 0;
  /** Answer a listing as if no label had been asked for. */
  ignoresLabels = false;
  /** Called before every Hetzner request; the demo uses it to let stock appear. */
  hook: ((method: string, path: string) => void) | undefined;

  constructor(types: Json[], servers: string[] = ["marker"]) {
    for (const entry of types) this.types.set(entry.name as string, entry);
    for (const name of servers) this.addServer(name);
  }

  addServer(name: string, kind?: Json, location = "nbg1", labels: Json = {}): Json {
    const id = 1000 + this.servers.size;
    const server = {
      id,
      name,
      status: "running",
      labels,
      server_type: kind ?? { name: "cpx22", prices: [] },
      location: { name: location },
      public_net: { ipv4: { ip: "203.0.113.7" }, ipv6: { ip: "2001:db8::/64" } },
    };
    this.servers.set(id, server);
    return server;
  }

  transport: Transport = async (method, url, headers, body) => {
    this.seen.push({ url, headers });
    const parsed = new URL(url);
    if (parsed.host === "api.telegram.org" && parsed.pathname.endsWith("/getUpdates")) {
      return { status: this.notifyStatus, body: JSON.stringify({ ok: true, result: this.updates }) };
    }
    if (parsed.host === "api.telegram.org") {
      this.messages.push(JSON.parse(body as string).text);
      return { status: this.notifyStatus, body: "{}" };
    }
    if (parsed.host === "ntfy.example" || parsed.host === "ntfy.sh") {
      this.messages.push(body as string);
      return { status: this.notifyStatus, body: "{}" };
    }
    if (parsed.host === "api.pushover.net") {
      const fields = new URLSearchParams(body as string);
      this.messages.push(`${fields.get("title")}\n${fields.get("message")}`);
      return { status: this.notifyStatus, body: '{"status":1}' };
    }
    if (parsed.host === "api.cloudflare.com") {
      this.messages.push(JSON.parse(body as string).text);
      return { status: this.notifyStatus, body: JSON.stringify(this.emailAnswer) };
    }
    const path = parsed.pathname.replace(/^\/v1/, "");
    const query = Object.fromEntries(parsed.searchParams);
    const payload = body ? (JSON.parse(body) as Json) : undefined;
    this.hook?.(method, path);
    this.requests.push([method, path, payload]);
    const failure = this.failures[`${method} ${path}`];
    if (failure instanceof Error) throw failure;
    if (typeof failure === "string") return { status: 200, body: failure };
    if (method === "POST" && path === "/servers" && this.garbledOrderAnswer) {
      this.route(method, path, query, payload);
      return { status: 201, body: '{"unexpected": true}' };
    }
    if (failure) return { status: failure[0], body: JSON.stringify({ error: { code: failure[1], message: "" } }) };
    const [status, answer] = this.route(method, path, query, payload);
    return { status, body: JSON.stringify(answer) };
  };

  /** The same answers behind the fetch interface, for the Worker and the demo. */
  fetch: Fetch = async (url, init) => {
    const headers = init.headers as Record<string, string>;
    const reply: Reply = await this.transport(init.method as string, url, headers, init.body as string | undefined);
    return new Response(reply.body, { status: reply.status });
  };

  route(method: string, path: string, query: Record<string, string>, payload: Json | undefined): [number, Json] {
    const call = `${method} ${path}`;
    if (call === "GET /servers") {
      let found = [...this.servers.values()].filter((entry) => query.name === undefined || entry.name === query.name);
      if (query.label_selector) {
        if (this.pending) {
          this.appearsAfterListings -= 1;
          if (this.appearsAfterListings < 0) {
            this.servers.set(this.pending.id as number, this.pending);
            this.pending = undefined;
            return this.route(method, path, query, payload);
          }
        }
        const [key = "", value] = query.label_selector.split("=");
        if (!this.ignoresLabels) found = found.filter((entry) => (entry.labels as Json)[key] === value);
      }
      return [200, { servers: found }];
    }
    if (call === "GET /pricing") return [200, { pricing: { currency: this.currency, vat_rate: "19.00" } }];
    if (call === "GET /server_types") {
      const all = [...this.types.values()];
      const page = Number(query.page ?? "1");
      const size = Math.min(Number(query.per_page ?? "25"), this.pageSize);
      const next = page * size < all.length ? page + 1 : null;
      return [
        200,
        { server_types: all.slice((page - 1) * size, page * size), meta: { pagination: { page, next_page: next } } },
      ];
    }
    if (call === "GET /locations") return [200, this.paged("locations", PLACES, query)];
    if (call === "GET /images" && query.architecture === undefined) {
      const all = this.imageNames.flatMap((name) =>
        Object.keys(this.images).map((architecture) => ({ name, architecture })),
      );
      return [200, this.paged("images", all, query)];
    }
    if (call === "GET /images") {
      const found = this.images[query.architecture as string];
      return [200, { images: found ? [{ id: found }] : [] }];
    }
    if (call === "GET /ssh_keys") {
      const found = this.sshKeys.filter((name) => query.name === undefined || name === query.name);
      return [
        200,
        this.paged(
          "ssh_keys",
          found.map((name) => ({ name })),
          query,
        ),
      ];
    }
    if (call === "POST /servers" && payload) {
      const refusal = this.refusals[`${payload.server_type}@${payload.location}`];
      if (refusal) return [refusal[0], { error: { code: refusal[1], message: "refused" } }];
      const server = this.addServer(
        payload.name as string,
        this.types.get(payload.server_type as string),
        payload.location as string,
        payload.labels as Json,
      );
      if (this.loseOrderAnswer) {
        if (this.appearsAfterListings) {
          this.pending = server;
          this.servers.delete(server.id as number);
        }
        throw new Transient("network: TimeoutError");
      }
      return [201, { server, action: { id: 5, status: "running" }, root_password: null }];
    }
    if (method === "GET" && path.startsWith("/actions/")) {
      const action: Json = { id: Number(path.split("/").pop()), status: this.actionStatus };
      if (this.actionStatus === "error") action.error = { code: "action_failed", message: "failed" };
      return [200, { action }];
    }
    if (method === "DELETE" && path.startsWith("/servers/")) {
      if (this.lockedDeletes) {
        this.lockedDeletes -= 1;
        return [423, { error: { code: "locked", message: "an action is running" } }];
      }
      this.servers.delete(Number(path.split("/").pop()));
      return [200, { action: { id: 6, status: "running" } }];
    }
    throw new Error(`unexpected request ${call}`);
  }

  paged(key: string, all: Json[], query: Record<string, string>): Json {
    if (!this.listPage) return { [key]: all };
    const page = Number(query.page ?? "1");
    const next = page * this.listPage < all.length ? page + 1 : null;
    return {
      [key]: all.slice((page - 1) * this.listPage, page * this.listPage),
      meta: { pagination: { next_page: next } },
    };
  }

  orders(): Json[] {
    return this.requests
      .filter(([method, path]) => method === "POST" && path === "/servers")
      .map((entry) => entry[2] as Json);
  }

  names(): string[] {
    return [...this.servers.values()].map((entry) => entry.name as string);
  }
}

/** The usual pair of wanted types: one x86, one arm. */
export function cloud(
  options: { cx43?: string[]; cax31?: string[]; cx43Price?: string; cax31Price?: string; servers?: string[] } = {},
): FakeCloud {
  return new FakeCloud(
    [
      serverType("cx43", "x86", options.cx43Price ?? "15.9900", options.cx43 ?? []),
      serverType("cax31", "arm", options.cax31Price ?? "20.9900", options.cax31 ?? []),
    ],
    options.servers,
  );
}
