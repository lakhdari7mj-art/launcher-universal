import { Check, Search, Shuffle, ThumbsUp, X } from "lucide-react";
import { useState } from "react";

import { AiTrouble } from "@/components/ai-trouble";
import type { DealsState } from "@/components/deals";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { findGames, type Finding, type Suggestion } from "@/lib/finder";
import { formatPrice } from "@/lib/format";
import { load, store } from "@/lib/storage";

/** Une envie écrite librement, et jusqu'à quatre jeux Steam que la personne n'a pas. */
export function Finder({ own }: { own: DealsState["own"] }) {
  const [wish, setWish] = useState(() => load("finder-wish", ""));
  /** L'envie de la réponse affichée, et tout ce qui a déjà été proposé pour elle. */
  const [asked, setAsked] = useState<{ wish: string; seen: number[] }>({ wish: "", seen: [] });
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Finding | null>(null);
  const [owned, setOwned] = useState<Record<number, true>>({});

  const ask = async (text: string) => {
    const seen = text === asked.wish ? asked.seen : [];
    setBusy(true);
    setAnswer(null);
    store("finder-wish", text);
    const next = await findGames(text, seen);
    setAnswer(next);
    setAsked({ wish: text, seen: [...seen, ...(next.status === "found" ? next.games.map((g) => g.id) : [])] });
    setBusy(false);
  };
  const mark = (game: Suggestion, isOwned: boolean) => {
    setOwned(({ [game.id]: _, ...rest }) => (isOwned ? { ...rest, [game.id]: true } : rest));
    own(`steam:${game.id}`, game.name, isOwned);
  };

  return (
    <Card className="shrink-0 gap-4 p-5">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (wish.trim() && !busy) void ask(wish.trim());
        }}
      >
        <CardTitle className="mr-2 pl-1">
          <TitleIcon icon={Search} />
          Trouver un nouveau jeu
        </CardTitle>
        <Input
          aria-label="Ce que tu cherches"
          placeholder="Un jeu de survie en coop, moins de 30 €"
          maxLength={300}
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          className="min-w-0 flex-1 basis-64"
        />
        <Button type="submit" disabled={busy || !wish.trim()}>
          {busy ? "Recherche…" : "Chercher"}
        </Button>
      </form>

      <div aria-live="polite" className="contents">
        {busy && (
          <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
            <span className="sr-only">Recherche en cours</span>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-72 rounded-xl bg-secondary" />
            ))}
          </div>
        )}
        {answer && answer.status !== "found" && <AiTrouble trouble={answer} />}
        {answer?.status === "found" && answer.games.length === 0 && <p className="text-foreground/80">Rien trouvé que tu n’aies pas déjà. Essaie avec d’autres mots.</p>}
        {answer?.status === "found" && answer.games.length > 0 && (
          <>
            <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
              {answer.games.map((game, i) => (
                <GameCard key={game.id} game={game} rank={i} owned={!!owned[game.id]} onOwn={(is) => mark(game, is)} />
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" onClick={() => void ask(asked.wish)}>
                <Shuffle /> D’autres idées
              </Button>
              <Button variant="ghost" onClick={() => setAnswer(null)}>
                <X /> Fermer
              </Button>
              <p className="ml-auto text-sm text-foreground/75">Prix et avis de Steam, choix de l’IA de ton PC.</p>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function GameCard({ game, rank, owned, onOwn }: { game: Suggestion; rank: number; owned: boolean; onOwn: (owned: boolean) => void }) {
  if (owned)
    return (
      <li className="tile flex flex-col items-center justify-center gap-3 rounded-xl p-5 text-center">
        <Check aria-hidden strokeWidth={1.5} className="size-8 text-ring" />
        <p>Noté, tu as déjà {game.name}. Je ne te le proposerai plus.</p>
        <Button variant="ghost" onClick={() => onOwn(false)}>
          Annuler
        </Button>
      </li>
    );
  return (
    <li className="rise tile relative flex flex-col overflow-hidden rounded-xl" style={{ "--i": rank } as React.CSSProperties}>
      <span className="block aspect-[460/215] w-full bg-secondary">
        {game.image && <img src={game.image} alt="" draggable={false} referrerPolicy="no-referrer" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
      </span>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg leading-tight font-medium">
          <a
            href={game.url}
            draggable={false}
            onClick={(e) => {
              e.preventDefault();
              openLink(game.url);
            }}
            className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {game.name}
            <span className="sr-only">, ouvrir sur Steam</span>
          </a>
        </h3>
        <p className="text-foreground/85">{game.reason}</p>
        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
          <span className="flex items-baseline gap-1.5 tabular-nums">
            {game.percent > 0 && <span className="text-sm text-[#9fe0b4]">-{game.percent} %</span>}
            <strong className="font-medium">{game.price === 0 ? "Gratuit" : game.price !== null && formatPrice(game.price, "EUR")}</strong>
          </span>
          {game.reviews && (
            <span className="flex items-center gap-1.5 text-sm text-foreground/75" title={`${game.reviews[1].toLocaleString("fr-FR")} avis`}>
              <ThumbsUp aria-hidden className="size-3.5" /> {game.reviews[0]} %<span className="sr-only"> d’avis positifs</span>
            </span>
          )}
        </p>
        <Button variant="secondary" className="relative z-10 mt-1 w-full" onClick={() => onOwn(true)}>
          <Check /> Je l’ai déjà
        </Button>
      </div>
    </li>
  );
}
