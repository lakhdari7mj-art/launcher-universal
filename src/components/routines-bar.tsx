import { Gamepad2, Moon, Sparkles, Timer, Video, type LucideIcon } from "lucide-react";

import { ROUTINES, type RoutineId } from "@/lib/routines";
import { cn } from "@/lib/utils";

const ICONS: Record<RoutineId, LucideIcon> = {
  focus: Timer,
  gaming: Gamepad2,
  evening: Moon,
  meeting: Video,
};

/** Barre compacte de Modes / Routines en 1 clic (Home & PC). */
export function RoutinesBar({ onRun, className }: { onRun: (id: RoutineId) => void; className?: string }) {
  return (
    <section aria-label="Modes rapides" className={cn("flex flex-wrap items-center gap-2.5", className)}>
      <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Sparkles aria-hidden className="size-3.5 text-(--accent-color)" />
        Modes
      </span>
      {ROUTINES.map((routine) => {
        const Icon = ICONS[routine.id];
        return (
          <button
            key={routine.id}
            type="button"
            title={routine.subtitle}
            onClick={() => onRun(routine.id)}
            className="press group flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#121622]/90 px-3.5 text-left text-sm font-medium text-foreground/90 outline-none hover:bg-[#191f2e] focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              backgroundImage: `radial-gradient(95% 130% at 0% 0%, rgb(${routine.rgb} / 0.14), transparent 68%)`,
            }}
          >
            <span
              aria-hidden
              className="grid size-6 place-items-center rounded-lg"
              style={{
                color: routine.tint,
                backgroundColor: `rgb(${routine.rgb} / 0.16)`,
                boxShadow: `inset 0 0 0 1px rgb(${routine.rgb} / 0.28)`,
              }}
            >
              <Icon strokeWidth={1.9} className="size-3.5" />
            </span>
            <span>{routine.name}</span>
          </button>
        );
      })}
    </section>
  );
}
