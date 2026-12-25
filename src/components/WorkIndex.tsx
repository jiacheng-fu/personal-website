import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { projects, profile } from "../data/content";
import "./WorkIndex.css";
import { JS_ANIM } from "../lib/motionJs";

/* ---------------------------------------------------------------------------
   Selected work, as an index

   The previous version put the projects inside a 3D scene, which meant the
   work itself was competing with the furniture around it. This is the other
   way round: the titles ARE the composition, set at display size, and the
   only thing that moves is the selection.

   One row is always selected - there is no empty state - so the panel on the
   right never sits blank waiting to be hovered. Pointer and focus both drive
   the same selection, which is what makes it work on a trackpad and on a
   keyboard without two separate code paths.
   --------------------------------------------------------------------------- */

const ease = [0.16, 1, 0.3, 1] as const;
const pad = (n: number) => String(n + 1).padStart(2, "0");

export default function WorkIndex({
  active,
  near = false,
  handed = false,
  lifting = false,
}: {
  active: boolean;
  /** this section or the one before it is on screen: fetch the first reel */
  near?: boolean;
  /** Arrived via the terminal handoff, which has already flown the titles into
   *  position and is cross-fading off them. Replaying the row entrance under
   *  that puts moving text behind still text - the "jar" at the join. The rows
   *  therefore arrive already placed, and everything around them animates in. */
  handed?: boolean;
  /** The handoff has borrowed these titles to fly them back into the machine,
   *  so the index must not also be drawing them. A PROP and not a class added
   *  from outside: this className is built from state, and React rewrites the
   *  whole attribute on every render - an imperative class on it survives
   *  exactly until the next one, which is why both titles were on screen. */
  lifting?: boolean;
}) {
  const reduce = useReducedMotion();
  /* The first project's reel and poster are not asked for until the visitor
     is one section away (or lands here). `autoPlay` overrides preload="none",
     so the clip - 3.7 MB - used to download behind the hero for everyone,
     including a phone that never got this far. Once warm, it stays. */
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (near || active) setWarm(true);
  }, [near, active]);
  const [i, setI] = useState(0);
  const shown = projects[i];
  const media = !!(shown.reel.clip || shown.reel.still);

  /* Leaving and coming back should replay the reveal from the top rather than
     resuming wherever the pointer happened to leave it. */
  useEffect(() => {
    if (!active) setI(0);
  }, [active]);

  const on = active || reduce;

  /* The reel plays only while it can be seen. Chrome already holds a muted
     autoplaying video that is off screen; Firefox does not, and there the
     first project's reel looped - a 1080p decode - from the moment the site
     loaded, under whichever section was actually on screen. This says it for
     every browser: off screen it is paused where it is, and it carries on
     from there when any of it comes back into view. */
  const reel = useRef<HTMLVideoElement>(null);
  const clip = reduce ? undefined : shown.reel.clip;
  useEffect(() => {
    const v = reel.current;
    if (!v || !clip || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, [clip, warm]);

  return (
    <div className={`section shell wx ${handed ? "is-handed" : ""} ${lifting ? "is-lifting" : ""}`}>
      <motion.h2
        {...JS_ANIM}
        className="wx__label"
        initial={{ opacity: 0, y: 12 }}
        animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        transition={{ duration: handed ? 0.85 : 0.7, ease, delay: handed ? 0.25 : 0 }}
      >
        Selected work
      </motion.h2>

      <div className="wx__body">
        <ol className="wx__list">
          {projects.map((p, n) => (
            <motion.li
              {...JS_ANIM}
              key={p.title}
              initial={handed ? false : { opacity: 0, y: 26 }}
              animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
              transition={
                handed
                  ? { duration: 0 }
                  : { duration: 0.75, ease, delay: on ? 0.12 + n * 0.08 : 0 }
              }
            >
              <button
                type="button"
                className={`wx__row ${n === i ? "is-on" : ""}`}
                data-cursor="hover"
                aria-current={n === i}
                onMouseEnter={() => setI(n)}
                onFocus={() => setI(n)}
                /* With a mouse, hover selects and a click opens the project:
                   its write-up on this site where it has one, else the repo.
                   A phone has no hover: there a tap is the selection, and the
                   links are on the card (Brian, 2026-11-25: tapping a project
                   "sends you straight to github"). */
                onClick={() => {
                  if (!window.matchMedia("(hover: hover)").matches) setI(n);
                  else if (p.writeup) window.location.assign(p.writeup);
                  else window.open(p.repo, "_blank", "noopener");
                }}
              >
                <span className="wx__num">{pad(n)}</span>
                <span className="wx__title">{p.title}</span>
                <span className="wx__rule" aria-hidden="true" />
                <span className="wx__yr">{p.years}</span>
              </button>
            </motion.li>
          ))}
        </ol>

        <div className="wx__detail">
          {/* The selected number, blown up and pushed almost all the way back.
              It is the only thing that tells you WHERE you are once the rows
              scroll out of the corner of your eye. */}
          {media && !warm ? (
            <div className="wx__frame" aria-hidden="true">
              <span className="wx__frameNum">{pad(i)}</span>
            </div>
          ) : media ? (
            <div className="wx__frame" aria-hidden="true">
              {/* `key` on the element, not just the parent: without it React
                  reuses the same <video> node across projects and the browser
                  keeps showing the previous clip's last decoded frame until
                  the new source buffers. */}
              {shown.reel.clip && !reduce ? (
                <video
                  ref={reel}
                  key={shown.reel.clip}
                  className="wx__media"
                  src={shown.reel.clip}
                  poster={shown.reel.poster ?? shown.reel.still}
                  autoPlay
                  muted
                  loop
                  playsInline
                  /* Nothing is fetched until the project is actually selected,
                     so landing on the section costs one still, not four clips. */
                  preload="none"
                />
              ) : (
                <img key={shown.reel.still} className="wx__media" src={shown.reel.still} alt="" />
              )}
              <span className="wx__frameNum">{pad(i)}</span>
            </div>
          ) : (
            /* No footage for this one. The numeral is the honest fallback -
               it says "nothing to show yet" without a broken black rectangle. */
            <span className="wx__ghost" aria-hidden="true">{pad(i)}</span>
          )}

          {/* A CSS entrance, keyed so each project's card plays it once.
              It was Motion's AnimatePresence (fade the old card out, then the
              new one in), whose last frame in WebKit - every iPhone browser -
              snapped back: the old copy flashed up again before it went, and
              the new one vanished for a frame as it landed. Brian saw it as
              the text "showing up, disappearing, then appearing again"
              (2026-11-26). */}
            <div key={shown.title} className={`wx__card ${reduce ? "" : "is-entering"}`}>
              <p className="wx__yr wx__yr--card">{shown.years}</p>
              <p className="wx__blurb">{shown.blurb}</p>
              <ul className="wx__stack">
                {shown.stack.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              {/* a longer account of the project, on this site, for the ones that have one */}
              {shown.writeup && (
                <a className="wx__repo wx__repo--lead" href={shown.writeup} data-cursor="hover">
                  Write-up
                  <span aria-hidden="true">&rarr;</span>
                </a>
              )}
              <a
                className="wx__repo"
                href={shown.repo}
                target="_blank"
                rel="noreferrer"
                data-cursor="hover"
              >
                View repository
                <span aria-hidden="true">&#8599;</span>
              </a>
            </div>
        </div>
      </div>

      <motion.p
        {...JS_ANIM}
        className="wx__aside"
        initial={{ opacity: 0 }}
        animate={on ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.8, ease, delay: on ? (handed ? 0.5 : 0.5) : 0 }}
      >
        All of it is on{" "}
        <a href={profile.github} target="_blank" rel="noreferrer" data-cursor="hover">
          GitHub
        </a>
        . <span className="dim">I&rsquo;d rather show you one that works.</span>
      </motion.p>
    </div>
  );
}
