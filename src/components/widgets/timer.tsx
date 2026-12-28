import { Play, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { isLight } from "@/lib/motion";
import { load, store } from "@/lib/storage";
import { formatLeft, type TimerState } from "@/lib/timer";
import { cn } from "@/lib/utils";

/** Fin au début, plus large ensuite : trois minutes de thé comme trois heures de four. */
const STEPS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180];
const MARKED = [1, 5, 15, 30, 60, 120, 180];
/** Le bouton du curseur fait 24 px : les traits commencent à son centre. */
const place = (i: number) => `calc(12px + (100% - 24px) * ${i / (STEPS.length - 1)})`;
const clock = (time: number) => new Date(time).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Un anneau qui se vide. `left` va de 1 à 0. */
function Ring({ left, children }: { left: number; children: React.ReactNode }) {
  return (
    <div className="relative grid size-52 place-items-center">
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90">
        <circle cx="50" cy="50" r="46" fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="3" />
        <circle cx="50" cy="50" r="46" fill="none" stroke="var(--accent-color)" strokeWidth="3.2" strokeLinecap="round" pathLength="1" strokeDasharray={`${left} 1`} className={left <= 0 ? "opacity-0" : undefined} />
      </svg>
      <div className="flex flex-col items-center gap-2">{children}</div>
    </div>
  );
}

export function TimerWidget({ timer }: { timer: TimerState }) {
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
    <Card>
      <CardTitle className="min-h-11">
        <TitleIcon icon={Timer} />
        Minuteur
      </CardTitle>
      {running ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <Ring left={Math.min(1, left / (running.minutes * 60_000))}>
            <span className="text-[44px] leading-none font-light tracking-[-0.03em] tabular-nums">{formatLeft(left)}</span>
            <span className="text-sm text-foreground/80">Fin à {clock(running.end)}</span>
          </Ring>
          <Button variant="secondary" onClick={stop}>
            Arrêter
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-1 flex-col justify-between gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            store("timer-minutes", minutes);
            start(minutes);
          }}
        >
          <p className="flex flex-1 items-center gap-3">
            <span className="text-[72px] leading-none font-light tracking-[-0.04em] tabular-nums">{minutes}</span>
            <span className="text-lg text-foreground/80">{minutes > 1 ? "minutes" : "minute"}</span>
          </p>
          <div className="relative">
            <div aria-hidden className="relative h-6">
              {STEPS.map((m, i) => (
                <span
                  key={m}
                  className={cn("absolute bottom-0 w-px -translate-x-1/2 rounded-full", MARKED.includes(m) ? "h-4" : "h-2.5", i <= step ? "bg-ring" : "bg-white/25")}
                  style={{ left: place(i) }}
                />
              ))}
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
            <div aria-hidden className="relative h-5 text-sm text-foreground/75 tabular-nums">
              {STEPS.map((m, i) => MARKED.includes(m) && (
                <span key={m} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: place(i) }}>
                  {m < 60 ? m : `${m / 60} h`}
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-foreground/80">
              {finished ? `Terminé : ${finished} min.` : ""}
            </p>
            <Button type="submit">
              <Play className="fill-current" />
              Lancer
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
