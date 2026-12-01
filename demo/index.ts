/**
 * The same Worker against a fake Hetzner Cloud and a fake Telegram, for `npm run demo`.
 *
 * Nothing leaves the machine and nothing costs money. The wanted arm type comes into stock
 * after a few polls, so the whole way from Arm to the purchase can be watched in a browser.
 * The messages it would send are printed to the terminal.
 */
import { runtime } from "../src/runtime";
import { FakeCloud, serverType } from "../test/fake-cloud";

const STOCK_AFTER_READS = 6;
const ACTION_ENDS_AFTER_LOOKS = 2;

const fake = new FakeCloud([
  serverType("cx23", "x86", "4.49", ["nbg1", "hel1"]),
  serverType("cx43", "x86", "17.49", ["nbg1", "fsn1"]),
  serverType("cax31", "arm", "20.99", [], ["fsn1", "hel1"]),
]);
fake.actionStatus = "running";

let reads = 0;
let looks = 0;
fake.hook = (_method, path) => {
  if (path === "/server_types") {
    reads += 1;
    if (reads === STOCK_AFTER_READS)
      fake.types.set("cax31", serverType("cax31", "arm", "20.99", ["hel1"], ["fsn1", "hel1"]));
  }
  if (path.startsWith("/actions/")) {
    looks += 1;
    if (looks % ACTION_ENDS_AFTER_LOOKS === 0) fake.actionStatus = "success";
  }
  if (path === "/servers") fake.actionStatus = "running";
};

runtime.fetch = (url, init) => {
  if (url.startsWith("https://api.telegram.org/")) {
    console.log(`\n--- Message ---\n${JSON.parse(init.body as string).text}\n----------------\n`);
  }
  return fake.fetch(url, init);
};

export { Catcher, default } from "../src/index";
