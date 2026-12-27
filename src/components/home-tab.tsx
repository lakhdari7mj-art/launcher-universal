import { AiStatus } from "@/components/ai-status";
import { ConnectGmail } from "@/components/connect-gmail";
import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { Tonight } from "@/components/tonight";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMailDate, formatToday } from "@/lib/format";
import type { Game } from "@/lib/library";
import { byImportance, type MailState } from "@/lib/mails";
import { useLook } from "@/lib/look";
import { cn } from "@/lib/utils";

const plural = (count: number, one: string, many: string) => (count === 1 ? one : `${count} ${many}`);

function Brief({
  mail,
  onOpenMail,
  className,
  background,
}: {
  mail: MailState;
  onOpenMail: (id: string) => void;
  className?: string;
  background?: string;
}) {
  const { inbox, summaries, ai } = mail;
  const todo = (inbox?.mails ?? []).filter((m) => summaries[m.id]?.action);
  const unread = (inbox?.mails ?? []).filter((m) => m.unread).length;
  return (
    <Card className={cn("gap-4 py-6", className)} style={background ? { background } : undefined}>
      <CardTitle className="text-[28px]">Ton point du jour</CardTitle>
      {inbox && !inbox.gmail ? (
        <>
          <p className="text-lg">Connecte Gmail pour voir ici ce que tes mails attendent de toi.</p>
          <ConnectGmail connect={mail.connect} />
        </>
      ) : (
        <>
          <p className="text-lg">
            {todo.length > 0
              ? `${plural(todo.length, "Un mail demande", "mails demandent")} une action.`
              : ai.status === "working" || !inbox
                ? "Je regarde tes mails…"
                : unread > 0
                  ? `${plural(unread, "Un mail non lu", "mails non lus")}${ai.status === "idle" ? ", aucune action repérée" : ""}.`
                  : ai.status === "idle"
                    ? "Rien à faire dans tes mails."
                    : "Aucun mail non lu."}
          </p>
          <div className="-mx-3 flex flex-col">
            {todo.slice(0, 3).map((m, i) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenMail(m.id)}
                style={{ "--i": i } as React.CSSProperties}
                className="rise cursor-pointer rounded-md px-3 py-2 text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <strong className="block font-heading text-lg leading-tight font-semibold">{summaries[m.id].action}</strong>
                <span className="line-clamp-2">{summaries[m.id].summary}</span>
              </button>
            ))}
          </div>
          <AiStatus mail={mail} className="mt-auto text-foreground/75" />
        </>
      )}
    </Card>
  );
}

export function HomeTab({
  games,
  launch,
  empty,
  mail,
  deals,
  onOpenGame,
  onOpenMail,
  onOpenTab,
}: {
  games: Game[];
  launch: Launch;
  empty: React.ReactNode;
  mail: MailState;
  deals: DealsState;
  onOpenGame: (game: Game) => void;
  onOpenMail: (id: string) => void;
  onOpenTab: (tab: "mails" | "games") => void;
}) {
  const recent = games.filter((g) => g.lastPlayed).slice(0, 5);
  const { inbox, summaries } = mail;
  const look = useLook(games[0]?.id);
  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 pr-6 pl-2">
        <h1 className="text-[34px] tracking-[-0.015em]">Bonjour Abder</h1>
        <p className="text-foreground/75">{formatToday()}</p>
      </header>
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2">
        {games[0] ? (
          <GameHero game={games[0]} launch={launch} onDetails={onOpenGame} className="min-h-[max(400px,56vh)] shrink-0">
            <Brief
              mail={mail}
              onOpenMail={onOpenMail}
              // Le verre dépoli : l’image du jeu, déjà floutée. Un vrai flou serait recalculé à chaque image.
              background={`linear-gradient(155deg, rgb(24 36 43 / 0.62), rgb(12 20 25 / 0.72))${look ? `, ${look.background}` : ""}`}
              className="w-full self-stretch lg:w-95"
            />
          </GameHero>
        ) : (
          <div className="flex flex-wrap gap-6">
            {empty}
            <Brief mail={mail} onOpenMail={onOpenMail} className="flex-[1_1_360px]" />
          </div>
        )}
        {games.length > 1 && <Tonight games={games} onOpenGame={onOpenGame} />}
        {recent.length > 0 && (
          <section className="flex flex-col gap-4.5">
            <h2 className="text-[26px]">Derniers jeux joués</h2>
            <GameGrid games={recent} info="last" onPick={onOpenGame} />
          </section>
        )}
        <div className="flex flex-wrap gap-6">
          <Card className="flex-[1_1_460px]">
            <CardHeader>
              <CardTitle>Mails importants</CardTitle>
              {inbox?.gmail && (
                <Button variant="secondary" onClick={() => onOpenTab("mails")}>
                  Voir tous les mails
                </Button>
              )}
            </CardHeader>
            {!inbox && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16 bg-secondary" />)}
            {inbox && !inbox.gmail && <p className="text-muted-foreground">Gmail n’est pas encore connecté.</p>}
            {inbox?.error && (
              <p role="alert" className="text-destructive">
                {inbox.error}
              </p>
            )}
            {inbox?.gmail && !inbox.error && inbox.mails.length === 0 && <p className="text-muted-foreground">Aucun mail récent.</p>}
            <div className="-mx-2 flex flex-col">
              {byImportance(inbox?.mails ?? [], summaries)
                .slice(0, 3)
                .map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenMail(m.id)}
                    style={{ "--i": i } as React.CSSProperties}
                    className="rise cursor-pointer rounded-md px-2 py-3 text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    <span className="flex justify-between gap-3">
                      <strong className="truncate font-heading text-lg leading-tight font-semibold">{m.from}</strong>
                      <span className="text-sm whitespace-nowrap text-muted-foreground">{formatMailDate(m.date)}</span>
                    </span>
                    <span className="line-clamp-2 text-foreground/85">{summaries[m.id]?.summary ?? m.subject}</span>
                  </button>
                ))}
            </div>
          </Card>
          <DealsCard
            state={deals}
            title="Promos pour toi"
            limit={3}
            className="flex-[1_1_460px]"
            action={
              <Button variant="secondary" onClick={() => onOpenTab("games")}>
                Voir toutes les promos
              </Button>
            }
          />
        </div>
      </div>
    </>
  );
}
