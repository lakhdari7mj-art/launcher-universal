import { Monitor } from "lucide-react";

import { CleanupButton } from "@/components/cleanup";
import { Commands, type Animations, type InterfaceSwitch } from "@/components/commands";
import { IslandPanel } from "@/components/island-panel";
import { PcActions } from "@/components/pc-actions";
import { PerfPanel } from "@/components/perf";
import { RoutinesBar } from "@/components/routines-bar";
import { TitleIcon } from "@/components/ui/card";
import { ProgramsWidget } from "@/components/widgets/programs";
import { formatMinutes } from "@/lib/format";
import type { Game } from "@/lib/library";
import { perf } from "@/lib/pc";
import type { RoutineId } from "@/lib/routines";

/** La machine : la régler, voir ce qu'elle fait, puis ce qui l'occupe. */
export function PcTab({
  games,
  animations,
  ui,
  onRunRoutine,
}: {
  games: Game[];
  animations: Animations;
  ui: InterfaceSwitch;
  onRunRoutine: (id: RoutineId) => void;
}) {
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
          <RoutinesBar onRun={onRunRoutine} />
          <CleanupButton games={games} />
          <PcActions />
        </div>
      </header>
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-5 pt-3 pr-6 pb-8 pl-2 *:shrink-0 wide:grid wide:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] wide:content-start wide:items-start">
        <div className="contents wide:flex wide:flex-col wide:gap-5">
          <Commands animations={animations} ui={ui} />
          <div className="order-1 wide:order-none">
            <IslandPanel />
          </div>
        </div>
        <div className="contents wide:flex wide:flex-col wide:gap-5">
          <PerfPanel />
          <div className="order-2 wide:order-none">
            <ProgramsWidget />
          </div>
        </div>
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
