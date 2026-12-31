import { expect, it, describe as suite } from "vitest";
import { type Offer, type Result, show } from "../src/catcher";
import { fill, type Lang, pick, t, table } from "../src/i18n";
import type { Run, Servers, State, View } from "../src/object";
import {
  type Around,
  afterSave,
  applyFilter,
  historyPage,
  readFilter,
  SLIDER_HASH,
  SLIDER_SCRIPT,
  serversPage,
  statusPage,
} from "../src/page";
import { nextName, offers, type Row, SECRETS } from "../src/wizard";
import { LOCATIONS, PLACES, serverType } from "./fake-cloud";
import { CONFIG, SETTINGS } from "./helpers";

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

const VALID: View["settings"] = { present: true, errors: [], shown: show(CONFIG) };
const INVALID: View["settings"] = { present: true, errors: ["HETZNER_CATCHER_NAME is missing"] };

/** What a finished setup has stored, as a page may know it. */
const STORED: View["stored"] = { values: {}, secrets: [] };
for (const [key, value] of Object.entries(SETTINGS)) {
  const name = key.replace("HETZNER_CATCHER_", "");
  if (SECRETS.includes(name)) STORED.secrets.push(name);
  else STORED.values[name] = value;
}

function render(
  state: Partial<State>,
  extra: Partial<View> = {},
  settings = VALID,
  lang: Lang = "en",
  around: Around = { yours: "none", runs: [] },
): string {
  const view: View = {
    state: { phase: "idle", run: 0, polls: 0, ...state },
    events: [],
    purchases: [],
    alarmAt: null,
    now: NOW,
    settings,
    stored: STORED,
    ...extra,
  };
  return statusPage(lang, view, around);
}

const offer = (type: string, location: string, orderable: boolean, price: string, within = true): Offer => ({
  type,
  location,
  orderable,
  price,
  cap: "16.00",
  within,
});

const result: Result = {
  status: "bought",
  name: "target",
  server_id: 1001,
  server_type: "cx43",
  location: "fsn1",
  ipv4: "203.0.113.7",
  ipv6: "2001:db8::/64",
  price_monthly_net: "15.99",
  currency: "EUR",
};

