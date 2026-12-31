import { DEFAULT_INTERVAL, DEFAULT_REPORT_TIME, money, type Result, type Shown } from "./catcher";
import { type Key, LANGS, type Lang, type Phrase, t } from "./i18n";
import { type Answer, type Owned, type Run, running, type Servers, type Setup, type View, type Yours } from "./object";
import {
  explain,
  type Kind,
  LINKS,
  NOTIFY_SETTINGS,
  type Place,
  type Row,
  recommendedImage,
  STEP_SETTINGS,
  ZONES,
  zonesFor,
} from "./wizard";

/** Everything on the pages is server-rendered text. Every value goes through this. */
function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

/** A translated text, escaped for the page. */
function tx(lang: Lang, key: Key, values?: Record<string, string | number>): string {
  return esc(t(lang, key, values));
}

function said(lang: Lang, say: Phrase[]): string {
  return say.map((part) => tx(lang, part.text, part.values)).join(" ");
}

const STYLE = `
:root{color-scheme:light dark;
--bg:#f4f6f5;--panel:#fff;--ink:#16211e;--muted:#5d6b67;--line:#e1e7e4;
--brand:#0f6b5c;--brand-ink:#fff;--brand-soft:#e3f2ee;
--ok:#1f7a45;--ok-soft:#e4f5ea;--warn:#965a00;--warn-soft:#fdf1dc;--bad:#b0261f;--bad-soft:#fbe4e2;
--off:#5b6763;--off-soft:#eef1f0;--radius:14px;--shadow:0 1px 2px rgba(16,33,30,.06),0 4px 16px rgba(16,33,30,.05)}
@media (prefers-color-scheme:dark){:root{
--bg:#0f1513;--panel:#161e1c;--ink:#e7efec;--muted:#9aaaa5;--line:#2a3532;
--brand:#3cc1a6;--brand-ink:#08211c;--brand-soft:#16302a;
--ok:#4fd08a;--ok-soft:#14301f;--warn:#f0ad4e;--warn-soft:#33270f;--bad:#ff8d83;--bad-soft:#391513;
--off:#9aa8a3;--off-soft:#1d2624;--shadow:none}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--brand)}
.wrap{max-width:1000px;margin:0 auto;padding:0 18px 64px}
header{display:flex;align-items:center;flex-wrap:wrap;gap:12px 20px;padding:16px 0}
.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:18px;color:var(--ink);text-decoration:none}
.logo i{width:30px;height:30px;border-radius:9px;background:var(--brand);display:grid;place-items:center;color:var(--brand-ink);font-style:normal;font-size:16px}
nav{display:flex;flex-wrap:wrap;gap:4px;flex:1}
nav a{color:var(--muted);text-decoration:none;padding:7px 12px;border-radius:9px;font-size:15px}
nav a.on{background:var(--panel);color:var(--ink);box-shadow:var(--shadow);font-weight:600}
.tools{display:flex;align-items:center;gap:10px;margin-left:auto}
.lang{display:flex;gap:2px;font-size:13px}
.lang a{color:var(--muted);text-decoration:none;padding:4px 7px;border-radius:6px}
.lang a.on{color:var(--ink);font-weight:700;background:var(--off-soft)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:22px;margin-top:16px}
h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 14px;font-weight:600}
h1.title{font-size:26px;margin:18px 0 4px;letter-spacing:-.01em}
.sub{color:var(--muted);margin:0}
.hero{display:grid;grid-template-columns:1fr auto;gap:16px 20px;align-items:center;padding:26px}
.hero h1{font-size:28px;line-height:1.2;margin:12px 0 6px;letter-spacing:-.01em}
.hero p{margin:0;color:var(--muted)}
.pill{display:inline-flex;align-items:center;gap:8px;background:var(--off-soft);color:var(--off);font-weight:700;font-size:14px;padding:5px 12px;border-radius:99px}
.pill b{width:9px;height:9px;border-radius:50%;background:currentColor}
.pill.armed{background:var(--brand-soft);color:var(--brand)}
.pill.armed b{animation:pulse 1.8s infinite}
.pill.bought{background:var(--ok-soft);color:var(--ok)}.pill.stopped{background:var(--bad-soft);color:var(--bad)}
@keyframes pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 60%,transparent)}100%{box-shadow:0 0 0 10px transparent}}
@media (prefers-reduced-motion:reduce){.pill.armed b{animation:none}}
.btn{display:inline-block;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;font-weight:600;
padding:10px 18px;border-radius:10px;text-decoration:none;cursor:pointer;text-align:center}
.btn:hover{border-color:var(--muted)}
.btn.main{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.btn.danger{color:var(--bad)}
.btn.small{padding:6px 12px;font-size:13px;white-space:nowrap}
.btn.add{color:var(--brand);border-color:var(--brand)}
.btn[disabled]{opacity:.55;cursor:not-allowed}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.go{display:grid;gap:8px;justify-items:end}.go label{font-size:13px;color:var(--muted);max-width:30ch;display:flex;gap:6px;text-align:left}
.start .go{justify-items:start;margin:18px 0}.start .go label{max-width:52ch}
.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:6px;grid-column:1/-1;list-style:none;padding:0}
.step{display:flex;gap:10px;align-items:center;font-size:14px;color:var(--muted)}
.step span{width:26px;height:26px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:var(--off-soft)}
.step.done span{background:var(--ok-soft);color:var(--ok)}
.step.now{color:var(--ink);font-weight:600}.step.now span{background:var(--brand);color:var(--brand-ink)}
.alert{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:center;justify-content:space-between;background:var(--warn-soft);color:var(--ink);
border:1px solid color-mix(in srgb,var(--warn) 30%,transparent);border-radius:var(--radius);padding:16px 20px;margin-top:16px}
.alert p{margin:0}.alert strong{color:var(--warn)}
.notice{border-radius:12px;padding:12px 16px;margin-top:16px;font-size:15px}
.notice.ok{background:var(--ok-soft);color:var(--ok)}.notice.no{background:var(--bad-soft);color:var(--bad)}
.saved{background:var(--brand-soft);color:var(--brand);border-radius:10px;padding:10px 14px;font-size:14px;margin:0 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.type{border:1px solid var(--line);border-radius:12px;padding:18px}
.type .top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.type .name{font-size:20px;font-weight:700}
.price{font-size:14px;color:var(--muted)}.price b{color:var(--ink);font-size:16px}
.places{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chip{font-size:13px;padding:4px 10px;border-radius:99px;background:var(--off-soft);color:var(--off)}
.chip.ok{background:var(--ok-soft);color:var(--ok);font-weight:600}
.chip.warn{background:var(--warn-soft);color:var(--warn);font-weight:600}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin-top:12px}
.row:first-child{margin-top:0}
.hint{font-size:14px;color:var(--muted);max-width:62ch}
.small{font-size:13px;color:var(--muted)}
details{margin-top:16px}
summary{cursor:pointer;color:var(--muted);font-size:14px;font-weight:600}
dl{display:grid;grid-template-columns:max-content 1fr;gap:5px 16px;margin:12px 0 0;font-size:14px}
dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.mono,.log,pre{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
.log{list-style:none;margin:12px 0 0;padding:0;font-size:12.5px;color:var(--muted)}
.log li{display:grid;grid-template-columns:max-content 1fr;gap:12px;padding:3px 0;border-top:1px solid var(--line)}
pre{margin:0;font-size:13px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.fail{color:var(--bad)}
.log-title{font-size:14px;margin:18px 0 0}
.steps.wizard{grid-template-columns:repeat(8,1fr);margin-top:18px}
.steps.wizard a{display:flex;gap:8px;align-items:center;color:inherit;text-decoration:none;font-size:13px}
.step-title{font-size:24px;margin:0 0 8px;letter-spacing:-.01em}
.lead{color:var(--muted);margin:0 0 18px;max-width:62ch}
.steer{justify-content:space-between;margin-top:22px;border-top:1px solid var(--line);padding-top:16px}
.fav{list-style:none;margin:0 0 8px;padding:0;max-width:560px}
.fav li{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px}
.fav .rank{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:var(--brand);color:var(--brand-ink);flex:none}
.fav .moves{margin-left:auto;display:flex;gap:6px}
.fav .what{flex:1 1 160px;min-width:0}.fav .what .small{display:block}
.fav .limit{display:flex;align-items:center;gap:6px}.fav .limit input{width:88px}
.choices{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.choice{position:relative}.choice input{position:absolute;opacity:0;width:1px;height:1px}
.choice span{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border:1px solid var(--line);border-radius:99px;cursor:pointer;font-size:14px}
.choice input:checked+span{border-color:var(--brand);box-shadow:inset 0 0 0 1px var(--brand);font-weight:600}
.choice input:focus-visible+span{outline:2px solid var(--brand);outline-offset:2px}
fieldset.group{border:0;padding:0;margin:0 0 16px}fieldset.group legend{padding:0;font-weight:700}
.adds{margin:4px 0 16px}.adds summary{cursor:pointer;font-weight:600}.adds .row{margin-top:10px}
.bought{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.bought .type:target{border-color:var(--brand);box-shadow:0 0 0 2px var(--brand-soft)}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:15px}
th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
th a{color:inherit;text-decoration:none}th a:hover,th[aria-sort]{color:var(--ink)}
.view{margin:12px 0}.view .tick{align-items:center}
td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
tr:last-child td{border-bottom:0}
td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.tag{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;white-space:nowrap}
.mono .tag{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin-left:6px}
.tag.ok{background:var(--ok-soft);color:var(--ok)}.tag.off{background:var(--off-soft);color:var(--off)}
.tag.now{background:var(--brand-soft);color:var(--brand)}.tag.bad{background:var(--bad-soft);color:var(--bad)}
.tag.warn{background:var(--warn-soft);color:var(--warn)}
tr.watched td:first-child{box-shadow:inset 3px 0 var(--brand)}
tr.watched td:first-child .small{white-space:nowrap}
.filters{display:grid;gap:14px}
.panel{margin:10px 0 14px}.panel>summary{cursor:pointer;font-weight:600;padding:6px 0}.panel[open]>summary{margin-bottom:12px}
.panel .view{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.active a.clear{font-size:14px;padding:5px 12px;border-radius:99px;background:var(--brand-soft);color:var(--brand);text-decoration:none;font-weight:600;white-space:nowrap}
.pick-row{display:grid;grid-template-columns:170px 1fr;gap:6px 16px;align-items:center}
.pick-row .label{font-size:13px;color:var(--muted)}.pick-row .label b{color:var(--ink)}
.seg{display:flex;flex-wrap:wrap;gap:6px}
.seg a,.switch{font-size:14px;padding:6px 12px;border-radius:99px;border:1px solid var(--line);color:var(--ink);text-decoration:none;white-space:nowrap}
.seg a.on,.switch.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink);font-weight:600}
.track{display:flex;max-width:560px;position:relative}
.track input{position:absolute;z-index:1;top:1px;left:calc(50% / var(--n) - 9px);width:calc(100% - 100% / var(--n) + 18px);height:18px;margin:0;padding:0;border:0;background:none;-webkit-appearance:none;appearance:none;cursor:pointer}
.track input::-webkit-slider-runnable-track{height:18px;background:none}
.track input::-moz-range-track{background:none}
.track input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:18px;height:18px;border-radius:50%;background:var(--panel);border:3px solid var(--brand);box-sizing:border-box}
.track input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:var(--panel);border:3px solid var(--brand);box-sizing:border-box}
.track input:focus-visible{outline:none}
.track input:focus-visible::-webkit-slider-thumb{outline:2px solid var(--brand);outline-offset:2px}
.track input:focus-visible::-moz-range-thumb{outline:2px solid var(--brand);outline-offset:2px}
.track a{flex:1;position:relative;padding-top:20px;text-align:center;font-size:12px;color:var(--muted);text-decoration:none;min-width:34px}
.track a::before{content:"";position:absolute;top:7px;left:0;right:0;height:6px;background:var(--off-soft)}
.track a:first-of-type::before{border-radius:3px 0 0 3px}.track a:last-of-type::before{border-radius:0 3px 3px 0}
.track a.in::before{background:var(--brand)}
.track a.on{color:var(--ink);font-weight:700}
.track a:hover::before{background:color-mix(in srgb,var(--brand) 45%,var(--off-soft))}
input,select,textarea{font:inherit;font-size:15px;padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink)}
input[type=checkbox],input[type=radio]{width:18px;height:18px;padding:0;accent-color:var(--brand);margin:2px 0 0;flex:none}
input.num{width:96px}
input.wide{width:100%;max-width:420px}
textarea{width:100%;min-height:130px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}
label.field{display:grid;gap:4px;margin:0 0 16px}label.field>b{font-weight:600}
label.tick{display:flex;gap:10px;align-items:flex-start;margin:0 0 10px;max-width:62ch}
fieldset{border:1px solid var(--line);border-radius:12px;margin:0 0 12px;padding:14px 16px}
legend{font-weight:600;padding:0 6px}legend label.tick{margin:0}
table.pick td,table.pick th{padding:6px 12px 6px 0}
table.pick input{width:9ch}
table.pick th[scope=row]{text-transform:none;letter-spacing:0;font-size:15px;color:var(--ink);font-weight:700}
.in-stock{color:var(--ok);font-weight:600}
button.enter{position:absolute;left:-9999px}
.center{max-width:440px;margin:8vh auto 0}
.go-all{display:grid;gap:10px;justify-items:end}
.check{list-style:none;margin:0;padding:0}
.check li{display:grid;grid-template-columns:28px 1fr auto;gap:6px 14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.check li:first-child{border-top:0;padding-top:0}
.check .mark{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:var(--off-soft);color:var(--off)}
.check li.done .mark{background:var(--ok-soft);color:var(--ok)}
.check li.open .mark{background:var(--warn-soft);color:var(--warn)}
.todo{color:var(--warn)}
.check .act{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:flex-start}
.check .act .go{justify-items:end}
.back{margin:12px 0 0;font-size:14px}.back a{text-decoration:none;font-weight:600}
@media (max-width:640px){
table.cards thead tr{display:flex;flex-wrap:wrap;gap:6px;padding-bottom:10px;border-bottom:1px solid var(--line)}
table.cards th{border:1px solid var(--line);border-radius:99px;padding:4px 10px}table.plain thead{display:none}table.cards th[aria-sort]{border-color:var(--brand)}
table.cards tr{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;padding:12px 0;border-bottom:1px solid var(--line)}
table.cards tbody tr:last-child{border-bottom:0}
table.cards td{padding:0;border:0}
table.cards td.lead{flex:1 1 calc(100% - 170px);min-width:0}
table.cards td.act{flex:0 0 auto;margin-left:auto}
table.cards td[data-label]::before{content:attr(data-label) " ";color:var(--muted);font-size:13px}
tr.watched td:first-child{box-shadow:none}
.c-traffic,.cpu-kind,.c-created{display:none}}
@media (max-width:640px){.check li{grid-template-columns:28px 1fr}.check .act,.check .act .go{grid-column:2;justify-content:flex-start;justify-items:start}.go-all{justify-items:start}.pick-row{grid-template-columns:1fr}.steps.wizard{grid-template-columns:1fr 1fr}.hero{grid-template-columns:1fr}.go{justify-items:start}.steps{grid-template-columns:1fr 1fr}h1.title{font-size:22px}nav{order:3;flex-basis:100%;flex-wrap:nowrap;overflow-x:auto}.tools{margin-left:auto}nav a{padding:6px 10px;white-space:nowrap}}
`;

