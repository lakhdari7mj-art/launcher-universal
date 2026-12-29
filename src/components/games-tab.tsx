import { Gamepad2, Search } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

import { DiskSpace } from "@/components/disk-space";
import { PlayStats } from "@/components/play-stats";
import { StoreIcon } from "@/components/store-icon";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Input } from "@/components/ui/input";
import { TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { normalize } from "@/lib/format";
import type { Game, Library, Store } from "@/lib/library";

export function GamesTab({
  games,
  drives,
  launch,
  onDetails,
  empty,
  selected,
  onSelect,
}: {
  games: Game[];
  drives: Library["drives"];
  launch: Launch;
  onDetails: (game: Game) => void;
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
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={Gamepad2} />
          <span>
            Jeux
            {current && (
              <span className="ml-3 font-sans text-base font-normal tracking-normal text-muted-foreground">
                {games.length === 1 ? "1 jeu installé" : `${games.length} jeux installés`}
              </span>
            )}
          </span>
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
                className="glass h-12 rounded-lg pl-10.5"
              />
            </div>
            <PlayStats games={games} />
            <DiskSpace drives={drives} games={games} />
            <Segmented
              label="Magasin"
              value={store}
              onChange={setStore}
              options={[
                ["all", "Tous"],
                [
                  "Steam",
                  <>
                    <StoreIcon store="Steam" />
                    Steam
                  </>,
                ],
                [
                  "Xbox",
                  <>
                    <StoreIcon store="Xbox" />
                    Xbox
                  </>,
                ],
              ]}
            />
          </div>
        )}
      </header>
      <div className="flex min-w-0 flex-col gap-4 tall:min-h-0 tall:flex-1 wide:columns-app wide:grid-rows-[minmax(0,1fr)]">
          {current ? <GameHero game={current} launch={launch} onDetails={onDetails} className="min-h-[clamp(220px,34vh,380px)] shrink-0 wide:col-span-4 wide:h-full min-[4400px]:col-span-8" /> : empty}
          {current && (
            <motion.section
              layoutScroll
              aria-label="Jeux installés"
              className="min-w-0 tall:scroll-area tall:scroll-fade tall:-mx-2 tall:-mb-2 tall:min-h-0 tall:flex-1 tall:px-2 tall:pt-3 tall:pb-6 wide:col-[span_8] wide:mx-0 wide:h-full wide:px-0 wide:[--cols:8] min-[3100px]:col-[span_12] min-[3100px]:[--cols:12] min-[4400px]:col-[span_16] min-[4400px]:[--cols:16]"
            >
              {shown.length > 0 ? (
                <GameGrid
                  games={shown}
                  selected={current.id}
                  info="size"
                  onPick={(g) => {
                    onSelect(g.id);
                    onDetails(g);
                  }}
                />
              ) : (
                <p>Aucun jeu ne correspond à ta recherche.</p>
              )}
            </motion.section>
          )}
      </div>
    </div>
  );
}
