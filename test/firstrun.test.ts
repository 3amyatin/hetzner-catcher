import { reset } from "cloudflare:test";
import { afterEach, beforeEach, expect, it } from "vitest";
import { runtime } from "../src/runtime";
import { cloud, type FakeCloud } from "./fake-cloud";
import { call, signIn } from "./http";

const original = { ...runtime };
let fake: FakeCloud;
let cookie: string;

beforeEach(async () => {
  fake = cloud();
  runtime.fetch = fake.fetch;
  runtime.sleep = async () => {};
  cookie = await signIn();
});

afterEach(async () => {
  Object.assign(runtime, original);
  await reset();
});

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]?.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));

/** The fields of a form as a browser would post them, before the person changes anything. */
function fields(form: string): [string, string][] {
  const posted: [string, string][] = [];
  for (const [tag] of form.matchAll(/<input [^>]*>/g)) {
    const name = attribute(tag, "name");
    const type = attribute(tag, "type") ?? "text";
    if (!name || ((type === "checkbox" || type === "radio") && !/ checked/.test(tag))) continue;
    posted.push([name, attribute(tag, "value") ?? ""]);
  }
  for (const [, name = "", options = ""] of form.matchAll(/<select name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const chosen = /<option(?: value="([^"]*)")? selected>([^<]*)/.exec(options);
    posted.push([name, chosen ? (chosen[1] ?? chosen[2] ?? "") : ""]);
  }
  for (const [, name = ""] of form.matchAll(/<textarea name="([^"]+)"/g)) posted.push([name, ""]);
  return posted;
}

/** The posting form of a page whose action is `action`. */
function formOf(page: string, action: string): string {
  const found = [...page.matchAll(/<form method="post" action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/g)].find(
    ([, target]) => target === action,
  );
  expect(found, `a form posting to ${action}`).toBeDefined();
  return (found as RegExpMatchArray)[2] as string;
}

/** Open a page like a browser: redirects are followed. Answers the address reached and the page. */
async function visit(path: string, posted?: [string, string][]): Promise<[string, string]> {
  const response = await call(path, { cookie, form: posted });
  const next = response.headers.get("Location");
  if (response.status === 303 && next) return visit(next);
  expect(response.status, path).toBe(200);
  return [path, await response.text()];
}

/** Submit a form of the page: its own fields, the person's changes, and the button pressed. */
function submit(page: string, action: string, change: [string, string][] = [], press: [string, string][] = []) {
  const keep = fields(formOf(page, action)).filter(([name]) => !change.some(([other]) => other === name));
  return visit(action, [...keep, ...change, ...press]);
}

/** The editor the checklist offers first: the Edit button styled as the main one. */
function nextEdit(home: string): string {
  const href = /<a class="btn small main" href="([^"]+)">Edit<\/a>/.exec(home)?.[1];
  expect(href, "an Edit button to press").toBeDefined();
  return href as string;
}

it("walks the first run from an empty catcher to the start, only through the links and forms of the pages", async () => {
  const save: [string, string][] = [["go", "next"]];
  let [at, page] = await visit("/");
  expect(page).toContain("Set up what to buy");

  [at, page] = await visit(nextEdit(page));
  expect(at).toBe("/setup/token");
  [at, page] = await submit(page, "/setup/token", [["token", "a-new-token"]]);

  // Each save leads on to the next item still to be done.
  expect(at).toBe("/setup/step/2");
  const type = /name="press" value="(type:add:[^"]+)"/.exec(page)?.[1] as string;
  [at, page] = await submit(page, "/setup/step/2", [], [["press", type]]);
  expect(at).toBe("/setup/step/2");
  const place = /name="press" value="(location:add:[^"]+)"/.exec(page)?.[1] as string;
  [at, page] = await submit(page, "/setup/step/2", [], [["press", place]]);
  expect(at).toBe("/setup/step/2");
  [at, page] = await submit(page, "/setup/step/2", [], save);

  expect(at).toBe("/setup/step/4");
  const key = /<input type="checkbox" name="key" value="([^"]+)"/.exec(page)?.[1] as string;
  [at, page] = await submit(
    page,
    "/setup/step/4",
    [
      ["name", "web-1"],
      ["key", key],
    ],
    save,
  );

  expect(at).toBe("/setup/notify");
  [at, page] = await submit(page, "/setup/notify", [["notify", "none"]], save);

  // Checks and reports need nothing: their defaults apply, so the first run ends here.
  expect(at).toBe("/?saved=notify");
  expect(page).toContain("The notifications are saved.");
  expect(page).toContain("every 15 s; daily report at 08:00 UTC");
  expect(page).toContain("Ready to start watching");
  expect(page).not.toMatch(/class="btn small main" href=/);
  [at, page] = await submit(page, "/preflight");
  expect(page).toContain("Test passed.");
  expect(formOf(page, "/arm")).toContain("Start watching");
  expect(fake.orders()).toEqual([]);
});
