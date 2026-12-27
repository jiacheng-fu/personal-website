import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "motion/react";
import { projects } from "../data/content";
import { DRIVE, markup } from "../lib/machineShape";
import { DiskFace, diskColor } from "./diskArt";
import "./WorkDisks.css";

/* ---------------------------------------------------------------------------
   Selected work, on disk

   The machine one section up lists the work; here is the same machine with a
   drive, and the work on disks beside it. Pick one: it goes into the drive,
   the last one comes back out to its place, and the reel plays on the glass.

   Coming from the machine or going back to it, the computer itself changes
   shape and the names fly between its screen and these labels
   (TerminalHandoff.tsx). It finds the labels by [data-handoff-title], and
   html[data-morph] is on while it is drawing the computer in place of ours.
   --------------------------------------------------------------------------- */

const PER_BOX = 8;
const TILT = [-3, 2, -1.5, 3, 2.5, -2, 1.5, -2.5];
/** Sent by the handoff before it leaves: the disk comes out of the drive. */
export const EJECT = "work:eject";
const SHELL = markup(DRIVE, 1);

export default function WorkDisks({ active, near = false, handed = false }: {
  active: boolean;
  /** this section or the one before it is on screen: have the first reel ready */
  near?: boolean;
  /** arrived through the handoff, which has already put the names on the disks */
  handed?: boolean;
}) {
  const reduce = !!useReducedMotion();
  const [i, setI] = useState(-1); // the disk in the drive
  const [box, setBox] = useState(0);
  const [loading, setLoading] = useState(false);
  const disks = useRef<(HTMLButtonElement | null)[]>([]);
  const slot = useRef<HTMLDivElement>(null);
  const reel = useRef<HTMLVideoElement>(null);
  const timer = useRef(0);
  const from = useRef(handed);
  from.current = handed;
  const boxes = Math.ceil(projects.length / PER_BOX);
  const p = projects[Math.max(i, 0)];

  const fly = (n: number, into: boolean) => {
    const el = disks.current[n], to = slot.current?.getBoundingClientRect();
    if (!el || !to || reduce) return;
    el.getAnimations().forEach((a) => a.cancel());
    const r = el.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (r.left + r.width / 2), dy = to.top + to.height / 2 - (r.top + r.height / 2);
    const s = (to.width * 0.94) / el.offsetWidth;
    /* `visibility` because the disk in the drive is hidden in the box */
    const home = { transform: `rotate(${TILT[n % PER_BOX]}deg)`, visibility: "visible" };
    const under = { transform: `translate(${dx}px, ${dy + r.height * 0.55}px) scale(${s}, ${s * 0.5})`, visibility: "visible" };
    const gone = { transform: `translate(${dx}px, ${dy}px) scale(${s}, 0.03)`, visibility: "visible" };
    const li = el.parentElement!;
    li.style.zIndex = into ? "3" : "2"; // over its neighbours on the way
    const flight = el.animate(into ? [home, { ...under, offset: 0.68 }, gone] : [gone, { ...under, offset: 0.32 }, home], {
      duration: into ? 720 : 560,
      easing: "cubic-bezier(0.45, 0.05, 0.25, 1)",
    });
    flight.onfinish = () => { li.style.zIndex = ""; };
  };

  const pick = (n: number) => {
    if (n === i) return;
    if (i >= 0) fly(i, false);
    fly(n, true);
    setI(n);
    setLoading(!reduce);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLoading(false), 1050);
  };
  const now = useRef({ i, pick, fly });
  now.current = { i, pick, fly };

  /* Every arrival starts with the disks in the box and loads the first one. */
  useEffect(() => {
    setLoading(false);
    if (!active) {
      setI(-1);
      setBox(0);
      return;
    }
    const t = window.setTimeout(() => now.current.pick(0), reduce ? 0 : from.current ? 380 : 650);
    const eject = () => {
      window.clearTimeout(t);
      window.clearTimeout(timer.current);
      if (now.current.i >= 0) now.current.fly(now.current.i, false);
      setLoading(false);
      setI(-1);
    };
    window.addEventListener(EJECT, eject);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(timer.current);
      window.removeEventListener(EJECT, eject);
    };
  }, [active, reduce]);

  /* The reel plays only while it can be seen (Firefox decodes a muted loop
     off screen; Chrome does not). */
  const clip = reduce ? undefined : p.reel.clip;
  const playing = i >= 0 && !loading;
  useEffect(() => {
    if (playing && active) void reel.current?.play().catch(() => {});
    else reel.current?.pause();
  }, [playing, active, clip]);

  return (
    <div className="dk">
      <div className="dk__left">
        <h2 className="dk__label">Selected work</h2>
        <ol className="dk__disks">
          {projects.map((q, n) => Math.floor(n / PER_BOX) === box && (
            <li key={q.title} className={n === i ? "is-in" : ""} style={{ "--tilt": `${TILT[n % PER_BOX]}deg`, "--n": n % PER_BOX } as CSSProperties}>
              <button type="button" ref={(el) => { disks.current[n] = el; }} className="disk" data-cursor="hover" aria-current={n === i} onClick={() => pick(n)}>
                <DiskFace title={q.title} />
                <span className="disk__name"><span data-handoff-title data-rot={TILT[n % PER_BOX]}>{q.title}</span></span>
              </button>
            </li>
          ))}
        </ol>
        {boxes > 1 && (
          <div className="dk__boxes">
            <button type="button" data-cursor="hover" disabled={box === 0} onClick={() => setBox(box - 1)} aria-label="Previous box">&larr;</button>
            <span>Box {box + 1} of {boxes}</span>
            <button type="button" data-cursor="hover" disabled={box === boxes - 1} onClick={() => setBox(box + 1)} aria-label="Next box">&rarr;</button>
          </div>
        )}
        <div className={`dk__copy ${i < 0 ? "is-empty" : ""}`} key={i}>
          <h3>{p.title} <span className="dk__years">{p.years}</span></h3>
          <p className="dk__blurb">{p.blurb}</p>
          <p className="dk__stack">{p.stack.join(", ")}</p>
          <p className="dk__links">
            {p.writeup && <a href={p.writeup} data-cursor="hover">Write-up <span aria-hidden="true">&rarr;</span></a>}
            <a href={p.repo} target="_blank" rel="noreferrer" data-cursor="hover">View repository <span aria-hidden="true">&#8599;</span></a>
          </p>
        </div>
      </div>

      <div className="dk__machine">
        <svg className="dk__svg" viewBox="0 0 700 600" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SHELL }} />
        <div className="dk__glass">
          {/* the first reel is fetched one section early, the rest when picked */}
          {(near || active) && (clip ? (
            <video ref={reel} key={clip} className={playing ? "" : "is-off"} src={clip} poster={p.reel.poster ?? p.reel.still} muted loop playsInline preload={i < 0 ? "metadata" : "auto"} />
          ) : (
            <img key={p.title} className={playing ? "" : "is-off"} src={p.reel.still} alt="" />
          ))}
          {!playing && (
            <p className="dk__load">
              ]{i >= 0 && <> LOAD {p.title.toUpperCase()}<br />READING DISK</>}
              <i />
            </p>
          )}
        </div>
        <div className="dk__slot" ref={slot}>{i >= 0 && <span key={i} style={{ background: diskColor(p.title) }} />}</div>
        <span className={`dk__led ${loading ? "is-busy" : ""}`} aria-hidden="true" />
      </div>
    </div>
  );
}
