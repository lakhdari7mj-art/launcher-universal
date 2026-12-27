import { useState } from "react";

import { DealList } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Example } from "@/components/home-tab";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatSize, normalize } from "@/lib/format";
import type { Game, Library, Store } from "@/lib/library";
import { sampleDeals } from "@/lib/samples";

function DriveBar({ drive, games }: { drive: Library["drives"][number]; games: Game[] }) {
  const used = drive.total - drive.free;
  const inGames = Math.min(used, games.reduce((sum, g) => sum + (g.drive === drive.name ? (g.sizeBytes ?? 0) : 0), 0));
  const percent = (bytes: number) => `${(bytes / drive.total) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className="flex h-3.5 overflow-hidden rounded-full bg-border">
        <div className="bg-primary" style={{ width: percent(inGames) }} />
        <div className="bg-paper" style={{ width: percent(used - inGames) }} />
      </div>
      <p className="text-[#d3e4e2]">
        Disque {drive.name} {formatSize(inGames)} de jeux, {formatSize(used - inGames)} d’autres fichiers, {formatSize(drive.free)} libres
        sur {formatSize(drive.total)}.
      </p>
    </div>
  );
}

export function GamesTab({
  games,
  drives,
  launch,
  empty,
  selected,
  onSelect,
}: {
  games: Game[];
  drives: Library["drives"];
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
        {current ? <GameHero game={current} launch={launch} /> : empty}
        <Card className="flex-[1_1_400px]">
          <CardTitle className="min-h-11">Promos et bons plans <Example /></CardTitle>
          <DealList deals={sampleDeals} />
        </Card>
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
              <ToggleGroup type="single" aria-label="Magasin" value={store} onValueChange={(v) => v && setStore(v as typeof store)}>
                <ToggleGroupItem value="all">Tous</ToggleGroupItem>
                <ToggleGroupItem value="Steam">Steam</ToggleGroupItem>
                <ToggleGroupItem value="Xbox">Xbox</ToggleGroupItem>
              </ToggleGroup>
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
