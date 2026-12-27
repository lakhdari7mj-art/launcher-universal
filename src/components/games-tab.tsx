import { Search } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { formatSize, normalize } from "@/lib/format";
import type { Game, Library, Store } from "@/lib/library";

function DriveBar({ drive, games }: { drive: Library["drives"][number]; games: Game[] }) {
  const used = drive.total - drive.free;
  const inGames = Math.min(
    used,
    games.reduce((sum, g) => sum + (g.drive === drive.name ? (g.sizeBytes ?? 0) : 0), 0),
  );
  const percent = (bytes: number) => `${(bytes / drive.total) * 100}%`;
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <div
        aria-hidden
        className="flex h-2 overflow-hidden transition-[clip-path] delay-300 duration-700 ease-out [clip-path:inset(0_0_0_0_round_99px)] motion-safe:starting:[clip-path:inset(0_100%_0_0_round_99px)] rounded-full bg-secondary"
      >
        <div className="bg-primary" style={{ width: percent(inGames) }} />
        <div className="bg-foreground/55" style={{ width: percent(used - inGames) }} />
      </div>
      <p className="text-sm text-muted-foreground">
        Disque {drive.name} {formatSize(inGames)} de jeux, {formatSize(used - inGames)} d’autres fichiers, {formatSize(drive.free)} libres sur{" "}
        {formatSize(drive.total)}.
      </p>
    </div>
  );
}

export function GamesTab({
  games,
  drives,
  deals,
  launch,
  empty,
  selected,
  onSelect,
}: {
  games: Game[];
  drives: Library["drives"];
  deals: DealsState;
  launch: Launch;
  empty: React.ReactNode;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [store, setStore] = useState<"all" | Store>("all");
  const current = games.find((g) => g.id === selected) ?? games[0];
  const shown = games.filter((g) => (store === "all" || g.store === store) && normalize(g.name).includes(normalize(query)));
  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-5 pr-6 pb-6 pl-2 tall:overflow-visible">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[34px] tracking-[-0.015em]">
          Games
          {current && (
            <span className="ml-3 font-sans text-base font-normal tracking-normal text-muted-foreground">
              {games.length === 1 ? "1 jeu installé" : `${games.length} jeux installés`}
            </span>
          )}
        </h1>
        {current && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-65">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Chercher un jeu installé"
                placeholder="Chercher un jeu"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-12 rounded-[14px] pl-10.5"
              />
            </div>
            <Segmented
              label="Magasin"
              value={store}
              onChange={setStore}
              options={[
                ["all", "Tous"],
                ["Steam", "Steam"],
                ["Xbox", "Xbox"],
              ]}
            />
          </div>
        )}
      </header>
      <div className="flex flex-col gap-5 tall:min-h-0 tall:flex-1 tall:flex-row">
        <div className="flex min-w-0 flex-col gap-4 tall:min-h-0 tall:flex-1">
          {current ? <GameHero game={current} launch={launch} className="min-h-[clamp(220px,34vh,380px)] shrink-0" /> : empty}
          {current && (
            <motion.section
              layoutScroll
              aria-label="Jeux installés"
              className="tall:scroll-area tall:scroll-fade tall:-mx-2 tall:-mb-2 tall:min-h-0 tall:flex-1 tall:px-2 tall:pt-3 tall:pb-6"
            >
              {shown.length > 0 ? (
                <GameGrid games={shown} selected={current.id} info="size" onPick={(g) => onSelect(g.id)} />
              ) : (
                <p>Aucun jeu ne correspond à ta recherche.</p>
              )}
            </motion.section>
          )}
          {drives.map((drive) => (
            <DriveBar key={drive.name} drive={drive} games={games} />
          ))}
        </div>
        <DealsCard state={deals} title="Promos et bons plans" className="shrink-0 tall:w-100" />
      </div>
    </div>
  );
}
