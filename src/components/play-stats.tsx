import { ChartColumn } from "lucide-react";
import { useEffect, useState } from "react";

import { GameArt, SceneArt } from "@/components/game-art";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMinutes } from "@/lib/format";
import type { Game } from "@/lib/library";
import { getStats, month, shortDay, weeks, type Played, type Stats } from "@/lib/stats";
import { cn } from "@/lib/utils";

const WEEKS = 8;
const TOP = 5;

type State = { status: "loading" } | { status: "failed" } | { status: "noSteam" } | { status: "ready"; stats: Stats };

export function PlayStats({ games }: { games: Game[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"

        aria-label="Statistiques de jeu"
        title="Statistiques de jeu"
        onClick={() => setOpen(true)}
      >
        <ChartColumn className="size-5!" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="scroll-area max-h-[calc(100%-6rem)] max-w-[min(920px,calc(100%-2rem))] gap-6 bg-[#141f25] p-6 select-text sm:p-8">
          <DialogTitle className="text-[30px] tracking-[-0.015em]">Tes statistiques</DialogTitle>
          <DialogDescription className="sr-only">Temps de jeu et succès Steam</DialogDescription>
          <Content games={games} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Content({ games }: { games: Game[] }) {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    getStats().then(
      (stats) => setState(stats ? { status: "ready", stats } : { status: "noSteam" }),
      () => setState({ status: "failed" }),
    );
  }, []);
  if (state.status === "loading") return <Skeleton className="h-80 bg-white/7" />;
  if (state.status === "failed") return <p role="alert">Les statistiques n’ont pas pu être lues. Ferme cette fenêtre et réessaie.</p>;
  if (state.status === "noSteam") return <p>Aucun compte Steam n’a été trouvé sur ce PC.</p>;

  const { stats } = state;
  const since = new Date(stats.since * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const thisMonth = month(stats).slice(0, TOP);
  const running = stats.achievements.filter((a) => a.unlocked < a.total);
  const finished = stats.achievements.length - running.length;
  const title = (id: number) => titleOf(id, games, stats);
  return (
    <>
      <WeekChart stats={stats} title={title} />
      <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
        <Section title="Jeux du mois" empty={`Rien à montrer pour l’instant : l’app note ton temps de jeu depuis le ${since}.`}>
          {thisMonth.map((g) => (
            <Row key={g.id} {...title(g.id)} value={formatMinutes(g.minutes)} share={g.minutes / thisMonth[0].minutes} />
          ))}
        </Section>
        <Section title="Deux dernières semaines" empty="Steam n’a noté aucune partie ces deux dernières semaines.">
          {stats.twoWeeks.slice(0, TOP).map(([id, minutes]) => (
            <Row key={id} {...title(id)} value={formatMinutes(minutes)} share={minutes / stats.twoWeeks[0][1]} />
          ))}
        </Section>
        <Section
          title="Succès Steam"
          note={finished > 0 ? (finished === 1 ? "Un jeu terminé à 100 %" : `${finished} jeux terminés à 100 %`) : undefined}
          empty="Steam n’a pas encore gardé tes succès sur ce PC. Ouvre la page d’un jeu dans ta bibliothèque Steam pour les faire apparaître."
          wide
        >
          {running.slice(0, 6).map((a) => (
            <Row key={a.id} {...title(a.id)} value={`${a.unlocked} sur ${a.total}`} share={a.unlocked / a.total} />
          ))}
        </Section>
      </div>
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Le temps par semaine et par mois est noté par l’app depuis le {since}, chaque fois que tu l’ouvres. Steam ne donne pas l’historique d’avant.
        Xbox ne partage ni le temps de jeu ni les succès avec les autres apps, donc ces jeux ne sont pas comptés.
      </p>
    </>
  );
}

type Title = { name: string; art: React.ReactNode };

function titleOf(id: number, games: Game[], stats: Stats): Title {
  const game = games.find((g) => g.id === `steam:${id}`);
  if (game) return { name: game.name, art: <GameArt game={game} className="size-full" /> };
  const other = stats.others[id];
  return {
    name: other?.name ?? "Jeu désinstallé",
    art: other?.image ? (
      <img src={other.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
    ) : (
      <SceneArt id={`steam:${id}`} className="size-full" />
    ),
  };
}

function Section({
  title,
  note,
  empty,
  wide,
  children,
}: {
  title: string;
  note?: string;
  empty: string;
  wide?: boolean;
  children: React.ReactNode[];
}) {
  return (
    <section className={cn(wide && "md:col-span-2")}>
      <h3 className="mb-2 flex flex-wrap items-baseline gap-x-3 text-xl">
        {title}
        {note && <span className="font-sans text-sm font-normal text-muted-foreground">{note}</span>}
      </h3>
      {children.length > 0 ? (
        <ul className={cn("grid gap-x-10", wide && "md:grid-cols-2")}>{children}</ul>
      ) : (
        <p className="max-w-[60ch] text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

function Row({ name, art, value, share }: Title & { value: string; share: number }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-white/7">{art}</span>
      <span className="min-w-0 flex-1">
        <span className="flex justify-between gap-3">
          <span className="truncate">{name}</span>
          <span className="whitespace-nowrap text-muted-foreground tabular-nums">{value}</span>
        </span>
        <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, share * 100)}%` }} />
        </span>
      </span>
    </li>
  );
}

/** Une barre par semaine. Survoler ou choisir une barre montre les jeux de cette semaine. */
function WeekChart({ stats, title }: { stats: Stats; title: (id: number) => Title }) {
  const list = weeks(stats, WEEKS);
  const [chosen, setChosen] = useState(WEEKS - 1);
  const most = Math.max(60, ...list.map((w) => w.minutes));
  const week = list[chosen];
  const last = chosen === WEEKS - 1;
  const names = (played: Played[]) => played.slice(0, 3).map((g) => `${title(g.id).name} (${formatMinutes(g.minutes)})`);
  return (
    <section aria-label="Temps de jeu par semaine">
      <div className="flex min-h-22 flex-col">
        <p className="text-muted-foreground">{last ? "Cette semaine" : `Semaine du ${shortDay(week.start)}`}</p>
        <p className="font-heading text-[34px] leading-tight font-semibold">{week.known ? formatMinutes(week.minutes) : "Inconnu"}</p>
        <p className="truncate text-muted-foreground">
          {week.games.length > 0 ? names(week.games).join(", ") : week.known ? "Aucune partie notée" : "Avant les premières notes de l’app"}
        </p>
      </div>
      <div className="mt-3 flex gap-1 sm:gap-2">
        {list.map((w, i) => (
          <button
            key={w.start}
            type="button"
            aria-pressed={i === chosen}
            aria-label={`Semaine du ${shortDay(w.start)} : ${w.known ? formatMinutes(w.minutes) : "inconnu"}`}
            onPointerEnter={() => setChosen(i)}
            onFocus={() => setChosen(i)}
            onClick={() => setChosen(i)}
            className="group flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-2 rounded-md pt-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            <span className="flex h-32 w-full items-end justify-center border-b border-white/15">
              {w.minutes > 0 && (
                <span
                  className={cn("w-full max-w-10 rounded-t-[4px] bg-primary transition-opacity duration-150", i !== chosen && "opacity-45")}
                  style={{ height: `${Math.max(3, (w.minutes / most) * 100)}%` }}
                />
              )}
            </span>
            <span
              className={cn(
                "text-[13px] whitespace-nowrap",
                i === chosen ? "text-foreground" : "text-muted-foreground",
                i % 2 === 0 && "max-sm:invisible",
              )}
            >
              {shortDay(w.start)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