type Tab = "status" | "servers" | "history" | "none";

const TABS: [Tab, string, Key][] = [
  ["status", "/", "Catcher"],
  ["servers", "/servers", "Servers"],
  ["history", "/history", "History"],
];

/** The way home from every page that is not home. */
function home(lang: Lang): string {
  return `<p class="back"><a href="/">← ${tx(lang, "Catcher")}</a></p>`;
}

const NAMES: Record<Lang, string> = { en: "EN", de: "DE", ru: "RU" };

interface Frame {
  lang: Lang;
  title: Key;
  tab: Tab;
  /** The page the language links lead back to. */
  here: string;
  signedIn?: boolean;
  refresh?: number;
}

function page(frame: Frame, body: string): string {
  const { lang, tab, here } = frame;
  const signedIn = frame.signedIn ?? true;
  // The refresh always loads the status page, also after an action was posted.
  const meta = frame.refresh !== undefined ? `<meta http-equiv="refresh" content="${frame.refresh};url=/">` : "";
  const nav = signedIn
    ? `<nav aria-label="${tx(lang, "Pages")}">${TABS.map(
        ([name, href, label]) =>
          `<a href="${href}"${name === tab ? ' class="on" aria-current="page"' : ""}>${tx(lang, label)}</a>`,
      ).join("")}</nav>`
    : "";
  const switcher = `<div class="lang" aria-label="${tx(lang, "Language")}">${LANGS.map(
    (code) =>
      `<a href="${esc(here)}?lang=${code}" hreflang="${code}" lang="${code}"${code === lang ? ' class="on" aria-current="true"' : ""}>${NAMES[code]}</a>`,
  ).join("")}</div>`;
  const out = signedIn
    ? `<form method="post" action="/logout"><button class="btn small">${tx(lang, "Sign out")}</button></form>`
    : "";
  return (
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${meta}` +
    `<title>${tx(lang, frame.title)} · hetzner-catcher</title><style>${STYLE}</style></head><body><div class="wrap">` +
    `<header><a class="logo" href="/"><i aria-hidden="true">◎</i>hetzner-catcher</a>${nav}` +
    `<div class="tools">${switcher}${out}</div></header><main>${body}</main></div></body></html>`
  );
}

function clock(at: number): string {
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function span(lang: Lang, milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  if (seconds < 90) return t(lang, "{n} s", { n: seconds });
  if (seconds < 5400) return t(lang, "{n} min", { n: Math.round(seconds / 60) });
  if (seconds < 172_800) return t(lang, "{n} h", { n: (seconds / 3600).toFixed(1) });
  return t(lang, "{n} days", { n: Math.round(seconds / 86_400) });
}

function banner(lang: Lang, notice?: Answer): string {
  return notice ? `<div class="notice ${notice.ok ? "ok" : "no"}" role="status">${said(lang, notice.say)}</div>` : "";
}

function errorList(errors: string[]): string {
  return errors.length
    ? `<ul class="fail" lang="en">${errors.map((error) => `<li>${esc(error)}</li>`).join("")}</ul>`
    : "";
}

/** A post button. An action that spends money needs its box ticked. */
function action(lang: Lang, path: string, label: Key, kind = "", confirm?: Key): string {
  const box = confirm
    ? `<label><input type="checkbox" name="confirm" value="yes" required><span>${tx(lang, confirm)}</span></label>`
    : "";
  return `<form method="post" action="${path}" class="go"><button class="btn ${kind}">${tx(lang, label)}</button>${box}</form>`;
}

// ---------------------------------------------------------------------------------------------
// Sign-in

export function keyPage(lang: Lang): string {
  return page(
    { lang, title: "No password set", tab: "none", here: "/", signedIn: false },
    `<div class="card center"><h1 class="title">${tx(lang, "No password set")}</h1><p class="hint">` +
      `${tx(lang, "Set the Worker secret {name} to at least 24 characters without spaces, then open this page again.", { name: "HETZNER_CATCHER_ADMIN_KEY" })}` +
      `</p></div>`,
  );
}

/** The Worker secrets of the sign-in do not fit together. Their names are not secret. */
export function misconfiguredPage(lang: Lang, errors: Phrase[]): string {
  return page(
    { lang, title: "The sign-in settings are wrong", tab: "none", here: "/", signedIn: false },
    `<div class="card center"><h1 class="title">${tx(lang, "The sign-in settings are wrong")}</h1>` +
      `<p class="hint">${tx(lang, "Fix these Worker secrets, then open this page again.")}</p><ul class="fail">${errors.map((error) => `<li>${tx(lang, error.text, error.values)}</li>`).join("")}</ul></div>`,
  );
}

/** After the identity provider: a page that loads the status page, so the new cookie is sent. */
export function enteredPage(lang: Lang): string {
  return page(
    { lang, title: "Signed in", tab: "none", here: "/", signedIn: false, refresh: 0 },
    `<div class="card center"><h1 class="title">${tx(lang, "Signed in")}</h1>` +
      `<p><a class="btn main" href="/">${tx(lang, "Continue")}</a></p></div>`,
  );
}

const SIGN_IN_FAILED: Record<"refused" | "failed" | "down", Key> = {
  refused: "This account may not use this catcher.",
  failed: "The sign-in did not work. Try again.",
  down: "The identity provider did not answer. Try again in a minute.",
};

export function signInFailedPage(lang: Lang, why: "refused" | "failed" | "down"): string {
  return page(
    { lang, title: "Sign in", tab: "none", here: "/", signedIn: false },
    `<div class="center"><div class="notice no" role="alert">${tx(lang, SIGN_IN_FAILED[why])}</div>` +
      `<div class="card"><p><a class="btn main" href="/">${tx(lang, "Sign in again")}</a></p></div></div>`,
  );
}

export function signedOutPage(lang: Lang): string {
  return page(
    { lang, title: "Signed out", tab: "none", here: "/", signedIn: false },
    `<div class="card center"><h1 class="title">${tx(lang, "Signed out")}</h1>` +
      `<p><a class="btn main" href="/">${tx(lang, "Sign in")}</a></p></div>`,
  );
}

export function loginPage(lang: Lang, wrong: boolean): string {
  return page(
    { lang, title: "Sign in", tab: "none", here: "/", signedIn: false },
    `<div class="center">` +
      (wrong ? `<div class="notice no" role="alert">${tx(lang, "That is not the password.")}</div>` : "") +
      `<div class="card"><h1 class="title">${tx(lang, "Sign in")}</h1>` +
      `<p class="sub">${tx(lang, "Watches Hetzner for the servers you want and buys one the moment it is available.")}</p>` +
      `<form method="post" action="/login"><label class="field" style="margin-top:18px"><b>${tx(lang, "Password")}</b>` +
      `<input class="wide" type="password" name="key" autocomplete="current-password" required autofocus></label>` +
      `<button class="btn main">${tx(lang, "Sign in")}</button></form>` +
      `<p class="small">${tx(lang, "The password is the admin key you chose when you deployed this Worker.")}</p></div></div>`,
  );
}

// ---------------------------------------------------------------------------------------------
// Status

function types(config: Shown): string {
  return config.types.map((entry) => entry.name).join(" / ");
}

/** The settings of the job, in the order of a first setup: the checklist of the Catcher page and its editors. */
export const ITEMS = [
  { id: "token", label: "Hetzner token", href: "/setup/token", settings: ["HCLOUD_TOKEN", "CURRENCY"] },
  { id: "types", label: "What to catch", href: "/setup/step/2", settings: STEP_SETTINGS[2] },
  { id: "server", label: "The new server", href: "/setup/step/4", settings: STEP_SETTINGS[4] },
  { id: "notify", label: "Notifications", href: "/setup/notify", settings: NOTIFY_SETTINGS },
  { id: "checks", label: "Checks and reports", href: "/setup/step/6", settings: STEP_SETTINGS[6] },
] as const satisfies readonly { id: string; label: Key; href: string; settings: readonly string[] }[];

export type Item = (typeof ITEMS)[number]["id"];

/** What is done: the five settings items, then the test, then watching. Index 0 is the token. */
export type Progress = boolean[];

/** Which items are done, from what is stored and from the state. */
export function progress(values: Record<string, string>, secrets: string[], view: View): Progress {
  const report = view.state.report;
  return [
    secrets.includes("HCLOUD_TOKEN"),
    values.TYPES !== undefined && values.LOCATIONS !== undefined,
    values.NAME !== undefined && values.IMAGE !== undefined && values.SSH_KEYS !== undefined,
    values.NOTIFY !== undefined,
    // Nothing of this item is required: until it is saved the defaults apply, so it is never open.
    true,
    // A new token is a new test: the passed one was for the token deleted after the purchase.
    secrets.includes("HCLOUD_TOKEN") && Boolean(report && report.title === "Preflight" && report.passed),
    view.state.phase === "armed",
  ];
}

/**
 * What is wrong with each settings item, in words; empty when it is done. `wrong` says that the
 * validator refused what was saved, as opposed to an item not saved yet.
 */
function problems(view: View): { said: Key[]; wrong: boolean }[] {
  const { values, secrets } = view.stored;
  const done = progress(values, secrets, view);
  // Before the first save of an item its settings are missing anyway; once saved, the validator speaks.
  const errors = view.settings.present ? view.settings.errors : [];
  return ITEMS.map((item, index) => {
    const said = explain(errors, [...item.settings]);
    return done[index] || said.length
      ? { said, wrong: said.length > 0 }
      : { said: [MISSING[item.id as keyof typeof MISSING]], wrong: false };
  });
}

/** What an item says before it was saved once. */
const MISSING: Record<Exclude<Item, "checks">, Key> = {
  token: "Enter the API token of your Hetzner project.",
  types: "Choose at least one server type and one location.",
  server: "Choose a name, a system and SSH keys for the new server.",
  notify: "Choose how you are told.",
};

/** The editors still to be done, in order: the first-run path goes through them. */
export function open(view: View): Item[] {
  return problems(view).flatMap(({ said }, index) =>
    said.length ? [(ITEMS[index] as (typeof ITEMS)[number]).id] : [],
  );
}

/** Where an editor leads after a save: the next item still to be done, else home with a notice. */
export function afterSave(view: View, saved: Item, extra = ""): string {
  // While the catcher watches only the notifications can be saved: every other editor is locked.
  const next = running(view.state) ? undefined : open(view)[0];
  return next ? (ITEMS.find((item) => item.id === next) as (typeof ITEMS)[number]).href : `/?saved=${saved}${extra}`;
}

const SAVED: Record<Item, Key> = {
  token: "The Hetzner token is saved.",
  types: "What to catch is saved.",
  server: "The new server is saved.",
  notify: "The notifications are saved.",
  checks: "Checks and reports are saved.",
};

/** The notice of `/?saved=`, for an item the query names; anything else names none. */
export function savedNotice(query: URLSearchParams): Answer | undefined {
  const id = ITEMS.find((item) => item.id === query.get("saved"))?.id;
  if (!id) return undefined;
  const say: Phrase[] = [{ text: SAVED[id] }];
  const channel = query.get("sent");
  if (id === "notify" && channel && /^[a-z]{1,12}$/.test(channel)) {
    say.push({ text: "A test message was sent by {channel}.", values: { channel } });
  }
  return { ok: true, message: "", say };
}

/** The channels as the checklist names them: the product names stay as they are. */
const PRODUCTS: Record<string, string> = { pushover: "Pushover", ntfy: "ntfy", telegram: "Telegram" };

/** A list in words: "a, then b, then c". */
function inOrder(lang: Lang, parts: string[]): string {
  return parts.length ? parts.reduce((all, part) => t(lang, "{first}, then {next}", { first: all, next: part })) : "";
}

/** The one line that says what an item holds now, for the checklist. */
function summary(lang: Lang, id: Item, values: Record<string, string>, secrets: string[]): string {
  const currency = values.CURRENCY ?? "";
  if (id === "token") {
    return secrets.includes("HCLOUD_TOKEN")
      ? tx(lang, "Saved; your account is billed in {currency}.", { currency })
      : "";
  }
  if (id === "types") {
    const pairs = split(values.TYPES).map((pair) => pair.split("=").map((part) => part.trim()));
    return tx(lang, "{types}, in {locations}", {
      types: inOrder(
        lang,
        pairs.map(([name, cap]) => `${name} ≤ ${cap ?? ""} ${currency}`.trim()),
      ),
      locations: inOrder(lang, split(values.LOCATIONS)),
    });
  }
  if (id === "server") {
    if (values.NAME === undefined) return "";
    return tx(lang, "{name} with {image}; SSH keys: {keys}", {
      name: values.NAME,
      image: values.IMAGE ?? "",
      keys: split(values.SSH_KEYS).join(", "),
    });
  }
  if (id === "notify") {
    const channel = values.NOTIFY ?? "";
    if (channel === "email") return tx(lang, "E-mail, sent by Cloudflare");
    if (channel === "none") return tx(lang, "Not at all");
    return esc(PRODUCTS[channel] ?? channel);
  }
  const report =
    values.DAILY_REPORT === "off"
      ? t(lang, "no daily report")
      : t(lang, "daily report at {time} {zone}", {
          time: values.REPORT_TIME ?? DEFAULT_REPORT_TIME,
          zone: values.TIME_ZONE ?? "UTC",
        });
  return esc(`${t(lang, "every {n} s", { n: values.INTERVAL ?? String(DEFAULT_INTERVAL) })}; ${report}`);
}

/** The checklist: every item with its state, what it holds or what is missing, and its editor. */
function checklist(lang: Lang, view: View): string {
  const { state } = view;
  const { values, secrets } = view.stored;
  const done = progress(values, secrets, view);
  const said = problems(view);
  const first = said.findIndex((entry) => entry.said.length);
  const live = running(state);
  const row = (kind: string, mark: string, label: Key, line: string, act: string): string =>
    `<li class="${kind}"><span class="mark" aria-hidden="true">${mark}</span><div><b>${tx(lang, label)}</b>` +
    `<div class="small">${line}</div></div><div class="act">${act}</div></li>`;
  const items = ITEMS.map((item, index) => {
    const { said: words, wrong } = said[index] as { said: Key[]; wrong: boolean };
    const ok = !words.length;
    const line = ok
      ? summary(lang, item.id, values, secrets)
      : `<span class="${wrong ? "fail" : "todo"}">${words.map((text) => tx(lang, text)).join(" ")}</span>`;
    // While the catcher watches only the notifications can change; during an order nothing can.
    const editable = !live || (item.id === "notify" && state.phase === "armed" && !state.job);
    const act = !editable
      ? `<span class="small">${tx(lang, state.phase === "armed" ? "Pause to change" : "Wait until the order is done")}</span>`
      : `<a class="btn small${index === first ? " main" : ""}" href="${item.href}">${tx(lang, "Edit")}</a>`;
    return row(ok ? "done" : "open", ok ? "✓" : String(index + 1), item.label, line, act);
  });
  const config = view.settings.shown;
  const report = state.report?.title === "Preflight" ? state.report : undefined;
  const tested = done[ITEMS.length] as boolean;
  const testLine = report
    ? tx(lang, report.passed ? "Passed at {time}." : "Failed at {time}: the report below says why.", {
        time: clock(report.at),
      })
    : tx(lang, "Not tested yet. The test buys nothing.");
  let testAct = `<span class="small">${tx(lang, "Complete the items above first.")}</span>`;
  if (state.job) testAct = "";
  else if (config && (state.phase === "armed" || state.phase === "idle" || state.phase === "stopped")) {
    testAct = action(lang, "/preflight", "Test", "small");
    if (state.phase !== "armed") {
      testAct += action(
        lang,
        "/rehearsal",
        "Paid test order",
        "small",
        "I understand: this costs the price of a few minutes of the cheapest matching server.",
      );
    }
  } else if (config) testAct = "";
  const watching = state.phase === "armed";
  const watchLine = watching
    ? tx(lang, "Watching: checked {polls} times.", { polls: state.polls })
    : state.phase === "bought"
      ? tx(lang, "A server was bought: see above.")
      : tx(lang, "Not started. Start watching at the top of this page once the test passed.");
  items.push(row(tested ? "done" : "", tested ? "✓" : String(ITEMS.length + 1), "Test", testLine, testAct));
  items.push(row(watching ? "done" : "", watching ? "✓" : String(ITEMS.length + 2), "Watching", watchLine, ""));
  // Deleting is rare and cannot be undone: last in the list, behind a box to tick.
  const remove =
    view.settings.present && !live
      ? action(
          lang,
          "/setup/delete",
          "Delete settings",
          "danger small",
          "I understand: every saved setting is deleted, the Hetzner token included.",
        )
      : "";
  return `<section class="card"><h2>${tx(lang, "Your catcher")}</h2><ol class="check">${items.join("")}</ol>${remove}</section>`;
}

/** The phase in one word, a sentence and the one thing to do now. */
function hero(lang: Lang, view: View): string {
  const { state, now } = view;
  const { shown, present } = view.settings;
  let pill: Key = "Not watching";
  let kind: string = state.phase;
  let title: string;
  let lead = "";
  let go = "";
  if (state.job) {
    pill = "Paid test order";
    kind = "armed";
    title = tx(lang, "Placing a paid test order");
    lead = tx(lang, "One real order of the cheapest matching type, deleted right away. Stage: {stage}.", {
      stage: state.job.stage,
    });
  } else if (state.phase === "armed") {
    pill = "Watching";
    title = shown ? tx(lang, "Looking for {types} for you", { types: types(shown) }) : tx(lang, "Watching");
    const parts = [tx(lang, "The first type that is available within its limit is bought, once.")];
    if (state.lastPollAt) {
      parts.push(
        tx(lang, "Checked {polls} times, last {ago} ago.", {
          polls: state.polls,
          ago: span(lang, now - state.lastPollAt),
        }),
      );
    } else parts.push(tx(lang, "Running the start checks."));
    lead = parts.join(" ");
    if (state.lastError)
      lead += ` <span class="fail">${tx(lang, "The last check failed and is retried: {why}", { why: state.lastError })}</span>`;
    go = action(lang, "/disarm", "Pause");
  } else if (state.phase === "bought" && state.result) {
    const result = state.result;
    pill = "Bought";
    // Ready only when Hetzner reported the create action as a success; otherwise say how it ended.
    const ready = !state.follow && result.action === "success";
    title = state.follow
      ? tx(lang, "Your server {name} is being created", { name: result.name })
      : ready
        ? tx(lang, "Your server {name} is ready", { name: result.name })
        : tx(lang, "Your server {name} was ordered, but its creation did not report success", { name: result.name });
    lead = tx(lang, "{type} in {location}, {price} {currency} per month net. IPv4 {ip}.", {
      type: String(result.server_type),
      location: String(result.location),
      price: result.price_monthly_net,
      currency: result.currency,
      ip: String(result.ipv4),
    });
    if (!state.follow && !ready)
      lead += ` <span class="fail">${tx(lang, "Create action: {status}. Look at the server in the Hetzner Console.", { status: String(result.action ?? "unknown") })}</span>`;
    lead += ` ${tx(lang, "The Hetzner token was deleted; your other settings are kept for the next search.")}`;
    if (!state.follow) go = action(lang, "/reset", "Start a new search", "main");
  } else if (!shown) {
    title = present ? tx(lang, "Finish the settings") : tx(lang, "Set up what to buy");
    const general = open(view).length ? [] : explain(view.settings.errors);
    lead =
      (present
        ? tx(lang, "Some settings are missing: the list below says what, and its Edit button fixes it.")
        : tx(lang, "Choose server types, a price limit and where to be told. Nothing is ordered by that.")) +
      general.map((text) => ` <span class="fail">${tx(lang, text)}</span>`).join("");
    if (state.phase === "stopped") {
      pill = "Stopped";
      go = action(lang, "/reset", "Clear result");
    }
  } else {
    const tested = view.state.report?.title === "Preflight" && view.state.report.passed;
    pill = state.phase === "stopped" ? "Stopped" : "Ready";
    title = state.phase === "stopped" ? tx(lang, "Stopped without buying") : tx(lang, "Ready to start watching");
    lead =
      state.phase === "stopped"
        ? `<span lang="en">${esc(state.reason ?? "")}</span>`
        : tx(lang, "Watching for {types}. Nothing is ordered until you start.", { types: types(shown) });
    // The very first search is tested before it starts; afterwards the owner may start again at once.
    const start = tested || state.run > 0;
    if (!start) lead += ` ${tx(lang, "Test first: it checks everything against Hetzner and buys nothing.")}`;
    go = start
      ? action(
          lang,
          "/arm",
          "Start watching",
          "main",
          "I understand: one server is bought for real money as soon as one is available.",
        )
      : action(lang, "/preflight", "Test", "main");
    if (state.phase === "stopped") go += action(lang, "/reset", "Clear result");
  }
  return (
    `<section class="card hero"><div><span class="pill ${kind}"><b aria-hidden="true"></b>${tx(lang, pill)}</span>` +
    `<h1>${title}</h1><p>${lead}</p></div><div class="go-all">${go}</div></section>`
  );
}

function overCap(lang: Lang, view: View, config: Shown): string {
  const above = (view.state.picture ?? []).filter((offer) => offer.orderable && !offer.within);
  if (!above.length) return "";
  const list = above
    .map((offer) => `${offer.type} ${offer.location} ${money(offer.price)} ${config.currency}`)
    .join(", ");
  const change = running(view.state)
    ? `<span class="small">${tx(lang, "Pause first to change a limit.")}</span>`
    : `<a class="btn" href="/setup/step/2">${tx(lang, "Change limit")}</a>`;
  return (
    `<div class="alert" role="status"><p><strong>${tx(lang, "Available, but above your limit:")}</strong> ` +
    `<span class="mono">${esc(list)}</span></p>${change}</div>`
  );
}

function stock(lang: Lang, view: View, config: Shown): string {
  const picture = view.state.picture;
  const cards = config.types
    .map(({ name, cap }) => {
      const found = picture?.filter((entry) => entry.type === name) ?? [];
      const chips = config.locations
        .map((location) => {
          const offer = found.find((entry) => entry.location === location);
          if (!picture) return `<span class="chip">${esc(location)}</span>`;
          if (!offer) return `<span class="chip">${esc(location)} · ${tx(lang, "not offered")}</span>`;
          if (offer.orderable && !offer.within) {
            return `<span class="chip warn">${esc(location)} · ${tx(lang, "above limit")}</span>`;
          }
          return offer.orderable
            ? `<span class="chip ok">${esc(location)} · ${tx(lang, "available")}</span>`
            : `<span class="chip">${esc(location)} · ${tx(lang, "sold out")}</span>`;
        })
        .join("");
      const price = found[0] ? `${money(found[0].price)} ${config.currency}` : "";
      const now = price ? `<div class="price">${tx(lang, "now")} <b>${esc(price)}</b></div>` : "";
      return (
        `<div class="type"><div class="top"><span class="name mono">${esc(name)}</span>${now}</div>` +
        `<div class="small">${tx(lang, "limit {cap} {currency} per month", { cap, currency: config.currency })}</div>` +
        `<div class="places">${chips}</div></div>`
      );
    })
    .join("");
  const when = view.state.lastPollAt
    ? tx(lang, "Stock as of {time}.", { time: clock(view.state.lastPollAt) })
    : tx(lang, "Stock appears after the first check.");
  return `<section class="card"><h2>${tx(lang, "What you are waiting for")}</h2><div class="grid">${cards}</div><p class="small">${when} ${tx(lang, "Prices are net per month. Types and places are tried in this order.")}</p></section>`;
}

function report(lang: Lang, view: View): string {
  const last = view.state.report;
  if (!last) return "";
  const lines = last.lines
    .map((line) => (line.startsWith("FAIL") ? `<span class="fail">${esc(line)}</span>` : esc(line)))
    .join("\n");
  const title: Key =
    last.title === "Preflight"
      ? last.passed
        ? "Test passed"
        : "Test failed"
      : last.passed
        ? "Paid test order passed"
        : "Paid test order failed";
  return (
    `<section class="card"><h2>${tx(lang, title)} · ${clock(last.at)}</h2><details${last.passed ? "" : " open"}>` +
    `<summary>${tx(lang, "Report")}</summary><pre lang="en">${lines}</pre></details></section>`
  );
}

function technical(lang: Lang, view: View): string {
  const { shown, errors } = view.settings;
  const rows = shown
    ? `<dl lang="en">${shown.rows.map(({ name, value }) => `<dt>${esc(name)}</dt><dd class="mono">${esc(value)}</dd>`).join("")}</dl>`
    : errorList(errors);
  const log = (title: Key, entries: View["events"]): string =>
    `<h3 class="log-title">${tx(lang, title)}</h3>` +
    (entries.length
      ? `<ol class="log" lang="en">${entries.map((entry) => `<li><time>${clock(entry.at)}</time><span>${esc(entry.line)}</span></li>`).join("")}</ol>`
      : `<p class="small">${tx(lang, "Nothing yet.")}</p>`);
  const live = running(view.state);
  return (
    `<details class="card"><summary>${tx(lang, "Technical details")}</summary>${rows}` +
    log("Searches: checks and stock", view.events) +
    log("Purchases: orders, new servers, paid test orders", view.purchases) +
    `<p class="small">${tx(lang, "Page made at {time}.", { time: clock(view.now) })}${live ? ` ${tx(lang, "It reloads every 5 seconds.")}` : ""}</p></details>`
  );
}

/** The servers of the project, the catcher's purchases marked; while watching, why they are not read. */
function yoursCard(lang: Lang, yours: Yours, runs: Run[], currency: string): string {
  const head = `<h2>${tx(lang, "Your servers")}</h2>`;
  const card = (body: string): string => `<section class="card" id="yours">${head}${body}</section>`;
  // The purchases, as the history keeps them: what is shown of them while Hetzner is not read.
  const bought = runs.flatMap((run): Owned[] => {
    const result = run.result;
    if (!result) return [];
    const ended = new Date(run.endedAt ?? run.armedAt).toISOString();
    return [
      {
        id: String(result.server_id),
        name: result.name,
        type: String(result.server_type),
        location: String(result.location),
        city: "",
        status: "",
        ipv4: String(result.ipv4),
        monthly: result.price_monthly_net,
        created: ended,
      },
    ];
  });
  const caught = new Set(bought.map((server) => server.id));
  let note = "";
  let servers = bought;
  if (yours === "none") {
    if (!bought.length) return "";
    note = `<p class="hint">${tx(lang, "The other servers of the project are listed once a Hetzner token is saved.")}</p>`;
  } else if (yours === "watching") {
    note = `<p class="hint">${tx(lang, "They are read from Hetzner again once the catcher is paused, so that watching keeps all of Hetzner's request limit.")}</p>`;
  } else if (!Array.isArray(yours)) {
    note = `<div class="notice no" role="alert">${said(lang, yours.say)}</div>`;
  } else {
    servers = yours;
    if (!servers.length) return card(`<p class="hint">${tx(lang, "This project has no server yet.")}</p>`);
  }
  if (!servers.length) return card(note);
  const status = (value: string): string => {
    if (!value) return "";
    const kind = value === "running" ? "ok" : value === "off" ? "off" : "warn";
    const known: Record<string, Key> = { running: "running", off: "off" };
    const label = known[value];
    return `<span class="tag ${kind}">${label ? tx(lang, label) : esc(value)}</span>`;
  };
  const rows = servers
    .map(
      (server) =>
        `<tr><td class="lead"><b class="mono">${esc(server.name)}</b>` +
        (caught.has(server.id) ? `<div><span class="tag now">${tx(lang, "caught by the catcher")}</span></div>` : "") +
        `</td><td class="mono">${esc(server.type)}</td>` +
        `<td><span class="mono">${esc(server.location)}</span>${server.city ? `<div class="small">${esc(server.city)}</div>` : ""}</td>` +
        `<td>${status(server.status)}</td><td class="mono">${esc(server.ipv4)}</td>` +
        `<td class="num">${server.monthly ? money(server.monthly) : ""}</td><td class="num c-created">${esc(server.created.slice(0, 10))}</td></tr>`,
    )
    .join("");
  return card(
    note +
      `<div class="scroll"><table class="cards plain"><thead><tr><th>${tx(lang, "Name")}</th><th>${tx(lang, "Type")}</th>` +
      `<th>${tx(lang, "Location")}</th><th>${tx(lang, "State")}</th><th>IPv4</th><th>${currency ? tx(lang, "{currency} per month", { currency }) : tx(lang, "per month")}</th>` +
      `<th class="c-created">${tx(lang, "Created")}</th></tr></thead><tbody>${rows}</tbody></table></div>`,
  );
}

/** The last three searches, and the way to all of them. */
function recent(lang: Lang, runs: Run[], now: number): string {
  if (!runs.length) return "";
  const rows = runs
    .slice(0, 3)
    .map(
      (run) =>
        `<tr><td class="num">${clock(run.armedAt)}</td><td class="mono">${esc(run.wanted.map((entry) => entry.name).join(", "))}</td>` +
        `<td class="num">${esc(span(lang, (run.endedAt ?? now) - run.armedAt))}</td><td>${outcome(lang, run, "/history")}</td></tr>`,
    )
    .join("");
  return (
    `<section class="card"><h2>${tx(lang, "Recent searches")}</h2><div class="scroll"><table><tbody>${rows}</tbody></table></div>` +
    `<p class="small" style="margin:10px 0 0"><a href="/history">${tx(lang, "Every search and every purchase in History")}</a></p></section>`
  );
}

/** What the Catcher page shows besides the catcher itself: the project's servers and the searches. */
export interface Around {
  yours: Yours;
  runs: Run[];
}

export function statusPage(lang: Lang, view: View, around: Around, notice?: Answer): string {
  const config = view.settings.shown;
  const { state } = view;
  const live = running(state);
  return page(
    { lang, title: "Catcher", tab: "status", here: "/", refresh: live ? 5 : undefined },
    banner(lang, notice) +
      hero(lang, view) +
      checklist(lang, view) +
      (config && state.phase !== "bought" ? overCap(lang, view, config) + stock(lang, view, config) : "") +
      report(lang, view) +
      yoursCard(lang, around.yours, around.runs, config?.currency ?? "") +
      recent(lang, around.runs, view.now) +
      technical(lang, view),
  );
}

// ---------------------------------------------------------------------------------------------
// History

/** The result of a search; `at` is the page that holds the cards of the purchases. */
function outcome(lang: Lang, run: Run, at = ""): string {
  const tags: Record<Run["outcome"], [string, Key]> = {
    watching: ["now", "watching"],
    paused: ["off", "paused"],
    stopped: ["bad", "stopped"],
    bought: ["ok", "bought"],
  };
  const [kind, label] = tags[run.outcome];
  let detail = "";
  if (run.result) {
    const result = run.result;
    detail = `<a href="${at}#bought-${run.run}">${tx(lang, "{name}: {type} in {location}", {
      name: result.name,
      type: String(result.server_type),
      location: String(result.location),
    })}</a>`;
  } else if (run.reason) detail = `<span lang="en">${esc(run.reason)}</span>`;
  return `<span class="tag ${kind}">${tx(lang, label)}</span>${detail ? `<div class="small">${detail}</div>` : ""}`;
}

export function historyPage(lang: Lang, runs: Run[], now: number): string {
  const bought = runs.filter((run) => run.outcome === "bought" && run.result);
  const cards = bought
    .map((run) => {
      const result = run.result as Result;
      return (
        `<article class="type" id="bought-${run.run}"><div class="top"><span class="name mono">${esc(result.name)}</span>` +
        `<span class="tag ok">${tx(lang, "bought")}</span></div>` +
        `<p class="price"><b>${esc(String(result.server_type))}</b> · ${esc(String(result.location))} · <b>${money(result.price_monthly_net)}</b> ${esc(result.currency)} ${tx(lang, "per month")}</p>` +
        `<dl><dt>IPv4</dt><dd class="mono">${esc(String(result.ipv4))}</dd><dt>IPv6</dt><dd class="mono">${esc(String(result.ipv6))}</dd>` +
        `<dt>${tx(lang, "Bought")}</dt><dd>${clock(run.endedAt ?? run.armedAt)}</dd>` +
        `<dt>${tx(lang, "Search")}</dt><dd>${tx(lang, "started {time}", { time: clock(run.armedAt) })}</dd></dl></article>`
      );
    })
    .join("");
  const boughtCard =
    `<section class="card"><h2>${tx(lang, "Bought servers")}</h2>` +
    (bought.length
      ? `<div class="bought">${cards}</div>`
      : `<p class="hint">${tx(lang, "No server bought by the catcher yet.")} <a href="/#yours">${tx(lang, "All your servers are on the Catcher page.")}</a></p>`) +
    `</section>`;
  const rows = runs
    .map((run) => {
      const wanted = run.wanted.map((entry) => `${entry.name} ≤ ${entry.cap}`).join(", ");
      const took = span(lang, (run.endedAt ?? now) - run.armedAt);
      return (
        `<tr><td class="num">${clock(run.armedAt)}</td><td class="mono">${esc(wanted)}</td>` +
        `<td class="num">${esc(took)}</td><td class="num">${run.polls}</td><td>${outcome(lang, run)}</td></tr>`
      );
    })
    .join("");
  const table = runs.length
    ? `<div class="scroll"><table><thead><tr><th>${tx(lang, "Started")}</th><th>${tx(lang, "Looking for")}</th>` +
      `<th>${tx(lang, "Took")}</th><th>${tx(lang, "Checks")}</th><th>${tx(lang, "Result")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<p class="hint">${tx(lang, "No search yet. Every time you start watching, a row appears here.")}</p>`;
  return page(
    { lang, title: "History", tab: "history", here: "/history" },
    `${home(lang)}<h1 class="title">${tx(lang, "History")}</h1><p class="sub">${tx(lang, "The servers the catcher bought, and below them every search, newest first.")}</p>` +
      boughtCard +
      `<section class="card"><h2>${tx(lang, "Searches")}</h2>${table}</section>`,
  );
}

// ---------------------------------------------------------------------------------------------
// Servers

/** The columns of the offers that can be hidden; the type and its button are always shown. */
const COLUMNS = ["processor", "cores", "memory", "disk", "traffic", "location", "price", "now"] as const;
type Column = (typeof COLUMNS)[number];
/** What the offers can be sorted by: every column, the type's name, and the catch list. */
const SORTS = ["name", ...COLUMNS, "list"] as const;
type Sort = (typeof SORTS)[number];
/** The sorts whose first click puts the largest first. */
const LARGEST_FIRST: readonly Sort[] = ["cores", "memory", "disk", "traffic"];

/** The filters and the view of the server list, as the query string holds them. */
export interface Filter {
  arch: string;
  cpu: string;
  location: string;
  cores: number;
  memory: number;
  disk: number;
  price: string;
  orderable: boolean;
  deprecated: boolean;
  sort: Sort;
  reverse: boolean;
  /** The hidden columns, in the order of COLUMNS. */
  hide: Column[];
  /** The types on the catch list stay above the others, whatever the sort. */
  first: boolean;
}

export function readFilter(query: URLSearchParams): Filter {
  const number = (name: string): number => {
    const value = Number(query.get(name) ?? "");
    return Number.isFinite(value) && value > 0 ? value : 0;
  };
  const sort = SORTS.find((name) => name === query.get("sort"));
  const hidden = query.getAll("hide");
  const price = query.get("price") ?? "";
  return {
    arch: query.get("arch") ?? "",
    cpu: query.get("cpu") ?? "",
    location: query.get("location") ?? "",
    cores: number("cores"),
    memory: number("memory"),
    disk: number("disk"),
    price: /^\d+(\.\d+)?$/.test(price) ? price : "",
    orderable: query.get("orderable") === "on",
    deprecated: query.get("deprecated") === "on",
    sort: sort ?? "price",
    reverse: query.get("reverse") === "on",
    hide: COLUMNS.filter((column) => hidden.includes(column)),
    first: query.get("first") !== "off",
  };
}

/** Where an offer stands in the column "Now": available, sold out, outdated. */
function stateRank(row: Row): number {
  return row.deprecated ? 2 : row.orderable ? 0 : 1;
}

export function applyFilter(rows: Row[], filter: Filter, listed: ReadonlySet<string> = new Set()): Row[] {
  const kept = rows.filter(
    (row) =>
      (!filter.arch || row.architecture === filter.arch) &&
      (!filter.cpu || row.cpu === filter.cpu) &&
      (!filter.location || row.location === filter.location) &&
      row.cores >= filter.cores &&
      row.memory >= filter.memory &&
      row.disk >= filter.disk &&
      (!filter.price || Number(row.monthly) <= Number(filter.price)) &&
      (!filter.orderable || row.orderable) &&
      (filter.deprecated || !row.deprecated),
  );
  const onList = (left: Row, right: Row): number => Number(listed.has(right.type)) - Number(listed.has(left.type));
  const by: Record<Sort, (left: Row, right: Row) => number> = {
    name: (left, right) => left.type.localeCompare(right.type),
    processor: (left, right) =>
      left.architecture.localeCompare(right.architecture) || left.cpu.localeCompare(right.cpu),
    cores: (left, right) => right.cores - left.cores,
    memory: (left, right) => right.memory - left.memory,
    disk: (left, right) => right.disk - left.disk,
    traffic: (left, right) => right.traffic - left.traffic,
    location: (left, right) => left.location.localeCompare(right.location),
    price: (left, right) => Number(left.monthly) - Number(right.monthly),
    now: (left, right) => stateRank(left) - stateRank(right),
    list: onList,
  };
  const turn = filter.reverse ? -1 : 1;
  return kept.sort(
    (left, right) =>
      // Sorted by the catch list itself, that column decides, so that a second click turns it over.
      (filter.first && filter.sort !== "list" ? onList(left, right) : 0) ||
      turn * by[filter.sort](left, right) ||
      left.type.localeCompare(right.type) ||
      left.location.localeCompare(right.location),
  );
}

/** The query string of a filter, without the defaults, so a link says only what was chosen. */
function query(filter: Filter): string {
  const pairs: [string, string][] = [];
  if (filter.arch) pairs.push(["arch", filter.arch]);
  if (filter.cpu) pairs.push(["cpu", filter.cpu]);
  if (filter.location) pairs.push(["location", filter.location]);
  if (filter.cores) pairs.push(["cores", String(filter.cores)]);
  if (filter.memory) pairs.push(["memory", String(filter.memory)]);
  if (filter.disk) pairs.push(["disk", String(filter.disk)]);
  if (filter.price) pairs.push(["price", filter.price]);
  if (filter.orderable) pairs.push(["orderable", "on"]);
  if (filter.deprecated) pairs.push(["deprecated", "on"]);
  if (filter.sort !== "price") pairs.push(["sort", filter.sort]);
  if (filter.reverse) pairs.push(["reverse", "on"]);
  for (const column of filter.hide) pairs.push(["hide", column]);
  if (!filter.first) pairs.push(["first", "off"]);
  const text = new URLSearchParams(pairs).toString();
  return text ? `?${text}` : "";
}

/** A link to the list with one filter changed and the others kept. */
function to(filter: Filter, change: Partial<Filter>): string {
  return esc(`/servers${query({ ...filter, ...change })}`);
}

/** A row of chips of which one is chosen: every chip is a link, so one click filters. */
function chips(label: string, options: [string, string, Partial<Filter>][], chosen: string, filter: Filter): string {
  const links = options
    .map(([value, text, change]) => {
      const on = value === chosen;
      return `<a href="${to(filter, change)}"${on ? ' class="on" aria-current="true"' : ""}>${esc(text)}</a>`;
    })
    .join("");
  return `<div class="pick-row"><span class="label">${label}</span><div class="seg" role="group" aria-label="${esc(label)}">${links}</div></div>`;
}

/**
 * A stepped slider made of links: the chosen step has the knob, and the steps it lets through are
 * filled. `atLeast` fills from the chosen step to the end, otherwise from the start to it.
 */
function slider(
  label: string,
  steps: [number, string][],
  chosen: number,
  atLeast: boolean,
  change: (value: number) => Partial<Filter>,
  filter: Filter,
): string {
  // A value from an older link that is no step of its own still shows where it is.
  const all =
    chosen && !steps.some(([value]) => value === chosen)
      ? [...steps, [chosen, String(chosen)] as [number, string]].sort((left, right) => left[0] - right[0])
      : steps;
  const at = Math.max(
    0,
    all.findIndex(([value]) => value === chosen),
  );
  const shown = all[at]?.[1] ?? "";
  const links = all
    .map(([value, text], index) => {
      const through = atLeast ? index >= at : at === 0 || index <= at;
      const kind = [through ? "in" : "", index === at ? "on" : ""].filter(Boolean).join(" ");
      return `<a href="${to(filter, change(value))}"${kind ? ` class="${kind}"` : ""}${index === at ? ' aria-current="true"' : ""}>${esc(text)}</a>`;
    })
    .join("");
  const range = `<input type="range" min="0" max="${all.length - 1}" value="${at}" aria-label="${esc(label)}" aria-valuetext="${esc(shown)}">`;
  return `<div class="pick-row"><span class="label">${label} <b>${esc(shown)}</b></span><div class="track"${atLeast ? ' data-up=""' : ""} style="--n:${all.length}" role="group" aria-label="${esc(label)}">${range}${links}</div></div>`;
}

/**
 * The one script of the pages: dragging a slider moves its fill and label, and letting go opens the
 * link of the step it stopped on. The links stay, so a click on a step works without it. The
 * Content-Security-Policy admits exactly this text by its hash.
 */
export const SLIDER_SCRIPT =
  'for(const r of document.querySelectorAll(".track input")){const t=r.parentElement,l=t.querySelectorAll("a"),b=t.parentElement.querySelector("b"),show=()=>{const i=+r.value;l.forEach((a,j)=>{a.classList.toggle("in","up"in t.dataset?j>=i:i===0||j<=i);a.classList.toggle("on",j===i)});b.textContent=l[i].textContent;r.setAttribute("aria-valuetext",l[i].textContent)};r.addEventListener("input",show);r.addEventListener("change",()=>{location.href=l[r.value].href})}';
/** The base64 SHA-256 of SLIDER_SCRIPT, as the Content-Security-Policy names it; a test checks it. */
export const SLIDER_HASH = "sha256-z+ULafiRx/3Ix2DGFupLcjl3Y9HKEL0b+d8993+HELk=";

/** The steps of a slider that the offers reach: up to the first one at or above the largest value. */
function reach(steps: number[], largest: number): number[] {
  const cut = steps.findIndex((value) => value >= largest);
  return cut < 0 ? steps : steps.slice(0, cut + 1);
}

/** A link that is on or off; a click turns it over. */
function switchLink(label: string, on: boolean, change: Partial<Filter>, filter: Filter): string {
  return `<a class="switch${on ? " on" : ""}" href="${to(filter, change)}" role="switch" aria-checked="${on}">${label}</a>`;
}

function filters(lang: Lang, rows: Row[], filter: Filter, currency: string): string {
  const unique = (pick: (row: Row) => string): string[] => [...new Set(rows.map(pick).filter(Boolean))].sort();
  const any = t(lang, "any");
  const most = (pick: (row: Row) => number): number => Math.max(0, ...rows.map(pick));
  const places = unique((row) => row.location).map((name): [string, string, Partial<Filter>] => {
    const row = rows.find((entry) => entry.location === name);
    return [name, row?.city ? `${name} · ${row.city}` : name, { location: name }];
  });
  const at = (values: number[], unit: string): [number, string][] => [
    [0, any],
    ...values.map((value): [number, string] => [value, `${value}${unit}`]),
  ];
  const prices = reach(
    [5, 10, 20, 40, 80, 160, 320],
    most((row) => Number(row.monthly)),
  );
  const price = Number(filter.price) || 0;
  return (
    `<div class="filters">` +
    chips(
      tx(lang, "Processor"),
      [
        ["", any, { arch: "" }],
        ...unique((row) => row.architecture).map((v): [string, string, Partial<Filter>] => [
          v,
          v === "arm" ? "Arm (Ampere)" : v === "x86" ? "x86 (Intel/AMD)" : v,
          { arch: v },
        ]),
      ],
      filter.arch,
      filter,
    ) +
    chips(
      tx(lang, "CPU"),
      [
        ["", any, { cpu: "" }],
        ...unique((row) => row.cpu).map((v): [string, string, Partial<Filter>] => [
          v,
          t(lang, v === "dedicated" ? "dedicated" : "shared"),
          { cpu: v },
        ]),
      ],
      filter.cpu,
      filter,
    ) +
    chips(tx(lang, "Location"), [["", any, { location: "" }], ...places], filter.location, filter) +
    slider(
      tx(lang, "Cores at least"),
      at(
        reach(
          [2, 4, 8, 16, 32, 48],
          most((row) => row.cores),
        ),
        "",
      ),
      filter.cores,
      true,
      (cores) => ({ cores }),
      filter,
    ) +
    slider(
      tx(lang, "GB memory at least"),
      at(
        reach(
          [2, 4, 8, 16, 32, 64, 128, 192],
          most((row) => row.memory),
        ),
        "",
      ),
      filter.memory,
      true,
      (memory) => ({ memory }),
      filter,
    ) +
    slider(
      tx(lang, "GB disk at least"),
      at(
        reach(
          [40, 80, 160, 240, 360, 600],
          most((row) => row.disk),
        ),
        "",
      ),
      filter.disk,
      true,
      (disk) => ({ disk }),
      filter,
    ) +
    slider(
      currency ? tx(lang, "Price at most, {currency}", { currency }) : tx(lang, "Price at most"),
      [[0, any], ...prices.map((value): [number, string] => [value, String(value)])],
      price,
      false,
      (value) => ({ price: value ? String(value) : "" }),
      filter,
    ) +
    `<div class="pick-row"><span class="label"></span><div class="row" style="margin:0">` +
    switchLink(tx(lang, "Available now"), filter.orderable, { orderable: !filter.orderable }, filter) +
    switchLink(tx(lang, "Show outdated"), filter.deprecated, { deprecated: !filter.deprecated }, filter) +
    `</div></div></div>`
  );
}

/** The filters in force, each a chip whose click clears it alone; then one link that clears them all. */
function active(lang: Lang, rows: Row[], filter: Filter, currency: string): string {
  const none = readFilter(new URLSearchParams());
  const city = rows.find((row) => row.location === filter.location)?.city;
  const on: [string, Partial<Filter>][] = [
    ...(filter.arch
      ? [[`${tx(lang, "Processor")}: ${esc(filter.arch)}`, { arch: "" }] as [string, Partial<Filter>]]
      : []),
    ...(filter.cpu
      ? [
          [`${tx(lang, "CPU")}: ${tx(lang, filter.cpu === "dedicated" ? "dedicated" : "shared")}`, { cpu: "" }] as [
            string,
            Partial<Filter>,
          ],
        ]
      : []),
    ...(filter.location
      ? [[`${esc(filter.location)}${city ? ` · ${esc(city)}` : ""}`, { location: "" }] as [string, Partial<Filter>]]
      : []),
    ...(filter.cores
      ? [[`${tx(lang, "Cores at least")} ${filter.cores}`, { cores: 0 }] as [string, Partial<Filter>]]
      : []),
    ...(filter.memory
      ? [[`${tx(lang, "GB memory at least")} ${filter.memory}`, { memory: 0 }] as [string, Partial<Filter>]]
      : []),
    ...(filter.disk
      ? [[`${tx(lang, "GB disk at least")} ${filter.disk}`, { disk: 0 }] as [string, Partial<Filter>]]
      : []),
    ...(filter.price
      ? [
          [
            `${currency ? tx(lang, "Price at most, {currency}", { currency }) : tx(lang, "Price at most")} ${esc(filter.price)}`,
            { price: "" },
          ] as [string, Partial<Filter>],
        ]
      : []),
    ...(filter.orderable ? [[tx(lang, "Available now"), { orderable: false }] as [string, Partial<Filter>]] : []),
    ...(filter.deprecated ? [[tx(lang, "Show outdated"), { deprecated: false }] as [string, Partial<Filter>]] : []),
  ];
  if (!on.length) return "";
  // Clearing every filter keeps the chosen view: the sort, the columns and the place of the catch list.
  const view = { ...none, sort: filter.sort, reverse: filter.reverse, hide: filter.hide, first: filter.first };
  const title = tx(lang, "Clear this filter");
  return (
    `<div class="row active" style="margin:10px 0">` +
    on
      .map(
        ([label, change]) =>
          `<a class="clear" href="${to(filter, change)}" title="${title}">${label} <span aria-hidden="true">✕</span></a>`,
      )
      .join("") +
    (on.length > 1 ? `<a href="${to(view, {})}">${tx(lang, "Reset filters")}</a>` : "") +
    `</div>`
  );
}

function columnName(lang: Lang, column: Column, currency: string): string {
  if (column === "price") return tx(lang, "{currency} per month", { currency });
  const names: Record<Exclude<Column, "price">, Key> = {
    processor: "Processor",
    cores: "Cores",
    memory: "Memory",
    disk: "Disk",
    traffic: "Traffic",
    location: "Location",
    now: "Now",
  };
  return tx(lang, names[column]);
}

/** A header that sorts by its column; a second click reverses. The arrow says which way it goes. */
function header(sort: Sort, label: string, filter: Filter): string {
  // Traffic is not shown on a phone, so neither is its heading, which there is a sort chip.
  const hidden = sort === "traffic" ? ' class="c-traffic"' : "";
  const on = filter.sort === sort;
  const up = LARGEST_FIRST.includes(sort) === filter.reverse;
  const order = on ? ` aria-sort="${up ? "ascending" : "descending"}"` : "";
  const arrow = on ? ` <span aria-hidden="true">${up ? "▲" : "▼"}</span>` : "";
  return `<th${hidden}${order}><a href="${to(filter, { sort, reverse: on && !filter.reverse })}">${label}${arrow}</a></th>`;
}

/** Which columns are shown and where the catch list goes. */
function viewBar(lang: Lang, filter: Filter, currency: string): string {
  const columns = COLUMNS.map((column) => {
    const shown = !filter.hide.includes(column);
    const hide = COLUMNS.filter((other) => (other === column ? shown : filter.hide.includes(other)));
    return switchLink(columnName(lang, column, currency), shown, { hide }, filter);
  }).join("");
  return (
    `<div class="filters view"><div class="pick-row"><span class="label">${tx(lang, "Columns")}</span>` +
    `<div class="seg" role="group" aria-label="${tx(lang, "Columns")}">${columns}</div></div>` +
    `<div class="pick-row"><span class="label">${tx(lang, "Catch list")}</span><div class="row" style="margin:0">` +
    switchLink(tx(lang, "Selected first"), filter.first, { first: !filter.first }, filter) +
    `</div></div></div>`
  );
}

/** The button that empties the catch list, behind a confirmation. */
function clearForm(lang: Lang, locked: boolean, back: string): string {
  const disabled = locked ? ` disabled title="${tx(lang, "Pause first")}"` : "";
  return (
    `<form method="post" action="/servers/clear" class="row" style="margin:14px 0 0"><input type="hidden" name="back" value="${back}">` +
    `<label class="tick small" style="margin:0"><input type="checkbox" name="confirm" value="yes" required${locked ? " disabled" : ""}>` +
    `<span>${tx(lang, "Yes, empty the catch list")}</span></label>` +
    `<button class="btn small danger"${disabled}>${tx(lang, "Clear selection")}</button></form>`
  );
}

export function serversPage(lang: Lang, data: Servers, filter: Filter, search: string, notice?: Answer): string {
  const frame: Frame = { lang, title: "Servers", tab: "servers", here: "/servers" };
  const head = `${home(lang)}<h1 class="title">${tx(lang, "Servers")}</h1><p class="sub">${tx(lang, "Every server type of your Hetzner project in every location, with its price. Add the ones you want to your catch list.")} <a href="/setup/step/2">${tx(lang, "Order the catch list and set its limits")}</a></p>`;
  if (data.step === "token") {
    return page(
      frame,
      head +
        `<section class="card"><p class="hint">${tx(lang, "The list is read from Hetzner with your API token. Enter it in the settings first.")}</p>` +
        `<a class="btn main" href="/setup/token">${tx(lang, "Enter the Hetzner token")}</a></section>`,
    );
  }
  if (data.step === "failed") {
    return page(frame, `${head}<div class="notice no" role="alert">${said(lang, data.say)}</div>`);
  }
  const { rows, currency, wanted, locked, owned } = data;
  const caps = new Map(wanted.map((entry) => [entry.name, entry.cap]));
  const shown = applyFilter(rows, filter, new Set(caps.keys()));
  const columns = COLUMNS.filter((column) => !filter.hide.includes(column));
  const have = new Map<string, number>();
  for (const server of Array.isArray(owned) ? owned : []) have.set(server.type, (have.get(server.type) ?? 0) + 1);
  const back = esc(search);
  const toggle = (row: Row): string => {
    const on = caps.has(row.type);
    const disabled = locked ? ` disabled title="${tx(lang, "Pause first")}"` : "";
    return (
      `<form method="post" action="/servers/${on ? "remove" : "add"}"><input type="hidden" name="type" value="${esc(row.type)}">` +
      (on ? "" : `<input type="hidden" name="location" value="${esc(row.location)}">`) +
      `<input type="hidden" name="back" value="${back}">` +
      `<button class="btn small${on ? "" : " add"}"${disabled}>${tx(lang, on ? "Remove" : "Add to catch list")}</button></form>`
    );
  };
  const body = shown
    .map((row) => {
      const cap = caps.get(row.type);
      const state = row.deprecated
        ? `<span class="tag off">${tx(lang, "outdated")}</span>`
        : row.orderable
          ? `<span class="tag ok">${tx(lang, "available")}</span>`
          : `<span class="tag off">${tx(lang, "sold out")}</span>`;
      const watched = cap ? `<div class="small">${tx(lang, "on your list, limit {cap}", { cap })}</div>` : "";
      const count = have.get(row.type);
      const mine = count ? `<div class="small">${tx(lang, "you have {count}", { count })}</div>` : "";
      // The column's name labels a number on a phone, where the rows are cards without a header.
      const label = (column: Column): string => ` data-label="${columnName(lang, column, currency)}"`;
      const cells: Record<Column, string> = {
        processor: `<td class="c-processor">${esc(row.architecture)}<span class="cpu-kind"> · ${tx(lang, row.cpu === "dedicated" ? "dedicated" : "shared")}</span></td>`,
        cores: `<td class="num"${label("cores")}>${row.cores}</td>`,
        memory: `<td class="num">${row.memory} GB</td>`,
        disk: `<td class="num">${row.disk} GB ${row.storage === "network" ? "ceph" : "NVMe"}</td>`,
        traffic: `<td class="num c-traffic">${row.traffic ? `${row.traffic} TB` : ""}</td>`,
        location: `<td><span class="mono">${esc(row.location)}</span>${row.city ? `<div class="small">${esc(row.city)}, ${esc(row.country)}</div>` : ""}</td>`,
        price: `<td class="num"><b>${money(row.monthly)}</b><div class="small">${esc(row.hourly.replace(/(\.\d{4})\d+$/, "$1"))} / h</div></td>`,
        now: `<td>${state}</td>`,
      };
      return (
        `<tr${cap ? ' class="watched"' : ""}><td class="lead"><b class="mono">${esc(row.type)}</b>${watched}${mine}</td>` +
        `<td class="act">${toggle(row)}</td>${columns.map((column) => cells[column]).join("")}</tr>`
      );
    })
    .join("");
  const heads =
    header("name", tx(lang, "Type"), filter) +
    header("list", tx(lang, "Catch list"), filter) +
    columns.map((column) => header(column, columnName(lang, column, currency), filter)).join("");
  const list = shown.length
    ? `<div class="scroll"><table class="cards"><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table></div>`
    : `<p class="hint">${tx(lang, "Nothing matches these filters.")}</p>`;
  const lockedNote = locked
    ? `<p class="small">${tx(lang, "The catch list can be changed once the catcher is paused.")}</p>`
    : "";
  return page(
    frame,
    head +
      banner(lang, notice) +
      `<section class="card"><h2>${tx(lang, "What Hetzner offers")}</h2>` +
      `<p class="small">${tx(lang, "{shown} of {all} offers. Prices are net, without VAT and without the Primary IPv4.", { shown: shown.length, all: rows.length })} ${tx(lang, "A click on a column heading sorts by it; a second click turns it over.")}</p>` +
      active(lang, rows, filter, currency) +
      `<details class="panel"><summary>${tx(lang, "Filters and columns")}</summary>${filters(lang, rows, filter, currency)}${viewBar(lang, filter, currency)}</details>` +
      `${lockedNote}${list}${wanted.length ? clearForm(lang, locked, back) : ""}</section>` +
      `<script>${SLIDER_SCRIPT}</script>`,
  );
}

// ---------------------------------------------------------------------------------------------
// The settings

function settingsPage(lang: Lang, here: string, body: string): string {
  return page({ lang, title: "Settings", tab: "status", here }, home(lang) + body);
}

function link(url: string, text: string): string {
  return `<a href="${esc(url)}" target="_blank" rel="noreferrer">${text}</a>`;
}

/** Shown instead of every settings page while the catcher runs. */
export function lockedPage(lang: Lang): string {
  return settingsPage(
    lang,
    "/",
    `<section class="card"><h2>${tx(lang, "Pause first")}</h2><p class="hint">${tx(lang, "The settings cannot change while the catcher is watching, a paid test order runs or a new server is being created.")}</p>` +
      `<p class="hint">${tx(lang, "The notifications can change while it watches.")} <a href="/setup/notify">${tx(lang, "Change the notifications")}</a></p>` +
      `<a class="btn" href="/">${tx(lang, "Back to the Catcher")}</a></section>`,
  );
}

export function failedPage(lang: Lang, here: string, say: Phrase[]): string {
  return settingsPage(
    lang,
    here,
    `<div class="notice no" role="alert">${said(lang, say)}</div><section class="card"><div class="row"><a class="btn main" href="${esc(here)}">${tx(lang, "Try again")}</a><a class="btn" href="/">${tx(lang, "Back to the Catcher")}</a></div></section>`,
  );
}

/** Step one: the token. It is checked against Hetzner before it is stored. */
export function tokenPage(lang: Lang, saved: boolean, notice?: Answer): string {
  const body =
    `<section class="card">${intro(lang, "token", "The catcher reads prices and stock and buys with a token of the Hetzner project in which the server should appear.")}` +
    (saved
      ? `<p class="saved">${tx(lang, "Your earlier choices are kept. Only the token is asked for again, because it is deleted after every purchase.")}</p>`
      : "") +
    `<ol class="hint"><li>${tx(lang, "Open the Hetzner Console and the project in which the server should appear.")} ${link(LINKS.console, "console.hetzner.com")}</li>` +
    `<li>${tx(lang, "Security, then API tokens, then Generate API token, with the permission Read & Write.")}</li>` +
    `<li>${tx(lang, "Copy the token and paste it here.")}</li></ol>` +
    `<form method="post" action="/setup/token"><label class="field"><b>${tx(lang, "Hetzner API token")}</b>` +
    `<input class="wide" type="password" name="token" autocomplete="off" required autofocus>` +
    `<span class="small">${link(LINKS.token, tx(lang, "How to create one"))}. ${tx(lang, "It is checked with one read request and kept by this Worker; no page shows it again.")}</span></label>` +
    `${steer(lang)}</form></section>`;
  return editorPage(lang, "/setup/token", body, notice);
}

function field(label: string, control: string, hint = ""): string {
  return `<label class="field"><b>${label}</b>${control}${hint ? `<span class="small">${hint}</span>` : ""}</label>`;
}

function input(name: string, value = "", more = ""): string {
  return `<input class="wide" type="text" name="${esc(name)}" value="${esc(value)}" autocomplete="off"${more}>`;
}

/** A secret is never sent back to the browser: the field is empty and says whether one is stored. */
function secret(lang: Lang, name: string, set: boolean): string {
  const hint = set ? t(lang, "saved: leave empty to keep it") : "";
  return `<input class="wide" type="password" name="${esc(name)}" autocomplete="off" placeholder="${esc(hint)}">`;
}

function select(name: string, options: string[], chosen: string | undefined, empty: string): string {
  const all = chosen !== undefined && !options.includes(chosen) ? [chosen, ...options] : options;
  const list = all.map((option) => `<option${option === chosen ? " selected" : ""}>${esc(option)}</option>`).join("");
  return `<select name="${esc(name)}"><option value="">${esc(empty)}</option>${list}</select>`;
}

function tick(name: string, value: string, label: string, checked: boolean, type = "checkbox"): string {
  return (
    `<label class="tick"><input type="${type}" name="${esc(name)}" value="${esc(value)}"${checked ? " checked" : ""}>` +
    `<span>${label}</span></label>`
  );
}

type FormSetup = Extract<Setup, { step: "form" }>;

const split = (text: string | undefined): string[] => (text ? text.split(",").map((entry) => entry.trim()) : []);

/** The recommended type: the cheapest that can be bought now, else the cheapest. */
function recommendedKind(setup: FormSetup): string | undefined {
  return (setup.project.kinds.find((kind) => kind.inStock) ?? setup.project.kinds[0])?.name;
}

function recommended(lang: Lang, why: Key): string {
  return `<span class="tag now">${tx(lang, "Recommended")}</span> <span class="small">${tx(lang, why)}</span>`;
}

/** A button of an ordered list: it changes the list on the page, and Save keeps it. */
function press(value: string, label: string, text: string, disabled = false): string {
  return `<button class="btn small" name="press" value="${esc(value)}" aria-label="${esc(label)}"${disabled ? " disabled" : ""}>${text}</button>`;
}

/** Up, down and remove for one entry of an ordered list. */
function moves(lang: Lang, list: string, name: string, index: number, length: number): string {
  return (
    `<span class="moves">${press(`${list}:up:${name}`, t(lang, "Move {name} up", { name }), "↑", index === 0)}` +
    `${press(`${list}:down:${name}`, t(lang, "Move {name} down", { name }), "↓", index === length - 1)}` +
    `${press(`${list}:remove:${name}`, t(lang, "Remove {name}", { name }), "✕")}</span>`
  );
}

/** The wanted types with their limits, then the locations: two ordered lists with the same buttons. */
function catchFields(lang: Lang, setup: FormSetup): string {
  const { project, values } = setup;
  const wanted = split(values.TYPES).map((pair) => pair.split("=").map((part) => part.trim()) as [string, string?]);
  const best = recommendedKind(setup);
  const kind = (name: string): Kind | undefined => project.kinds.find((entry) => entry.name === name);
  const typeRows = wanted
    .map(([name, cap = ""], index) => {
      const found = kind(name);
      const about = found
        ? `${esc(found.size)} · ${tx(lang, "now {price}", { price: money(found.price) })}${found.inStock ? "" : ` · ${tx(lang, "sold out")}`}`
        : tx(lang, "not offered now");
      return (
        `<li><span class="rank">${index + 1}</span><span class="what"><span class="mono"><b>${esc(name)}</b></span> <span class="small">${about}</span></span>` +
        `<input type="hidden" name="type:${esc(name)}" value="${index + 1}">` +
        `<label class="limit"><span class="small">${tx(lang, "limit")}</span><input type="text" name="cap:${esc(name)}" value="${esc(cap)}" inputmode="decimal" ` +
        `aria-label="${tx(lang, "price limit for {name}", { name })}"></label>${moves(lang, "type", name, index, wanted.length)}</li>`
      );
    })
    .join("");
  // Available ones first, cheapest first within each: the list of kinds is sorted by price already.
  const offered = project.kinds
    .filter((entry) => !wanted.some(([name]) => name === entry.name))
    .sort((left, right) => Number(right.inStock) - Number(left.inStock))
    .map((entry) => {
      const mark =
        entry.name === best
          ? ` <span class="tag now">${tx(lang, entry.inStock ? "Recommended: cheapest available now" : "Recommended: cheapest")}</span>`
          : "";
      const stock = entry.inStock ? "" : ` · ${tx(lang, "sold out")}`;
      return `<button class="btn small add" name="press" value="type:add:${esc(entry.name)}">+ ${esc(entry.name)} <span class="small">${esc(entry.size)} · ${money(entry.price)}${stock}</span>${mark}</button>`;
    })
    .join(" ");
  const order = split(values.LOCATIONS).filter((name) => project.locations.includes(name));
  const near = zonesFor(setup.zone);
  const place = (name: string): Place =>
    project.places.find((entry) => entry.name === name) ?? { name, city: "", country: "", zone: "" };
  const placeRows = order
    .map((name, index) => {
      const entry = place(name);
      return (
        `<li><span class="rank">${index + 1}</span><span class="what"><span class="mono"><b>${esc(name)}</b></span> <span class="small">${esc([entry.city, entry.country].filter(Boolean).join(", "))}</span></span>` +
        `<input type="hidden" name="location:${esc(name)}" value="${index + 1}">${moves(lang, "location", name, index, order.length)}</li>`
      );
    })
    .join("");
  const others = project.locations
    .filter((name) => !order.includes(name))
    .map((name) => {
      const entry = place(name);
      const mark = near.includes(entry.zone) ? ` <span class="tag now">${tx(lang, "near you")}</span>` : "";
      return `<button class="btn small add" name="press" value="location:add:${esc(name)}">+ ${esc(name)} <span class="small">${esc(entry.city)}</span>${mark}</button>`;
    })
    .join(" ");
  return (
    `<h2 class="log-title">${tx(lang, "Server types")}</h2>` +
    (typeRows
      ? `<ol class="fav">${typeRows}</ol>`
      : `<p class="hint">${tx(lang, "No type yet: add at least one.")}</p>`) +
    (offered
      ? `<details class="adds"${typeRows ? "" : " open"}><summary>${tx(lang, "Add a type")}</summary><div class="row">${offered}</div></details>`
      : "") +
    `<h2 class="log-title">${tx(lang, "Locations")}</h2>` +
    (placeRows
      ? `<ol class="fav">${placeRows}</ol>`
      : `<p class="hint">${tx(lang, "No location yet: add at least one.")}</p>`) +
    (others ? `<h3 class="log-title">${tx(lang, "Add a location")}</h3><div class="row">${others}</div>` : "") +
    (near.length
      ? `<p class="small">${recommended(lang, "the locations near you, as your browser's time zone suggests")}</p>`
      : "")
  );
}

/** One choice among a few, as buttons: radio inputs drawn as chips. */
function choices(name: string, options: { value: string; label: string }[], chosen: string | undefined): string {
  const one = ({ value, label }: { value: string; label: string }): string =>
    `<label class="choice"><input type="radio" name="${esc(name)}" value="${esc(value)}"${value === chosen ? " checked" : ""}><span>${label}</span></label>`;
  return `<div class="choices">${options.map(one).join("")}</div>`;
}

/** A labelled group of controls that are not one input: a fieldset, so that no label holds another. */
function group(label: string, control: string, hint = ""): string {
  return `<fieldset class="group"><legend>${label}</legend>${control}${hint ? `<span class="small">${hint}</span>` : ""}</fieldset>`;
}

/** Name, system, SSH keys and the marker server. */
function serverFields(lang: Lang, setup: FormSetup): string {
  const { project, values } = setup;
  const keys = split(values.SSH_KEYS);
  const best = recommendedImage(project.images);
  const sshKeys = project.sshKeys.length
    ? project.sshKeys.map((name) => tick("key", name, esc(name), keys.includes(name))).join("")
    : `<p class="hint">${tx(lang, "This project has no SSH key yet.")} ${link(LINKS.sshKeys, tx(lang, "Upload one first"))}, ${tx(lang, "then reload this page.")}</p>`;
  const image = values.IMAGE ?? best;
  // The recommended system first; a stored one the project no longer offers stays, so that saving keeps it.
  const images = [
    ...(values.IMAGE && !project.images.includes(values.IMAGE) ? [values.IMAGE] : []),
    ...(best ? [best] : []),
    ...project.images.filter((name) => name !== best),
  ];
  const marker = values.PROJECT_MARKER;
  const servers = [...(marker && !project.servers.includes(marker) ? [marker] : []), ...project.servers];
  return (
    field(tx(lang, "Name"), input("name", values.NAME, " required"), tx(lang, "A lowercase hostname, like web-2.")) +
    group(
      tx(lang, "System"),
      choices(
        "image",
        images.map((name) => ({
          value: name,
          label: name === best ? `${esc(name)} ★` : esc(name),
        })),
        image,
      ),
      best ? recommended(lang, "the newest Ubuntu with long-term support") : "",
    ) +
    `<b>${tx(lang, "SSH keys")}</b><div style="margin-top:8px">${sshKeys}</div>` +
    `<p class="small">${tx(lang, "Only these keys can log in to the new server; it gets no password.")} ${link(LINKS.sshKeys, tx(lang, "How SSH keys work at Hetzner"))}</p>` +
    group(
      tx(lang, "A server that already exists in this project"),
      choices(
        "marker",
        [{ value: "", label: tx(lang, "none") }, ...servers.map((name) => ({ value: name, label: esc(name) }))],
        marker ?? "",
      ),
      tx(lang, "Optional. Before every start it proves that the token belongs to the project you mean."),
    )
  );
}

/** The channels, each with its fields. */
function notifyFields(
  lang: Lang,
  known: { values: Record<string, string>; secrets: string[]; topic?: string },
): string {
  const { values, secrets, topic } = known;
  const has = (setting: string): boolean => secrets.includes(setting);
  const channel = values.NOTIFY ?? "";
  const radio = (value: string, label: string): string =>
    tick("notify", value, `<b>${label}</b>`, channel === value, "radio");
  const why = (text: Key): string => `<p class="small">${tx(lang, text)}</p>`;
  return (
    `<fieldset><legend>${radio("pushover", "Pushover")}</legend>` +
    `<p>${recommended(lang, "when a purchase should wake you: loud, reliable, a one-time fee for the app")}</p>` +
    field(
      tx(lang, "API token of your application"),
      secret(lang, "pushover_token", has("PUSHOVER_TOKEN")),
      link(LINKS.pushoverApp, tx(lang, "Create an application")),
    ) +
    field(
      tx(lang, "Your user key"),
      secret(lang, "pushover_user", has("PUSHOVER_USER")),
      link(LINKS.pushoverUser, tx(lang, "Shown on your Pushover dashboard")),
    ) +
    `</fieldset>` +
    `<fieldset><legend>${radio("ntfy", "ntfy")}</legend>` +
    why("Free and without an account: install the app and subscribe to the topic below.") +
    field(
      tx(lang, "Address of your topic"),
      has("NTFY_URL") ? secret(lang, "ntfy_url", true) : input("ntfy_url", topic),
      `${link(LINKS.ntfy, tx(lang, "Install the app"))} ${tx(lang, "and subscribe to this topic. Whoever knows its name reads your messages.")}`,
    ) +
    field(
      tx(lang, "Access token of your ntfy account"),
      secret(lang, "ntfy_token", has("NTFY_TOKEN")),
      tx(lang, "Optional."),
    ) +
    (has("NTFY_TOKEN") ? tick("remove:ntfy_token", "yes", tx(lang, "Remove the saved access token"), false) : "") +
    `</fieldset>` +
    `<fieldset><legend>${radio("telegram", "Telegram")}</legend>` +
    why("A bot of your own writes to you; good when you live in Telegram anyway.") +
    field(
      tx(lang, "Token of your bot"),
      secret(lang, "telegram_bot_token", has("TELEGRAM_BOT_TOKEN")),
      link(LINKS.bot, tx(lang, "Create a bot with @BotFather")),
    ) +
    field(
      tx(lang, "Chat id"),
      input("telegram_chat_id", values.TELEGRAM_CHAT_ID),
      tx(lang, "A number, or @channelname."),
    ) +
    `<button class="btn small" name="find" value="chat">${tx(lang, "Find my chat")}</button> <span class="small">${tx(lang, "Send your bot any message first. This saves the form.")}</span></fieldset>` +
    `<fieldset><legend>${radio("email", tx(lang, "E-mail, sent by Cloudflare"))}</legend>` +
    why("For a record in your mailbox; it rarely wakes anybody.") +
    field(
      tx(lang, "Cloudflare API token with the permission Email Sending: Edit"),
      secret(lang, "email_api_token", has("EMAIL_API_TOKEN")),
      link(LINKS.email, tx(lang, "What it needs: a domain onboarded to Email Sending")),
    ) +
    field(tx(lang, "Cloudflare account id"), input("email_account_id", values.EMAIL_ACCOUNT_ID)) +
    field(tx(lang, "Sender address on your domain"), input("email_from", values.EMAIL_FROM)) +
    field(tx(lang, "Your address"), input("email_to", values.EMAIL_TO)) +
    `</fieldset>` +
    `<fieldset><legend>${radio("none", tx(lang, "Not at all"))}</legend>` +
    `<p class="hint">${tx(lang, "Nothing is sent. The status page is the only place where you see a purchase.")}</p></fieldset>`
  );
}

/** Interval, reports, reminders and user data. */
function moreFields(lang: Lang, setup: FormSetup): string {
  const { values, secrets, zone } = setup;
  const has = (setting: string): boolean => secrets.includes(setting);
  // The browser's zone is proposed only until this item was saved once: afterwards no stored zone means UTC.
  const chosen = values.TIME_ZONE ?? (values.INTERVAL === undefined && zone ? zone : "");
  const zones = [
    ...new Set(
      [
        zone,
        values.TIME_ZONE,
        ...split(values.LOCATIONS).map((name) => (Object.hasOwn(ZONES, name) ? ZONES[name] : undefined)),
      ].filter(Boolean),
    ),
  ] as string[];
  const label = (name: string): string =>
    name === zone ? tx(lang, "{zone}, your browser", { zone: name }) : esc(name);
  return (
    field(
      tx(lang, "Seconds between checks"),
      `<input class="num" type="number" name="interval" value="${esc(values.INTERVAL ?? "15")}" min="4" max="3600" placeholder="15">`,
      recommended(lang, "15 seconds: fast enough to win a free server, well within Hetzner's request limit"),
    ) +
    tick(
      "daily_report",
      "on",
      tx(lang, "A daily report while watching: still running, and what Hetzner offers now"),
      values.DAILY_REPORT !== "off",
    ) +
    field(
      tx(lang, "Time of the daily report"),
      `<input type="time" name="report_time" value="${esc(values.REPORT_TIME ?? "")}" placeholder="08:00">`,
      tx(lang, "Empty is 08:00."),
    ) +
    group(
      tx(lang, "Time zone of the report"),
      choices(
        "time_zone",
        [{ value: "", label: "UTC" }, ...zones.map((name) => ({ value: name, label: label(name) }))],
        chosen,
      ) +
        `<details class="adds"><summary>${tx(lang, "Another zone")}</summary>` +
        select("time_zone_other", Intl.supportedValuesOf("timeZone"), undefined, t(lang, "choose")) +
        `</details>`,
      tx(lang, "Proposed: the zone of your browser and those of your locations. A zone chosen in the list wins."),
    ) +
    tick(
      "server_details",
      "on",
      tx(lang, "Name the cores, memory and disk of a type in every message"),
      values.SERVER_DETAILS !== "off",
    ) +
    field(
      tx(lang, "Hours between reminders about types available above their limit"),
      `<input class="num" type="number" name="overcap_remind" value="${esc(values.OVERCAP_REMIND ?? "")}" min="0" max="168" placeholder="1">`,
      tx(lang, "0 tells each offer once per search."),
    ) +
    field(
      tx(lang, "Cloud-init user data for the new server"),
      `<textarea name="user_data" spellcheck="false" placeholder="${has("USER_DATA") ? esc(t(lang, "saved: leave empty to keep it")) : ""}"></textarea>`,
      link(LINKS.userData, tx(lang, "Examples")),
    ) +
    (has("USER_DATA") ? tick("remove:user_data", "yes", tx(lang, "Remove the saved user data"), false) : "")
  );
}

// ---------------------------------------------------------------------------------------------
// The editors: one page per item of the checklist, each with Save and Cancel

function editorPage(lang: Lang, here: string, body: string, notice?: Answer): string {
  return settingsPage(lang, here, banner(lang, notice) + body);
}

/** An editor's own heading and why it is asked. */
function intro(lang: Lang, item: Item, why: Key, values?: Record<string, string | number>): string {
  const { label } = ITEMS.find((entry) => entry.id === item) as (typeof ITEMS)[number];
  return `<h1 class="step-title">${tx(lang, label)}</h1><p class="lead">${tx(lang, why, values)}</p>`;
}

/** Cancel and Save. Enter presses Save, because the first button of the form is a hidden Save. */
function steer(lang: Lang): string {
  return (
    `<div class="row steer"><a class="btn" href="/">${tx(lang, "Cancel")}</a>` +
    `<button class="btn main" name="go" value="next">${tx(lang, "Save")}</button></div>`
  );
}

function stepForm(action: string, lang: Lang, body: string): string {
  return (
    `<form method="post" action="${action}" class="card"><button class="enter" tabindex="-1" aria-hidden="true" name="go" value="next">${tx(lang, "Save")}</button>` +
    `${body}${steer(lang)}</form>`
  );
}

/** The editors that read what the Hetzner project offers: what to catch, the new server, checks and reports. */
export function stepPage(lang: Lang, step: 2 | 4 | 6, setup: FormSetup, notice?: Answer, draft = false): string {
  const { values } = setup;
  const currency = values.CURRENCY ?? "";
  let body = "";
  if (step === 2) {
    body =
      intro(
        lang,
        "types",
        "Which server types you want, and where: the first of each list is tried first. The limit is the most you pay per month, net in {currency}; it starts at today's price.",
        { currency },
      ) +
      (draft ? `<p class="saved">${tx(lang, "Not saved yet: Save keeps these changes, Cancel drops them.")}</p>` : "") +
      catchFields(lang, setup) +
      `<p class="hint"><a href="/servers">${tx(lang, "Compare all servers, with filters")}</a> · ${link(LINKS.types, tx(lang, "What the types mean, at Hetzner"))} · ${link(LINKS.locations, tx(lang, "Where Hetzner's locations are"))}</p>`;
  } else if (step === 4) {
    body =
      intro(lang, "server", "What the bought server is called, which system it starts with and who may log in.") +
      serverFields(lang, setup);
  } else {
    body =
      intro(
        lang,
        "checks",
        "How often the catcher looks, and what it tells you while it waits. The defaults suit most people.",
      ) + moreFields(lang, setup);
  }
  return editorPage(lang, `/setup/step/${step}`, stepForm(`/setup/step/${step}`, lang, body), notice);
}

/** The notifications: they work while watching, because nothing of the project is read. */
export function notifyPage(
  lang: Lang,
  known: { values: Record<string, string>; secrets: string[]; topic?: string },
  watching: boolean,
  notice?: Answer,
): string {
  const body =
    intro(
      lang,
      "notify",
      "How you hear of a purchase, of types above your limit and of the daily report. Saving sends one test message, and nothing changes when it does not arrive.",
    ) +
    (watching ? `<p class="saved">${tx(lang, "The catcher keeps watching while you change this.")}</p>` : "") +
    notifyFields(lang, known);
  return editorPage(lang, "/setup/notify", stepForm("/setup/notify", lang, body), notice);
}
