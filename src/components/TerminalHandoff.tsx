import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { setNavLocked } from "../lib/transitions";
import { driveOnScreen, glassOf, machineOnScreen, markup, mix, place, redraw, type Stand } from "../lib/machineShape";
import { EJECT } from "./WorkDisks";
import "./TerminalHandoff.css";

/* ---------------------------------------------------------------------------
   RAG <-> Projects: the terminal hands off

   DOWN. The machine is asked for the work: the prompt types `ls ~/work` and
   the names print. Then the computer itself slides across and changes shape
   into the one on the next page - the monitor widens, the keyboard folds into
   a disk drive - while the paper turns into that room and the names lift off
   the glass and land on the disks.

   UP. The disk comes out, the names leave the labels, and the computer goes
   back to what it was. You return to the same terminal with the session still
   on it, and a NEW command is entered that starts the archive up again.

   No clip and no blackout: the computer is one drawing with movable parts
   (lib/machineShape.ts), redrawn every frame. The page itself is swapped
   underneath while the room's colour covers it.

   THE NAMES
   Font-family cannot be interpolated, so each name renders TWICE - mono and
   serif - stacked at one origin and cross-faded. Both layers carry the FINAL
   size and the wrapper scales up from monoSize/serifSize, so the mono layer
   measures its true terminal size at rest and genuinely grows. Scaling the
   wrapper keeps it off the layout path.
   --------------------------------------------------------------------------- */

export type HandoffHandle = {
  /** Down: play the handoff. Resolves when the page may land on projects. */
  run: () => Promise<void>;
  /** Up: play the whole scene, landing the page on the machine. */
  runBack: () => Promise<void>;
  /** Down: fade the held frame away once the index has painted under it. */
  hide: () => void;
};

/* down: type -> print (at the terminal) -> fly (to the index)
   up:   out (on the index) -> back (to the terminal) -> type the new command */
type Phase = "idle" | "type" | "print" | "fly" | "out" | "back";

const CMD_DOWN = "ls ~/work";
const CMD_BACK = "./ragsetup.py";
/* Fallbacks only. The real size, line and face are read off the machine's
   glass every run (see `glassType`): the glass sits inside CSS transforms
   whose scale changes with the window, so a fixed 13px printed `ls ~/work`
   visibly smaller than the session it was typed into, in another font, and
   the scroll - applied INSIDE the scaled glass - came up short, so the names
   printed over text that had not moved out of their way (Brian, 2026-11-25). */
const MONO = 13;
const LINE = MONO * 1.9;

type TermType = { mono: number; line: number; family: string; scale: number };

/** The glass's on-screen text size, line pitch and face, and its scale. */
function glassType(glass: HTMLElement): TermType {
  const scale = glass.getBoundingClientRect().width / (glass.offsetWidth || 1) || 1;
  const sample = document.querySelector<HTMLElement>(
    ".a2-prompt input, .a2-prompt, .a2-boot__line, .a2-speech__text, .a2-perf__query",
  );
  const cs = sample ? getComputedStyle(sample) : null;
  const fs = cs ? parseFloat(cs.fontSize) : NaN;
  const lh = cs ? parseFloat(cs.lineHeight) : NaN;
  if (!cs || !fs) return { mono: MONO, line: LINE, family: "", scale };
  return {
    mono: fs * scale,
    line: (lh || fs * 1.32) * scale,
    family: cs.fontFamily,
    scale,
  };
}

/* Seconds.

   Typing is priced PER CHARACTER rather than given a fixed slot: a flat
   duration made `ls ~/work` rattle out at 40ms a key and would have made the
   much longer command coming back rattle out even faster. At ~105ms it reads
   as someone actually typing, and both commands take as long as their own
   length says they should. */
const T = {
  perChar: 0.105,
  /** names print, staggered */
  print: 0.62,
  /** the output is left up to be read before anything moves */
  hold: 0.6,
  /** the session clears off the glass, leaving the names, before anything moves */
  clear: 0.2,
  /** the computer changing shape and place */
  morph: 1.7,
  /** keep in step with the transform duration in the stylesheet */
  fly: 1.2,
  tail: 0.24,
};
/** ease in quickly, settle slowly */
const glide = (t: number) => (t < 0.38 ? 0.38 * (t / 0.38) ** 2.6 : 1 - 0.62 * ((1 - t) / 0.62) ** 3.35);
/** even at both ends: the room opening and closing */
const swell = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
const typeDur = (t: string) => t.length * T.perChar;

