import { useEffect, useRef, useState, type CSSProperties } from "react";
import { profile } from "../data/content";
import { PHOTO, createEruption, type Eruption, type Platform } from "../lib/eruption";
import HeroDoodles from "./HeroDoodles";
import { morphFor } from "./HeroMorphs";
import "./Hero.css";

/* ---------------------------------------------------------------------------
   Hero — Brian, with ideas coming out of his head (2026-11-25)

   A photo of Brian, full bleed. His name sits BEHIND his head: the photo,
   then the name, then his head cut out of the same photo and laid back on
   top, so the head crops the middle letters like a magazine cover. Between
   the photo and the name, his tools erupt out of his hair as bare logos
   (lib/eruption.ts) - on arrival for a few seconds, and again for as long as
   the visitor keeps clicking.

   Picked from the prototypes in scripts/hero-demos.ts: photo 1, full colour,
   Inter Tight 200. The Swiss spec-sheet hero this replaced is parked in
   media/abandoned-hero/ (Hero-swiss.*.snapshot).

   Everything inside the frame is placed in the PHOTO's pixels (1672x941):
   the frame is the photo, cover-fitted and anchored to the bottom so the face
   is never what gets cropped, and an SVG with the photo's viewBox puts the
   name exactly where the head is at any window size.
   --------------------------------------------------------------------------- */

/** Where the name's baseline sits relative to the crown, in cap heights
 *  (positive = below it, so the head covers the letters). Brian, 2026-11-25:
 *  "a bit higher" (0.46 -> 0.28), then "it needs to clear my head" (-0.08),
 *  then "even higher so it's not as blocked with the doodles" (-0.55), then
 *  "even higher" again (-0.8: the name's top sits just under the top rail). */
const NAME_DROP = -0.8;
/** the name's width as a fraction of the photo ... */
const NAME_WIDTH = 0.86;
/** ... but never wider than this much of what is actually on screen, which
 *  is what binds on a portrait phone, where the photo is cropped to the head */
const NAME_FIT = 0.92;
/** On windows wider than ~2:1 the photo's top (and the name with it) is
 *  cropped away, so two limits, as fractions of the visible height. Neither
 *  binds at 16:9 (caps 0.256, top 0.143) or in a Chrome window on a 16:9
 *  monitor (0.283, 0.044-0.054); they hold the name on screen at 21:9, 32:9
 *  and a short window with devtools docked. */
const NAME_MAX_CAP = 0.3;
const NAME_TOP_CLEAR = 0.04;
/** ...and never under the fixed nav's links (CSS px), which on a short
 *  screen (a phone on its side) 4% of the height does not clear */
const NAV_CLEAR_PX = 46;
/** A window taller than about 0.87:1 (a phone held upright) does not get
 *  the photo cover-fitted: that cropped it to his forehead, with the doodles
 *  and the name's surroundings off both sides (Brian, 2026-11-25). The photo
 *  is held at about two screen widths, anchored to the bottom, and the sky
 *  above it is painted on (Hero.css). The name then has that sky to itself:
 *  it is centred between the location rail and the photo's faded top edge,
 *  and these are the rail's bottom (CSS px) and how far into the photo the
 *  band may reach (photo px; the fade covers the top 20%). */
const TALL_RAIL_CLEAR_PX = 104; // fallback; measured off the rail itself (+ RAIL_GAP_PX)
const RAIL_GAP_PX = 18;
const TALL_INTO_PHOTO = 120;

/** Inter Tight's cap height, as a fraction of its size */
const CAP = 0.727;
/** the marker colour of the doodles (Brian: "doodle in yellow") */
const DOODLE = "#ffd93b";
/** The role, set right under the name as one lockup: same face and the same
 *  rise, smaller, and a grey a step down from the name's white (Brian,
 *  2026-11-25 - it used to sit alone in the top-left corner). Sizes are
 *  fractions of the name's font size, so the pair scales as one. */
const SUB_SIZE = 0.12;
/** ... but never smaller than this on screen (CSS px), or a phone gets 11px caps */
const SUB_MIN_PX = 15;
/** gap from the name's baseline to the role's cap top */
const SUB_GAP = 0.075;
/** "left" on the name's first stem, or "center" under it. Left: centred, it
 *  runs into the lightbulb doodle over his head. */
const SUB_ALIGN: "center" | "left" = "left";
/** the role rises a beat after the name */
const SUB_LAG = 0.25;
/** Inter Tight 200's stem, as a fraction of its size: the stroke the hover
 *  drawings (HeroMorphs.tsx) are drawn with, so they match the letters */
