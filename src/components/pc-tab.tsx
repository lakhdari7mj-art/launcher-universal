import { CloudSun, LayoutGrid, ListTree, Monitor, Music, NotebookPen, Timer } from "lucide-react";
import { useState } from "react";

import { CleanupButton } from "@/components/cleanup";
import { PcActions } from "@/components/pc-actions";
import { Commands, type Animations, type InterfaceSwitch } from "@/components/commands";
import { PerfPanel } from "@/components/perf";
import { RoutinesBar } from "@/components/routines-bar";
import { ShortcutsCard } from "@/components/shortcuts";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { Menu, MenuCheck, MenuContent, MenuTrigger } from "@/components/ui/menu";
import { MusicWidget } from "@/components/widgets/music";
import { NotesWidget } from "@/components/widgets/notes";
import { ProgramsWidget } from "@/components/widgets/programs";
import { TimerWidget } from "@/components/widgets/timer";
import { WeatherWidget } from "@/components/widgets/weather";
import { formatMinutes } from "@/lib/format";
import type { Game } from "@/lib/library";
import { perf } from "@/lib/pc";
import type { RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import { load, store } from "@/lib/storage";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";

const WIDGETS = [
  ["music", "Musique et son", Music],
  ["weather", "Météo", CloudSun],
  ["timer", "Minuteur", Timer],
  ["notes", "Notes", NotebookPen],
  ["programs", "Ce qui tourne", ListTree],
] as const;
type Widget = (typeof WIDGETS)[number][0];

export function PcTab({
  games,
  shortcuts,
  weather,
  timer,
  animations,
  ui,
  onRunRoutine,
}: {
  games: Game[];
  shortcuts: Shortcuts;
  weather: WeatherState;
  timer: TimerState;
  animations: Animations;
  ui?: InterfaceSwitch;
  onRunRoutine?: (id: RoutineId) => void;
}) {
  // Les widgets masqués sont notés, pas ceux affichés : un nouveau widget se montre de lui-même.
  const [hidden, setHidden] = useState<Widget[]>(() => load("widgets-hidden", []));
  const toggle = (widget: Widget, on: boolean) => {
    const next = on ? hidden.filter((w) => w !== widget) : [...hidden, widget];
    store("widgets-hidden", next);
    setHidden(next);
  };
  const views: Record<Widget, React.ReactNode> = {
    music: <MusicWidget />,
    weather: <WeatherWidget state={weather} />,
    timer: <TimerWidget timer={timer} />,
    notes: <NotesWidget />,
    programs: <ProgramsWidget />,
  };
  return (
    <>
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 pr-6 pl-2">
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={Monitor} />
          <span>
            PC
            <Uptime />
          </span>
        </h1>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <CleanupButton games={games} />
          <PcActions />
        </div>
      </header>
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2 *:shrink-0">
        {onRunRoutine && <RoutinesBar onRun={onRunRoutine} />}
        <ShortcutsCard shortcuts={shortcuts} />
        <Commands animations={animations} ui={ui} />
        <PerfPanel />
        <section className="flex flex-col gap-4.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg">Widgets</h2>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="secondary">
                  <LayoutGrid /> Choisir
                </Button>
              </MenuTrigger>
              <MenuContent>
                {WIDGETS.map(([id, label, Icon]) => (
                  <MenuCheck key={id} checked={!hidden.includes(id)} onCheckedChange={(on) => toggle(id, on === true)}>
                    <span className="flex items-center gap-2.5">
                      <Icon aria-hidden strokeWidth={1.5} className="size-4.5 text-ring" />
                      {label}
                    </span>
                  </MenuCheck>
                ))}
              </MenuContent>
            </Menu>
          </div>
          {hidden.length === WIDGETS.length && <p className="text-muted-foreground">Tous les widgets sont masqués. « Choisir » les fait revenir.</p>}
          <div className="flex flex-wrap gap-6 empty:hidden *:min-h-80">
            {WIDGETS.filter(([id]) => !hidden.includes(id)).map(([id]) => (
              <div key={id} className="grid min-w-0 flex-[1_1_min(100%,380px)] grid-cols-[minmax(0,1fr)] min-[2100px]:basis-80">
                {views[id]}
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

function Uptime() {
  const { value } = perf.use();
  const minutes = Math.floor((value?.at(-1)?.uptime ?? 0) / 60);
  if (minutes === 0) return null;
  const days = Math.floor(minutes / 1440);
  return (
    <span className="ml-3 font-sans text-base font-normal tracking-normal text-muted-foreground">
      Allumé depuis {days > 0 ? (days === 1 ? "1 jour" : `${days} jours`) : formatMinutes(minutes)}
    </span>
  );
}
