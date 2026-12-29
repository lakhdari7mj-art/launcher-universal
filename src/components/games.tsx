import { Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { StoreBadge, StoreIcon } from "@/components/store-icon";
import { TimeBadge } from "@/components/game-times";
import { GameArt, HeroArt } from "@/components/game-art";
import { Crossfade } from "@/components/effects/crossfade";
import { Drift } from "@/components/effects/drift";
import { Tilt } from "@/components/effects/tilt";
import { Button } from "@/components/ui/button";
import { formatLastPlayed, formatPlaytime, formatSize } from "@/lib/format";
import type { Game } from "@/lib/library";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export type Launch = (game: Game) => Promise<void>;

export function PlayButton({
  game,
  launch,
  size = "lg",
  pill = false,
}: {
  game: Game;
  launch: Launch;
  size?: "lg" | "default";
  pill?: boolean;
}) {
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
        className={cn(
          pill &&
            "h-12 rounded-full bg-white! bg-none! px-8 text-[16px] font-semibold text-[#070b14]! shadow-[0_12px_32px_-10px_rgb(255_255_255/0.55)] hover:bg-white/92!",
        )}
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

/** Hero sans bordure du mode Horizon : posé sur le fond plein écran avec 4 miniatures cliquables à la souris. */
export function HorizonGameHero({
  game,
  switcherGames,
  onSwitchGame,
  launch,
  onDetails,
  className,
}: {
  game: Game;
  switcherGames: Game[];
  onSwitchGame: (game: Game) => void;
  launch: Launch;
  onDetails: (game: Game) => void;
  className?: string;
}) {
  const playtime = game.playtimeMinutes ? formatPlaytime(game.playtimeMinutes) : null;
  const metaParts = [game.store, playtime].filter(Boolean);

  return (
    <section className={cn("flex min-h-[290px] min-w-0 flex-col justify-end gap-6 py-4", className)}>
      <div key={game.id} className="rise flex min-w-0 flex-col items-start gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.14em] text-white/68 uppercase">{metaParts.join(" · ")}</p>
          <h2 className="mt-1.5 text-[clamp(36px,4.4vw,54px)] leading-[1.04] font-light tracking-[-0.025em] text-white text-balance break-words">
            {game.name}
          </h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-white/75">
            <span className="inline-flex items-center gap-1.5">
              <StoreIcon store={game.store} />
              {formatLastPlayed(game.lastPlayed)}
            </span>
            <span className="empty:hidden">
              <TimeBadge game={game} full />
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <PlayButton game={game} launch={launch} pill />
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onDetails(game)}
            className="h-12 rounded-full bg-white/10 px-6 text-[15px] font-medium text-white/92 ring-1 ring-inset ring-white/16 hover:bg-white/18"
          >
            Voir la fiche
          </Button>
        </div>
      </div>

      {switcherGames.length > 1 && (
        <div aria-label="Changer le jeu mis en avant" className="flex flex-wrap items-center gap-2.5 pt-1">
          {switcherGames.slice(0, 4).map((item) => {
            const active = item.id === game.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                title={item.name}
                onClick={() => onSwitchGame(item)}
                className={cn(
                  "press group relative h-[62px] w-[108px] shrink-0 cursor-pointer overflow-hidden rounded-xl outline-none transition-[transform,box-shadow,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-white",
                  active
                    ? "opacity-100 ring-2 ring-white shadow-[0_10px_24px_-8px_rgb(0_0_0/0.85)]"
                    : "opacity-68 ring-1 ring-white/16 hover:opacity-100 hover:ring-white/40",
                )}
              >
                <GameArt game={item} className="size-full object-cover" />
                <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute inset-x-1.5 bottom-1 truncate text-left text-[11px] font-medium text-white/92">
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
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
            <HeroArt game={game} />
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
