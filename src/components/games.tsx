import { Clock, Gamepad2, HardDrive, Play, Star } from "lucide-react";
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
import { gameDetails, type Details, type Game } from "@/lib/library";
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

/** Carte Hero du mode Horizon : visuel du jeu dans la carte, commandes à gauche, infos utiles à droite. */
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
  const [details, setDetails] = useState<Details | null>(null);
  useEffect(() => {
    let current = true;
    setDetails(null);
    void gameDetails(game.id).then((found) => current && setDetails(found), () => null);
    return () => {
      current = false;
    };
  }, [game.id]);

  const playtime = game.playtimeMinutes ? formatPlaytime(game.playtimeMinutes) : null;
  const metaParts = [game.store, playtime].filter(Boolean);

  return (
    <section
      className={cn(
        "relative isolate flex min-h-[340px] min-w-0 flex-col justify-between gap-5 overflow-hidden rounded-2xl p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_0_0_1px_rgb(255_255_255/0.09),0_28px_60px_-26px_rgb(0_0_0/0.88)] sm:p-7",
        className,
      )}
    >
      {/* Artwork du jeu dans la carte */}
      <div className="absolute inset-0 -z-20">
        <Drift>
          <Crossfade id={game.id} zoom>
            <HeroArt game={game} />
          </Crossfade>
        </Drift>
      </div>
      {/* Vignette équilibrée pour une lisibilité parfaite à gauche comme à droite */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 rounded-[inherit]"
        style={{
          background:
            "linear-gradient(95deg, rgb(6 10 18 / 0.92) 0%, rgb(6 10 18 / 0.62) 44%, rgb(6 10 18 / 0.28) 68%, rgb(6 10 18 / 0.84) 100%), linear-gradient(to top, rgb(6 10 18 / 0.9) 0%, transparent 55%)",
        }}
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between gap-6 lg:flex-row lg:items-end">
        {/* Colonne gauche : titre, actions et miniatures de bascule */}
        <div className="flex min-w-0 flex-1 flex-col justify-end gap-5">
          <div key={game.id} className="rise flex min-w-0 flex-col items-start gap-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">{metaParts.join(" · ")}</p>
              <h2 className="mt-1 text-[clamp(32px,3.6vw,50px)] leading-[1.04] font-light tracking-[-0.025em] text-white text-balance break-words">
                {game.name}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14.5px] text-white/80">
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
                className="h-12 rounded-full bg-white/12 px-6 text-[15px] font-medium text-white/95 ring-1 ring-inset ring-white/18 backdrop-blur-md hover:bg-white/20"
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
                      "press group relative h-[60px] w-[104px] shrink-0 cursor-pointer overflow-hidden rounded-xl outline-none transition-[transform,box-shadow,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-white",
                      active
                        ? "opacity-100 ring-2 ring-white shadow-[0_10px_24px_-8px_rgb(0_0_0/0.85)]"
                        : "opacity-72 ring-1 ring-white/18 hover:opacity-100 hover:ring-white/45",
                    )}
                  >
                    <GameArt game={item} className="size-full object-cover" />
                    <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                    <span className="absolute inset-x-1.5 bottom-1 truncate text-left text-[11px] font-medium text-white/95">
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Colonne droite : fiche infos pertinentes en verre fumé */}
        <aside className="hidden w-76 shrink-0 flex-col gap-3 rounded-2xl bg-[#070b14]/72 p-4 ring-1 ring-inset ring-white/14 backdrop-blur-xl xl:flex">
          <div className="grid grid-cols-2 gap-2.5">
            <HeroStat icon={Clock} label="Temps joué" value={playtime ?? "Nouveau"} />
            <HeroStat
              icon={HardDrive}
              label={`Disque ${game.drive || ""}`.trim()}
              value={game.sizeBytes !== null ? formatSize(game.sizeBytes) : "—"}
            />
            {details?.metacritic ? (
              <HeroStat icon={Star} label="Metacritic" value={`${details.metacritic} / 100`} accent />
            ) : (
              <HeroStat icon={Gamepad2} label="Plateforme" value={game.store} />
            )}
            <HeroStat
              icon={Gamepad2}
              label={details?.controller ? "Manette" : "Sortie"}
              value={details?.controller ?? details?.released ?? "Installé"}
            />
          </div>

          {details?.genres && details.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {details.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-white/82 ring-1 ring-inset ring-white/10"
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          {details?.description && (
            <p className="line-clamp-3 text-xs leading-relaxed text-white/70">{details.description}</p>
          )}
        </aside>
      </div>
    </section>
  );
}

function HeroStat({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white/[0.05] px-3 py-2 ring-1 ring-inset ring-white/8">
      <div className="flex items-center gap-1.5 text-[11px] text-white/55">
        <Icon aria-hidden className="size-3 shrink-0 text-[#7cc4ff]" />
        <span className="truncate">{label}</span>
      </div>
      <p className={cn("mt-0.5 truncate text-sm font-medium tabular-nums", accent ? "text-[#5ce0b8]" : "text-white/95")}>
        {value}
      </p>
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
      className="columns-app"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {games.map((game, i) => (
          <motion.div key={game.id} layout className={info === "size" ? "wide:col-span-2" : undefined} exit={{ opacity: 0, scale: 0.94 }} transition={{ type: "spring", bounce: 0, duration: 0.4 }}>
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
                    <strong className="line-clamp-2 text-lg leading-tight font-medium">{game.name}</strong>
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