suite("the status page", () => {
  it("leads a save to the next open item, home when none is, and always home while watching", () => {
    const { NAME: _, ...values } = STORED.values;
    const view = (phase: State["phase"]): View => ({
      state: { phase, run: 1, polls: 0 },
      events: [],
      purchases: [],
      alarmAt: null,
      now: NOW,
      settings: VALID,
      stored: { values, secrets: STORED.secrets },
    });
    expect(afterSave(view("armed"), "notify", "&sent=ntfy")).toBe("/?saved=notify&sent=ntfy");
    expect(afterSave(view("idle"), "notify")).toBe("/setup/step/4");
    expect(afterSave({ ...view("idle"), stored: STORED }, "notify")).toBe("/?saved=notify");
  });

  it("shows every kind of chip, and an offer above the limit", () => {
    const picture = [
      offer("cx43", "nbg1", true, "15.99"),
      offer("cx43", "fsn1", false, "15.99"),
      offer("cax31", "nbg1", true, "25.004", false),
    ];
    const page = render({ phase: "armed", polls: 3, picture, lastPollAt: NOW - 200_000, armedAt: NOW - 7_200_000 });
    expect(page).toContain('<span class="chip ok">nbg1 · available</span>');
    expect(page).toContain('<span class="chip">fsn1 · sold out</span>');
    expect(page).toContain('<span class="chip warn">nbg1 · above limit</span>');
    expect(page).toContain('<span class="chip">hel1 · not offered</span>');
    expect(page).toContain("Stock as of 2026-01-02 03:00 UTC.");
    expect(page).toContain("Checked 3 times, last 3 min ago.");
    expect(page).toContain("Available, but above your limit:");
    expect(page).toContain("cax31 nbg1 25.00 EUR");
    expect(page).toContain("Pause first to change a limit.");
    expect(page).toContain("Watching: checked 3 times.");
    // While watching, only the notifications can be edited from the checklist.
    expect(page.match(/Pause to change/g)).toHaveLength(4);
    expect(page).toContain('<a class="btn small" href="/setup/notify">Edit</a>');
    expect(page).not.toContain('href="/setup/step/2">Edit');
    expect(render({ phase: "idle", picture })).toContain('<a class="btn" href="/setup/step/2">Change limit</a>');
  });

  it("shows a failed check", () => {
    const page = render({ phase: "armed", polls: 2, lastPollAt: NOW - 1000, lastError: "503 service_error" });
    expect(page).toContain("The last check failed and is retried: 503 service_error");
  });

  it("shows the purchase, and the way to a new search only when the server is ready", () => {
    const following = render({ phase: "bought", result, follow: { id: 5, status: "running", waited: 5 } });
    expect(following).toContain("Your server target is being created");
    expect(following).toContain("cx43 in fsn1, 15.99 EUR per month net. IPv4 203.0.113.7.");
    expect(following).not.toContain('action="/reset"');
    expect(following).toContain("http-equiv");
    const done = render({ phase: "bought", result: { ...result, action: "success" } });
    expect(done).toContain("Your server target is ready");
    expect(done).toContain("your other settings are kept for the next search");
    expect(done).toContain('action="/reset"');
    expect(done).not.toContain('action="/arm"');
    expect(done).not.toContain("http-equiv");
    expect(done).toContain("A server was bought: see above.");
    const failed = render({ phase: "bought", result: { ...result, action: "error (timeout)" } });
    expect(failed).toContain("Your server target was ordered, but its creation did not report success");
    expect(failed).toContain("Create action: error (timeout). Look at the server in the Hetzner Console.");
    expect(failed).not.toContain("is ready");
    expect(failed).toContain('href="/setup/token">Edit</a>');
  });

  it("shows a stop with its reason and lets the owner start again or clear it", () => {
    const page = render({ phase: "stopped", run: 2, reason: "401 unauthorized" });
    expect(page).toContain("Stopped without buying");
    expect(page).toContain('<span lang="en">401 unauthorized</span>');
    expect(page).toContain('action="/arm"');
    expect(page).toContain('action="/reset"');
    expect(page).toContain('action="/rehearsal"');
  });

  it("shows a paid test order while it runs, and nothing to press", () => {
    const page = render({ job: { stage: "order" } as unknown as State["job"] });
    expect(page).toContain("Placing a paid test order");
    expect(page).toContain("Stage: order.");
    expect(page).not.toMatch(/action="\/(?!logout)/);
  });

  it("escapes everything that comes from outside, and folds the technical details", () => {
    const events = [{ at: NOW, line: '<script>alert("x")</script> & more' }];
    const report = { title: "Preflight", at: NOW, passed: false, lines: ["FAIL <img src=x>", "ok   fine"] };
    const page = render({ phase: "stopped", reason: "<b>bold</b>", report }, { events });
    expect(page).not.toContain("<script>");
    expect(page).not.toContain("<img");
    expect(page).not.toContain("<b>bold</b>");
    expect(page).toContain("&#60;script&#62;alert(&#34;x&#34;)&#60;/script&#62; &#38; more");
    expect(page).toContain("Test failed · 2026-01-02 03:04 UTC");
    expect(page).toContain('<details class="card"><summary>Technical details</summary>');
    const passed = render({ report: { title: "Rehearsal", at: NOW, passed: true, lines: [] } });
    expect(passed).toContain("Paid test order passed");
    expect(passed).toContain("<details><summary>Report</summary>");
  });

  it("works without usable settings", () => {
    const page = render({ phase: "armed" }, {}, INVALID);
    expect(page).toContain("<h1>Watching</h1>");
    expect(page).not.toContain('action="/preflight"');
    const idle = render({}, {}, INVALID);
    expect(idle).toContain("Finish the settings");
    // The validator's words stay under the technical details; the checklist says it in words.
    const [top] = idle.split("Technical details") as [string];
    expect(top).not.toContain("HETZNER_CATCHER_");
    expect(top).toContain('<span class="fail">Give the new server a name.</span>');
    expect(top).toContain('<a class="btn small main" href="/setup/step/4">Edit</a>');
    expect(idle).not.toContain('class="type"');
  });

  it("leads into the setup while nothing runs", () => {
    const fresh = render({}, { stored: { values: {}, secrets: [] } }, { present: false, errors: [] });
    expect(fresh).toContain("Set up what to buy");
    expect(fresh).toContain('<a class="btn small main" href="/setup/token">Edit</a>');
    expect(fresh).toContain('<span class="todo">Choose at least one server type and one location.</span>');
    expect(fresh).not.toContain('action="/arm"');
    expect(fresh).not.toContain('action="/preflight"');
    const left = render({}, {}, { present: false, errors: ["HETZNER_CATCHER_NAME is still set on the Worker"] });
    expect(left).toContain("HETZNER_CATCHER_NAME is still set on the Worker");
    const ready = render({ report: { title: "Preflight", at: NOW, passed: true, lines: [] } });
    expect(ready).toContain('<li class="done"><span class="mark" aria-hidden="true">✓</span><div><b>Test</b>');
    expect(ready).toContain('action="/arm"');
    const untested = render({});
    expect(untested).toContain(
      '<form method="post" action="/preflight" class="go"><button class="btn main">Test</button>',
    );
    expect(untested).not.toContain('action="/arm"');
  });

  it("speaks German and Russian, and keeps the words of the catcher English", () => {
    const de = render({ phase: "stopped", run: 2, reason: "401 unauthorized" }, {}, VALID, "de");
    expect(de).toContain('<html lang="de">');
    expect(de).toContain("Ohne Kauf gestoppt");
    expect(de).toContain("Beobachtung starten");
    expect(de).toContain('<a href="/?lang=ru" hreflang="ru" lang="ru">RU</a>');
    const ru = render({ phase: "armed", polls: 1, lastPollAt: NOW - 5000 }, {}, VALID, "ru");
    expect(ru).toContain("Ищу для вас cx43 / cax31");
    expect(ru).toContain("последний раз 5 с назад");
  });
});

suite("the texts", () => {
  it("have the same placeholders in every language", () => {
    const names = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map(([, name]) => name)
        .sort()
        .join();
    for (const [english, { de, ru }] of table()) {
      expect(names(de), english).toBe(names(english));
      expect(names(ru), english).toBe(names(english));
      expect(de.trim(), english).not.toBe("");
      expect(ru.trim(), english).not.toBe("");
    }
    expect(t("de", "{n} min", { n: 3 })).toBe("3 Min.");
    expect(fill("{a} and {b}", { a: "x" })).toBe("x and {b}");
  });

  it("follow the cookie, then the browser, then English", () => {
    expect(pick("ru", "de")).toBe("ru");
    expect(pick("xx", "de-AT,de;q=0.9")).toBe("de");
    expect(pick(undefined, "fr;q=1, ru;q=0.5, de;q=0.7")).toBe("de");
    expect(pick(undefined, "ru;q=0, en")).toBe("en");
    expect(pick(undefined, null)).toBe("en");
  });
});

suite("the history page", () => {
  const runs: Run[] = [
    {
      run: 3,
      armedAt: NOW - 600_000,
      endedAt: null,
      wanted: [{ name: "cx33", cap: "6.00" }],
      polls: 40,
      outcome: "watching",
    },
    {
      run: 2,
      armedAt: NOW - 90_000_000,
      endedAt: NOW - 3_000_000,
      wanted: [{ name: "cx43", cap: "16.00" }],
      polls: 900,
      outcome: "bought",
      result,
    },
    {
      run: 1,
      armedAt: NOW - 99_000_000,
      endedAt: NOW - 98_000_000,
      wanted: [],
      polls: 2,
      outcome: "stopped",
      reason: "<i>gone</i>",
    },
  ];

  it("lists every search with its outcome, newest first", () => {
    const page = historyPage("en", runs, NOW);
    expect(page).toContain('<span class="tag now">watching</span>');
    expect(page).toContain("10 min");
    expect(page).toContain("24.2 h");
    expect(page).toContain("&#60;i&#62;gone&#60;/i&#62;");
    // Bought servers first, apart from the searches; a bought search links to its server.
    const [bought, searches] = page.split("<h2>Searches</h2>") as [string, string];
    expect(bought).toContain("<h2>Bought servers</h2>");
    expect(bought).toContain('id="bought-2"');
    expect(bought).toMatch(/target.*cx43.*fsn1.*15\.99.*EUR.*203\.0\.113\.7/s);
    expect(bought).not.toContain("cx33");
    expect(bought).not.toContain("gone");
    expect(searches).toContain('<a href="#bought-2">target: cx43 in fsn1</a>');
    expect(searches.indexOf("cx33")).toBeLessThan(searches.indexOf("cx43"));
    expect(historyPage("en", runs.slice(0, 1), NOW)).toContain("No server bought by the catcher yet.");
    expect(historyPage("ru", [], NOW)).toContain("Поисков ещё не было.");
    expect(historyPage("de", [{ ...runs[0], armedAt: NOW - 200_000_000 } as Run], NOW)).toContain("2 Tage");
  });
});

suite("the server list", () => {
  const types = [
    { ...serverType("cx23", "x86", "4.49", ["nbg1"]), cores: 2, memory: 4, disk: 40 },
    { ...serverType("ccx13", "x86", "14.99", [], ["fsn1"]), cpu_type: "dedicated", cores: 2, memory: 8, disk: 80 },
    { ...serverType("cax31", "arm", "20.99", ["hel1"], ["hel1"]), storage_type: "network" },
    serverType("cx22", "x86", "3.99", ["nbg1"], ["nbg1"], { announced: "2025-01-01" }),
  ];
  const rows = offers(types, PLACES);
  const list = (change: Partial<Servers & { step: "list" }> = {}, query = ""): string =>
    serversPage(
      "en",
      {
        step: "list",
        rows,
        currency: "EUR",
        wanted: [{ name: "cx23", cap: "5.00" }],
        locked: false,
        owned: [],
        ...change,
      },
      readFilter(new URLSearchParams(query)),
      query,
    );

  it("has one row per type and location, with what the API says", () => {
    expect(rows).toHaveLength(LOCATIONS.length + 1 + 1 + 1);
    expect(rows.find((row) => row.type === "cax31")).toEqual({
      type: "cax31",
      architecture: "arm",
      cpu: "shared",
      cores: 8,
      memory: 16,
      disk: 160,
      storage: "network",
      traffic: 20,
      monthly: "20.99",
      hourly: "0.0288",
      location: "hel1",
      city: "Helsinki",
      country: "FI",
      orderable: true,
      deprecated: false,
    } satisfies Row);
    expect(offers([{ name: "odd", prices: [{ location: "xyz1" }] }], [])[0]).toMatchObject({
      monthly: "0",
      city: "",
      orderable: false,
      cores: 0,
      traffic: 0,
    });
  });

  it("filters and sorts as the form says, and hides outdated types unless asked", () => {
    const names = (query: string): string[] =>
      applyFilter(rows, readFilter(new URLSearchParams(query))).map((row) => `${row.type}@${row.location}`);
    expect(names("")).toEqual(["cx23@fsn1", "cx23@hel1", "cx23@nbg1", "ccx13@fsn1", "cax31@hel1"]);
    expect(names("deprecated=on")[0]).toBe("cx22@nbg1");
    expect(names("arch=arm")).toEqual(["cax31@hel1"]);
    expect(names("cpu=dedicated")).toEqual(["ccx13@fsn1"]);
    expect(names("location=nbg1")).toEqual(["cx23@nbg1"]);
    expect(names("cores=8")).toEqual(["cax31@hel1"]);
    expect(names("memory=8&sort=memory")).toEqual(["cax31@hel1", "ccx13@fsn1"]);
    expect(names("disk=50&sort=disk")).toEqual(["cax31@hel1", "ccx13@fsn1"]);
    expect(names("price=10")).toEqual(["cx23@fsn1", "cx23@hel1", "cx23@nbg1"]);
    expect(names("orderable=on")).toEqual(["cx23@nbg1", "cax31@hel1"]);
    expect(names("sort=cores")[0]).toBe("cax31@hel1");
    expect(names("sort=name")[0]).toBe("cax31@hel1");
    expect(readFilter(new URLSearchParams("price=abc&cores=-1&sort=evil"))).toMatchObject({
      price: "",
      cores: 0,
      sort: "price",
    });
  });

  it("marks the catch list and offers to add or remove a type", () => {
    const page = list({}, "?arch=x86");
    expect(page).toContain(
      '<tr class="watched"><td class="lead"><b class="mono">cx23</b><div class="small">on your list, limit 5.00</div>',
    );
    // The button comes right after the type, so that a narrow screen never cuts it off.
    expect(page).toMatch(
      /<td class="lead"><b class="mono">ccx13<\/b><\/td><td class="act"><form method="post" action="\/servers\/add">/,
    );
    expect(page).toContain(
      '<th><a href="/servers?arch=x86&#38;sort=name">Type</a></th><th><a href="/servers?arch=x86&#38;sort=list">Catch list</a></th>',
    );
    expect(page).toContain('action="/servers/remove"><input type="hidden" name="type" value="cx23">');
    expect(page).toContain('action="/servers/add"><input type="hidden" name="type" value="ccx13">');
    expect(page).toContain('<input type="hidden" name="back" value="?arch=x86">');
    expect(page).toContain("Falkenstein, DE");
    expect(page).toContain('x86<span class="cpu-kind"> · dedicated</span>');
    expect(page).toContain('<td class="num" data-label="Cores">2</td>');
    expect(list()).toContain("160 GB ceph");
    expect(page).toContain("4 of 6 offers.");
    expect(page).not.toContain(" disabled title");
    const locked = list({ locked: true });
    expect(locked).toContain('disabled title="Pause first"');
    expect(locked).toContain("The catch list can be changed once the catcher is paused.");
    expect(list({}, "?cores=99")).toContain("Nothing matches these filters.");
  });

  const names = (query: string, listed: string[] = []): string[] =>
    applyFilter(rows, readFilter(new URLSearchParams(query)), new Set(listed)).map(
      (row) => `${row.type}@${row.location}`,
    );

  it("sorts by every column, and the other way round with reverse", () => {
    const types = (query: string): string[] => [...new Set(names(query).map((name) => name.split("@")[0] as string))];
    expect(types("sort=name")).toEqual(["cax31", "ccx13", "cx23"]);
    expect(types("sort=name&reverse=on")).toEqual(["cx23", "ccx13", "cax31"]);
    expect(types("sort=processor")).toEqual(["cax31", "ccx13", "cx23"]);
    expect(types("sort=processor&reverse=on")).toEqual(["cx23", "ccx13", "cax31"]);
    expect(types("sort=cores&reverse=on").at(-1)).toBe("cax31");
    expect(types("sort=traffic")).toEqual(["cax31", "ccx13", "cx23"]);
    expect(names("sort=location")[0]).toBe("ccx13@fsn1");
    expect(names("sort=location&reverse=on")[0]).toBe("cx23@nbg1");
    expect(names("sort=price&reverse=on")[0]).toBe("cax31@hel1");
    expect(names("sort=now")).toEqual(["cax31@hel1", "cx23@nbg1", "ccx13@fsn1", "cx23@fsn1", "cx23@hel1"]);
    expect(names("sort=now&deprecated=on").indexOf("cx22@nbg1")).toBe(5);
    expect(names("sort=list", ["ccx13"])[0]).toBe("ccx13@fsn1");
    expect(names("sort=list&reverse=on", ["ccx13"]).at(-1)).toBe("ccx13@fsn1");
  });

  it("keeps the catch list above the rest whatever the sort, until that is turned off", () => {
    expect(names("", ["cax31"])[0]).toBe("cax31@hel1");
    expect(names("sort=name&reverse=on", ["cax31"])[0]).toBe("cax31@hel1");
    expect(names("first=off", ["cax31"]).at(-1)).toBe("cax31@hel1");
    expect(names("arch=x86", ["cax31"])).not.toContain("cax31@hel1");
  });

  it("sorts with a click on a header and reverses with the next one", () => {
    const fresh = list();
    expect(fresh).toContain(
      '<th aria-sort="ascending"><a href="/servers?reverse=on">EUR per month <span aria-hidden="true">▲</span></a></th>',
    );
    expect(fresh).toContain('<th><a href="/servers?sort=name">Type</a></th>');
    expect(fresh).toContain('<th><a href="/servers?sort=list">Catch list</a></th>');
    expect(list({}, "?reverse=on")).toContain('<th aria-sort="descending"><a href="/servers">EUR per month');
    const cores = list({}, "?sort=cores&arch=x86");
    expect(cores).toContain(
      '<th aria-sort="descending"><a href="/servers?arch=x86&#38;sort=cores&#38;reverse=on">Cores <span',
    );
    expect(list({}, "?sort=cores&reverse=on")).toContain('<th aria-sort="ascending"><a href="/servers?sort=cores">');
    // Headers are the only way to sort.
    expect(fresh).not.toContain("Sort by");
    // On a phone the headings stay as a row of sort chips; the hidden traffic column takes its heading along.
    expect(fresh).toContain('<th class="c-traffic"><a href="/servers?sort=traffic">Traffic</a></th>');
    expect(fresh).not.toContain("table.cards thead{display:none}");
    expect(fresh).toContain("A click on a column heading sorts by it; a second click turns it over.");
  });

  it("folds the filters into a panel and shows each filter in force as a chip that clears it", () => {
    const fresh = list();
    expect(fresh).toContain('<details class="panel"><summary>Filters and columns</summary><div class="filters">');
    expect(fresh).not.toContain('class="clear"');
    const page = list(
      {},
      "?arch=x86&cpu=dedicated&location=fsn1&cores=4&memory=8&disk=80&price=10&orderable=on&deprecated=on&sort=name&hide=traffic",
    );
    for (const [label, rest] of [
      [
        "Processor: x86",
        "cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;disk=80&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "CPU: dedicated",
        "arch=x86&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;disk=80&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "fsn1 · Falkenstein",
        "arch=x86&#38;cpu=dedicated&#38;cores=4&#38;memory=8&#38;disk=80&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "Cores at least 4",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;memory=8&#38;disk=80&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "GB memory at least 8",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;disk=80&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "GB disk at least 80",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;price=10&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "Price at most, EUR 10",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;disk=80&#38;orderable=on&#38;deprecated=on",
      ],
      [
        "Available now",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;disk=80&#38;price=10&#38;deprecated=on",
      ],
      [
        "Show outdated",
        "arch=x86&#38;cpu=dedicated&#38;location=fsn1&#38;cores=4&#38;memory=8&#38;disk=80&#38;price=10&#38;orderable=on",
      ],
    ]) {
      expect(page).toContain(
        `<a class="clear" href="/servers?${rest}&#38;sort=name&#38;hide=traffic" title="Clear this filter">${label} <span aria-hidden="true">✕</span></a>`,
      );
    }
    // Clearing them all keeps the sort and the columns.
    expect(page).toContain('<a href="/servers?sort=name&#38;hide=traffic">Reset filters</a>');
    const one = list({}, "?arch=arm");
    expect(one).toContain(">Processor: arm <");
    expect(one).not.toContain("Reset filters");
    expect(list({ currency: "" }, "?price=10")).toContain(">Price at most 10 <");
  });

  it("shows the chosen columns, and keeps the choice in every link", () => {
    const all = list();
    expect(all).toContain('<a class="switch on" href="/servers?hide=traffic" role="switch" aria-checked="true">');
    expect(all).toContain("20 TB");
    const page = list({}, "?hide=traffic&hide=processor&hide=nonsense&first=off");
    expect(page).not.toContain("20 TB");
    expect(page).not.toContain("x86 · dedicated");
    expect(page).not.toContain(">Traffic <");
    expect(page).not.toContain("sort=traffic&#38;hide");
    expect(page).toContain(
      '<a class="switch" href="/servers?hide=processor&#38;first=off" role="switch" aria-checked="false">Traffic</a>',
    );
    expect(page).toContain(
      'href="/servers?hide=processor&#38;hide=traffic&#38;first=off" class="on" aria-current="true">any</a>',
    );
    // Nothing is filtered, so there is nothing to reset; with filters the view survives the reset.
    expect(page).not.toContain("Reset filters");
    expect(list({}, "?arch=arm&cores=4&hide=traffic&first=off")).toContain(
      '<a href="/servers?hide=traffic&#38;first=off">Reset filters</a>',
    );
  });

  it("offers to empty the catch list only when it has something, and not while watching", () => {
    expect(list({}, "?arch=x86")).toContain(
      '<form method="post" action="/servers/clear" class="row" style="margin:14px 0 0"><input type="hidden" name="back" value="?arch=x86">',
    );
    expect(list()).toContain('name="confirm" value="yes" required><span>Yes, empty the catch list</span>');
    expect(list({ wanted: [] })).not.toContain('action="/servers/clear"');
    const locked = list({ locked: true });
    expect(locked).toContain('name="confirm" value="yes" required disabled>');
    expect(locked).toContain('<button class="btn small danger" disabled title="Pause first">Clear selection</button>');
  });

  it("draws every slider as a range over its step links, with the one script the policy admits", async () => {
    const page = list({}, "?cores=4&price=10");
    expect(page).toContain(
      '<div class="track" data-up="" style="--n:4" role="group" aria-label="Cores at least"><input type="range" min="0" max="3" value="2" aria-label="Cores at least" aria-valuetext="4">',
    );
    expect(page).toContain('<a href="/servers?price=10">any</a>');
    expect(page).toContain('<a href="/servers?cores=4&#38;price=10" class="in on" aria-current="true">4</a>');
    expect(page).toContain(
      '<div class="track" style="--n:5" role="group" aria-label="Price at most, EUR"><input type="range" min="0" max="4" value="2" aria-label="Price at most, EUR" aria-valuetext="10">',
    );
    expect(page.split("<script>")).toHaveLength(2);
    expect(page).toContain(`<script>${SLIDER_SCRIPT}</script>`);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SLIDER_SCRIPT));
    expect(SLIDER_HASH).toBe(`sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`);
    expect(serversPage("en", { step: "token" }, readFilter(new URLSearchParams()), "")).not.toContain("<script");
  });

  it("asks for the token first, and shows why Hetzner could not be read", () => {
    const filter = readFilter(new URLSearchParams());
    const none = serversPage("de", { step: "token" }, filter, "");
    expect(none).toContain('href="/setup/token"');
    expect(none).toContain("Hetzner-Token eingeben");
    const failed = serversPage(
      "en",
      {
        step: "failed",
        say: [{ text: "The server list could not be read from Hetzner: {why}.", values: { why: "timeout" } }],
      },
      filter,
      "",
    );
    expect(failed).toContain("The server list could not be read from Hetzner: timeout.");
  });
});

suite("the next server name", () => {
  it("counts one up, or starts at 2", () => {
    expect(nextName("web-2")).toBe("web-3");
    expect(nextName("web-09")).toBe("web-10");
    expect(nextName("node7")).toBe("node8");
    expect(nextName("target")).toBe("target-2");
  });
});
