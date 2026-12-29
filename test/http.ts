import { env } from "cloudflare:workers";
import { expect } from "vitest";
import worker from "../src/index";
import { ADMIN_KEY } from "./settings";

export const ORIGIN = "https://catcher.example";

export interface Options {
  method?: string;
  cookie?: string;
  origin?: string | null;
  /** Pairs instead of an object when a field is posted more than once. */
  form?: Record<string, string> | [string, string][];
  /** Bindings of the Worker that differ from the usual ones. */
  settings?: Record<string, unknown>;
  /** What Cloudflare knows about the visitor, such as its time zone. */
  cf?: Record<string, unknown>;
  headers?: Record<string, string>;
}

/** One request to the Worker, as a browser on its own page sends it. */
export function call(path: string, options: Options = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.cookie) headers.set("Cookie", options.cookie);
  const method = options.method ?? (options.form ? "POST" : "GET");
  if (method !== "GET" && options.origin !== null) headers.set("Origin", options.origin ?? ORIGIN);
  const body = options.form ? new URLSearchParams(options.form) : undefined;
  const request = new Request(ORIGIN + path, { method, headers, body, redirect: "manual", cf: options.cf });
  return worker.fetch(request as never, { ...env, ...options.settings } as Env);
}

export async function signIn(): Promise<string> {
  const response = await call("/login", { form: { key: ADMIN_KEY } });
  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toBe("/");
  const cookie = response.headers.get("Set-Cookie") as string;
  expect(cookie).toMatch(
    /^__Host-session=\d+\.[0-9a-f]{64}; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$/,
  );
  return cookie.split(";")[0] as string;
}
