import { type Config, describeConfig, money } from "./catcher";
import type { Answer, View } from "./object";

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
input[type=password]{font:inherit;padding:8px 10px;border-radius:7px;border:1px solid var(--line);
background:var(--panel);color:var(--ink);width:100%;max-width:360px}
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

export function setupPage(): string {
  return page(
    "hetzner-catcher",
    `<header><h1>hetzner-catcher</h1></header><section><h2>Not set up</h2>` +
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

function hero(view: View, config: Config | undefined): string {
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

function stock(view: View, config: Config): string {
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

function actions(view: View, config: Config | undefined): string {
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
    forms.push(`<p class="small">Correct the settings first.</p>`);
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

export function statusPage(view: View, settings: { config?: Config; errors: string[] }, notice?: Answer): string {
  const { config, errors } = settings;
  const { state } = view;
  const live = state.phase === "armed" || Boolean(state.job) || Boolean(state.follow);
  const banner = notice
    ? `<div class="notice ${notice.ok ? "ok" : "no"}" role="status">${esc(notice.message)}</div>`
    : "";
  const configuration = config
    ? `<dl>${describeConfig(config)
        .map(([name, value]) => `<dt>${esc(name)}</dt><dd class="mono">${esc(value)}</dd>`)
        .join("")}</dl>`
    : `<ul class="errors">${errors.map((error) => `<li>${esc(error)}</li>`).join("")}</ul>` +
      `<p class="small">Correct the settings of the Worker. Nothing can be armed until this list is empty.</p>`;
  const events = view.events.length
    ? `<ol class="log mono">${view.events
        .map((entry) => `<li><time>${clock(entry.at)}</time><span>${esc(entry.line)}</span></li>`)
        .join("")}</ol>`
    : `<p class="small">Nothing yet.</p>`;
  return page(
    `${state.job ? "rehearsal" : state.phase} · hetzner-catcher`,
    `<header><h1>hetzner-catcher</h1><form method="post" action="/logout"><button>Sign out</button></form></header>` +
      banner +
      hero(view, config) +
      (config && state.phase !== "bought" ? stock(view, config) : "") +
      actions(view, config) +
      report(view) +
      `<section><h2>Configuration</h2>${configuration}</section>` +
      `<section><h2>Events</h2>${events}<p class="small">Page rendered ${clock(view.now)}` +
      `${live ? ", refreshes every 5 s" : ""}.</p></section>`,
    live ? 5 : undefined,
  );
}
