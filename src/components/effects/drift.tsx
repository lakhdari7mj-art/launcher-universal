import { useContext, useEffect, useRef } from "react";

import { Running } from "@/lib/motion";
import { animate } from "@/lib/ticker";

/** Durées différentes en largeur et en hauteur : le trajet ne se répète pas à l'œil. */
const ACROSS_MS = 26_000;
const DOWN_MS = 37_000;

/** L'image glisse lentement d'un côté à l'autre. Elle dépasse un peu du cadre, donc aucun bord ne se voit. */
export function Drift({ children }: { children: React.ReactNode }) {
  const running = useContext(Running);
  const layer = useRef<HTMLDivElement>(null);
  const time = useRef(0);
  useEffect(() => {
    if (!running) return;
    // À l'arrêt, l'image reste où elle est et repart du même endroit.
    return animate((elapsed) => {
      time.current += elapsed;
      const x = Math.sin((time.current / ACROSS_MS) * 2 * Math.PI) * 2.6;
      const y = Math.sin((time.current / DOWN_MS) * 2 * Math.PI) * 1.6;
      layer.current!.style.transform = `translate3d(${x.toFixed(3)}%, ${y.toFixed(3)}%, 0)`;
    });
  }, [running]);
  return (
    <div ref={layer} className="absolute -inset-[4%]" style={{ willChange: running ? "transform" : undefined }}>
      {children}
    </div>
  );
}
