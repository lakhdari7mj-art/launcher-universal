import { useState } from "react";

import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { formatSize, normalize } from "@/lib/format";
import type { Game, Library, Store } from "@/lib/library";

function DriveBar({ drive, games }: { drive: Library["drives"][number]; games: Game[] }) {
  const used = drive.total - drive.free;
  const inGames = Math.min(used, games.reduce((sum, g) => sum + (g.drive === drive.name ? (g.sizeBytes ?? 0) : 0), 0));
  const percent = (bytes: number) => `${(bytes / drive.total) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className="flex h-3 overflow-hidden transition-[clip-path] delay-300 duration-700 ease-out [clip-path:inset(0_0_0_0_round_99px)] motion-safe:starting:[clip-path:inset(0_100%_0_0_round_99px)] rounded-full bg-secondary">
        <div className="bg-primary" style={{ width: percent(inGames) }} />
        <div className="bg-foreground/55" style={{ width: percent(used - inGames) }} />
      </div>
      <p className="text-muted-foreground">
        Disque {drive.name} {formatSize(inGames)} de jeux, {formatSize(used - inGames)} d’autres fichiers, {formatSize(drive.free)} libres
        sur {formatSize(drive.total)}.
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
    <>
      <h1 className="text-[38px]">Games</h1>
      <div className="flex flex-wrap gap-6">
        {current ? <GameHero game={current} launch={launch} className="flex-[999_1_560px]" /> : empty}
        <DealsCard state={deals} title="Promos et bons plans" className="max-h-[540px] flex-[1_1_400px]" />
      </div>
      {current && (
        <section className="flex flex-col gap-4.5 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-[26px]">
              {games.length === 1 ? "1 jeu installé" : `${games.length} jeux installés`}
            </h2>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex w-65 flex-col gap-1">
                <Label htmlFor="search">Chercher un jeu installé</Label>
                <Input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Segmented label="Magasin" value={store} onChange={setStore} options={[["all", "Tous"], ["Steam", "Steam"], ["Xbox", "Xbox"]]} />
            </div>
          </div>
          {shown.length > 0 ? (
            <GameGrid
              games={shown}
              selected={current.id}
              info="size"
              onPick={(g) => {
                onSelect(g.id);
                window.scrollTo({ top: 0 });
              }}
            />
          ) : (
            <p>Aucun jeu ne correspond à ta recherche.</p>
          )}
          {drives.map((drive) => (
            <DriveBar key={drive.name} drive={drive} games={games} />
          ))}
        </section>
      )}
    </>
  );
}
