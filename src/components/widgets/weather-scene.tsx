import { useId, type CSSProperties } from "react";

import type { Scene } from "@/lib/weather";
import { cn } from "@/lib/utils";

type Look = { day: [string, string]; night: [string, string]; hills: [string, string, string]; ground: string; leaves: string; clouds: string };

/** Le ciel de haut en bas, puis le paysage du plus loin au plus près. */
const LOOKS: Record<Scene, Look> = {
  clear: { day: ["#1f78cf", "#9ad8f7"], night: ["#0a1138", "#34457f"], hills: ["#7fc0c9", "#57a884", "#3d8f68"], ground: "#6fb85c", leaves: "#2f8156", clouds: "#ffffff" },
  partly: { day: ["#2f82cb", "#a9d9f0"], night: ["#0c143a", "#39497c"], hills: ["#82b9c4", "#5aa283", "#40896a"], ground: "#6cae60", leaves: "#317a57", clouds: "#ffffff" },
  cloudy: { day: ["#54718f", "#b4c6d2"], night: ["#121a33", "#3a4662"], hills: ["#8ba6b0", "#688f83", "#4e776b"], ground: "#6f9468", leaves: "#3f6b59", clouds: "#e3eaf0" },
  fog: { day: ["#7f95a5", "#cfd8da"], night: ["#1a2338", "#485468"], hills: ["#adbcc1", "#8fa5a5", "#72908a"], ground: "#839c84", leaves: "#5c7d72", clouds: "#e9eef0" },
  rain: { day: ["#33506c", "#839fb1"], night: ["#0c1630", "#2f405c"], hills: ["#6b8a99", "#4c7a74", "#386459"], ground: "#4f7f5a", leaves: "#2c5a4b", clouds: "#b9c8d3" },
  snow: { day: ["#4f86b6", "#cfe4f0"], night: ["#0f1b43", "#4a5f92"], hills: ["#b3cde0", "#cfe1ed", "#e2eef6"], ground: "#f3f9fd", leaves: "#6d95ad", clouds: "#f4f9fc" },
  storm: { day: ["#232c4f", "#66708f"], night: ["#0a0e25", "#2d3557"], hills: ["#56667f", "#40596a", "#304a55"], ground: "#3f6154", leaves: "#274a45", clouds: "#7d89a3" },
};
const WET: Scene[] = ["rain", "storm"];

