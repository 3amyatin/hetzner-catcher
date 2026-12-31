# The view of the server list lives in its address; the catch list can be emptied

Date: 2026-12-31. Decided by: the owner asked for the columns, the sorting, "selected first" and a button that clears the selection; the choices below by an agent (Claude Code, Sonnet 5.6), not confirmed by the owner.

**Context.** The server list got a column picker, sortable headers and a button that empties the catch list.

**Decision.**

- The hidden columns, the sort, its direction and "selected first" are in the query string beside the filters; nothing is stored.
- The type and its button are always shown.
- Sorted by the catch list, **Selected first** is not applied: it would cancel the second click.
- **Clear selection** removes the wanted types from the settings, so they are incomplete until one is added again. It asks for a ticked box, as the actions that spend money do. **Remove** still refuses to take off the only type.

**Reason.** The settings record holds what the catcher needs to buy, and `loadConfig` is its only validator ([settings in the Durable Object](2026-12-02-settings-in-the-durable-object.md)); a view preference there would be a second kind of content. Without the type a row says nothing, and without the button the list has no use. A single **Remove** that leaves unusable settings would more likely be a slip; a ticked box and a button named for it are not.

**Rejected.** A saved default view in the settings or a cookie. A confirmation page of its own (a second route for one tick). Letting **Remove** empty the list.

**Reopen** if the owner wants the view to survive opening **Servers** from the menu.
