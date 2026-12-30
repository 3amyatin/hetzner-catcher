# Draggable sliders on the server list

Date: 2026-12-30. Decided by: the owner (chose this option), implemented by an agent (Claude Code, Opus 5.5).

**Context.** The sliders of the server list were rows of links with a knob drawn in CSS. A click on a step filtered, but the knob looked draggable and could not be dragged, because the pages ran no script; the owner reported that the sliders did not work.

**Decision.** Each slider is an `<input type="range">` over its step links. One inline script, `SLIDER_SCRIPT` in `src/page.ts`, moves the fill and the label while it is dragged and, on release, opens the link of the step it stopped on. The content security policy admits exactly that text by its SHA-256 hash (`script-src 'sha256-…'`); a test recomputes the hash. The script is sent only with the server list. This narrows "the pages run no script" (assumed in [texts keyed by English](2026-12-29-texts-keyed-by-english.md)) to "the pages run no script but this one".

**Reason.** Dragging needs a script. A hash admits one fixed text and nothing else, so injected markup still cannot run code. The step links stay, so a click on a step works as before.

**Rejected.** Range inputs in a form with an apply button (no script, but two actions for every filter). Keeping the links and drawing no knob (no dragging at all). `'unsafe-inline'` scripts (would admit any injected script).

**Reopen** if a page needs more script than this, or a browser change makes the hash fail.