const picture = (width: number, height: number, shapes: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`)}")`;
const drops = (list: [number, number, number][], width: number, alpha: number) =>
  picture(120, 180, list.map(([x, y, l]) => `<path d="M${x} ${y}l${-l / 6} ${l}" stroke="#dcefff" stroke-opacity="${alpha}" stroke-width="${width}" stroke-linecap="round"/>`).join(""));
const flakes = (list: [number, number, number][], alpha: number) => picture(200, 200, list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="${alpha}"/>`).join(""));

const RAIN = [
  drops([[20, 10, 18], [58, 62, 16], [96, 24, 18], [38, 112, 17], [84, 134, 18], [112, 88, 16]], 1.1, 0.5),
  drops([[34, 34, 30], [90, 100, 28], [68, 6, 26], [16, 128, 28]], 1.8, 0.7),
];
const SNOW = [
  flakes([[18, 22, 1.5], [70, 60, 1.8], [126, 18, 1.4], [174, 84, 1.7], [40, 120, 1.6], [104, 142, 1.5], [158, 176, 1.8], [12, 182, 1.4]], 0.75),
  flakes([[42, 46, 3], [140, 30, 2.6], [92, 104, 3.2], [180, 140, 2.8], [28, 166, 2.7]], 0.95),
];

const Cloud = ({ color, className, style }: { color: string; className?: string; style?: CSSProperties }) => (
  <svg viewBox="0 0 200 90" className={cn("scene-drift absolute", className)} style={style}>
    <path fill={color} d="M36 82a26 26 0 0 1-4-52 40 40 0 0 1 74-12 30 30 0 0 1 48 18 24 24 0 0 1 12 46z" />
  </svg>
);

/** Un arbre rond ou un sapin. `s` : sa taille, son pied est en `x`, `y`. */
function Tree({ x, y, s, fir, leaves, trunk, snow }: { x: number; y: number; s: number; fir?: boolean; leaves: string; trunk: string; snow: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-2.5 0L-1.5-26h3L2.5 0z" fill={trunk} />
      {fir ? (
        <>
          <path d="M0-78L20-44H11L26-14H-26L-11-44H-20z" fill={leaves} />
          <path d="M0-78L20-44H11L26-14H4z" fill="#000" fillOpacity="0.12" />
          {snow && <path d="M0-78L13-56Q5-60 0-54-5-60-13-56zM-11-44Q0-36 11-44L18-30Q8-34 0-27-8-34-18-30z" fill="#fff" />}
        </>
      ) : (
        <>
          <path d="M0-74a21 21 0 0 1 20 17 17 17 0 0 1-3 33H-17a17 17 0 0 1-3-33A21 21 0 0 1 0-74z" fill={leaves} />
          <path d="M6-73a21 21 0 0 1 14 16 17 17 0 0 1-3 33H2A40 40 0 0 0 6-73z" fill="#000" fillOpacity="0.12" />
          {snow && <path d="M0-74a21 21 0 0 1 20 17q-6 5-11 0-5 6-10 0-6 5-10 0-4 4-9 0A21 21 0 0 1 0-74z" fill="#fff" />}
        </>
      )}
    </g>
  );
}

/**
 * Un paysage dessiné pour l'app, animé selon le temps.
 * Ce qui bouge ne change que de place, de taille ou d'opacité, à 30 images par seconde : la carte graphique n'a rien à redessiner.
 */
export function WeatherScene({ scene, daylight }: { scene: Scene; daylight: boolean }) {
  const id = useId();
  const look = LOOKS[scene];
  const [top, bottom] = daylight ? look.day : look.night;
  const shade = (color: string, keep = 36) => (daylight ? color : `color-mix(in srgb, ${color} ${keep}%, #0b1540)`);
  const [far, middle, near] = look.hills.map((c) => shade(c));
  const ground = shade(look.ground);
  const leaves = shade(look.leaves, 42);
  const trunk = shade("#5c4637", 40);
  const snow = scene === "snow";
  const cloud = shade(look.clouds, 30);
  const covered = scene !== "clear" && scene !== "partly";
  const lit = !daylight || scene === "storm" || scene === "rain";
  return (
    <div aria-hidden className="scene pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit] [container-type:size]" style={{ background: `linear-gradient(${top}, ${bottom} 78%)` }}>
      <div className="absolute right-0 bottom-0 aspect-[3/2] w-[max(100cqw,150cqh)]">
        {!daylight && !covered && (
          <>
            <svg viewBox="0 0 600 400" className="absolute inset-0 size-full" fill="#fff">
              {STARS.map(([x, y, r]) => (
                <circle key={x} cx={x} cy={y} r={r} fillOpacity="0.8" />
              ))}
            </svg>
            {[[46, 12, 0], [58, 27, -1.6], [90, 9, -3.1], [70, 7, -2.3]].map(([x, y, delay]) => (
              <span key={x} className="scene-twinkle absolute size-1 rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} />
            ))}
          </>
        )}
        {!covered && daylight && (
          <div className="absolute top-[7%] right-[13%] aspect-square w-[17%]">
            <div className="scene-spin absolute -inset-[70%] rounded-full bg-[repeating-conic-gradient(rgb(255_236_170/0.34)_0_9deg,transparent_9deg_30deg)] mask-[radial-gradient(closest-side,transparent_34%,#000_42%,transparent_96%)]" />
            <div className="scene-breathe absolute -inset-[45%] rounded-full bg-[radial-gradient(closest-side,rgb(255_225_130/0.75),transparent)]" />
            <div className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_38%_34%,#fff7d2,#ffd658_62%,#ffc23d)]" />
          </div>
        )}
        {!covered && !daylight && (
          <div className="absolute top-[9%] right-[15%] aspect-square w-[12%]">
            <div className="scene-breathe absolute -inset-[80%] rounded-full bg-[radial-gradient(closest-side,rgb(190_210_255/0.4),transparent)]" />
            <svg viewBox="0 0 40 40" className="absolute inset-0 size-full">
              <path d="M27 4a17 17 0 1 0 9 24A15 15 0 0 1 27 4z" fill="#f3f0dc" />
            </svg>
          </div>
        )}
        {scene === "partly" && (
          <>
            <Cloud color={cloud} className="top-[15%] right-[4%] w-[27%]" style={{ animationDuration: "34s" }} />
            <Cloud color={cloud} className="top-[6%] left-[42%] w-[17%] opacity-85" style={{ animationDuration: "46s", animationDelay: "-20s" }} />
          </>
        )}
        {scene === "clear" && daylight && <Cloud color={cloud} className="top-[25%] left-[44%] w-[13%] opacity-80" style={{ animationDuration: "50s" }} />}
        {covered && (
          <>
            <Cloud color={cloud} className="-top-[2%] right-[2%] w-[38%]" style={{ animationDuration: "40s", animationDelay: "-8s" }} />
            <Cloud color={cloud} className="top-[3%] left-[34%] w-[31%] opacity-90" style={{ animationDuration: "52s", animationDelay: "-30s" }} />
            <Cloud color={cloud} className="top-[15%] left-[60%] w-[24%] opacity-75" style={{ animationDuration: "36s", animationDelay: "-14s" }} />
            <Cloud color={cloud} className="-top-[4%] -left-[4%] w-[34%] opacity-60" style={{ animationDuration: "60s", animationDelay: "-40s" }} />
          </>
        )}
        {scene === "storm" && (
          <svg viewBox="0 0 60 120" className="scene-bolt absolute top-[17%] right-[21%] h-[36%] opacity-0">
            <path d="M36 0L12 62h18L18 120 52 46H32L48 0z" fill="#fff1a8" />
          </svg>
        )}
        <svg viewBox="0 0 600 400" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop stopColor={ground} />
              <stop offset="1" stopColor={`color-mix(in srgb, ${ground} 78%, #0b2436)`} />
            </linearGradient>
          </defs>
          <path d="M0 262Q70 196 138 240T268 222Q330 176 396 226T520 214Q566 196 600 226V400H0z" fill={far} />
          <path d="M0 288Q90 242 190 276T372 264Q470 226 600 272V400H0z" fill={middle} />
          <g>
            {[[42, 296, 0.62], [70, 300, 0.8], [98, 298, 0.56], [330, 290, 0.55], [350, 294, 0.72]].map(([x, y, s]) => (
              <Tree key={x} fir x={x} y={y} s={s} leaves={leaves} trunk={trunk} snow={snow} />
            ))}
          </g>
          <path d="M0 316Q130 276 290 306T600 292V400H0z" fill={near} />
          <g transform="translate(424 254)">
            <path d="M48-2h9v-22h-9z" fill={shade("#8a5a49", 45)} />
            <path d="M0 16h70v36H0z" fill={shade("#f0dcc0", 45)} />
            <path d="M44 16h26v36H44z" fill="#000" fillOpacity="0.1" />
            <path d="M-8 18L14-12h48L78 18z" fill={snow ? shade("#ffffff", 60) : shade("#b9574a", 48)} />
            <path d="M-8 18h86v3H-8z" fill="#000" fillOpacity="0.14" />
            <path d="M28 30h12v22H28z" fill={shade("#7a4b38", 45)} />
            {[8, 50].map((x) => (
              <path key={x} d={`M${x} 28h12v12H${x}z`} fill={lit ? "#ffd983" : shade("#8fc3da")} />
            ))}
          </g>
          {[[398, 312, 0.95], [532, 306, 1.12], [566, 312, 0.86]].map(([x, y, s]) => (
            <Tree key={x} x={x} y={y} s={s} leaves={leaves} trunk={trunk} snow={snow} />
          ))}
          <path d="M0 348Q150 306 330 334T600 322V400H0z" fill={`url(#${id})`} />
          <path d="M452 310Q446 330 402 346T330 400h62q18-34 56-50t18-40z" fill={shade(snow ? "#d3e4ef" : "#d9c69a", 40)} fillOpacity={snow ? 1 : 0.75} />
          {(WET as string[]).includes(scene) && (
            <g fill={bottom} fillOpacity="0.6">
              <ellipse cx="214" cy="366" rx="54" ry="7" />
              <ellipse cx="500" cy="374" rx="42" ry="6" />
            </g>
          )}
          {!snow && scene !== "fog" && (
            <g fill={shade(scene === "clear" || scene === "partly" ? "#ffe27a" : "#cfe0b0", 45)}>
              {[[60, 368], [112, 382], [160, 350], [262, 378], [520, 350], [560, 372], [474, 386]].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="2.6" />
              ))}
            </g>
          )}
          <Tree x={584} y={372} s={1.35} fir leaves={leaves} trunk={trunk} snow={snow} />
        </svg>
        {scene !== "storm" &&
          [0, 1, 2].map((i) => (
            <span key={i} className="scene-smoke absolute top-[53%] left-[78.6%] aspect-square w-[3.4%] rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.75),transparent)]" style={{ animationDelay: `${i * -2}s` }} />
          ))}
      </div>
      {scene === "fog" && (
        <>
          <div className="scene-drift absolute inset-x-[-30%] top-[38%] h-[26%] bg-[radial-gradient(closest-side,rgb(236_242_244/0.7),transparent)]" style={{ animationDuration: "28s" }} />
          <div className="scene-drift absolute inset-x-[-30%] top-[60%] h-[30%] bg-[radial-gradient(closest-side,rgb(236_242_244/0.62),transparent)]" style={{ animationDuration: "38s", animationDelay: "-19s" }} />
        </>
      )}
      {(WET as string[]).includes(scene) && RAIN.map((image, i) => <div key={i} className="scene-rain absolute -inset-x-10 -top-45 bottom-0" style={{ backgroundImage: image, animationDuration: i ? "0.6s" : "0.9s" }} />)}
      {snow && SNOW.map((image, i) => <div key={i} className="scene-snow absolute -inset-x-10 -top-50 bottom-0" style={{ backgroundImage: image, animationDuration: i ? "9s" : "15s" }} />)}
      {scene === "storm" && <div className="scene-flash absolute inset-0 bg-[#dfe6ff] opacity-0" />}
      {/* Le voile qui garde le texte lisible. */}
      <div className="absolute inset-0 bg-[linear-gradient(100deg,rgb(6_18_40/0.62),rgb(6_18_40/0.36)_42%,transparent_72%)]" />
    </div>
  );
}

const STARS = [[40, 40, 1.2], [92, 88, 0.9], [150, 30, 1.4], [206, 74, 1], [244, 26, 1.1], [312, 92, 1.3], [342, 36, 0.9], [388, 66, 1.2], [430, 22, 1], [470, 118, 0.9], [548, 130, 1.2], [578, 48, 1.3], [118, 140, 1], [286, 142, 0.8], [402, 138, 1]];
