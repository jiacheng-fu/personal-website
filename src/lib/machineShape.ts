/* ---------------------------------------------------------------------------
   One computer, two shapes

   "Ask the machine" draws an Apple ][ (components/Apple2Front.tsx) and
   "Selected work" draws the same computer with a wider screen and a disk
   drive where the keyboard was. Both are this one list of parts, so any shape
   between them can be drawn too: that is the transition between the sections
   (TerminalHandoff.tsx). Nothing is cross-faded and there is no clip.

   MACHINE must match Apple2Front's drawing, part for part.
   --------------------------------------------------------------------------- */

/** Numbers per part: rects x,y,w,h,radius; polygons x,y pairs; the rest as named. */
export type Shape = Record<
  "shadow" | "lip" | "deck" | "strip" | "cut" | "neck" | "top" | "body" | "bezel" | "inner" | "badge" | "name" | "led" | "slot" | "scale",
  number[]
>;

/** The drawing's own canvas, for both shapes. */
export const CANVAS = { w: 700, h: 600 };

export const MACHINE: Shape = {
  shadow: [350, 588, 330, 16],
  lip: [40, 565, 620, 20, 7],
  deck: [62, 506, 638, 506, 660, 565, 40, 565],
  strip: [62, 488, 576, 18, 0],
  cut: [80, 488, 540, 7, 0],
  neck: [290, 470, 120, 20, 4],
  top: [84, 8, 616, 8, 640, 34, 60, 34],
  body: [60, 30, 580, 440, 16],
  bezel: [85, 52, 530, 388, 12],
  inner: [89, 56, 522, 352, 10],
  badge: [104, 411, 22, 22, 5],
  name: [136, 427, 11],
  led: [594, 422, 4.5],
  slot: [250, 536, 200, 1, 0.5],
  scale: [0, 0, 1],
};

/** The same machine on the desk with the disks: 16:9 glass for the reels, and a drive. */
export const DRIVE: Shape = {
  shadow: [350, 586, 330, 12],
  lip: [66, 572, 568, 12, 5],
  deck: [66, 500, 634, 500, 634, 572, 66, 572],
  strip: [66, 490, 568, 10, 0],
  cut: [84, 490, 532, 5, 0],
  neck: [270, 473, 160, 18, 4],
  top: [34, 8, 666, 8, 690, 34, 10, 34],
  body: [10, 30, 680, 443, 16],
  bezel: [35, 52, 630, 391, 12],
  inner: [39, 56, 622, 355, 10],
  badge: [54, 416, 22, 22, 5],
  name: [86, 432, 11],
  led: [644, 427, 4.5],
  slot: [190, 528, 320, 14, 3],
  scale: [0, 0, 1],
};

const POLY = new Set(["deck", "top"]);

/** A shape moved and scaled into place (viewport pixels, for the overlay). */
export function place(shape: Shape, x: number, y: number, s: number): Shape {
  const out = {} as Shape;
  for (const k of Object.keys(shape) as (keyof Shape)[])
    out[k] = shape[k].map((v, i) => v * s + (POLY.has(k) ? (i % 2 ? y : x) : i === 0 ? x : i === 1 ? y : 0));
  return out;
}

export function mix(a: Shape, b: Shape, k: number): Shape {
  const out = {} as Shape;
  for (const p of Object.keys(a) as (keyof Shape)[]) out[p] = a[p].map((v, i) => v + (b[p][i] - v) * k);
  return out;
}

/** The glass itself: x, y, w, h. */
export function glassOf(s: Shape) {
  const [x, y, w, h] = s.inner, e = 6 * s.scale[2];
  return { x: x + e, y: y + e, w: w - 2 * e, h: h - 2 * e };
}

/* the palette of Apple2Front.tsx */
const TOP = "#ece3cc", LIT_DK = "#cbc0a2", SHD = "#b9ad90", INK = "rgba(22, 21, 15, 0.38)";
const RAINBOW = ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"];
const ROWS = [
  { y: 511, h: 9, w: 22, count: 15 },
  { y: 524, h: 10, w: 23, count: 15 },
  { y: 538, h: 11, w: 24, count: 14 },
  { y: 553, h: 12, w: 25, count: 13 },
];

type Part = { tag: string; at: Record<string, string | number>; text?: string };

