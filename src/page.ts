import { money, type Shown } from "./catcher";
import { type Answer, running, type Setup, type View } from "./object";
import { capFor, LINKS } from "./wizard";

/** Everything on the pages is server-rendered text. Every value goes through this. */
function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

const STYLE = `
:root{color-scheme:light dark;--bg:#f5f4ef;--panel:#fff;--ink:#1b1a18;--muted:#6a675f;--line:#e1ded4;
--ok:#17794a;--okbg:#e2f3e9;--warn:#8f5600;--warnbg:#faeed3;--bad:#b0261f;--badbg:#fbe4e2;--go:#1d5ccf;--gobg:#e3ebfb}
@media (prefers-color-scheme:dark){:root{--bg:#131312;--panel:#1c1c1a;--ink:#ebeae4;--muted:#9c998f;--line:#2f2e2a;
--ok:#62d294;--okbg:#13301f;--warn:#e7b65a;--warnbg:#32260c;--bad:#ff8d83;--badbg:#391513;--go:#8db2ff;--gobg:#152342}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:880px;margin:0 auto;padding:24px 16px 56px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px}
h1{font-size:15px;margin:0;font-weight:600;letter-spacing:.02em}
h2{font-size:12px;margin:0 0 10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
section{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px;margin-bottom:14px}
.mono,td,th,pre,code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
.state{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.word{font-size:34px;font-weight:650;letter-spacing:-.01em;line-height:1.1}
.dot{display:inline-block;width:.42em;height:.42em;border-radius:50%;background:currentColor;margin-right:.3em;vertical-align:.18em}
.armed{color:var(--go)}.bought{color:var(--ok)}.stopped{color:var(--bad)}.idle{color:var(--muted)}
.armed .dot{animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.armed .dot{animation:none}}
.lead{margin:10px 0 0;max-width:68ch}
.facts{display:flex;flex-wrap:wrap;gap:6px 22px;margin:14px 0 0;padding:0;list-style:none;color:var(--muted);font-size:13px}
.facts b{color:var(--ink);font-weight:600}
.scroll{overflow-x:auto;margin:-6px}
table{border-collapse:separate;border-spacing:6px;min-width:100%}
th{font-size:12px;font-weight:600;color:var(--muted);text-align:left;padding:2px 12px 2px 0;white-space:nowrap}
th[scope=row]{color:var(--ink);font-size:13px}th .small{font-weight:400;margin:0 0 0 4px}
td.cell{padding:9px 10px;border-radius:7px;font-size:13px;white-space:nowrap;background:var(--bg);color:var(--muted)}
td.cell b{display:block;font-weight:650}
td.in{background:var(--okbg);color:var(--ok)}td.over{background:var(--warnbg);color:var(--warn)}
dl{display:grid;grid-template-columns:max-content 1fr;gap:5px 16px;margin:0;font-size:13px}
dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.actions{display:grid;gap:12px}
form{margin:0}
.row{display:flex;align-items:center;gap:10px 16px}.row button{flex:0 0 116px}
.note{font-size:13px;color:var(--muted);max-width:60ch}
label{font-size:13px;display:flex;gap:8px;align-items:flex-start;max-width:60ch}
input[type=checkbox]{margin-top:3px}
button{font:inherit;font-weight:600;padding:8px 16px;border-radius:7px;border:1px solid var(--line);
background:var(--panel);color:var(--ink);cursor:pointer}
button:hover{border-color:var(--muted)}
button.go{background:var(--go);border-color:var(--go);color:var(--panel)}
button.danger{color:var(--bad)}
button:focus-visible,input:focus-visible{outline:2px solid var(--go);outline-offset:2px}
.notice{border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:14px}
.notice.ok{background:var(--okbg);color:var(--ok)}.notice.no{background:var(--badbg);color:var(--bad)}
ul.errors{margin:0;padding-left:18px;color:var(--bad);font-size:13px}
pre{margin:0;font-size:12.5px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.fail{color:var(--bad)}
ol.log{list-style:none;margin:0;padding:0;font-size:12.5px}
ol.log li{display:grid;grid-template-columns:max-content 1fr;gap:12px;padding:3px 0;border-top:1px solid var(--line)}
ol.log li:first-child{border-top:0}
ol.log time{color:var(--muted)}
.small{font-size:12.5px;color:var(--muted);margin:10px 0 0}
input[type=password],input[type=text],input[type=number],select,textarea{font:inherit;padding:8px 10px;
border-radius:7px;border:1px solid var(--line);background:var(--panel);color:var(--ink);width:100%;max-width:360px}
select{width:auto}textarea{max-width:100%;min-height:130px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px}
select:focus-visible,textarea:focus-visible,a:focus-visible{outline:2px solid var(--go);outline-offset:2px}
a{color:var(--go)}
a.button{display:inline-block;box-sizing:border-box;font-weight:600;padding:8px 16px;border-radius:7px;
text-decoration:none;text-align:center;border:1px solid var(--go);background:var(--go);color:var(--panel)}
a.button.quiet{background:var(--panel);border-color:var(--line);color:var(--ink)}
.row a.button{flex:0 0 116px}dl+.actions,.lead+.actions,.small+.actions{margin-top:14px}
label.field{display:grid;gap:4px;margin:0 0 14px;max-width:none}label.field>b{font-weight:600}
label.field .small{margin:0}
fieldset{border:1px solid var(--line);border-radius:8px;margin:0 0 12px;padding:12px 14px}
legend{font-size:13px;font-weight:600;padding:0 6px}legend label{display:inline-flex}
table.pick{border-spacing:0;min-width:0}
table.pick td,table.pick th{padding:5px 14px 5px 0;font-size:13px;white-space:nowrap;vertical-align:middle}
table.pick input{width:9ch}table.pick td:last-child,table.pick th:last-child{padding-right:0;white-space:normal}
.in-stock{color:var(--ok)}
button.enter{position:absolute;left:-9999px}
.checks{display:grid;gap:6px;margin:0 0 14px}
`;