const STEM = 0.034;
/** the height of a hover drawing's box, in its own units (one cap height) */
const MORPH_BOX = 140;
/** the name has the stage to itself for this long before the eruption */
const ERUPT_AFTER_MS = 900;

type Line = {
  fs: number;
  base: number;
  letters: { ch: string; x: number; x1: number; delay: number }[];
};
/** vTop: where the name's SVG starts, in photo px (0, or above the photo in a
 *  tall window); s: screen px per photo px when it was measured */
type Layout = Line & { sub: Line | null; tall: boolean; vTop: number; s: number };

/** how long a tapped letter stays turned into its drawing (touch has no hover) */
const MORPH_HOLD_MS = 2200;

/* Where a logo can sit on each letter, as fractions of the letter's advance
   box: the full top bar of B R F, the single stems of I, the two stems of N
   and U, the apex of A. Inter Tight 200 is thin, so a stem top is a ledge
   for balancing on, not a shelf. */
const LEDGES: Record<string, [number, number][]> = {
  B: [[0.08, 0.72]],
  R: [[0.08, 0.74]],
  I: [[0.32, 0.68]],
  A: [[0.42, 0.58]],
  N: [[0.1, 0.24], [0.76, 0.9]],
  F: [[0.1, 0.92]],
  U: [[0.1, 0.24], [0.76, 0.9]],
};

/** where to go from here (the hint's button); App's goTo(1) */
type Props = { active: boolean; onNext?: () => void };