function rounded(p: number[], r: number) {
  const n = p.length / 2;
  let d = "";
  for (let i = 0; i < n; i++) {
    const at = (j: number) => [p[((j + n) % n) * 2], p[((j + n) % n) * 2 + 1]];
    const [[px, py], [cx, cy], [nx, ny]] = [at(i - 1), at(i), at(i + 1)];
    const l1 = Math.hypot(px - cx, py - cy), l2 = Math.hypot(nx - cx, ny - cy), q = Math.min(r, l1 / 2, l2 / 2);
    d += `${i ? "L" : "M"}${cx + ((px - cx) / l1) * q},${cy + ((py - cy) / l1) * q} Q${cx},${cy} ${cx + ((nx - cx) / l2) * q},${cy + ((ny - cy) / l2) * q}`;
  }
  return d + "Z";
}

/** Every part, in drawing order. `k`: 0 has the keyboard, 1 has the drive. */
export function parts(g: Shape, k: number): Part[] {
  const s = g.scale[2], out: Part[] = [];
  const rect = (r: number[], fill: string, more: Part["at"] = {}) =>
    out.push({ tag: "rect", at: { x: r[0], y: r[1], width: Math.max(0, r[2]), height: Math.max(0, r[3]), rx: r[4] ?? 0, fill, ...more } });
  const line = { stroke: INK, "stroke-width": s };
  const [sx, sy, srx, sry] = g.shadow;
  out.push({ tag: "ellipse", at: { cx: sx, cy: sy, rx: srx, ry: sry, fill: `rgba(${k > 0.5 ? "0,0,0" : "22,21,15"},${0.28 + 0.2 * k})`, style: `filter:blur(${8 * s}px)` } });
  rect(g.lip, LIT_DK, line);
  out.push({ tag: "polygon", at: { points: g.deck.join(" "), fill: "url(#msDeck)", "stroke-linejoin": "round", ...line } });
  rect(g.strip, TOP, line);
  rect(g.cut, "rgba(22,21,15,0.18)");

  /* the keyboard folds into the slot: each key slides to the slot's line and
     thins to nothing, middle keys first, and the slot opens along that line */
  const open = Math.max(0, (k - 0.45) / 0.55);
  const [ax, ay, bx, , cx2, cy2, dx, dy] = g.deck;
  ROWS.forEach((r, i) => {
    const v = (r.y - 506) / 59, hgt = ((cy2 + dy) / 2 - ay) * (r.h / 59);
    const l = ax + (dx - ax) * v, w = bx + (cx2 - bx) * v - l;
    for (let c = 0; c < r.count; c++) {
      const span = 576 + 44 * v; // the deck's width at this row, in the drawing
      const x0 = l + ((350 + (c - (r.count - 1) / 2) * (r.w + 4) - r.w / 2 - (62 - 22 * v)) / span) * w;
      const w0 = (r.w / span) * w, y0 = ay + ((cy2 + dy) / 2 - ay) * v;
      const f = (c + 0.5) / r.count;
      const late = Math.abs(f - 0.5) * 0.5 + (3 - i) * 0.06;
      const n = Math.min(1, Math.max(0, k * 1.75 - late)), fold = n * n * (3 - 2 * n);
      const x = x0 + (g.slot[0] + f * g.slot[2] - w0 / 2 - x0) * fold;
      const y = y0 + (g.slot[1] + g.slot[3] / 2 - y0) * fold, h = hgt * (1 - fold);
      const o = fold >= 1 ? 0 : 1;
      rect([x, y, w0, h, 2.5 * s * (1 - fold)], i % 2 ? "#7b7160" : "#d3c9ad", { stroke: INK, "stroke-width": 0.7 * s, opacity: o });
      rect([x + s, y + h - 2.5 * s * (1 - fold), w0 - 2 * s, 2.5 * s * (1 - fold), s], "rgba(22,21,15,0.28)", { opacity: o });
    }
  });
  const [ox, oy, ow, oh, or] = g.slot, e = 5 * s * open;
  rect([ox - e, oy - e, ow + 2 * e, oh + 2 * e, or + e], SHD, { opacity: open });
  rect([ox, oy + (oh / 2) * (1 - open), ow, oh * open, or], "#211f18", { opacity: k > 0.45 ? 1 : 0 });

  rect(g.neck, SHD, line);
  out.push({ tag: "path", at: { d: rounded(g.top, 14 * s), fill: TOP, "stroke-linejoin": "round", ...line } });
  rect(g.body, "url(#msBody)", line);
  rect(g.bezel, "#57503f", { stroke: "rgba(0,0,0,0.35)", "stroke-width": s });
  rect(g.inner, "#211f18");
  rect(g.inner, "url(#msGlow)", { opacity: 1 - k });
  const [gx, gy, gw, gh, gr] = g.badge;
  RAINBOW.forEach((c, i) => rect([gx, gy + (i * gh) / 6, gw, gh / 6 + 0.4 * s, 0], c, { style: `clip-path:inset(${i ? 0 : 0}px round ${i === 0 ? `${gr}px ${gr}px 0 0` : i === 5 ? `0 0 ${gr}px ${gr}px` : "0"})` }));
  rect(g.badge, "none", { stroke: "rgba(0,0,0,0.35)", "stroke-width": 0.8 * s });
  out.push({ tag: "text", at: { x: g.name[0], y: g.name[1], "font-size": g.name[2], fill: "rgba(236,227,204,0.78)", "font-family": "var(--font-mono)", "letter-spacing": 2.5 * s }, text: "FU ][" });
  out.push({ tag: "circle", at: { cx: g.led[0], cy: g.led[1], r: g.led[2], fill: "#4ddf72", style: `filter:drop-shadow(0 0 ${5 * s}px rgba(77,223,114,.9))` } });
  return out;
}

