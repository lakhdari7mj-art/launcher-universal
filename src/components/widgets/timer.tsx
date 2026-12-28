import { Timer } from "lucide-react";
import { useEffect, useState } from "react";

import { Bar } from "@/components/perf";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { isLight } from "@/lib/motion";
import { formatLeft, type TimerState } from "@/lib/timer";

const CHOICES = [5, 15, 30, 60];

export function TimerWidget({ timer }: { timer: TimerState }) {
  const { running, finished, start, stop } = timer;
  const [now, setNow] = useState(Date.now);
  const [custom, setCustom] = useState("");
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

  const minutes = Number(custom);
  return (
    <Card>
      <CardTitle className="min-h-11">
        <TitleIcon icon={Timer} />
        Minuteur
      </CardTitle>
      {running ? (
        <>
          <p className="flex flex-1 items-center text-[56px] leading-none font-light tracking-[-0.03em] tabular-nums">{formatLeft(running.end - now)}</p>
          <Bar value={Math.min(100, ((running.end - now) / (running.minutes * 60_000)) * 100)} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-foreground/80">Fin à {new Date(running.end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
            <Button variant="secondary" onClick={stop}>
              Arrêter
            </Button>
          </div>
        </>
      ) : (
        <>
          <p role="status" className="flex-1 text-muted-foreground">
            {finished ? `Terminé : ${finished} min.` : "Windows te prévient à la fin, tant que l’app reste ouverte."}
          </p>
          <div className="grid grid-cols-4 gap-2.5">
            {CHOICES.map((m) => (
              <Button key={m} variant="secondary" className="h-16 flex-col gap-0 rounded-lg px-1" onClick={() => start(m)}>
                <span className="text-2xl leading-none font-light">{m}</span>
                <span className="text-sm font-normal text-foreground/80">min</span>
              </Button>
            ))}
          </div>
          <form
            className="flex gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              setCustom("");
              start(minutes);
            }}
          >
            <input
              type="number"
              min={1}
              max={720}
              required
              aria-label="Autre durée, en minutes"
              placeholder="Autre durée, en minutes"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-md field px-4 outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
            />
            <Button type="submit" variant="secondary">
              Lancer
            </Button>
          </form>
        </>
      )}
    </Card>
  );
}
