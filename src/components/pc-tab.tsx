import { Monitor } from "lucide-react";

import { CleanupButton } from "@/components/cleanup";
import { Commands, type Animations, type InterfaceSwitch } from "@/components/commands";
import { IslandPanel } from "@/components/island-panel";
import { PcActions } from "@/components/pc-actions";
import { PerfPanel } from "@/components/perf";
import { RoutinesBar } from "@/components/routines-bar";
import { Band, Cell } from "@/components/ui/board";
import { TitleIcon } from "@/components/ui/card";
import { ProgramsWidget } from "@/components/widgets/programs";
import { formatMinutes } from "@/lib/format";
import { useColumns } from "@/lib/grid";
import type { Game } from "@/lib/library";
import { perf } from "@/lib/pc";
import type { RoutineId } from "@/lib/routines";

/** La machine : la régler, voir ce qu'elle fait, puis ce qui l'occupe. */
export function PcTab({ games, animations, ui, onRunRoutine }: { games: Game[]; animations: Animations; ui: InterfaceSwitch; onRunRoutine: (id: RoutineId) => void }) {
  const columns = useColumns();
  const left = columns === 24 ? 8 : columns > 6 ? 4 : columns;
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
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2 *:shrink-0 wide:columns-app wide:content-start wide:items-start">
        <Band columns={left} className="gap-6">
          <Commands columns={left} animations={animations} ui={ui} />
          <IslandPanel />
        </Band>
        <Band columns={columns - (left === columns ? 0 : left)}>
          <PerfPanel
            last={
              <Cell size={columns === 12 || columns === 24 || columns < 6 ? "4x2" : "6x2"}>
                <ProgramsWidget />
              </Cell>
            }
          />
        </Band>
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
    <span className="ml-3 font-sans text-base font-normal tracking-normal text-muted-foreground">Allumé depuis {days > 0 ? (days === 1 ? "1 jour" : `${days} jours`) : formatMinutes(minutes)}</span>
  );
}
