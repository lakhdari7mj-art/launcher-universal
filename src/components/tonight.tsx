import { BookOpen, Leaf, Puzzle, Shuffle, SlidersHorizontal, Sparkles, Swords, Users, type LucideIcon } from "lucide-react";
import { useContext, useEffect, useState } from "react";

import { AiTrouble } from "@/components/ai-trouble";
import { GameArt } from "@/components/game-art";
import { PlayButton, type Launch } from "@/components/games";
import { StoreBadge } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tiles } from "@/components/ui/tiles";
import type { Game } from "@/lib/library";
import { Running } from "@/lib/motion";
import { load, store } from "@/lib/storage";
import { askTonight, type Tonight as Answer } from "@/lib/tonight";
import { cn } from "@/lib/utils";

const TIMES: [string, string, string][] = [
  ["30", "30", "minutes"],
  ["60", "1", "heure"],
  ["120", "2", "heures"],
  ["240", "4 +", "toute la soirée"],
];

const MOODS: [string, string, LucideIcon, string][] = [
  ["peu importe", "Peu importe", Shuffle, "#f4f7f8"],
  ["se détendre, sans pression", "Détente", Leaf, "#9fe0b4"],
  ["de l'action et du rythme", "Action", Swords, "#ff9eae"],
  ["une bonne histoire", "Histoire", BookOpen, "#ffd98a"],
  ["réfléchir, construire ou planifier", "Réflexion", Puzzle, "#8fd3f0"],
  ["jouer avec des amis", "Entre amis", Users, "#f5a9d0"],
];

const SHUFFLE_MS = 620;
const HAND = [
  "z-30 scale-100",
  "z-20 translate-x-[28%] translate-y-[3%] rotate-[9deg] scale-[0.9] opacity-80",
  "z-20 -translate-x-[28%] translate-y-[3%] -rotate-[9deg] scale-[0.9] opacity-80",
  "z-10 translate-y-[-6%] scale-[0.84] opacity-0",
];

/** Une main de cartes, avec les jeux du PC. L'IA réfléchit : elles se mélangent. */
function Hand({ games, busy }: { games: Game[]; busy: boolean }) {
  const running = useContext(Running);
  const [turn, setTurn] = useState(0);
  const shuffling = busy && running && games.length > 1;
  useEffect(() => {
    if (!shuffling) return;
    const timer = window.setInterval(() => setTurn((t) => t + 1), SHUFFLE_MS);
    return () => window.clearInterval(timer);
  }, [shuffling]);
  return (
    <div aria-hidden className="relative hidden w-[clamp(300px,26%,420px)] shrink-0 place-items-center xl:grid">
      {games.map((game, i) => (
        <div
          key={game.id}
          className={cn(
            "absolute aspect-[3/4] h-[min(88%,300px)] overflow-hidden rounded-2xl shadow-[0_24px_40px_-18px_rgb(0_0_0/0.8),inset_0_0_0_1px_rgb(255_255_255/0.2)] transition-[transform,translate,rotate,scale,opacity] duration-450 ease-out",
            HAND[Math.min((i + turn) % games.length, HAND.length - 1)],
          )}
        >
          <GameArt game={game} className="size-full" />
        </div>
      ))}
    </div>
  );
}

type Pick = { game: Game; reason: string };

/** Un jeu proposé : son image en grand, la raison, et de quoi le lancer. */
function PickCard({
  pick: { game, reason },
  best = false,
  launch,
  onOpenGame,
}: {
  pick: Pick;
  best?: boolean;
  launch: Launch;
  onOpenGame: (game: Game) => void;
}) {
  return (
    <article
      className={cn("relative isolate flex flex-1 flex-col justify-end overflow-hidden rounded-2xl", best ? "min-h-90 p-6 sm:p-7" : "min-h-43 p-5")}
    >
      <GameArt game={game} hero={best} className="absolute inset-0 -z-20 size-full" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_12_16/0.95),rgb(6_12_16/0.72)_45%,rgb(6_12_16/0.15))] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] rounded-[inherit]"
      />
      <StoreBadge store={game.store} className="absolute top-4 right-4" />
      {best && <p className="mb-1 font-medium text-ring">Mon premier choix</p>}
      <h3 className={cn("pr-8 text-balance", best ? "text-[clamp(30px,3vw,44px)] leading-[1.05] tracking-[-0.02em]" : "text-2xl")}>{game.name}</h3>
      <p className={cn("max-w-[60ch] text-foreground/90", best ? "mt-2 text-lg" : "mt-1 line-clamp-3")}>{reason}</p>
      <div className={cn("flex flex-wrap items-start gap-2.5", best ? "mt-5" : "mt-3")}>
        <PlayButton game={game} launch={launch} size={best ? "lg" : "default"} />
        <Button variant="secondary" size={best ? "lg" : "default"} onClick={() => onOpenGame(game)}>
          Voir la fiche
        </Button>
      </div>
    </article>
  );
}

