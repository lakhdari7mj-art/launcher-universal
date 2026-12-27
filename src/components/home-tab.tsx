import { DealList } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { Game } from "@/lib/library";
import { sampleDeals, sampleMails } from "@/lib/samples";

export const Example = () => <Badge variant="outline">Exemple</Badge>;

export function HomeTab({
  games,
  launch,
  empty,
  onOpenGame,
  onOpenTab,
}: {
  games: Game[];
  launch: Launch;
  empty: React.ReactNode;
  onOpenGame: (game: Game) => void;
  onOpenTab: (tab: "mails" | "games") => void;
}) {
  const recent = games.filter((g) => g.lastPlayed).slice(0, 4);
  return (
    <>
      <h1 className="text-[38px]">Bonjour Abder</h1>
      <div className="flex flex-wrap gap-6">
        {games[0] ? <GameHero game={games[0]} launch={launch} /> : empty}
        <Card className="flex-[1_1_360px] gap-4.5 bg-paper py-7 text-paper-foreground">
          <CardTitle className="justify-between text-[28px]">
            Ton point du jour <Example />
          </CardTitle>
          <p className="text-lg">Deux mails demandent une action, et une promo se termine ce soir.</p>
          <div>
            <h3 className="text-lg">Répondre à Karim</h3>
            <p>Il attend ta confirmation pour samedi.</p>
          </div>
          <div>
            <h3 className="text-lg">Payer la facture internet</h3>
            <p>29,99 € à régler avant le 31 décembre.</p>
          </div>
          <p className="mt-auto text-sm text-paper-muted">
            L’IA écrira ce résumé sur ton PC avec Ollama, une fois tes mails connectés. Elle ne tournera jamais pendant que tu joues.
          </p>
        </Card>
      </div>
      <div className="flex flex-wrap gap-6">
        <Card className="flex-[1_1_460px]">
          <CardHeader>
            <CardTitle>Mails importants <Example /></CardTitle>
            <Button variant="secondary" onClick={() => onOpenTab("mails")}>Voir tous les mails</Button>
          </CardHeader>
          {sampleMails.slice(0, 3).map((mail) => (
            <article key={mail.id} className="border-t pt-3.5">
              <div className="flex justify-between gap-3">
                <h3 className="text-lg">{mail.from}</h3>
                <span className="text-sm whitespace-nowrap text-muted-foreground">{mail.box}, {mail.time}</span>
              </div>
              <p className="text-[#d3e4e2]">{mail.summary}</p>
            </article>
          ))}
        </Card>
        <Card className="flex-[1_1_460px]">
          <CardHeader>
            <CardTitle>Promos <Example /></CardTitle>
            <Button variant="secondary" onClick={() => onOpenTab("games")}>Voir toutes les promos</Button>
          </CardHeader>
          <DealList deals={sampleDeals.slice(0, 3)} />
        </Card>
      </div>
      {recent.length > 0 && (
        <section className="flex flex-col gap-4.5">
          <h2 className="text-[26px]">Derniers jeux joués</h2>
          <GameGrid games={recent} info="last" onPick={onOpenGame} />
        </section>
      )}
    </>
  );
}