export default function Hero({ active, onNext }: Props) {
  const section = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const probe = useRef<SVGTextElement>(null);
  const subProbe = useRef<SVGTextElement>(null);
  const spray = useRef<HTMLDivElement>(null);
  const engine = useRef<Eruption | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  /* logos that have cleared his hair come out in front of him (play mode) */
  const front = useRef<HTMLDivElement>(null);
  const ledges = useRef<Platform[]>([]);
  const name = profile.name.toUpperCase();
  const role = profile.role.toUpperCase();

  /* Lay the name out from the font's real metrics: fit its width, then hang
     its baseline off the crown of the head. Measured once the face has
     loaded (a fallback face would measure wrong), and again on resize,
     because the on-screen fit changes with the window's shape. */
  useEffect(() => {
    let dead = false;
    const measure = () => {
      const p = probe.current;
      const f = frame.current;
      const sec = section.current;
      if (dead || !p || !f || !sec) return;
      p.setAttribute("font-size", "100");
      /* first glyph's start to last glyph's end, not getComputedTextLength():
         Chrome counts the letter-spacing in that and WebKit does not, while
         every engine agrees on the glyph positions themselves */
      const w100 = p.getEndPositionOfChar(name.length - 1).x - p.getStartPositionOfChar(0).x;
      if (!w100) return;
      const s = f.clientWidth / PHOTO.w;
      /* how much of the photo is on screen, in its own units: the frame hangs
         from the bottom, so a window wider than about 2:1 loses the sky the
         name is set in (21:9 cut its top off, 32:9 and a short window with
         devtools docked lost the name and the role entirely) */
      const visH = sec.clientHeight / s;
      const visTop = PHOTO.h - visH;
      const target = Math.min(PHOTO.w * NAME_WIDTH, (sec.clientWidth * NAME_FIT) / s);
      /* the photo held narrower than cover-fit (Hero.css, a tall window) */
      const tall = f.clientWidth < (sec.clientHeight * PHOTO.w) / PHOTO.h - 1;
      /* below wherever the location rail actually ends: it sits lower on a
         tablet (9.5vh) than on a phone, and a fixed 104px let BRIAN FU run
         into it on an iPad mini held upright */
      const rail = sec.querySelector(".hx__rail--top span")?.getBoundingClientRect();
      const railBottom = rail && rail.height ? rail.bottom - sec.getBoundingClientRect().top + RAIL_GAP_PX : TALL_RAIL_CLEAR_PX;
      const skyTop = visTop + railBottom / s;
      /* Cover-fit, the name hangs off the crown (NAME_DROP), so its top is
         1 - NAME_DROP caps above it - and that must clear the rail. Never
         binds on a desktop; on a phone held sideways (390px tall) the name
         was set at 0.3 of the height and ran over the nav and the rail. */
      const fitsUnderRail = ((PHOTO.crownY - skyTop) / (1 - NAME_DROP) / CAP);
      const fs = Math.max(
        1,
        Math.min((100 * target) / w100, (NAME_MAX_CAP * visH) / CAP, tall ? Infinity : fitsUnderRail),
      );
      p.setAttribute("font-size", String(fs));
      const letters: Line["letters"] = [];
      for (let i = 0; i < name.length; i++) {
        if (name[i] === " ") continue;
        const x = p.getStartPositionOfChar(i).x;
        const x1 = p.getEndPositionOfChar(i).x;
        /* nearest the head rises first, as if it is coming out of it */
        const d = Math.abs(x + fs * 0.3 - PHOTO.crownX) / PHOTO.w;
        letters.push({ ch: name[i], x, x1, delay: 0.2 + d * 1.1 });
      }
      const clear = Math.max(NAME_TOP_CLEAR * visH, NAV_CLEAR_PX / s);
      const subFs = Math.max(fs * SUB_SIZE, SUB_MIN_PX / s);
      const blockH = fs * CAP + fs * SUB_GAP + subFs * CAP;
      const base = tall
        ? Math.max(skyTop, (skyTop + TALL_INTO_PHOTO) / 2 - blockH / 2) + fs * CAP
        : Math.max(PHOTO.crownY + fs * CAP * NAME_DROP, visTop + clear + fs * CAP);
      ledges.current = letters.flatMap((l) =>
        (LEDGES[l.ch] ?? [[0.1, 0.9]]).map(([a, b]) => ({
          x0: l.x + (l.x1 - l.x) * a,
          x1: l.x + (l.x1 - l.x) * b,
          y: base - fs * CAP,
        })),
      );
      /* the role: laid out the same way, under the name */
      let sub: Line | null = null;
      const sp = subProbe.current;
      if (sp) {
        const sfs = subFs;
        sp.setAttribute("font-size", String(sfs));
        const left = SUB_ALIGN === "left" && letters.length;
        sp.setAttribute("x", String(left ? letters[0].x : PHOTO.w / 2));
        sp.setAttribute("text-anchor", left ? "start" : "middle");
        const sbase = base + fs * SUB_GAP + sfs * CAP;
        const sl: Line["letters"] = [];
        for (let i = 0; i < role.length; i++) {
          if (role[i] === " ") continue;
          const x = sp.getStartPositionOfChar(i).x;
          const x1 = sp.getEndPositionOfChar(i).x;
          const d = Math.abs(x + sfs * 0.3 - PHOTO.crownX) / PHOTO.w;
          sl.push({ ch: role[i], x, x1, delay: 0.2 + SUB_LAG + d * 1.1 });
        }
        sub = { fs: sfs, base: sbase, letters: sl };
      }
      /* In a tall window the name is set in the painted sky ABOVE the photo,
         at negative photo y. It used to be drawn there by overflow from an
         SVG the size of the photo - outside its own box, through its
         drop-shadow filter - and iOS, which paints in tiles, kept dropping
         and redrawing it: BRIAN FU blinked on and off on an iPhone, Reduce
         Motion or not, worst under a finger (Brian, 2026-11-26; desktop
         WebKit paints differently and never showed it). The SVG now starts
         at the top of the section, so everything it draws is inside it. */
      const vTop = tall ? Math.min(0, Math.floor(visTop)) : 0;
      setLayout({ fs, base, letters, sub, tall, vTop, s });
    };
    /* ...and once more a couple of frames after every font is in: WebKit
       resolves fonts.load() before the SVG probe is laid out again in the
       new face, so its first measurement read the fallback's wider metrics
       and spread BRIAN FU about 4% wider than Chrome and Firefox
       (2026-11-25). The second pass costs nothing where the first was right. */
    const settle = () => requestAnimationFrame(() => requestAnimationFrame(measure));
    document.fonts.load('200 100px "Inter Tight"').then(() => {
      measure();
      settle();
    }, measure);
    void document.fonts.ready.then(settle);
    window.addEventListener("resize", measure);
    return () => {
      dead = true;
      window.removeEventListener("resize", measure);
    };
  }, [name, role]);

  /* The eruption engine lives as long as the hero does. Play mode: the
     logos come down onto the letters and his hair, and the cursor knocks
     them about (Brian's pick, 2026-11-25). */
  useEffect(() => {
    if (!spray.current || !front.current) return;
    const e = createEruption(spray.current, { front: front.current, platforms: () => ledges.current });
    engine.current = e;
    return () => {
      e.destroy();
      engine.current = null;
    };
  }, []);

  /* Arriving on the hero erupts; leaving stops throwing. Not under reduced
     motion, and not while a clean plate is being rendered for a clip. */
  const still = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.className.includes("is-framing-hero");
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    if (!active || still()) {
      e.stop();
      return;
    }
    const t = window.setTimeout(() => e.arrive(), ERUPT_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [active]);

  /* Touch has no hover, so a tap on a letter of the name is what turns it
     into its drawing (HeroMorphs.tsx) - for a moment, then it is a letter
     again. The letters ignore the pointer on touch (Hero.css: a stuck
     :hover), so the tap is matched to a letter here, by position. */
  const morphTimer = useRef(0);
  const morphAt = (x: number, y: number) => {
    const glyphs = section.current?.querySelectorAll<SVGGElement>(".hx__glyph--name") ?? [];
    let hit: SVGGElement | null = null;
    glyphs.forEach((g) => {
      const r = g.querySelector(".hx__glyphHit")?.getBoundingClientRect();
      if (r && x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 10 && y <= r.bottom + 10) hit = g;
    });
    glyphs.forEach((g) => g !== hit && g.classList.remove("is-morphed"));
    if (!hit) return;
    (hit as SVGGElement).classList.add("is-morphed");
    window.clearTimeout(morphTimer.current);
    const g: SVGGElement = hit;
    morphTimer.current = window.setTimeout(() => g.classList.remove("is-morphed"), MORPH_HOLD_MS);
  };
  useEffect(() => () => window.clearTimeout(morphTimer.current), []);

  /* A click anywhere on the hero keeps it erupting - except on a link. */
  const onPointerDown = (ev: React.PointerEvent) => {
    if ((ev.target as HTMLElement).closest("a, button")) return;
    if (ev.pointerType !== "mouse") morphAt(ev.clientX, ev.clientY);
    if (!active || still()) return;
    engine.current?.extend();
  };

  const cap = layout ? layout.fs * CAP : 0;
  /* the slots open from well above the name, wherever it is */
  const slotTop = Math.min(-2 * PHOTO.h, layout ? layout.base - 3 * layout.fs : 0);
  const scap = layout?.sub ? layout.sub.fs * CAP : 0;

  return (
    <section
      ref={section}
      className={`hx ${active ? "is-in" : ""} ${layout?.tall ? "hx--tall" : ""}`}
      onPointerDown={onPointerDown}
    >
      {/* The page's heading is App's <h1>, outside the sections, so it is
          there whichever section is on screen; the drawn name is decoration. */}

      <div className="hx__frame" ref={frame}>
        <img
          className="hx__layer hx__photo"
          src="/hero/background1.webp"
          /* level of detail: a 1x screen gets the 1672px original (210 KB),
             a Retina one the 3344px upscale (590 KB). Photo and head share
             srcset and sizes, so the browser always picks the same pair. */
          srcSet="/hero/background1-1x.webp 1672w, /hero/background1.webp 3344w"
          sizes="100vw"
          width={PHOTO.w}
          height={PHOTO.h}
          alt=""
          draggable={false}
        />

        {/* the logos: behind the name, coming out from behind the head */}
        <div className="hx__layer hx__spray" ref={spray} aria-hidden="true" />

        <svg
          className="hx__layer hx__name"
          viewBox={`0 ${layout?.vTop ?? 0} ${PHOTO.w} ${PHOTO.h - (layout?.vTop ?? 0)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          style={
            layout?.vTop
              ? { top: `${(layout.vTop * layout.s).toFixed(2)}px`, height: `calc(100% + ${(-layout.vTop * layout.s).toFixed(2)}px)` }
              : undefined
          }
        >
          <defs>
            {/* the slot each letter rises out of: nothing below the baseline */}
            <clipPath id="hx-slot">
              {/* from well above the photo: in a tall window the name sits in
                  the painted sky over it, at negative photo y */}
              <rect x={0} y={slotTop} width={PHOTO.w} height={Math.max(0, (layout ? layout.base + layout.fs * 0.03 : PHOTO.h) - slotTop)} />
            </clipPath>
            {/* the role is small enough to wash out over the sky; a tight,
                faint shadow lifts it without changing its colour */}
            <filter id="hx-sub-lift" x="-5%" y="-60%" width="110%" height="220%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="3" floodColor="#000" floodOpacity="0.45" />
            </filter>
            {/* and the role's slot, under the name's */}
            <clipPath id="hx-slot-sub">
              <rect x={0} y={slotTop} width={PHOTO.w} height={Math.max(0, (layout?.sub ? layout.sub.base + layout.sub.fs * 0.03 : PHOTO.h) - slotTop)} />
            </clipPath>
          </defs>
          {/* measures the name; never seen */}
          <text ref={probe} className="hx__letter hx__probe" x={PHOTO.w / 2} y={PHOTO.h / 2} textAnchor="middle">
            {name}
          </text>
          <text ref={subProbe} className="hx__letter hx__sub hx__probe" x={PHOTO.w / 2} y={PHOTO.h / 2} textAnchor="middle">
            {role}
          </text>
          {layout && (
            <g clipPath="url(#hx-slot)">
              {layout.letters.map((l, i) => {
                /* on hover each letter turns into a thing (HeroMorphs.tsx),
                   drawn in its own box scaled onto the letter; the rect is
                   the hit area, since a weight-200 stroke is too thin to find */
                const Morph = morphFor(l.ch);
                const k = cap / MORPH_BOX;
                return (
                  <g key={`${i}${l.ch}`} className="hx__glyph hx__glyph--name" data-cursor="hover">
                    <rect className="hx__glyphHit" x={l.x} y={layout.base - cap} width={l.x1 - l.x} height={cap} />
                    <text
                      className="hx__letter"
                      x={l.x}
                      y={layout.base}
                      fontSize={layout.fs}
                      style={{ "--d": `${l.delay.toFixed(3)}s`, "--rise": `${(cap * 1.08).toFixed(1)}px` } as CSSProperties}
                    >
                      {l.ch}
                    </text>
                    {Morph && (
                      <g
                        className="hxm"
                        transform={`translate(${((l.x + l.x1) / 2).toFixed(1)} ${layout.base.toFixed(1)}) scale(${k.toFixed(4)})`}
                        strokeWidth={((layout.fs * STEM) / k).toFixed(2)}
                      >
                        <g className="hxm__pop">
                          <Morph />
                        </g>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}
          {layout?.sub && (
            <g filter="url(#hx-sub-lift)">
            <g clipPath="url(#hx-slot-sub)">
              {layout.sub.letters.map((l, i) => (
                <g key={`${i}${l.ch}`} className="hx__glyph hx__glyph--sub" data-cursor="hover">
                  <rect className="hx__glyphHit" x={l.x} y={layout.sub!.base - scap} width={l.x1 - l.x} height={scap} />
                  <text
                    className="hx__letter hx__sub"
                    x={l.x}
                    y={layout.sub!.base}
                    fontSize={layout.sub!.fs}
                    style={{ "--d": `${l.delay.toFixed(3)}s`, "--rise": `${(scap * 1.08).toFixed(1)}px` } as CSSProperties}
                  >
                    {l.ch}
                  </text>
                </g>
              ))}
            </g>
            </g>
          )}
        </svg>

        {/* his head, cut from the same photo, back on top of the name */}
        <img
          className="hx__layer hx__head"
          src="/hero/background1-head.webp"
          srcSet="/hero/background1-head-1x.webp 1672w, /hero/background1-head.webp 3344w"
          sizes="100vw"
          width={PHOTO.w}
          height={PHOTO.h}
          alt=""
          draggable={false}
        />

        {/* marker on the print, over everything */}
        <HeroDoodles color={DOODLE} tall={!!layout?.tall} roleBottom={layout?.sub?.base} />

        {/* logos that have cleared his hair come out in front */}
        <div className="hx__layer hx__front" ref={front} aria-hidden="true" />
      </div>

      <div className="hx__rail hx__rail--top">
        <span>{profile.location}</span>
      </div>

      {/* How to move on. A first-time visitor (2026-11-26) was "a little
          lost" on the first screen: nothing said the page goes anywhere.
          Small, in the rails' own mono, bottom-left - the bottom centre is
          Brian's face - or, on a phone held upright, top-left on the
          location's line (Hero.css). The words follow the input (CSS: hover
          or not), and it is a button too, for anyone who would rather click
          than scroll. */}
      <button
        type="button"
        className="hx__hint"
        data-cursor="hover"
        tabIndex={active ? 0 : -1}
        onClick={onNext}
      >
        {/* Named by its own words (it used to be labelled "Go to the next
            section", which a voice-control user could not say from what is
            on screen); the hidden tail says where it goes. */}
        <span className="hx__hint--mouse">
          Scroll to explore <i aria-hidden="true">&darr;</i>
        </span>
        <span className="hx__hint--touch">
          Swipe up<span className="hx__hint-x"> to explore</span> <i aria-hidden="true">&uarr;</i>
        </span>
        <span className="visually-hidden"> (next section)</span>
      </button>

    </section>
  );
}
