import type { ReactNode } from "react";

/* The picture on each disk's label, drawn to the label's own shape (140 x 62).
   A project without one gets its first letter, so a new project works before
   anybody has drawn for it. */
type Disk = { color: string; art?: ReactNode };

const DISKS: Record<string, Disk> = {
  Axle: {
    color: "#f0bd2a",
    art: (
      <>
        <path fill="#1c2742" d="M0 0h140v62H0z" />
        <path fill="#2b3a60" d="M0 0h140v20L104 32 70 22 34 34 0 24z" />
        <path fill="#111827" d="M0 48h140v14H0z" />
        <path stroke="#f5c02f" strokeWidth="2.500" strokeDasharray="13 9" d="M3 56h140" />
        <path fill="#f5c02f" d="M27 46c-3 0-4-2-4-5 0-7 3-9 12-11l10-2c6-8 12-12 25-12 14 0 22 4 29 12 11 1 18 4 18 12 0 4-1 6-4 6z" />
        <path fill="#1c2742" d="M52 28c4-5 8-8 15-8v8zM71 20c9 0 15 3 20 8H71z" />
        <circle cx="44" cy="46" r="8" fill="#0b0f1a" /><circle cx="44" cy="46" r="3.200" fill="#cfd6e4" />
        <circle cx="97" cy="46" r="8" fill="#0b0f1a" /><circle cx="97" cy="46" r="3.200" fill="#cfd6e4" />
      </>
    ),
  },
  "Mustang Autonomy": {
    color: "#cf4532",
    art: (
      <>
        <path fill="#6d4330" d="M0 0h140v62H0z" />
        <path stroke="#5c3726" strokeWidth="1.500" d="M0 15.500h140M0 31h140M0 46.500h140M34 0v15.500M92 15.500V31M52 31v15.500M112 46.500V62" />
        <path fill="none" stroke="#4d8df0" strokeWidth="6" strokeLinejoin="round" d="M30 47 24 27 44 13h56l17 14-7 20-20 6H48z" />
        <g transform="translate(72 13) rotate(4)">
          <circle r="11.500" fill="none" stroke="#6dff7c" strokeWidth="2.500" />
          <rect x="-8" y="-4.500" width="16" height="9" rx="2.500" fill="#fff" /><rect x="-1" y="-3.500" width="4.500" height="7" rx="1" fill="#26314a" />
        </g>
      </>
    ),
  },
  "Lanterns of Halewick": {
    color: "#e5812e",
    art: (
      <>
        <path fill="#2a2150" d="M0 0h140v62H0z" />
        <circle cx="70" cy="31" r="29" fill="#59376a" /><circle cx="70" cy="31" r="20" fill="#a4553f" />
        <path fill="#17122f" d="M0 62V38l13-13 13 13v5l11-9 12 10v18zM140 62V34l-14-14-14 14v9l-11-8-11 9v18z" />
        <path fill="#ffd36b" d="M9 42h7v8H9zM122 38h7v8h-7zM34 48h5v6h-5zM99 48h5v6h-5z" />
        <path fill="none" stroke="#f3dfb0" strokeWidth="2.500" d="M62 16c0-11 16-11 16 0" />
        <path fill="#f3dfb0" d="M59 16h22l-3 5H62zM60 45h20l3 6H57z" />
        <path fill="#ffb52e" d="M62 21h16l2 24H60z" /><path fill="#fff3bd" d="M70 26c7 8 5 16 0 16s-7-8 0-16z" />
      </>
    ),
  },
  "Wild West Party Game": {
    color: "#9a6238",
    art: (
      <>
        <path fill="#e8743a" d="M0 0h140v62H0z" /><path fill="#f39a4a" d="M0 24h140v38H0z" />
        <circle cx="70" cy="32" r="18" fill="#ffe08a" />
        <path fill="#a53f2b" d="M0 50V25h9l4-6h20l4 11h8l6 20zM140 50V29h-11l-3-8h-19l-5 13h-6l-6 16z" />
        <path fill="#5c2320" d="M0 47h140v15H0z" />
        <path fill="none" stroke="#3a1719" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" d="M70 55V21M70 42H58V31M70 37h12V27" />
      </>
    ),
  },
  DeskStats: {
    color: "#7761c8",
    art: (
      <>
        <path fill="#1f1a3a" d="M0 0h140v62H0z" />
        {[24, 38, 30, 46, 41, 20, 34, 27].map((h, i) => (
          <rect key={i} x={14 + i * 14.500} y={54 - h} width="9.500" height={h} rx="2" fill={h > 40 ? "#ff6b5e" : h > 29 ? "#f7c948" : "#57d38c"} />
        ))}
      </>
    ),
  },
  "Personal Website": {
    color: "#3f8fd2",
    art: (
      <>
        <path fill="#0f1116" d="M0 0h140v62H0z" />
        {([[13, "#e0533a", "B"], [43, "#f2b632", "F"], [73, "#3f8fd2", "/"], [103, "#48b17a", ">"]] as const).map(([x, c, t]) => (
          <g key={t}>
            <rect x={x - 1} y="17" width="26" height="31" rx="5" fill={c} /><rect x={x - 1} y="17" width="26" height="31" rx="5" fill="#000" opacity=".38" />
            <rect x={x} y="13" width="24" height="27" rx="4.500" fill={c} />
            <text x={x + 12} y="32" textAnchor="middle" fontFamily="var(--font-grotesk)" fontWeight="700" fontSize="16" fill="#fff">{t}</text>
          </g>
        ))}
      </>
    ),
  },
  CarStatus: {
    color: "#3f9a69",
    art: (
      <>
        <path fill="#10241c" d="M0 0h140v62H0z" />
        <path fill="none" stroke="#2c5a45" strokeWidth="8" d="M34 53a36 36 0 0 1 72 0" /><path fill="none" stroke="#6cff8e" strokeWidth="8" d="M34 53a36 36 0 0 1 54-31.200" />
        <path stroke="#fff" strokeWidth="3.500" strokeLinecap="round" d="m70 52 14-22" /><circle cx="70" cy="52" r="5" fill="#fff" />
        <text x="19" y="56" textAnchor="middle" fontFamily="var(--font-grotesk)" fontWeight="700" fontSize="15" fill="#ff8d7c">E</text>
        <text x="121" y="56" textAnchor="middle" fontFamily="var(--font-grotesk)" fontWeight="700" fontSize="15" fill="#6cff8e">F</text>
      </>
    ),
  },
};
const SPARE = ["#c9527c", "#2f9c9c", "#8a9a3c", "#d06a3a", "#5a77c9"];

