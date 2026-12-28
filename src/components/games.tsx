import { Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { StoreBadge, StoreIcon } from "@/components/store-icon";
import { TimeBadge } from "@/components/game-times";
import { GameArt } from "@/components/game-art";
import { Crossfade } from "@/components/effects/crossfade";
import { Drift } from "@/components/effects/drift";
import { Tilt } from "@/components/effects/tilt";
import { Button } from "@/components/ui/button";
import { formatLastPlayed, formatPlaytime, formatSize } from "@/lib/format";
import type { Game } from "@/lib/library";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export type Launch = (game: Game) => Promise<void>;

export function PlayButton({ game, launch, size = "lg" }: { game: Game; launch: Launch; size?: "lg" | "default" }) {
  const [status, setStatus] = useState<"idle" | "starting" | "failed">("idle");
  useEffect(() => {
    if (status !== "starting") return;
    const timer = setTimeout(() => setStatus("idle"), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size={size}
        disabled={status === "starting"}
        onClick={() => {
          setStatus("starting");
          toast(`Lancement de ${game.name}`, { detail: `Via ${game.store}`, tone: "accent" });
          launch(game).catch(() => {
            setStatus("failed");
            toast(`Impossible de lancer ${game.name}`, { tone: "error" });
          });
        }}
      >
        <Play className={cn("fill-current transition-[translate] duration-200 ease-out", status === "starting" && "translate-x-1")} />
        {status === "starting" ? "Lancement…" : "Jouer"}
      </Button>
      {status === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          Le jeu n’a pas pu démarrer.
        </p>
      )}
    </div>
  );
}

/** L'image du jeu en grand. */
export function GameHero({
  game,
  launch,
  onDetails,
  compact,
  className,
}: {
  game: Game;
  launch: Launch;
  onDetails: (game: Game) => void;
  /** Dans une petite place : le nom moins grand, les lignes plus serrées. */
  compact?: boolean;
  className?: string;
}) {
  const played = game.playtimeMinutes ? `${formatPlaytime(game.playtimeMinutes)} de jeu` : null;
  return (
    <section
      className={cn(
        "relative isolate flex min-w-0 flex-col justify-end gap-6 overflow-hidden rounded-2xl p-5 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]",
        compact ? "min-h-80 lg:min-h-0 sm:p-6" : "min-h-[430px] sm:p-7",
        className,
      )}
    >
      <div className="absolute inset-0 -z-20">
        <Drift>
          <Crossfade id={game.id} zoom>
            <GameArt game={game} hero className="size-full" />
          </Crossfade>
        </Drift>
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_12_16/0.92),rgb(6_12_16/0.55)_42%,transparent_78%)] shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] rounded-[inherit]"
      />
      <div key={game.id} className="rise flex min-w-0 flex-col items-start gap-5">
        <div className="min-w-0">
          <p className="text-foreground/85">{formatLastPlayed(game.lastPlayed)}</p>
          <h2 className={cn("leading-[1.04] font-light tracking-[-0.025em] text-balance break-words", compact ? "text-[clamp(30px,2.7vw,60px)]" : "text-[clamp(36px,4.2vw,56px)]")}>{game.name}</h2>
          <p className="mt-2 flex items-center gap-2 text-foreground/85">
            <StoreIcon store={game.store} />
            {game.store}
            {played && `, ${played}`}
          </p>
          <p className="mt-1 text-foreground/85 empty:hidden">
            <TimeBadge game={game} full />
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <PlayButton game={game} launch={launch} />
          <Button variant="secondary" size="lg" onClick={() => onDetails(game)}>
            Voir la fiche
          </Button>
        </div>
      </div>
    </section>
  );
}

export function GameGrid({
  games,
  selected,
  info,
  onPick,
}: {
  games: Game[];
  selected?: string;
  info: "size" | "last";
  onPick: (game: Game) => void;
}) {
  return (
    <div
      className={cn(
        "grid gap-4",
        info === "last" ? "grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))]" : "grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] wide:grid-cols-[repeat(auto-fill,minmax(330px,1fr))]",
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {games.map((game, i) => (
          <motion.div key={game.id} layout exit={{ opacity: 0, scale: 0.94 }} transition={{ type: "spring", bounce: 0, duration: 0.4 }}>
            <div className="rise" style={{ "--i": Math.min(i, 9) } as React.CSSProperties}>
              <Tilt>
                <button
                  type="button"
                  aria-pressed={selected === undefined ? undefined : game.id === selected}
                  onClick={() => onPick(game)}
                  className={cn(
                    "group press relative block aspect-[16/10] w-full shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_20px_40px_-24px_rgb(0_0_0/0.8)] cursor-pointer overflow-hidden rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                    game.id === selected && "ring-[3px] ring-primary",
                  )}
                >
                  <GameArt
                    game={game}
                    className="absolute inset-0 size-full transition-[opacity,scale] duration-400 ease-out motion-safe:[@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105"
                  />
                  <span
                    aria-hidden
                    className="absolute inset-0 bg-[linear-gradient(to_top,rgb(6_12_16/0.9),rgb(6_12_16/0.35)_45%,transparent_72%)]"
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgb(255_255_255/0.22)_50%,transparent_65%)] opacity-0 transition-[opacity,translate] duration-500 ease-out motion-safe:-translate-x-1/2 motion-safe:group-hover:translate-x-1/3 motion-safe:group-hover:opacity-100"
                  />
                  <StoreBadge store={game.store} className="absolute top-3 right-3" />
                  <span className="absolute inset-x-0 bottom-0 px-4 pb-3.5">
                    <strong className="line-clamp-2 text-xl leading-tight font-medium">{game.name}</strong>
                    <span className="mt-0.5 flex justify-between gap-2 text-sm text-foreground/80">
                      <span className="truncate">
                        {info === "last" ? formatLastPlayed(game.lastPlayed) : game.sizeBytes === null ? "" : formatSize(game.sizeBytes)}
                      </span>
                      <TimeBadge game={game} />
                    </span>
                  </span>
                </button>
              </Tilt>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
