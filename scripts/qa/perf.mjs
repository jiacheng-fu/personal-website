// Idle and transition cost per section:  node scripts/qa/perf.mjs [baseURL] [cpuThrottle]
//
// For each section, at rest: how much main-thread time the page spends per
// second (script, style, layout, total task time), how many WebGL frames the
// keyboard draws, and how many animation frames ran long. A section sitting
// still should cost close to nothing; anything that does not is a loop or an
// animation that never stops. Run against a built preview:
//   npm run build && npx vite preview --port 4173
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pw = require("playwright-core");
const [, , BASE = "http://localhost:4173/", THROTTLE = "1"] = process.argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ["top", "craft", "ask", "work", "contact"];

const browser = await pw.chromium.launch({ headless: true, channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
// the model is not what is being measured
await page.route(/huggingface|\/llm\//, (r) => r.abort());
// count WebGL draws: every frame the keyboard renders clears its canvas
await page.addInitScript(() => {
  window.__gl = { clears: 0, draws: 0 };
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const clear = C.prototype.clear;
    C.prototype.clear = function (...a) { window.__gl.clears++; return clear.apply(this, a); };
    for (const fn of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
      const orig = C.prototype[fn];
      if (!orig) continue;
      C.prototype[fn] = function (...a) { window.__gl.draws++; return orig.apply(this, a); };
    }
  }
});
const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
if (+THROTTLE > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +THROTTLE });
const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

async function sample(ms) {
  await page.evaluate(() => {
    const s = (window.__perf = { frames: 0, long: 0, worst: 0, last: performance.now(), on: true });
    window.__gl.clears = window.__gl.draws = 0;
    const tick = (t) => {
      const d = t - s.last; s.last = t; s.frames++;
      if (d > 25) s.long++;
      if (d > s.worst) s.worst = d;
      if (s.on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const a = await metrics();
  await sleep(ms);
  const b = await metrics();
  const f = await page.evaluate(() => { window.__perf.on = false; return { ...window.__perf, gl: { ...window.__gl } }; });
  const per = (k) => (((b[k] - a[k]) * 1000) / (ms / 1000)).toFixed(0).padStart(5);
  return `task ${per("TaskDuration")}ms/s  script ${per("ScriptDuration")}  style ${per("RecalcStyleDuration")}  layout ${per("LayoutDuration")}` +
    `  | fps ${(f.frames / (ms / 1000)).toFixed(0).padStart(3)}  long ${String(f.long).padStart(3)}  worst ${f.worst.toFixed(0).padStart(4)}ms` +
    `  | gl frames/s ${(f.gl.clears / (ms / 1000)).toFixed(0).padStart(3)}  draws/s ${(f.gl.draws / (ms / 1000)).toFixed(0)}`;
}

const t0 = Date.now();
await page.goto(BASE, { waitUntil: "load" });
console.log(`load ${Date.now() - t0}ms  renderer: ${await page.evaluate(() => { const c = document.createElement("canvas").getContext("webgl"); const e = c?.getExtension("WEBGL_debug_renderer_info"); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; })}`);
await sleep(600);
console.log(`${"hero arriving".padEnd(22)} ${await sample(5000)}`);
console.log(`${"hero at rest".padEnd(22)} ${await sample(4000)}`);
for (let i = 1; i < NAMES.length; i++) {
  await page.keyboard.press("ArrowDown");
  console.log(`${("-> " + NAMES[i]).padEnd(22)} ${await sample(7000)}`);
  if (i === 1) {
    await page.mouse.move(800, 450);
    for (let k = 0; k < 12; k++) await page.mouse.move(500 + k * 50, 380 + (k % 3) * 60, { steps: 4 });
    console.log(`${"craft hovering keys".padEnd(22)} ${await sample(3000)}`);
    await page.mouse.move(5, 895);
    await sleep(1500);
  }
  console.log(`${(NAMES[i] + " at rest").padEnd(22)} ${await sample(4000)}`);
}
for (let i = NAMES.length - 2; i >= 0; i--) {
  await page.keyboard.press("ArrowUp");
  console.log(`${("<- " + NAMES[i]).padEnd(22)} ${await sample(7000)}`);
}
console.log(errors.length ? `PAGE ERRORS:\n${errors.join("\n")}` : "no page errors");
await browser.close();