export function diskColor(title: string) {
  return DISKS[title]?.color ?? SPARE[[...title].reduce((n, c) => n + c.charCodeAt(0), 0) % SPARE.length];
}

/** A 3.5" disk, seen from the front. The name is real text, laid over the label by the section. */
export function DiskFace({ title }: { title: string }) {
  const color = diskColor(title), id = `disk-${title.replace(/\W/g, "")}`;
  return (
    <svg className="disk__face" viewBox="0 0 180 186" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".2" />
        </linearGradient>
        <linearGradient id="disk-metal" x1="0" x2="1">
          <stop offset="0" stopColor="#a4aaad" /><stop offset=".3" stopColor="#eceff0" /><stop offset=".65" stopColor="#bfc4c6" /><stop offset="1" stopColor="#dde0e1" />
        </linearGradient>
        <clipPath id={`${id}-c`}><path d="M20 82a6 6 0 0 1 6-6h128a6 6 0 0 1 6 6v48H20z" /></clipPath>
      </defs>
      <path fill={color} d="M6 0h160l14 14v166a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" />
      <path fill={`url(#${id})`} d="M6 0h160l14 14v166a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" />
      <path fill="#000" opacity=".18" d="M38 0h104v61a4 4 0 0 1-4 4H42a4 4 0 0 1-4-4z" />
      <path fill="url(#disk-metal)" d="M46 0h90v57a3 3 0 0 1-3 3H49a3 3 0 0 1-3-3z" />
      <rect x="102" y="9" width="20" height="42" rx="2" fill={color} /><rect x="102" y="9" width="20" height="42" rx="2" fill="#000" opacity=".55" />
      <path fill="#f7f2e4" d="M20 82a6 6 0 0 1 6-6h128a6 6 0 0 1 6 6v104H20z" />
      <g clipPath={`url(#${id}-c)`}>
        <svg x="20" y="76" width="140" height="54" viewBox="0 0 140 62" preserveAspectRatio="xMidYMid slice">
          {DISKS[title]?.art ?? (
            <>
              <path fill={color} d="M0 0h140v62H0z" /><path fill="#000" opacity=".3" d="M0 0h140v62H0z" />
              <text x="70" y="49" textAnchor="middle" fontFamily="var(--font-display)" fontSize="54" fill="#fff">{title[0]}</text>
            </>
          )}
        </svg>
      </g>
      <path fill="#000" opacity=".32" d="M5 168h9v10H5zM166 168h9v10h-9z" />
    </svg>
  );
}
