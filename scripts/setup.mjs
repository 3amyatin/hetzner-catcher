/**
 * `npm run setup`: the wizard in a terminal. It asks, reads the choices from your Hetzner
 * project, and writes `.env`. It orders nothing and deploys nothing.
 */

import { existsSync, writeFileSync } from "node:fs";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline";
import { envFile, wizard } from "../src/wizard.ts";

const FILE = ".env";
if (existsSync(FILE)) {
  console.error(`${FILE} exists already. Move it away first: the wizard does not overwrite it.`);
  process.exit(1);
}

// A secret is not echoed: while one is typed, nothing reaches the screen.
let hidden = false;
const write = stdout.write.bind(stdout);
stdout.write = (...parts) => (hidden ? true : write(...parts));
const reader = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY === true });

// Lines are queued, so that answers piped in ahead of their questions are not lost.
const lines = [];
const waiting = [];
let ended = false;
const END = "the input ended before every question was answered";
reader.on("line", (line) => {
  const next = waiting.shift();
  if (next) next.resolve(line);
  else lines.push(line);
});
reader.on("close", () => {
  ended = true;
  for (const next of waiting.splice(0)) next.reject(new Error(END));
});
const nextLine = () => {
  if (lines.length) return Promise.resolve(lines.shift());
  if (ended) return Promise.reject(new Error(END));
  return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
};

const terminal = {
  say: (line) => console.log(line),
  ask: async (question, options = {}) => {
    write(`${question}${options.fallback ? ` [${options.fallback}]` : ""}: `);
    hidden = options.secret === true;
    try {
      return (await nextLine()).trim() || options.fallback || "";
    } finally {
      if (hidden || !stdin.isTTY) write("\n");
      hidden = false;
    }
  },
};

const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";
const random = (length) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => LETTERS[byte % LETTERS.length]).join("");

try {
  const answers = await wizard(terminal, (url, init) => fetch(url, init), random);
  writeFileSync(FILE, envFile(answers), { mode: 0o600, flag: "wx" });
  console.log(`\nWritten to ${FILE}. Your admin key for the status page is in it, as HETZNER_CATCHER_ADMIN_KEY.`);
  console.log("Now deploy and upload the settings:\n");
  console.log("  npx wrangler deploy");
  console.log(`  npx wrangler secret bulk ${FILE}\n`);
  console.log("Then open the address that the deploy printed, sign in with the admin key and press Preflight.");
} catch (error) {
  console.error(`\nSetup stopped: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  reader.close();
}
