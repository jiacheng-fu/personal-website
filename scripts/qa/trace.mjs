// Where the time goes, per section:  node scripts/qa/trace.mjs [baseURL] [cpuThrottle]
//
// Records a Chrome trace of each section arriving and at rest, and prints the
// time spent per second of wall clock on the renderer's main thread (by kind
// of work), on the raster threads and in the GPU process. perf.mjs says how
// much; this says what.
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pw = require("playwright-core");
const [, , BASE = "http://localhost:4173/", THROTTLE = "1"] = process.argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ["top", "craft", "ask", "work", "contact"];

const browser = await pw.chromium.launch({ headless: true, channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
await page.route(/huggingface|\/llm\//, (r) => r.abort());
const cdp = await ctx.newCDPSession(page);
if (+THROTTLE > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +THROTTLE });

async function trace(label, ms) {
  const events = [];
  const onData = (d) => events.push(...d.value);
  cdp.on("Tracing.dataCollected", onData);
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "gpu", "cc", "toplevel"] } });
  await sleep(ms);
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.end");
  await done;
  cdp.off("Tracing.dataCollected", onData);
  const threadName = new Map();
  for (const e of events) if (e.ph === "M" && e.name === "thread_name") threadName.set(`${e.pid}:${e.tid}`, e.args.name);
  const main = new Map();
  let raster = 0, gpu = 0, frames = 0;
  const KINDS = ["Paint", "PrePaint", "Layout", "UpdateLayoutTree", "Layerize", "Commit", "FunctionCall", "FireAnimationFrame", "EventDispatch", "TimerFire", "HitTest", "UpdateLayer", "CompositeLayers", "PaintImage", "Decode Image", "ImageDecodeTask", "MinorGC", "MajorGC", "V8.GC", "ParseHTML", "EvaluateScript"];
  for (const e of events) {
    if (e.ph !== "X" || !e.dur) continue;
    const th = threadName.get(`${e.pid}:${e.tid}`) || "";
    if (th === "CrRendererMain" && KINDS.includes(e.name)) main.set(e.name, (main.get(e.name) || 0) + e.dur);
    else if (/CompositorTileWorker|ThreadPool/.test(th) && (e.name === "RasterTask" || e.name === "ImageDecodeTask")) raster += e.dur;
    else if (th === "CrGpuMain" && e.name === "GPUTask") gpu += e.dur;
    if (e.name === "DrawFrame" || e.name === "Display::DrawAndSwap") frames += e.name === "Display::DrawAndSwap" ? 1 : 0;
  }
  const per = (us) => (us / 1000 / (ms / 1000)).toFixed(0);
  const top = [...main].sort((a, b) => b[1] - a[1]).filter(([, v]) => v / 1000 / (ms / 1000) >= 1).slice(0, 8).map(([k, v]) => `${k} ${per(v)}`).join("  ");
  console.log(`${label.padEnd(20)} gpu ${per(gpu).padStart(4)}ms/s  raster ${per(raster).padStart(4)}  swaps/s ${(frames / (ms / 1000)).toFixed(0).padStart(3)} | main: ${top}`);
}

await page.goto(BASE, { waitUntil: "load" });
await sleep(500);
await trace("hero arriving", 5000);
await sleep(26000);
await trace("hero at rest (30s)", 4000);
for (let i = 1; i < NAMES.length; i++) {
  await page.keyboard.press("ArrowDown");
  await trace("-> " + NAMES[i], 6000);
  await sleep(1500);
  await trace(NAMES[i] + " at rest", 4000);
}
await page.keyboard.press("Home");
await trace("<- top (elevator)", 6000);
await browser.close();