type Line = {
  label: string;
  /** where the terminal prints it */
  termX: number;
  termY: number;
  /** where the index sets it */
  idxX: number;
  idxY: number;
  /** mono size / serif size */
  scale0: number;
  /** the serif size */
  size: number;
  /** set on its side (data-rot on the title), in degrees */
  rot: number;
  /** the landed title's own face, ink and measure */
  look: React.CSSProperties;
};

/** The same measure the nav lands on, so our arithmetic and its scroll agree. */
const panelTop = (i: number) => {
  const el = document.querySelectorAll<HTMLElement>(".panel")[i];
  return el ? el.offsetTop : i * window.innerHeight;
};

/** Where a rect will be once the page has scrolled to `landAt`. */
const afterScroll = (r: DOMRect, landAt: number) => ({
  x: r.left,
  y: r.top + window.scrollY - landAt,
});

const TerminalHandoff = forwardRef<HandoffHandle>(function TerminalHandoff(_, ref) {
  const host = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [dir, setDir] = useState<"down" | "up">("down");
  const [phase, setPhase] = useState<Phase>("idle");
  /* Is the machine actually on screen yet? Going up it is not: the page has
     not scrolled, so anything drawn at the glass's landed position would be
     floating over the projects section. The prompt used to appear there from
     the first frame - green text over a black page, before the room existed. */
  const [revealed, setRevealed] = useState(false);
  const [term, setTerm] = useState<TermType>({ mono: MONO, line: LINE, family: "", scale: 1 });
  const timers = useRef<number[]>([]);

  const at = (s: number, fn: () => void) =>
    timers.current.push(window.setTimeout(fn, s * 1000));
  const clearAll = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  /* Put everything back exactly as found. Called at the START of a run too:
     a gesture during a half-played scene used to leave its timers running
     against a section that had already gone, which is what made the animation
     "break" rather than simply restart. */
  const layer = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const root = () => document.documentElement;
  const [app, setApp] = useState<Element | null>(null);
  useEffect(() => setApp(document.querySelector(".app")), []);

  /** Draw the computer going from one shape to another, in place of the real ones. */
  const morph = (from: Stand, to: Stand, toDrive: boolean, rehearse = false) => {
    const el = layer.current;
    const svg = el?.querySelector("svg"), glass = el?.querySelector<HTMLElement>(".morph__glass");
    const cam = el?.querySelector<HTMLElement>(".morph__cam");
    if (!el || !svg || !glass || !cam) return;
    /* Overlapping, the way a product shot is timed: the computer sets off, its
       shape follows a beat later, and it settles long and soft. Going back the
       shape leads, so the keys are out before it stops. */
    const part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
    const span = (t: number, a: number, b: number) => glide(part(t, a, b));
    const draw = (t: number) => {
      const go = span(t, 0, 1), k = toDrive ? span(t, 0.12, 1) : span(t, 0, 0.92);
      const at = (a: number, b: number) => a + (b - a) * go;
      const lift = Math.sin(Math.PI * go);
      const s = at(from.s, to.s) * (1 + 0.035 * lift);
      const cx = at(from.x + from.s * 350, to.x + to.s * 350), cy = at(from.y + from.s * 300, to.y + to.s * 300);
      const g = place(mix(from.shape, to.shape, k), cx - 350 * s, cy - 300 * s - 0.022 * window.innerHeight * lift, s);
      const q = glassOf(g);
      redraw(svg, g, toDrive ? k : 1 - k);
      cam.style.transformOrigin = `${cx}px ${cy}px`;
      cam.style.transform = `rotate(${(toDrive ? 1 : -1) * 1.4 * lift}deg)`;
      glass.style.cssText = `transform:translate(${q.x}px,${q.y}px);width:${q.w}px;height:${q.h}px;border-radius:${8 * g.scale[2]}px`;
      /* the room's colour opens from behind the computer, and closes behind it */
      const far = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy)) + 2;
      const open = toDrive ? swell(part(t, 0.02, 0.62)) : 1 - swell(part(t, 0.3, 0.95));
      /* the nav is over the room or over the paper: light or dark type */
      if (!rehearse) root().dataset.ink = Math.hypot(window.innerWidth * 0.86 - cx, cy) < open * far || (!toDrive && t < 0.3) ? "light" : "dark";
      room.style.clipPath = `circle(${open * far}px at ${cx}px ${cy}px)`;
    };
    const room = el.querySelector<HTMLElement>(".morph__room")!;
    svg.innerHTML = markup(place(from.shape, from.x, from.y, from.s), toDrive ? 0 : 1);
    /* The first time a browser draws all this it stops to prepare it, and that
       cost two dropped frames right as the computer set off. So it is drawn
       once beforehand, too faint to see, while the command is being typed. */
    if (rehearse) {
      el.classList.add("is-on", "is-warm");
      const first = performance.now();
      const warm = (now: number) => {
        const t = (now - first) / 500;
        if (t >= 1) return el.classList.remove("is-on", "is-warm");
        draw(t * 0.5);
        frame.current = requestAnimationFrame(warm);
      };
      frame.current = requestAnimationFrame(warm);
      return;
    }
    draw(0);
    el.classList.add("is-on");
    root().dataset.morph = toDrive ? "down" : "up";
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / (T.morph * 1000)));
      draw(t);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const endMorph = () => {
    cancelAnimationFrame(frame.current);
    layer.current?.classList.remove("is-on", "is-off", "is-warm");
    delete root().dataset.morph;
    delete root().dataset.disks;
  };

  const reset = (h: HTMLDivElement) => {
    clearAll();
    endMorph();
    setNavLocked(false);
    delete root().dataset.ink;
    h.classList.remove("is-on", "is-clear", "is-landed", "is-out", "is-back");
    const rag = document.querySelector<HTMLElement>(".rag");
    rag?.classList.remove("is-handoff", "is-continuing", "is-emptied", "is-scrolled", "is-cleared");
    document.documentElement.style.removeProperty("--handoff-scroll");
    document.documentElement.style.removeProperty("--handoff-scroll-screen");
    setPhase("idle");
    setRevealed(false);
    setLines(null);
  };

  /** Both ends of the journey, in viewport coordinates the overlay can use.
   *
   *  Which end needs converting is the whole subtlety, and it was worth a bug:
   *  a rect is only usable as-is if that thing is ON SCREEN NOW. Going down the
   *  machine is in front of us and the index is a screen below, so the index is
   *  the one to project forward. Going up it is the other way round - and the
   *  scene scrolls the page itself before revealing anything, so there the
   *  glass is the projected one. Getting this backwards printed the output a
   *  full viewport above the fold, where it was typed, held and flown in from
   *  somewhere nobody could see. */
  const measure = (dir: "down" | "up") => {
    const glassEl = document.querySelector<HTMLElement>(".a2m__screen");
    /* The live prompt is where a person would actually be typing, so it is
       what the typed command is anchored to. Falling back to a fraction of the
       glass keeps the scene working while the machine is still booting and the
       prompt has not been drawn yet. */
    const promptEl = document.querySelector(".a2-prompt");
    const titles = [...document.querySelectorAll<HTMLElement>("[data-handoff-title]")];
    if (!glassEl || !titles.length) return null;

    const down = dir === "down";
    const tt = glassType(glassEl);
    setTerm(tt);
    const LINE = tt.line;
    const landAt = panelTop(down ? 3 : 2);
    const gr = glassEl.getBoundingClientRect();
    const g = down ? { x: gr.left, y: gr.top } : afterScroll(gr, landAt);

    /* Where the output lands, in the terminal's own coordinates.
    
       The handoff used to wipe the glass and type onto a blank screen a third
       of the way down it, which is the one thing a terminal never does - the
       session was simply gone, and `ls ~/work` arrived in a void. Now the
       command is typed AT the prompt, on top of whatever the machine already
       had on it, and the four names print underneath. There is no room
       underneath, of course; that is what the scroll is for. */
    const pr = down ? promptEl?.getBoundingClientRect() : null;
    /* Down: anchored to the live prompt, because the session is still on the
       glass and the command has to land on the line the cursor is really on.
    
       Up: NOT anchored to it. There the overlay redraws the whole session from
       scratch on a blank glass and then types a NEW command underneath the
       output - anchoring to the prompt put that new line below the prompt,
       which on this machine is the status bar. It keeps the original placement,
       a third of the way down, which leaves room under the output for the
       command that follows it. */
    const anchor = pr
      ? { x: pr.left, y: pr.top }
      : {
          x: g.x + gr.width * 0.055,
          y: g.y + gr.height * 0.32 + (titles.length - 1) * LINE,
        };

    return titles.map((el, i) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      const rot = Number(el.dataset.rot ?? 0);
      /* The label is tilted with its disk, and the rect is the box AROUND the
         tilted text: find the text's own top-left corner from its middle. */
      const a = (rot * Math.PI) / 180, w = el.offsetWidth / 2, hh = el.offsetHeight / 2;
      const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      const t = { x: mid.x - w * Math.cos(a) + hh * Math.sin(a), y: mid.y - w * Math.sin(a) - hh * Math.cos(a) };
      if (down) t.y += window.scrollY - landAt;
      return {
        label: el.textContent ?? "",
        termX: anchor.x,
        /* the last name comes to rest on the line the prompt was on, so the
           output fills the space the session just scrolled out of */
        termY: anchor.y - (titles.length - 1 - i) * LINE,
        idxX: t.x,
        idxY: t.y,
        scale0: tt.mono / size,
        size,
        rot,
        look: {
          fontFamily: cs.fontFamily,
          fontWeight: cs.fontWeight,
          letterSpacing: cs.letterSpacing,
          lineHeight: cs.lineHeight,
          width: el.offsetWidth,
          padding: cs.padding,
          textAlign: cs.textAlign as never,
          textWrap: cs.textWrap as never,
          whiteSpace: "normal",
        },
      } as Line;
    });
  };

  useImperativeHandle(ref, () => ({
    /* ------------------------------- DOWN ------------------------------- */
    run() {
      const h = host.current;
      if (!h) return Promise.resolve();
      /* a boot still typing finishes now, so there is a prompt to type on and
         nothing left printing under the command (RagSection, rag:handoff) */
      window.dispatchEvent(new Event("rag:handoff"));
      const next = measure("down");
      if (!next) return Promise.resolve();
      const gt = glassType(document.querySelector<HTMLElement>(".a2m__screen")!);

      /* reset() FIRST - it is a full teardown and removes `is-handoff` among
         everything else, so clearing the glass before it just had the glass
         un-cleared a line later, and the boot menu sat under the command being
         typed over it. */
      reset(h);
      setNavLocked(true);

      /* Going down the glass is NOT cleared. The session stays exactly where
         it was and the command is typed at the foot of it, because that is
         what typing into a terminal looks like; only the live prompt itself
         goes, and only because the overlay is about to draw one in its place.
         The scroll distance is published as a custom property so the section's
         own stylesheet can move the content and the overlay can move its
         command by the same amount. */
      const ragEl = document.querySelector<HTMLElement>(".rag");
      /* On the ROOT, not on `.rag`. The overlay is a fixed layer at the top of
         the document and not a descendant of the section, so a property set on
         the section never reaches it - the command lost its offset, was drawn
         four lines high and typed itself straight through the boot menu. Both
         subtrees read it from here. */
      /* Two lengths for one scroll: the session moves INSIDE the scaled
         glass, so it gets the output's height in the glass's own pixels; the
         overlay's command moves on the page, so it gets screen pixels. */
      document.documentElement.style.setProperty(
        "--handoff-scroll",
        `${(next.length * gt.line) / gt.scale}px`
      );
      document.documentElement.style.setProperty(
        "--handoff-scroll-screen",
        `${next.length * gt.line}px`
      );
      ragEl?.classList.add("is-continuing");
      /* An answer still being played out keeps growing under the command
         (more lines, the acts changing), so that session is cleared instead. */
      if (ragEl?.hasAttribute("data-busy")) ragEl.classList.add("is-cleared");

      setDir("down");
      setLines(next);
      setRevealed(true); // the machine is right there in front of us
      setPhase("type");
      h.classList.add("is-on");

      const tt = typeDur(CMD_DOWN);
      at(0.15, () => {
        const a = machineOnScreen(), b = driveOnScreen(window.scrollY - panelTop(3));
        if (a && b) morph(a, b, true, true);
      });
      at(tt, () => {
        /* Enter. The session slides up by exactly the height of the output
           about to be printed, the top of it clipped away by the tube, and the
           names arrive in the space it left. */
        ragEl?.classList.add("is-scrolled");
        setPhase("print");
      });
      const go = tt + T.print + T.hold;
      at(go, () => {
        ragEl?.classList.add("is-emptied");
        h.classList.add("is-clear");
      });
      at(go + T.clear, () => {
        const landAt = panelTop(3);
        const a = machineOnScreen(), b = driveOnScreen(window.scrollY - landAt);
        root().dataset.disks = "away";
        if (a && b) morph(a, b, true);
        setPhase("fly");
      });
      /* the room covers the page: swap the page under it, and let the disks up */
      at(go + T.clear + T.morph * 0.62 + 0.03, () => {
        window.scrollTo(0, panelTop(3));
        layer.current?.classList.add("is-off");
        delete root().dataset.disks;
      });
      at(go + T.clear + 1.12, () => h.classList.add("is-landed"));
      return new Promise<void>((res) => at(go + T.clear + Math.max(T.morph, T.fly + 0.06 * next.length) + 0.12, res));
    },

    hide() {
      const h = host.current;
      if (!h) return;
      /* Everything drawn here is exactly on top of the real thing by now, so
         there is nothing to fade: take it away. reset() also frees the nav. */
      reset(h);
    },

    /* -------------------------------- UP -------------------------------- */
    runBack() {
      const h = host.current;
      if (!h) return Promise.resolve();
      const next = measure("up");
      if (!next) return Promise.resolve();

      reset(h);
      setNavLocked(true);
      /* Coming back the overlay IS the screen - it redraws the whole session
         from scratch over a machine that is not there yet - so here the real
         glass does stay blanked. */
      document.querySelector(".rag")?.classList.add("is-handoff");
      setDir("up");
      setLines(next);
      setPhase("out"); // standing on the labels, exactly as drawn
      h.classList.add("is-back", "is-landed");
      window.dispatchEvent(new Event(EJECT));

      const tb = typeDur(CMD_BACK);
      const go = 0.5; // the disk is back in the box
      const swap = go + T.morph * 0.28;
      const home = go + Math.max(T.morph, T.fly + 0.06 * next.length) + 0.1;
      /* This promise covers the ENTIRE scene. The nav keeps its lock only
         until the gate resolves, and a gesture accepted halfway skipped a
         section and left this playing against a page that had moved on. */
      return new Promise<void>((res) => {
        at(go, () => {
          const a = driveOnScreen(), b = machineOnScreen(window.scrollY - panelTop(2));
          if (a && b) morph(a, b, false);
          layer.current?.classList.add("is-off"); // the real room is still behind the disks
          root().dataset.disks = "away";
          h.classList.add("is-on");
          h.classList.remove("is-landed");
          setPhase("back");
        });
        /* the disks are gone: the same room, painted here, takes over while the
           page is swapped, then closes behind the computer */
        at(swap, () => {
          layer.current?.classList.remove("is-off");
          window.scrollTo(0, panelTop(2));
        });
        at(home, () => {
          endMorph();
          setRevealed(true);
          setPhase("type");
        });
        at(home + tb + 0.34, () => {
          h.classList.add("is-out");
          document.querySelector(".rag")?.classList.remove("is-handoff");
        });
        /* Resolve BEFORE tearing down: reset() clears every pending timer. */
        at(home + tb + 0.78, res);
        at(home + tb + 1.0, () => reset(h));
      });
    },

  }));

  const back = dir === "up";
  /* One vocabulary for both directions:
       at the terminal   = held small and mono, in the glass
       at the index      = full size, serif, on the page
     Down runs term -> idx; up runs idx -> term. */
  const atTerm = phase !== "fly" && phase !== "out";
  const serifInk = phase === "fly" || phase === "out";
  const moving = phase === "fly" || phase === "back";
  const linesVisible = back ? phase !== "idle" : phase === "print" || phase === "fly";

  const cmdText = back ? CMD_BACK : CMD_DOWN;
  const typing = phase === "type";

  return (
    <>
    {/* under the nav and the dots, which stay where they are throughout */}
    {app && createPortal(
      <div className="morph" ref={layer} aria-hidden="true">
        <div className="morph__room" />
        <div className="morph__cam">
          <svg />
          <div className="morph__glass" />
        </div>
      </div>,
      app,
    )}
    <div
      className="handoff"
      ref={host}
      aria-hidden
      style={
        {
          ["--ho-mono" as string]: `${term.mono}px`,
          ...(term.family ? { ["--ho-family" as string]: term.family } : {}),
        } as React.CSSProperties
      }
    >
      {lines && (
        <>
          {/* Coming back up, the command from last time is still in the
              scrollback above the new one. */}
          {back && (
            <div
              className={`handoff__cmd is-done ${revealed ? "is-in" : ""}`}
              style={{ left: lines[0].termX, top: lines[0].termY - term.mono * 2.6 }}
            >
              <span className="handoff__caret">]</span>
              <span className="handoff__typed handoff__typed--static">{CMD_DOWN}</span>
            </div>
          )}

          <div
            className={`handoff__cmd ${typing ? "" : "is-done"} ${
              back ? (!revealed ? "is-hidden" : typing ? "is-in" : "is-pending") : ""
            } ${!back && typing ? "is-unscrolled" : ""}`}
            style={{
              left: lines[0].termX,
              /* Down: one line above the first name, which after the scroll is
                 four lines above where the prompt was. While it is still being
                 typed `is-unscrolled` holds it down at the prompt, so the
                 command is typed where the cursor really is and then rides up
                 with the rest of the session. */
              top: back
                ? lines[lines.length - 1].termY + term.mono * 2.4
                : lines[0].termY - term.line,
            }}
          >
            <span className="handoff__caret">]</span>
            <span
              className="handoff__typed"
              style={
                {
                  ["--cmd-len" as string]: `${cmdText.length}`,
                  ["--type-dur" as string]: `${typeDur(cmdText)}s`,
                } as React.CSSProperties
              }
            >
              {cmdText}
            </span>
            <span className="handoff__cursor" />
          </div>

          {lines.map((l, i) => (
            <div
              key={l.label}
              className={`handoff__line ${linesVisible ? "is-in" : ""} ${
                moving ? "is-moving" : ""
              } ${serifInk ? "is-serif" : "is-mono"}`}
              style={{
                /* Positioned at the INDEX and transformed back to the glass, so
                   whichever direction is running, the page-side end is the one
                   that needs no arithmetic and lands exactly. */
                left: l.idxX,
                top: l.idxY,
                fontSize: l.size,
                transform: atTerm
                  ? `translate3d(${l.termX - l.idxX}px, ${l.termY - l.idxY}px, 0) rotate(0deg) scale(${l.scale0})`
                  : `translate3d(0,0,0) rotate(${l.rot}deg) scale(1)`,
                transitionDelay: `${(moving ? 0.06 : 0.11) * (back ? lines.length - 1 - i : i)}s`,
              }}
            >
              <span className="handoff__mono" style={{ transitionDelay: phase === "fly" ? `${0.16 + 0.06 * i}s` : undefined }}>{l.label}</span>
              <span className="handoff__serif" style={{ ...l.look, transitionDelay: phase === "fly" ? `${0.06 + 0.06 * i}s` : undefined, ["--late" as string]: `${0.06 * i}s` }}>{l.label}</span>
            </div>
          ))}
        </>
      )}
    </div>
    </>
  );
});

export default TerminalHandoff;
