import { Check, LayoutGrid, PanelLeft, Play, Settings, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SwitchMark } from "@/components/ui/switch-mark";
import type { InterfaceMode } from "@/lib/interface-mode";
import { cn } from "@/lib/utils";

type SettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: InterfaceMode;
  onChangeMode: (mode: InterfaceMode) => void;
  animationsOn: boolean;
  animationsPaused: boolean;
  onToggleAnimations: (on: boolean) => void;
  splashEnabled: boolean;
  onToggleSplash: (on: boolean) => void;
  onReplaySplash: () => void;
};

/** Fenêtre de paramètres d'apparence : bascule Horizon / Classique, animations et écran de démarrage. */
export function SettingsDialog({
  open,
  onOpenChange,
  mode,
  onChangeMode,
  animationsOn,
  animationsPaused,
  onToggleAnimations,
  splashEnabled,
  onToggleSplash,
  onReplaySplash,
}: SettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[min(36rem,calc(100%-2rem))] gap-5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[rgb(var(--accent-rgb)/0.15)] text-(--accent-color) ring-1 ring-inset ring-[rgb(var(--accent-rgb)/0.28)]">
            <Settings className="size-4.5" />
          </span>
          <div>
            <DialogTitle className="text-xl">Paramètres d’interface</DialogTitle>
            <DialogDescription className="mt-0.5 text-sm">
              Choisis le style d’Everdock et règle les animations au démarrage.
            </DialogDescription>
          </div>
        </div>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-foreground/85">Style de l’interface</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <ModeOption
              active={mode === "horizon"}
              title="Horizon"
              description="Navigation intégrée en haut, fond plein écran et cartes vitrées pensées pour la souris."
              icon={LayoutGrid}
              preview="horizon"
              onClick={() => onChangeMode("horizon")}
            />
            <ModeOption
              active={mode === "classic"}
              title="Classique"
              description="Barre latérale repliable à gauche et barre de titre dédiée."
              icon={PanelLeft}
              preview="classic"
              onClick={() => onChangeMode("classic")}
            />
          </div>
        </section>

        <section className="flex flex-col gap-2.5 border-t border-white/10 pt-4">
          <h3 className="text-sm font-medium text-foreground/85">Animations & démarrage</h3>

          <button
            type="button"
            role="switch"
            aria-checked={splashEnabled}
            onClick={() => onToggleSplash(!splashEnabled)}
            className="press flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl bg-white/[0.04] px-4 py-3 text-left ring-1 ring-inset ring-white/8 outline-none hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">Animation au démarrage</span>
              <span className="block text-xs text-muted-foreground">Affiche le logo et le nom Everdock à l’ouverture.</span>
            </span>
            <SwitchMark on={splashEnabled} />
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={animationsOn}
            onClick={() => onToggleAnimations(!animationsOn)}
            className="press flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl bg-white/[0.04] px-4 py-3 text-left ring-1 ring-inset ring-white/8 outline-none hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Sparkles className="size-3.5 text-(--accent-color)" />
                Animations de l’interface
              </span>
              <span className="block text-xs text-muted-foreground">
                {!animationsOn
                  ? "Désactivées pour une interface immobile."
                  : animationsPaused
                    ? "En pause automatiquement (jeu actif ou charge graphique)."
                    : "Transitions fluides et fond ambiant actifs."}
              </span>
            </span>
            <SwitchMark on={animationsOn} />
          </button>

          <div className="mt-1 flex items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onReplaySplash();
              }}
            >
              <Play className="size-3.5 fill-current" />
              Rejouer l’intro
            </Button>
            <Button size="sm" onClick={() => onOpenChange(false)}>
              Fermer
            </Button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}

function ModeOption({
  active,
  title,
  description,
  icon: Icon,
  preview,
  onClick,
}: {
  active: boolean;
  title: string;
  description: string;
  icon: typeof LayoutGrid;
  preview: InterfaceMode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "press group relative flex cursor-pointer flex-col gap-3 rounded-2xl p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-[rgb(var(--accent-rgb)/0.14)] ring-1 ring-inset ring-[rgb(var(--accent-rgb)/0.55)]"
          : "bg-white/[0.035] ring-1 ring-inset ring-white/8 hover:bg-white/[0.065]",
      )}
    >
      {/* Mini schéma visuel du layout */}
      <div
        aria-hidden
        className="relative h-20 w-full overflow-hidden rounded-xl bg-[#070b14] p-2 ring-1 ring-inset ring-white/8"
      >
        {preview === "horizon" ? (
          <div className="flex h-full flex-col gap-1.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-4 rounded-full bg-white/85" />
                <span className="h-1 w-3 rounded-full bg-white/25" />
                <span className="h-1 w-3 rounded-full bg-white/25" />
              </div>
              <span className="h-1.5 w-5 rounded-full bg-white/35" />
            </div>
            <div className="grid flex-1 grid-cols-3 gap-1.5">
              <div className="col-span-2 flex flex-col justify-end rounded-md bg-linear-to-tr from-[#142038] to-[#23375a]/70 p-1.5">
                <span className="h-1.5 w-8 rounded-full bg-white/90" />
                <span className="mt-1 h-2 w-6 rounded-full bg-white" />
              </div>
              <div className="rounded-md bg-white/[0.08] ring-1 ring-inset ring-white/10" />
            </div>
            <div className="grid h-4 grid-cols-3 gap-1.5">
              <div className="rounded-sm bg-white/[0.07]" />
              <div className="rounded-sm bg-white/[0.07]" />
              <div className="rounded-sm bg-white/[0.07]" />
            </div>
          </div>
        ) : (
          <div className="flex h-full gap-1.5">
            <div className="flex w-5 flex-col items-center gap-1 rounded-md bg-white/[0.09] py-1.5">
              <span className="size-1.5 rounded-full bg-[#7cc4ff]" />
              <span className="size-1.5 rounded-full bg-white/30" />
              <span className="size-1.5 rounded-full bg-white/30" />
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="h-2.5 w-1/2 rounded-full bg-white/12" />
              <div className="grid flex-1 grid-cols-2 gap-1.5">
                <div className="rounded-md bg-white/[0.08]" />
                <div className="rounded-md bg-white/[0.08]" />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Icon className="size-3.5 text-(--accent-color)" />
            <span>{title}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {active && (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-(--accent-color) text-[#071019]">
            <Check className="size-3 stroke-[2.5]" />
          </span>
        )}
      </div>
    </button>
  );
}