/** Du temps, une envie, et l'IA propose jusqu'à trois jeux installés. */
export function Tonight({ games, launch, onOpenGame }: { games: Game[]; launch: Launch; onOpenGame: (game: Game) => void }) {
  const [time, setTime] = useState(() => load("tonight-time", "120"));
  const [mood, setMood] = useState(MOODS[0][0]);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  const ask = async () => {
    setBusy(true);
    setAnswer(null);
    setAnswer(await askTonight(Number(time), mood, wish, games));
    setBusy(false);
  };
  const picks: Pick[] =
    answer?.status === "picked"
      ? answer.picks.flatMap(({ id, reason }) => {
          const game = games.find((g) => g.id === id);
          return game ? [{ game, reason }] : [];
        })
      : [];

  if (picks.length > 0)
    return (
      <Card key="picks" className="rise shrink-0 gap-5 p-6 sm:p-7">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[30px] tracking-[-0.015em]">Ce soir, je te propose</h2>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => setAnswer(null)}>
              <SlidersHorizontal />
              Changer mes envies
            </Button>
            <Button onClick={() => void ask()}>
              <Shuffle />
              Autre chose
            </Button>
          </div>
        </header>
        <div className="flex flex-col gap-5 lg:flex-row">
          <div className="rise flex min-w-0 lg:flex-2" style={{ "--i": 1 } as React.CSSProperties}>
            <PickCard pick={picks[0]} best launch={launch} onOpenGame={onOpenGame} />
          </div>
          {picks.length > 1 && (
            <div className="flex min-w-0 flex-col gap-5 lg:flex-1">
              {picks.slice(1).map((pick, i) => (
                <div key={pick.game.id} className="rise flex flex-1" style={{ "--i": 3 + i * 2 } as React.CSSProperties}>
                  <PickCard pick={pick} launch={launch} onOpenGame={onOpenGame} />
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    );

  return (
    <Card key="choice" className="rise shrink-0 overflow-hidden p-6 sm:p-7">
      <form
        className="flex gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <h2 className="text-[clamp(30px,2.6vw,40px)] tracking-[-0.02em]">Je joue à quoi ce soir ?</h2>
          <Tiles
            label="J’ai du temps pour"
            value={time}
            onChange={(v) => {
              setTime(v);
              store("tonight-time", v);
            }}
            className="grid-cols-2 sm:grid-cols-4"
            options={TIMES.map(([value, count, unit]) => [
              value,
              <span className="flex h-19 flex-wrap items-baseline justify-center gap-x-2 content-center">
                <span className="font-heading text-[32px] leading-none font-semibold">{count}</span>
                <span>{unit}</span>
              </span>,
            ])}
          />
          <Tiles
            label="J’ai envie de"
            value={mood}
            onChange={setMood}
            className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
            options={MOODS.map(([value, text, Icon, color]) => [
              value,
              <span className="flex h-24 flex-col items-center justify-center gap-2.5">
                <Icon strokeWidth={1.7} className="size-7 text-(--tint)" style={{ "--tint": color } as React.CSSProperties} />
                <span className="font-medium">{text}</span>
              </span>,
            ])}
          />
          <div className="flex flex-wrap gap-2.5">
            <Input
              aria-label="Une précision"
              placeholder="Une précision ? Par exemple : un jeu que je n’ai pas fini"
              maxLength={300}
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              className="h-13 min-w-60 flex-1 basis-80 rounded-[14px]"
            />
            <Button type="submit" size="lg" className="rounded-[14px]" disabled={busy}>
              <Sparkles />
              {busy ? "Je regarde tes jeux…" : "Choisis pour moi"}
            </Button>
          </div>
          <div aria-live="polite" className="empty:hidden">
            {answer && answer.status !== "picked" && <AiTrouble trouble={answer} />}
          </div>
        </div>
        <Hand games={games.slice(0, 6)} busy={busy} />
      </form>
    </Card>
  );
}
