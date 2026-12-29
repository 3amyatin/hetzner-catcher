/**
 * The same Worker against a fake Hetzner Cloud and fake notification services, for `npm run demo`.
 *
 * Nothing leaves the machine and nothing costs money. It starts without settings: the setup
 * accepts any token and lists the fake project. The arm type cax31 comes into stock after a
 * few polls, so the whole way from the setup to the purchase can be watched in a browser.
 * The messages it would send are printed to the terminal.
 */
import { runtime } from "../src/runtime";
import { FakeCloud, serverType } from "../test/fake-cloud";

const STOCK_AFTER_POLLS = 4;
const ACTION_ENDS_AFTER_LOOKS = 2;

const SMALL = { cores: 2, memory: 4, disk: 40 };
const LARGE = { cores: 8, memory: 16, disk: 160 };
const MEDIUM = { cores: 4, memory: 8, disk: 80 };
const fake = new FakeCloud([
  { ...serverType("cx23", "x86", "4.49", ["nbg1", "hel1"]), ...SMALL },
  { ...serverType("cx33", "x86", "7.49", [], ["nbg1", "fsn1", "hel1"]), ...MEDIUM },
  { ...serverType("cax21", "arm", "7.99", ["hel1"], ["fsn1", "hel1"]), ...MEDIUM },
  { ...serverType("cx43", "x86", "17.49", ["nbg1", "fsn1"]), ...LARGE },
  { ...serverType("cax31", "arm", "20.99", [], ["fsn1", "hel1"]), ...LARGE },
  {
    ...serverType("ccx13", "x86", "14.99", ["fsn1"], ["nbg1", "fsn1"]),
    ...{ cores: 2, memory: 8, disk: 80 },
    cpu_type: "dedicated",
  },
]);
fake.actionStatus = "running";
fake.sshKeys = ["deploy-key", "laptop"];
// What "Find my chat" finds: the bot has one message, from chat 42.
fake.updates = [{ message: { chat: { id: 42 } } }];

let polls = 0;
let looks = 0;
let last = "";
fake.hook = (_method, path) => {
  // A poll looks for the server and then reads the types; the setup reads the types first.
  if (path === "/server_types" && last === "/servers") {
    polls += 1;
    if (polls === STOCK_AFTER_POLLS) {
      fake.types.set("cax31", { ...serverType("cax31", "arm", "20.99", ["hel1"], ["fsn1", "hel1"]), ...LARGE });
    }
  }
  last = path;
  if (path.startsWith("/actions/")) {
    looks += 1;
    if (looks % ACTION_ENDS_AFTER_LOOKS === 0) fake.actionStatus = "success";
  }
  if (path === "/servers") fake.actionStatus = "running";
};

runtime.fetch = async (url, init) => {
  const before = fake.messages.length;
  const response = await fake.fetch(url, init);
  for (const message of fake.messages.slice(before)) {
    console.log(`\n--- Message ---\n${message}\n----------------\n`);
  }
  return response;
};

export { Catcher, default } from "../src/index";
