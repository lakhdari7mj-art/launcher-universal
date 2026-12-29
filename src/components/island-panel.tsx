import { CalendarDays, Gamepad2, Music, Package, PanelTop, Tag, Timer, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Board, Cell } from "@/components/ui/board";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { SwitchMark } from "@/components/ui/switch-mark";
import { snoozed, useIslandSettings, useSnooze, type Info } from "@/lib/island";
import { cn } from "@/lib/utils";

const INFOS: [info: Info, title: string, detail: string, Icon: LucideIcon][] = [
  ["music", "Musique", "Le titre en cours et tes playlists", Music],
  ["timer", "Minuteur", "Tant qu’il tourne", Timer],
  ["event", "Rendez-vous", "15 minutes avant", CalendarDays],
  ["parcel", "Colis", "Quand un colis arrive", Package],
  ["deal", "Promos", "Quand un jeu souhaité baisse", Tag],
  ["game", "Pendant un jeu", "Par-dessus la partie", Gamepad2],
];
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

/** L'îlot en haut de l'écran : le couper, le rouvrir, choisir ce qu'il montre. */
export function IslandPanel() {
  const [settings, set] = useIslandSettings();
  const [snooze, setSnooze] = useSnooze();
  const { on, off } = settings;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!snooze) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [snooze]);
  const closed = on && snoozed(snooze, true, now) ? snooze : null;
  return (
    <section className="flex flex-col gap-4.5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-lg">
          <TitleIcon icon={PanelTop} />
          Îlot en haut de l’écran
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          {closed && (
            <>
              <span className="text-muted-foreground">
                {"game" in closed ? "Fermé pour cette partie" : `Fermé jusqu’à ${new Date(closed.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}
              </span>
              <Button variant="secondary" size="sm" onClick={() => setSnooze(null)}>
                Le rouvrir
              </Button>
            </>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Îlot en haut de l’écran"
            onClick={() => set({ ...settings, on: !on })}
            className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1", FOCUS)}
          >
            {on ? "Activé" : "Coupé"}
            <SwitchMark on={on} />
          </button>
        </div>
      </div>
      {on && (
        <Board>
          {INFOS.map(([info, title, detail, Icon]) => {
            const shown = !off.includes(info);
            return (
              <Cell key={info} size="2x½">
                <button
                  type="button"
                  role="switch"
                  aria-checked={shown}
                  aria-label={title}
                  onClick={() => set({ ...settings, off: shown ? [...off, info] : off.filter((i) => i !== info) })}
                  className={cn("press switch-card relative flex h-full cursor-pointer items-center gap-4 rounded-2xl px-5 py-3.5 text-left", FOCUS)}
                >
                  <Icon aria-hidden strokeWidth={1.4} className={cn("size-6 shrink-0", !shown && "text-foreground/60")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block leading-tight font-medium", !shown && "text-foreground/80")}>{title}</span>
                    <span className="text-sm leading-snug text-muted-foreground">{detail}</span>
                  </span>
                  <SwitchMark on={shown} />
                </button>
              </Cell>
            );
          })}
        </Board>
      )}
    </section>
  );
}
