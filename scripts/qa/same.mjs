// Is a change invisible?  node scripts/qa/same.mjs <baseURL> <changedURL> <outDir>
//
// Drives two builds of the site through the same states and saves a
// screenshot of each settled state from both: <outDir>/<state>.base.png and
// <state>.new.png. Compare them afterwards (they should be byte-for-byte the
// same picture). Written for the keyboard's draw-on-change gate, so the states
// lean on the board: standing, a key hovered, a key left, after the wave,
// returned to from below, resized, and each other section at rest.
import { createRequire } from "module";
import fs from "fs";
import path from "path";
const require = createRequire(import.meta.url);
const pw = require("playwright-core");
const [, , BASE, NEW, OUT = "."] = process.argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const browser = await pw.chromium.launch({ headless: true, channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });

async function run(url, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.route(/huggingface|\/llm\//, (r) => r.abort());
  const shot = async (name) => {
    await page.screenshot({ path: path.join(OUT, `${name}.${tag}.png`) });
  };
  await page.goto(url, { waitUntil: "load" });
  await sleep(9000);
  await page.mouse.move(5, 895);
  await page.keyboard.press("ArrowDown");
  await sleep(8000);
  await shot("1-board-standing");
  // hover a run of keys, then rest on one
  for (const [x, y] of [[640, 380], [760, 430], [880, 470], [820, 520]]) {
    await page.mouse.move(x, y, { steps: 6 });
    await sleep(350);
  }
  await sleep(3500);
  await shot("2-key-hovered");
  await page.mouse.move(5, 895, { steps: 4 });
  await sleep(3500);
  await shot("3-key-left");
  await page.keyboard.press("Space"); // the wave (production builds)
  await sleep(4000);
  await shot("4-after-wave");
  await page.keyboard.down("KeyD");
  await sleep(3000);
  await shot("5-physical-key-held");
  await page.keyboard.up("KeyD");
  await sleep(3000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await sleep(4000);
  await shot("6-resized");
  await page.setViewportSize({ width: 1600, height: 900 });
  await sleep(4000);
  await shot("7-resized-back");
  await page.keyboard.press("ArrowDown");
  await sleep(9000);
  await page.keyboard.press("ArrowUp"); // back up: the board is found standing
  await sleep(9000);
  await shot("8-returned-from-below");
  await page.mouse.move(820, 520, { steps: 6 });
  await sleep(3500);
  await shot("9-hover-after-return");
  await page.mouse.move(5, 895, { steps: 4 });
  await page.keyboard.press("ArrowUp"); // to the hero and down again: the intro replays
  await sleep(6000);
  await page.keyboard.press("ArrowDown");
  await sleep(8000);
  await shot("10-second-arrival");
  await ctx.close();
  console.log(`${tag}: ${errors.length ? "PAGE ERRORS " + errors.join(" | ") : "no page errors"}`);
}

await run(BASE, "base");
await run(NEW, "new");
await browser.close();
