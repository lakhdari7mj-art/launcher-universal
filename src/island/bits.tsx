import { useEffect, useRef, useState } from "react";

import { animate } from "@/lib/ticker";

/** L'heure, relue au changement de chaque période. */
export function useNow(every: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        setNow(Date.now());
        next();
      }, every - (Date.now() % every) + 5);
    };
    setNow(Date.now());
    next();
    return () => window.clearTimeout(timer);
  }, [every]);
  return now;
}

export const clock = (time: number) => new Date(time).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Seuls les signes qui changent roulent. */
export function Roll({ text }: { text: string }) {
  return (
    <span className="num">
      <span className="sr">{text}</span>
      {[...text].map((sign, i) => (
        <Sign key={`${text.length} ${i}`} sign={sign} />
      ))}
    </span>
  );
}

function Sign({ sign }: { sign: string }) {
  const [state, setState] = useState<{ sign: string; old: string | null }>({ sign, old: null });
  if (state.sign !== sign) setState({ sign, old: state.sign });
  return (
    <span aria-hidden className="c">
      <em key={sign} className={state.old === null ? undefined : "new"}>
        {sign}
      </em>
      {state.old !== null && (
        <em key={`${state.old} ${sign}`} className="old">
          {state.old}
        </em>
      )}
    </span>
  );
}

const BARS = [0, 1.7, 3.1, 4.6];

/** Le rythme, à 30 images par seconde. Immobile en pause, pendant un jeu ou sans animations. */
export function Beat({ playing }: { playing: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[];
    const { classList } = document.documentElement;
    if (!playing || classList.contains("still") || classList.contains("light")) {
      bars.forEach((b, i) => (b.style.transform = `scaleY(${[0.4, 0.7, 0.5, 0.35][i]})`));
      return;
    }
    let time = 0;
    return animate((elapsed) => {
      time += elapsed / 1000;
      bars.forEach((b, i) => (b.style.transform = `scaleY(${(0.6 + 0.4 * Math.sin(time * (6 + i) + BARS[i])).toFixed(3)})`));
    });
  }, [playing]);
  return (
    <span ref={box} className="eq" aria-hidden>
      {BARS.map((b) => (
        <i key={b} />
      ))}
    </span>
  );
}

/** Ce qu'il reste, de 0 à 1. */
export const Ring = ({ left }: { left: number }) => (
  <svg className="ring" viewBox="0 0 22 22" aria-hidden>
    <circle cx="11" cy="11" r="8.5" />
    <circle cx="11" cy="11" r="8.5" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - left * 100} />
  </svg>
);

const ARC = "M8 52a44 44 0 0 1 88 0";
export const Gauge = ({ name, percent }: { name: string; percent: number }) => (
  <div>
    <svg viewBox="0 0 104 58" fill="none" strokeWidth="8" strokeLinecap="round" aria-hidden>
      <path d={ARC} stroke="#ffffff1f" />
      <path className="g" d={ARC} pathLength="100" strokeDasharray={`${percent} 200`} stroke="#6cc3f0" />
    </svg>
    <b>
      <Roll text={`${Math.round(percent)} %`} />
    </b>
    <span className="sub">{name}</span>
  </div>
);
