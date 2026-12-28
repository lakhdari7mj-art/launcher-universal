import { Play, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Bar } from "@/components/perf";
import { Tile } from "@/components/widgets/tile";
import { isLight } from "@/lib/motion";
import { load, store } from "@/lib/storage";
import { formatLeft, type TimerState } from "@/lib/timer";

/** Fin au début, plus large ensuite : trois minutes de thé comme trois heures de four. */
const STEPS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180];
/** Le bouton du curseur fait 24 px : son centre part de là. */
const place = (i: number) => `calc(12px + (100% - 24px) * ${i / (STEPS.length - 1)})`;
const clock = (time: number) => new Date(time).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function TimerTile({ timer }: { timer: TimerState }) {
  const { running, finished, start, stop } = timer;
  const [now, setNow] = useState(Date.now);
  const [step, setStep] = useState(() => Math.max(0, STEPS.indexOf(load("timer-minutes", 15))));
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = () => {
      setNow(Date.now());
      id = window.setTimeout(tick, isLight() || !document.hasFocus() ? 10_000 : 1000 - (Date.now() % 1000));
    };
    tick();
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("focus", tick);
    };
  }, [running]);

  const minutes = STEPS[step];
  const left = running ? Math.max(0, running.end - now) : 0;
  return (
    <Tile Icon={Timer} title="Minuteur" action={finished && !running && <span role="status" className="text-sm text-foreground/80">Terminé : {finished} min</span>}>
      {running ? (
        <div className="flex flex-1 flex-col justify-end gap-3">
          <div className="flex items-end justify-between gap-3">
            <p>
              <span className="block text-[44px] leading-none font-light tracking-[-0.03em] tabular-nums">{formatLeft(left)}</span>
              <span className="mt-1 block text-sm text-foreground/80">Fin à {clock(running.end)}</span>
            </p>
            <Button variant="secondary" size="sm" onClick={stop}>
              Arrêter
            </Button>
          </div>
          <Bar value={Math.min(100, (left / (running.minutes * 60_000)) * 100)} />
        </div>
      ) : (
        <form
          className="flex flex-1 flex-col justify-end gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            store("timer-minutes", minutes);
            start(minutes);
          }}
        >
          <div className="flex items-end justify-between gap-3">
            <p className="flex items-baseline gap-2">
              <span className="text-[44px] leading-none font-light tracking-[-0.04em] tabular-nums">{minutes}</span>
              <span className="text-foreground/80">{minutes > 1 ? "minutes" : "minute"}</span>
            </p>
            <Button type="submit" size="sm">
              <Play className="fill-current" />
              Lancer
            </Button>
          </div>
          <input
            type="range"
            min={0}
            max={STEPS.length - 1}
            aria-label="Durée du minuteur"
            aria-valuetext={`${minutes} minute${minutes > 1 ? "s" : ""}`}
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
            className="dial block h-9 w-full cursor-pointer rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            style={{ "--at": place(step) } as React.CSSProperties}
          />
        </form>
      )}
    </Tile>
  );
}
