import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Catcher, State } from "../src/object";
import { SETTINGS } from "./settings";

export const catcher = (): DurableObjectStub<Catcher> => env.CATCHER.getByName("catcher");

type Change = Record<string, string | undefined>;

/**
 * Write the stored settings directly, as a finished setup leaves them: the usual ones when
 * nothing is stored yet, with `change` on top; `undefined` removes a setting.
 */
export async function seed(change: Change = {}): Promise<void> {
  await runInDurableObject(catcher(), (_instance, state) => {
    const record: Change = { ...(state.storage.kv.get<Change>("settings") ?? SETTINGS), ...change };
    for (const [key, value] of Object.entries(record)) if (value === undefined) delete record[key];
    state.storage.kv.put("settings", record);
  });
}

/** Everything the object keeps, to see what holds a secret and what does not. */
export function storage(): Promise<{ settings?: Record<string, string>; state?: State; events: unknown[] }> {
  return runInDurableObject(catcher(), (_instance, state) => ({
    settings: state.storage.kv.get<Record<string, string>>("settings"),
    state: state.storage.kv.get<State>("state"),
    events: state.storage.sql.exec("SELECT * FROM events").toArray(),
  }));
}

/** Bind more variables to the Worker as the object sees it, as a deployment with old secrets has them. */
export async function bind(change: Record<string, string>): Promise<void> {
  await runInDurableObject(catcher(), (instance) => {
    const target = instance as unknown as { env: Record<string, unknown> };
    target.env = { ...target.env, ...change };
  });
}
