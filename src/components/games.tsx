import { Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { GameArt } from "@/components/game-art";
import { Crossfade } from "@/components/effects/crossfade";
import { Tilt } from "@/components/effects/tilt";
import { Button } from "@/components/ui/button";
import { formatLastPlayed, formatPlaytime, formatSize } from "@/lib/format";
import type { Game } from "@/lib/library";
import { cn } from "@/lib/utils";

export type Launch = (game: Game) => Promise<void>;

function PlayButton({ game, launch }: { game: Game; launch: Launch }) {
  const [status, setStatus] = useState<"idle" | "starting" | "failed">("idle");
  useEffect(() => {
    if (status !== "starting") return;
    const timer = setTimeout(() => setStatus("idle"), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="lg"
        disabled={status === "starting"}
        onClick={() => {
          setStatus("starting");
          launch(game).catch(() => setStatus("failed"));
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

/** L'image du jeu en grand. `children` se pose dessus, à droite. */
export function GameHero({ game, launch, className, children }: { game: Game; launch: Launch; className?: string; children?: React.ReactNode }) {
  const played = game.playtimeMinutes ? `${formatPlaytime(game.playtimeMinutes)} de jeu, sur ${game.store}` : `Sur ${game.store}`;
  return (
    <section
      className={cn(
        "relative isolate flex min-h-[430px] min-w-0 flex-col justify-end gap-6 overflow-hidden rounded-2xl p-5 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)] sm:p-7 lg:flex-row lg:items-end lg:justify-between",
        className,
      )}
    >
      <div className="absolute inset-0 -z-20">
        <Crossfade id={game.id} zoom>
          <GameArt game={game} hero className="size-full" />
        </Crossfade>
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_12_16/0.92),rgb(6_12_16/0.62)_80%,transparent)] lg:bg-[linear-gradient(to_top,rgb(6_12_16/0.92),rgb(6_12_16/0.55)_42%,transparent_78%)] shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] rounded-[inherit]"
      />
      <div key={game.id} className="rise flex min-w-0 flex-1 flex-col items-start gap-5 pt-32 lg:pt-0">
        <div className="min-w-0">
          <p className="text-foreground/85">{formatLastPlayed(game.lastPlayed)}</p>
          <h2 className="text-[clamp(36px,4.6vw,60px)] leading-[1.02] tracking-[-0.02em] text-balance break-words">{game.name}</h2>
          <p className="mt-2 text-foreground/85">{played}</p>
        </div>
        <PlayButton game={game} launch={launch} />
      </div>
      {children}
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
        info === "last" ? "grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))]" : "grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))]",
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
                    "group press glass relative block w-full cursor-pointer overflow-hidden rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                    game.id === selected && "ring-[3px] ring-primary",
                  )}
                >
                  <span className="block overflow-hidden">
                    <GameArt
                      game={game}
                      className="aspect-[460/215] w-full transition-[scale] duration-300 ease-out motion-safe:group-hover:scale-105"
                    />
                  </span>
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgb(255_255_255/0.22)_50%,transparent_65%)] opacity-0 transition-[opacity,translate] duration-500 ease-out motion-safe:-translate-x-1/2 motion-safe:group-hover:translate-x-1/3 motion-safe:group-hover:opacity-100"
                  />
                  <span className="block px-4 pt-3 pb-3.5">
                    <strong className="block truncate font-heading text-lg font-semibold">{game.name}</strong>
                    <span className="text-sm text-muted-foreground">
                      {info === "last"
                        ? formatLastPlayed(game.lastPlayed)
                        : `${game.store}${game.sizeBytes === null ? "" : `, ${formatSize(game.sizeBytes)}`}`}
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