function page(title: string, body: string, refresh?: number): string {
  // The refresh always loads the status page, also after an action was posted.
  const meta = refresh ? `<meta http-equiv="refresh" content="${refresh};url=/">` : "";
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${meta}` +
    `<title>${esc(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`
  );
}

function clock(at: number): string {
  return `${new Date(at).toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

function span(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  if (seconds < 90) return `${seconds} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

export function keyPage(): string {
  return page(
    "hetzner-catcher",
    `<header><h1>hetzner-catcher</h1></header><section><h2>No admin key</h2>` +
      `<p class="lead">Set the secret <code>HETZNER_CATCHER_ADMIN_KEY</code> to at least 24 printable characters ` +
      `without spaces, then open this page again. Until then nothing here can be used.</p></section>`,
  );
}

export function loginPage(wrong: boolean): string {
  return page(
    "hetzner-catcher: sign in",
    `<header><h1>hetzner-catcher</h1></header>` +
      (wrong ? `<div class="notice no" role="alert">That is not the admin key.</div>` : "") +
      `<section><h2>Sign in</h2><form method="post" action="/login"><div class="row">` +
      `<input type="password" name="key" aria-label="Admin key" placeholder="Admin key" ` +
      `autocomplete="current-password" required autofocus><button class="go">Sign in</button></div></form>` +
      `<p class="small">The admin key is the value of <code>HETZNER_CATCHER_ADMIN_KEY</code>.</p></section>`,
  );
}

function hero(view: View, config: Shown | undefined): string {
  const { state, now, alarmAt } = view;
  const working = state.job ? "rehearsal running" : state.phase;
  let lead = "";
  const facts: string[] = [];
  if (state.job) {
    lead = `The rehearsal is at the stage <b>${esc(state.job.stage)}</b>: one real order, deleted right away.`;
  } else if (state.phase === "idle") {
    lead = "Nothing is ordered until you arm the catcher.";
  } else if (state.phase === "armed") {
    lead = config
      ? `Watching for <b class="mono">${esc(config.name)}</b>. The first type that is in stock within its cap is ordered once.`
      : "Watching.";
    facts.push(`<li>polls <b>${state.polls}</b></li>`);
    if (state.lastPollAt) facts.push(`<li>last poll <b>${span(now - state.lastPollAt)} ago</b></li>`);
    if (alarmAt) facts.push(`<li>next in <b>${span(alarmAt - now)}</b></li>`);
    if (state.armedAt) facts.push(`<li>armed <b>${span(now - state.armedAt)} ago</b></li>`);
    if (state.lastError) facts.push(`<li class="fail">last poll failed, retrying: ${esc(state.lastError)}</li>`);
    else if (state.polls === 0) facts.push("<li>running the start checks</li>");
  } else if (state.phase === "bought" && state.result) {
    const result = state.result;
    lead =
      `Bought <b class="mono">${esc(result.name)}</b>: ${esc(result.server_type)} in ${esc(result.location)}, ` +
      `${esc(result.price_monthly_net)} ${esc(result.currency)} per month net plus Primary IPv4. ` +
      "The catcher has stopped. Remove this Worker and revoke its API token.";
    facts.push(`<li>server id <b>${esc(result.server_id)}</b></li>`);
    facts.push(`<li>IPv4 <b>${esc(result.ipv4)}</b></li>`);
    facts.push(`<li>IPv6 <b>${esc(result.ipv6)}</b></li>`);
    facts.push(`<li>create action <b>${esc(result.action ?? "running")}</b></li>`);
  } else if (state.phase === "stopped") {
    lead = `Stopped without an order: ${esc(state.reason)}`;
  }
  return (
    `<section><div class="state"><span class="word ${state.job ? "armed" : state.phase}">` +
    `<span class="dot"></span>${esc(working)}</span></div><p class="lead">${lead}</p>` +
    (facts.length ? `<ul class="facts">${facts.join("")}</ul>` : "") +
    `</section>`
  );
}

function stock(view: View, config: Shown): string {
  const picture = view.state.picture;
  const head = config.locations.map((location) => `<th scope="col">${esc(location)}</th>`).join("");
  const rows = config.types
    .map(({ name, cap }) => {
      const cells = config.locations
        .map((location) => {
          const offer = picture?.find((entry) => entry.type === name && entry.location === location);
          if (!picture) return `<td class="cell">not polled yet</td>`;
          if (!offer) return `<td class="cell">not offered</td>`;
          const price = `${money(offer.price)} ${esc(config.currency)}`;
          if (!offer.within) return `<td class="cell over"><b>above cap</b>${price}</td>`;
          return offer.orderable
            ? `<td class="cell in"><b>in stock</b>${price}</td>`
            : `<td class="cell"><b>out of stock</b>${price}</td>`;
        })
        .join("");
      return `<tr><th scope="row">${esc(name)} <span class="small">up to ${esc(cap)}</span></th>${cells}</tr>`;
    })
    .join("");
  const when = view.state.lastPollAt ? `as of ${clock(view.state.lastPollAt)}` : "no poll yet";
  return (
    `<section><h2>Stock, ${when}</h2><div class="scroll"><table><thead><tr><th></th>${head}</tr></thead>` +
    `<tbody>${rows}</tbody></table></div><p class="small">Types and locations are tried in the order shown, ` +
    `types first. Prices are net per month.</p></section>`
  );
}

/** One action: its button, and what it does. An action that spends money needs its box ticked. */
function button(action: string, label: string, note: string, kind = "", confirm = false): string {
  const said = confirm
    ? `<label><input type="checkbox" name="confirm" value="yes" required><span>${note}</span></label>`
    : `<span class="note">${note}</span>`;
  return `<form method="post" action="/${action}"><div class="row"><button class="${kind}">${label}</button>${said}</div></form>`;
}

function actions(view: View, config: Shown | undefined): string {
  const { state } = view;
  const forms: string[] = [];
  const preflight = button(
    "preflight",
    "Preflight",
    "Read-only checks of the settings against the project, and one test message through your notification channel.",
  );
  const reset = button("reset", "Forget", "Forget this result and go back to idle.", "danger");
  if (state.job) {
    forms.push(`<p class="small">Wait for the rehearsal to finish.</p>`);
  } else if (state.phase === "armed") {
    forms.push(button("disarm", "Disarm", "Stop polling. Nothing is ordered until you arm it again."));
    if (config) forms.push(preflight);
  } else if (state.phase === "bought") {
    forms.push(state.follow ? `<p class="small">The create action is still being followed.</p>` : reset);
  } else if (config) {
    forms.push(
      button(
        "arm",
        "Arm",
        "Order one server for real money as soon as a type is in stock within its cap. No further question is asked.",
        "go",
        true,
      ),
    );
    forms.push(preflight);
    forms.push(
      button(
        "rehearsal",
        "Rehearsal",
        "Place one real, paid order of the cheapest matching type now and delete it right away.",
        "",
        true,
      ),
    );
    if (state.phase === "stopped") forms.push(reset);
  } else {
    forms.push(`<p class="small">Finish the setup first.</p>`);
  }
  return `<section><h2>Actions</h2><div class="actions">${forms.join("")}</div></section>`;
}

function report(view: View): string {
  const last = view.state.report;
  if (!last) return "";
  const lines = last.lines
    .map((line) => (line.startsWith("FAIL") ? `<span class="fail">${esc(line)}</span>` : esc(line)))
    .join("\n");
  return (
    `<section><h2>${esc(last.title)} ${last.passed ? "passed" : "failed"}, ${clock(last.at)}</h2>` +
    `<pre>${lines}</pre></section>`
  );
}

function banner(notice?: Answer): string {
  return notice ? `<div class="notice ${notice.ok ? "ok" : "no"}" role="status">${esc(notice.message)}</div>` : "";
}

function errorList(errors: string[]): string {
  return errors.length ? `<ul class="errors">${errors.map((error) => `<li>${esc(error)}</li>`).join("")}</ul>` : "";
}

/** The settings as the status page shows them, with the way into the setup while nothing runs. */
function configuration(view: View): string {
  const { present, errors, shown } = view.settings;
  const open = (label: string, note: string, kind = ""): string =>
    `<div class="row"><a class="button${kind}" href="/setup">${label}</a><span class="note">${note}</span></div>`;
  const remove = button("setup/delete", "Delete", "Delete every stored setting, the Hetzner token included.", "danger");
  if (shown) {
    const rows = shown.rows
      .map(({ name, value }) => `<dt>${esc(name)}</dt><dd class="mono">${esc(value)}</dd>`)
      .join("");
    const change = running(view.state)
      ? `<p class="small">The settings can be changed while the catcher is at rest.</p>`
      : `<div class="actions">${open("Change", "Change the settings. Nothing is ordered by that.", " quiet")}${remove}</div>`;
    return `<dl>${rows}</dl>${change}`;
  }
  if (!present) {
    const why =
      view.state.phase === "bought"
        ? "The settings were deleted when the purchase was settled."
        : "Not set up yet. Nothing can be armed before the setup.";
    const start = open("Set up", "Enter the Hetzner API token and choose what to buy. Nothing is ordered by that.");
    return `${errorList(errors)}<p class="lead">${why}</p><div class="actions">${start}</div>`;
  }
  return (
    `${errorList(errors)}<p class="small">Nothing can be armed until this list is empty.</p>` +
    `<div class="actions">${open("Continue", "Continue the setup where it stopped.")}${remove}</div>`
  );
}

export function statusPage(view: View, notice?: Answer): string {
  const config = view.settings.shown;
  const { state } = view;
  const live = running(state);
  const events = view.events.length
    ? `<ol class="log mono">${view.events
        .map((entry) => `<li><time>${clock(entry.at)}</time><span>${esc(entry.line)}</span></li>`)
        .join("")}</ol>`
    : `<p class="small">Nothing yet.</p>`;
  return page(
    `${state.job ? "rehearsal" : state.phase} · hetzner-catcher`,
    `<header><h1>hetzner-catcher</h1><form method="post" action="/logout"><button>Sign out</button></form></header>` +
      banner(notice) +
      hero(view, config) +
      (config && state.phase !== "bought" ? stock(view, config) : "") +
      actions(view, config) +
      report(view) +
      `<section><h2>Configuration</h2>${configuration(view)}</section>` +
      `<section><h2>Events</h2>${events}<p class="small">Page rendered ${clock(view.now)}` +
      `${live ? ", refreshes every 5 s" : ""}.</p></section>`,
    live ? 5 : undefined,
  );
}

// ---------------------------------------------------------------------------------------------
// The setup pages

const SETUP_HEADER = `<header><h1>hetzner-catcher: setup</h1><a href="/">Back to the status page</a></header>`;

function link(url: string, text: string): string {
  return `<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(text)}</a>`;
}

/** Shown instead of every setup page while the catcher runs. */
export function lockedPage(): string {
  return page(
    "setup · hetzner-catcher",
    `${SETUP_HEADER}<section><h2>Disarm first</h2><p class="lead">The settings cannot change while the catcher is ` +
      `armed, a rehearsal runs or a create action is being followed.</p></section>`,
  );
}

export function failedPage(message: string): string {
  return page(
    "setup · hetzner-catcher",
    `${SETUP_HEADER}<div class="notice no" role="alert">${esc(message)}</div>` +
      `<section><p class="lead"><a href="/setup">Try again</a></p></section>`,
  );
}

/** Step one: the token. It is checked against Hetzner before it is stored. */
export function tokenPage(notice?: Answer): string {
  return page(
    "setup · hetzner-catcher",
    SETUP_HEADER +
      banner(notice) +
      `<section><h2>Step 1 of 2: Hetzner API token</h2><form method="post" action="/setup/token">` +
      `<label class="field"><b>API token of your Hetzner Cloud project, read and write</b>` +
      `<input type="password" name="token" autocomplete="off" required autofocus>` +
      `<span class="small">${link(LINKS.token, "How to create one")}. It is checked with one read request and ` +
      `then kept by this Worker; no page shows it again.</span></label>` +
      `<button class="go">Check the token</button></form></section>`,
  );
}

function field(label: string, control: string, hint = ""): string {
  return `<label class="field"><b>${label}</b>${control}${hint ? `<span class="small">${hint}</span>` : ""}</label>`;
}

function input(name: string, value = "", more = ""): string {
  return `<input type="text" name="${esc(name)}" value="${esc(value)}" autocomplete="off"${more}>`;
}

/** A secret is never sent back to the browser: the field is empty and says whether one is stored. */
function secret(name: string, set: boolean): string {
  const hint = set ? "set: leave empty to keep it" : "";
  return `<input type="password" name="${esc(name)}" autocomplete="off" placeholder="${hint}">`;
}

function zones(): string[] {
  return Intl.supportedValuesOf("timeZone");
}

function select(name: string, options: string[], chosen: string | undefined, empty: string): string {
  const all = chosen !== undefined && !options.includes(chosen) ? [chosen, ...options] : options;
  const list = all.map((option) => `<option${option === chosen ? " selected" : ""}>${esc(option)}</option>`).join("");
  return `<select name="${esc(name)}"><option value="">${esc(empty)}</option>${list}</select>`;
}

/** The order of preference among `places` rows: 1 is tried first, empty is not wanted. */
function rank(name: string, label: string, chosen: number, places: number): string {
  let options = `<option value="">no</option>`;
  for (let place = 1; place <= places; place += 1) {
    options += `<option${place === chosen ? " selected" : ""}>${place}</option>`;
  }
  return `<select name="${esc(name)}" aria-label="${esc(label)}">${options}</select>`;
}

function tick(name: string, value: string, label: string, checked: boolean, type = "checkbox"): string {
  return (
    `<label><input type="${type}" name="${esc(name)}" value="${esc(value)}"${checked ? " checked" : ""}>` +
    `<span>${label}</span></label>`
  );
}

/** Step two: everything else, chosen from what the project has. */
export function formPage(setup: Extract<Setup, { step: "form" }>, notice?: Answer): string {
  const { project, values, secrets, topic, zone, errors } = setup;
  const has = (setting: string): boolean => secrets.includes(setting);
  const split = (text: string | undefined): string[] => (text ? text.split(",").map((entry) => entry.trim()) : []);
  const wanted = split(values.TYPES).map((pair) => pair.split("=").map((part) => part.trim()));
  const places = split(values.LOCATIONS);
  const keys = split(values.SSH_KEYS);
  const channel = values.NOTIFY ?? "";
  const currency = esc(values.CURRENCY ?? "");

  const types = project.kinds
    .map((kind) => {
      const place = wanted.findIndex(([name]) => name === kind.name);
      const cap = wanted[place]?.[1] ?? capFor(kind.price);
      const stock = kind.inStock ? `<span class="in-stock">in stock</span>` : "sold out";
      return (
        `<tr><td>${rank(`type:${kind.name}`, `order of ${kind.name}`, place + 1, project.kinds.length)}</td>` +
        `<th scope="row" class="mono">${esc(kind.name)}</th><td class="mono">${money(kind.price)}</td>` +
        `<td><input type="text" name="cap:${esc(kind.name)}" value="${esc(cap)}" inputmode="decimal" ` +
        `aria-label="highest price for ${esc(kind.name)}"></td><td>${stock}</td>` +
        `<td class="mono">${esc(kind.locations.join(", "))}</td><td>${esc(kind.size)}</td></tr>`
      );
    })
    .join("");
  const locations = project.locations
    .map(
      (name) =>
        `<tr><td>${rank(`location:${name}`, `order of ${name}`, places.indexOf(name) + 1, project.locations.length)}</td>` +
        `<th scope="row" class="mono">${esc(name)}</th></tr>`,
    )
    .join("");
  const sshKeys = project.sshKeys.length
    ? project.sshKeys.map((name) => tick("key", name, esc(name), keys.includes(name))).join("")
    : `<p class="small">This project has no SSH key yet. ${link(LINKS.sshKeys, "Upload one first")}, then reload.</p>`;
  const radio = (value: string, label: string): string =>
    tick("notify", value, `<b>${label}</b>`, channel === value, "radio");

  return page(
    "setup · hetzner-catcher",
    SETUP_HEADER +
      banner(notice) +
      (errors.length ? `<section><h2>Not usable yet</h2>${errorList(errors)}</section>` : "") +
      // Enter in a field presses the first button of a form: that is this one, not "Find my chat".
      `<form method="post" action="/setup"><button class="enter" tabindex="-1" aria-hidden="true">Save</button>` +
      `<section><h2>Step 2 of 2: the server</h2>` +
      field("Name of the server to buy", input("name", values.NAME, " required"), "A lowercase hostname, like web-2.") +
      field("System image", select("image", project.images, values.IMAGE, "choose")) +
      field(
        "A server that already exists in this project",
        select("marker", project.servers, values.PROJECT_MARKER, "none: project not verified"),
        "Optional. It proves before every start that the token belongs to the project you have in mind.",
      ) +
      `</section>` +
      `<section><h2>Types and highest prices, net per month in ${currency}</h2><div class="scroll">` +
      `<table class="pick"><thead><tr><th>Order</th><th>Type</th><th>Price now</th><th>Highest price</th>` +
      `<th>Stock now</th><th>Offered in</th><th>Size</th></tr></thead><tbody>${types}</tbody></table></div>` +
      `<p class="small">Give every type you want a place: 1 is tried first. A type is never ordered above its ` +
      `highest price.</p></section>` +
      `<section><h2>Locations</h2><table class="pick"><tbody>${locations}</tbody></table>` +
      `<p class="small">1 is tried first. Every wanted type is tried in every wanted location, so choose only ` +
      `locations that offer a wanted type.</p></section>` +
      `<section><h2>SSH keys</h2><div class="checks">${sshKeys}</div></section>` +
      `<section><h2>How you are told</h2>` +
      `<fieldset><legend>${radio("telegram", "Telegram")}</legend>` +
      field(
        "Token of your bot",
        secret("telegram_bot_token", has("TELEGRAM_BOT_TOKEN")),
        link(LINKS.bot, "Create a bot with @BotFather"),
      ) +
      field("Chat id", input("telegram_chat_id", values.TELEGRAM_CHAT_ID), "A number, or @channelname.") +
      `<button name="find" value="chat">Find my chat</button> <span class="note">Send your bot any message first. ` +
      `This saves the form.</span></fieldset>` +
      `<fieldset><legend>${radio("ntfy", "ntfy")}</legend>` +
      field(
        "Address of your topic",
        has("NTFY_URL") ? secret("ntfy_url", true) : input("ntfy_url", topic),
        `${link(LINKS.ntfy, "Install the app")} and subscribe to this topic. Whoever knows its name reads your ` +
          `messages. It is shown only until it is saved.`,
      ) +
      field("Access token of your ntfy account", secret("ntfy_token", has("NTFY_TOKEN")), "Optional.") +
      (has("NTFY_TOKEN") ? tick("remove:ntfy_token", "yes", "Remove the stored access token", false) : "") +
      `</fieldset>` +
      `<fieldset><legend>${radio("pushover", "Pushover")}</legend>` +
      field(
        "API token of your application",
        secret("pushover_token", has("PUSHOVER_TOKEN")),
        link(LINKS.pushoverApp, "Create an application"),
      ) +
      field(
        "Your user key",
        secret("pushover_user", has("PUSHOVER_USER")),
        `${link(LINKS.pushoverUser, "Shown on your Pushover dashboard")}. Pushover is a one-time purchase per platform after a trial.`,
      ) +
      `</fieldset>` +
      `<fieldset><legend>${radio("email", "E-mail, sent by Cloudflare")}</legend>` +
      field(
        "Cloudflare API token with the permission Email Sending: Edit",
        secret("email_api_token", has("EMAIL_API_TOKEN")),
        link(LINKS.email, "What it needs: a domain onboarded to Email Sending"),
      ) +
      field("Cloudflare account id", input("email_account_id", values.EMAIL_ACCOUNT_ID)) +
      field("Sender address on your domain", input("email_from", values.EMAIL_FROM)) +
      field("Your address", input("email_to", values.EMAIL_TO)) +
      `</fieldset>` +
      `<fieldset><legend>${radio("none", "Not at all")}</legend>` +
      `<p class="small">Nothing is sent. The status page is the only place where you see a purchase.</p></fieldset>` +
      `</section>` +
      `<section><h2>Optional</h2>` +
      field(
        "Seconds between polls",
        `<input type="number" name="interval" value="${esc(values.INTERVAL ?? "")}" min="4" max="3600" placeholder="15">`,
      ) +
      tick(
        "daily_report",
        "on",
        "A daily report while armed: still running, and what Hetzner offers now",
        values.DAILY_REPORT !== "off",
      ) +
      field(
        "Time of the daily report",
        `<input type="time" name="report_time" value="${esc(values.REPORT_TIME ?? "")}" placeholder="08:00">` +
          // Proposed only before the first save: afterwards no stored zone means UTC, chosen as the empty option.
          select("time_zone", zones(), values.TIME_ZONE ?? (values.NAME === undefined ? zone : undefined), "UTC"),
        "Empty is 08:00. The time zone is proposed from where your browser is.",
      ) +
      tick(
        "server_details",
        "on",
        "Name the cores, memory and disk of a type in every message",
        values.SERVER_DETAILS !== "off",
      ) +
      field(
        "Hours between reminders about types in stock above their cap",
        `<input type="number" name="overcap_remind" value="${esc(values.OVERCAP_REMIND ?? "")}" min="0" max="168" placeholder="1">`,
        "0 tells each offer once per Arm.",
      ) +
      field(
        "Cloud-init user data for the new server",
        `<textarea name="user_data" spellcheck="false" placeholder="${has("USER_DATA") ? "set: leave empty to keep it" : ""}"></textarea>`,
        link(LINKS.userData, "Examples"),
      ) +
      (has("USER_DATA") ? tick("remove:user_data", "yes", "Remove the stored user data", false) : "") +
      `</section>` +
      `<section><div class="row"><button class="go">Save</button>` +
      `<span class="note">Nothing is ordered by saving. <a href="/setup/token">Change the Hetzner token</a></span>` +
      `</div></section></form>`,
  );
}
