import { Play } from "lucide-react";
import { useEffect, useState } from "react";

import { GameArt } from "@/components/game-art";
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
    <div className="flex flex-col items-end gap-1">
      <Button
        size="lg"
        disabled={status === "starting"}
        onClick={() => {
          setStatus("starting");
          launch(game).catch(() => setStatus("failed"));
        }}
      >
        <Play className="fill-current" />
        {status === "starting" ? "Lancement…" : "Jouer"}
      </Button>
      {status === "failed" && <p role="alert" className="text-sm text-destructive">Le jeu n’a pas pu démarrer.</p>}
    </div>
  );
}

export function GameHero({ game, launch }: { game: Game; launch: Launch }) {
  const played = game.playtimeMinutes ? `${formatPlaytime(game.playtimeMinutes)} de jeu, sur ${game.store}` : `Sur ${game.store}`;
  return (
    <section className="relative flex min-h-[430px] min-w-0 flex-[999_1_560px] items-end overflow-hidden rounded-xl">
      <GameArt
        key={game.id}
        game={game}
        hero
        className="absolute inset-0 size-full transition-opacity duration-[250ms] ease-out starting:opacity-0"
      />
      <div className="relative flex w-full flex-wrap items-center justify-between gap-4 bg-[#0a2024e6] px-7 py-5">
        <div className="min-w-0">
          <p className="text-[#c6dcda]">{formatLastPlayed(game.lastPlayed)}</p>
          <h2 className="text-[40px] break-words">{game.name}</h2>
          <p className="text-[#c6dcda]">{played}</p>
        </div>
        <PlayButton key={game.id} game={game} launch={launch} />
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
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-4">
      {games.map((game) => (
        <button
          key={game.id}
          type="button"
          aria-pressed={selected === undefined ? undefined : game.id === selected}
          onClick={() => onPick(game)}
          className={cn(
            "press cursor-pointer overflow-hidden rounded-lg bg-card text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring",
            game.id === selected && "ring-[3px] ring-primary",
          )}
        >
          <GameArt game={game} className="aspect-[460/215] w-full" />
          <span className="block px-4 pt-3 pb-3.5">
            <strong className="block truncate font-heading text-lg font-semibold">{game.name}</strong>
            <span className="text-sm text-muted-foreground">
              {info === "last"
                ? formatLastPlayed(game.lastPlayed)
                : `${game.store}${game.sizeBytes === null ? "" : `, ${formatSize(game.sizeBytes)}`}`}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