const DEFS =
  `<defs><linearGradient id="msBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TOP}"/><stop offset=".35" stop-color="#dcd2b6"/><stop offset="1" stop-color="${LIT_DK}"/></linearGradient>` +
  `<linearGradient id="msDeck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6ddc6"/><stop offset="1" stop-color="#dcd2b6"/></linearGradient>` +
  `<linearGradient id="msGlow" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6cff8e" stop-opacity=".16"/><stop offset="1" stop-color="#6cff8e" stop-opacity=".03"/></linearGradient></defs>`;

export const markup = (g: Shape, k: number) =>
  DEFS + parts(g, k).map((p) => `<${p.tag} ${Object.entries(p.at).map(([a, v]) => `${a}="${v}"`).join(" ")}>${p.text ?? ""}</${p.tag}>`).join("");

/** Redraw an <svg> made by `markup` at another shape, reusing its elements. */
export function redraw(svg: SVGSVGElement, g: Shape, k: number) {
  parts(g, k).forEach((p, i) => {
    const el = svg.children[i + 1];
    for (const a in p.at) el.setAttribute(a, String(p.at[a]));
  });
}

/** A shape and where it stands: drawn at x, y (viewport pixels), s times its size. */
export type Stand = { shape: Shape; x: number; y: number; s: number };

/** Where the Apple ][ is on screen now. */
export function machineOnScreen(dy = 0): Stand | null {
  const svg = document.querySelector("#ask .a2m__svg")?.getBoundingClientRect();
  if (svg) return { shape: MACHINE, x: svg.left, y: svg.top + dy, s: svg.width / CANVAS.w };
  /* a phone: just the monitor, drawn in CSS. Its keyboard waits below the
     window, so it comes up into view as the drive */
  const box = (q: string) => document.querySelector(q)?.getBoundingClientRect();
  const c = box("#ask .a2m__case"), b = box("#ask .a2m__bezel"), i = box("#ask .a2m__screen"), a = box("#ask .a2m__badge");
  if (!c || !b || !i || !a) return null;
  const s = c.width / 580, r = (q: DOMRect, rad: number) => [q.left, q.top + dy, q.width, q.height, rad];
  const low = place(MACHINE, c.left - 60 * s, Math.max(window.innerHeight, c.bottom + dy) - 470 * s, s);
  const seen: Shape = {
    ...low,
    neck: [c.left + c.width * 0.4, c.bottom + dy - 20, c.width * 0.2, 10, 3],
    top: [c.left + 20, c.top + dy + 2, c.right - 20, c.top + dy + 2, c.right - 4, c.top + dy + 14, c.left + 4, c.top + dy + 14],
    body: r(c, 16), bezel: r(b, 12), inner: r(i, 10), badge: r(a, 4),
    name: [a.right + 9, a.bottom + dy - 5, 10],
    led: [b.right - 10, a.top + dy + a.height / 2, 4],
  };
  const x = c.left - 60 * s, y = c.top + dy - 30 * s;
  return { shape: place(seen, -x / s, -y / s, 1 / s), x, y, s };
}

/** Where the disk machine is on screen now. */
export function driveOnScreen(dy = 0): Stand | null {
  const r = document.querySelector("#work .dk__svg")?.getBoundingClientRect();
  return r ? { shape: DRIVE, x: r.left, y: r.top + dy, s: r.width / CANVAS.w } : null;
}
