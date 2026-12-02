import { expect, it, describe as suite } from "vitest";
import { type Offer, type Result, show } from "../src/catcher";
import type { State, View } from "../src/object";
import { statusPage } from "../src/page";
import { CONFIG } from "./helpers";

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

const VALID: View["settings"] = { present: true, errors: [], shown: show(CONFIG) };
const INVALID: View["settings"] = { present: true, errors: ["HETZNER_CATCHER_NAME is missing"] };

function render(state: Partial<State>, extra: Partial<View> = {}, settings = VALID): string {
  const view: View = {
    state: { phase: "idle", run: 0, polls: 0, ...state },
    events: [],
    alarmAt: null,
    now: NOW,
    settings,
    ...extra,
  };
  return statusPage(view);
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
  it("shows every kind of cell in the stock table", () => {
    const picture = [
      offer("cx43", "nbg1", true, "15.99"),
      offer("cx43", "fsn1", false, "15.99"),
      offer("cax31", "nbg1", true, "25.004", false),
    ];
    const page = render({ phase: "armed", polls: 3, picture, lastPollAt: NOW - 200_000, armedAt: NOW - 7_200_000 });
    expect(page).toContain('<td class="cell in"><b>in stock</b>15.99 EUR</td>');
    expect(page).toContain('<td class="cell"><b>out of stock</b>15.99 EUR</td>');
    expect(page).toContain('<td class="cell over"><b>above cap</b>25.00 EUR</td>');
    expect(page).toContain('<td class="cell">not offered</td>');
    expect(page).toContain("as of 2026-01-02 03:00:45 UTC");
    expect(page).toContain("last poll <b>3 min ago");
    expect(page).toContain("armed <b>2.0 h ago");
  });

  it("shows a failed poll", () => {
    const page = render({ phase: "armed", polls: 2, lastError: "503 service_error" });
    expect(page).toContain("last poll failed, retrying: 503 service_error");
  });

  it("shows the purchase, and the button to forget it only when the action is over", () => {
    const following = render({ phase: "bought", result, follow: { id: 5, status: "running", waited: 5 } });
    expect(following).toContain("Bought <b");
    expect(following).toContain("create action <b>running</b>");
    expect(following).not.toContain('action="/reset"');
    expect(following).toContain("http-equiv");
    const done = render({ phase: "bought", result: { ...result, action: "success" } });
    expect(done).toContain("create action <b>success</b>");
    expect(done).toContain('action="/reset"');
    expect(done).not.toContain('action="/arm"');
    expect(done).not.toContain("http-equiv");
  });

  it("shows a stop with its reason and lets the operator arm again or forget it", () => {
    const page = render({ phase: "stopped", reason: "401 unauthorized" });
    expect(page).toContain("Stopped without an order: 401 unauthorized");
    expect(page).toContain('action="/arm"');
    expect(page).toContain('action="/reset"');
  });

  it("escapes everything that comes from outside", () => {
    const events = [{ at: NOW, line: '<script>alert("x")</script> & more' }];
    const report = { title: "Preflight", at: NOW, passed: false, lines: ["FAIL <img src=x>", "ok   fine"] };
    const page = render({ phase: "stopped", reason: "<b>bold</b>", report }, { events });
    expect(page).not.toContain("<script>");
    expect(page).not.toContain("<img");
    expect(page).not.toContain("<b>bold</b>");
    expect(page).toContain("&#60;script&#62;alert(&#34;x&#34;)&#60;/script&#62; &#38; more");
    expect(page).toContain("Preflight failed, 2026-01-02 03:04:05 UTC");
  });

  it("works without usable settings", () => {
    const page = render({ phase: "armed" }, {}, INVALID);
    expect(page).toContain("Watching.");
    expect(page).toContain("HETZNER_CATCHER_NAME is missing");
    expect(page).not.toContain('action="/preflight"');
    expect(render({}, {}, INVALID)).not.toContain("<table>");
  });

  it("leads into the setup while nothing runs, and only then", () => {
    const fresh = render({}, {}, { present: false, errors: [] });
    expect(fresh).toContain("Not set up yet");
    expect(fresh).toContain('<a class="button" href="/setup">Set up</a>');
    expect(fresh).not.toContain("<dl>");
    expect(fresh).not.toContain('action="/arm"');
    expect(fresh).not.toContain('action="/setup/delete"');

    const half = render({}, {}, INVALID);
    expect(half).toContain("Continue the setup");
    expect(half).toContain('action="/setup/delete"');

    const ready = render({});
    expect(ready).toContain('<a class="button quiet" href="/setup">Change</a>');
    expect(ready).toContain('action="/setup/delete"');

    const rehearsal = { stage: "order" } as unknown as State["job"];
    const follow = { id: 5, status: "running", waited: 0 };
    for (const busy of [
      render({ phase: "armed" }),
      render({ job: rehearsal }),
      render({ phase: "bought", result, follow }),
    ]) {
      expect(busy).not.toContain("/setup");
      expect(busy).toContain("The settings can be changed while the catcher is at rest.");
    }

    const after = render(
      { phase: "bought", result: { ...result, action: "success" } },
      {},
      { present: false, errors: [] },
    );
    expect(after).toContain("The settings were deleted when the purchase was settled.");
    const left = render({}, {}, { present: false, errors: ["HETZNER_CATCHER_NAME is still set on the Worker"] });
    expect(left).toContain("HETZNER_CATCHER_NAME is still set on the Worker");
  });
});
