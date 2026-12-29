import { Gamepad2, Mail } from "lucide-react";
import { useMemo } from "react";

import { Brief } from "@/components/brief";
import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, HorizonGameHero, type Launch } from "@/components/games";
import { RoutinesBar } from "@/components/routines-bar";
import { ShortcutsDock } from "@/components/shortcuts";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AheadTile } from "@/components/widgets/ahead";
import { useWidgets, WidgetsBoard, WidgetsMenu } from "@/components/widgets/board";
import type { AgendaState } from "@/lib/agenda";
import { ahead } from "@/lib/ahead";
import { formatMailDate, formatToday } from "@/lib/format";
import type { InterfaceMode } from "@/lib/interface-mode";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import { parcels } from "@/lib/purchases";
import type { RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import type { SpotifyState } from "@/lib/spotify";
import { SECTION_THEMES } from "@/lib/theme";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";
import { cn } from "@/lib/utils";
import { useWide } from "@/lib/wide";

/** Ce qui sert tous les jours. Le détail de chaque sujet est dans sa page. */
export function HomeTab({
  mode,
  games,
  featuredGame,
  onSelectFeatured,
  launch,
  empty,
  mail,
  agenda,
  deals,
  shortcuts,
  weather,
  timer,
  spotify,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  onRunRoutine,
}: {
  mode: InterfaceMode;
  games: Game[];
  /** Le jeu mis en avant en mode Horizon. Il donne aussi le fond. */
  featuredGame?: Game;
  onSelectFeatured: (game: Game) => void;
  launch: Launch;
  empty: React.ReactNode;
  mail: MailState;
  agenda: AgendaState;
  deals: DealsState;
  shortcuts: Shortcuts;
  weather: WeatherState;
  timer: TimerState;
  spotify: SpotifyState;
  onOpenGame: (game: Game) => void;
  onOpenMail: (id: string) => void;
  onOpenTab: (tab: "pc" | "mails" | "games" | "shop" | "planning" | "parcels") => void;
  onRunRoutine: (id: RoutineId) => void;
}) {
  const widgets = useWidgets();
  const wide = useWide();
  const { tasks, ledger, received } = mail;
  const coming = useMemo(() => ahead({ moments: agenda.moments, tasks, parcels: parcels(ledger, received) }), [agenda.moments, tasks, ledger, received]);
  const loading = mail.connected !== false && !mail.inbox;
  // Le premier est déjà en grand au-dessus.
  const horizon = mode === "horizon";
  const played = games.filter((g) => g.lastPlayed);
  const recent = played.filter((g) => g !== (horizon ? featuredGame : games[0])).slice(0, wide ? 8 : 6);
  const board = (
    <WidgetsBoard hidden={widgets.hidden} spotify={spotify} weather={weather} timer={timer} ahead={wide ? null : coming} loading={loading} onOpenTab={onOpenTab} />
  );
  const hero = horizon ? (
    featuredGame ? (
      <HorizonGameHero
        game={featuredGame}
        switcherGames={(played.length > 0 ? played : games).slice(0, 4)}
        onSwitchGame={onSelectFeatured}
        launch={launch}
        onDetails={onOpenGame}
        className="h-full"
      />
    ) : (
      empty
    )
  ) : games[0] ? <GameHero compact game={games[0]} launch={launch} onDetails={onOpenGame} className="h-full" /> : (
    empty
  );
  const brief = <Brief max={wide ? 12 : 4} mail={mail} deals={deals} onOpenMail={onOpenMail} className="lg:h-full lg:min-h-0" />;
  const last = recent.length > 0 && (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-lg">
          <TitleIcon icon={Gamepad2} tint={SECTION_THEMES.games.accent} />
          Derniers jeux joués
        </h2>
        <Button variant="secondary" size="sm" onClick={() => onOpenTab("games")}>
          Tous tes jeux
        </Button>
      </div>
      <GameGrid games={recent} info="last" onPick={onOpenGame} />
    </section>
  );
  const promos = horizon && (
    <DealsCard
      state={deals}
      title="Promos pour toi"
      limit={3}
      tint={SECTION_THEMES.shop.accent}
      action={
        <Button variant="secondary" className="h-9 px-3.5 text-sm" onClick={() => onOpenTab("shop")}>
          Voir toutes les promos
        </Button>
      }
    />
  );
  return (
    <>
      <header className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-2", horizon ? "px-7" : "pr-6 pl-2")}>
        {horizon ? (
          <RoutinesBar mode="horizon" onRun={onRunRoutine} />
        ) : (
          <div>
            <h1 className="text-[26px]">Bonjour Abder</h1>
            <p className="text-sm text-muted-foreground first-letter:uppercase">{formatToday()}</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {!horizon && <RoutinesBar onRun={onRunRoutine} />}
          <WidgetsMenu {...widgets} />
        </div>
      </header>
      {wide ? (
        <div className={cn("-mt-3 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)_minmax(0,0.8fr)] gap-5 pt-3 pb-26", horizon ? "px-7" : "pr-6 pl-2")}>
          <div className="scroll-area flex min-h-0 flex-col gap-4 rounded-2xl *:shrink-0">
            {board}
            <div className="min-h-72 flex-1 basis-0">
              <AheadTile list={coming} loading={loading} max={24} onOpen={onOpenTab} />
            </div>
          </div>
          <div className="flex min-h-0 flex-col gap-5">
            <div className="min-h-0 flex-1">{hero}</div>
            {last}
          </div>
          {horizon ? (
            <div className="flex min-h-0 flex-col gap-5">
              <div className="min-h-0 flex-1">{brief}</div>
              {promos}
            </div>
          ) : (
            brief
          )}
        </div>
      ) : (
        <div className={cn("scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-4 pt-3 pb-28 *:shrink-0", horizon ? "px-7" : "pr-6 pl-2")}>
          {board}
          <div className="grid gap-4 lg:h-[clamp(330px,40vh,460px)] lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            {hero}
            {brief}
          </div>
          {last}
          {horizon && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ImportantMails mail={mail} onOpenMail={onOpenMail} onOpenAll={() => onOpenTab("mails")} />
              {promos}
            </div>
          )}
        </div>
      )}
      <ShortcutsDock shortcuts={shortcuts} />
    </>
  );
}

/** Ce qui demande une action d'abord, puis les non lus. */
function ImportantMails({ mail, onOpenMail, onOpenAll }: { mail: MailState; onOpenMail: (id: string) => void; onOpenAll: () => void }) {
  const { inbox, notes, todo, useful } = mail;
  const rest = useful.filter((m) => !todo.includes(m));
  const important = [...todo, ...rest.filter((m) => m.unread), ...rest.filter((m) => !m.unread)].slice(0, 3);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Mail} tint={SECTION_THEMES.mails.accent} />
          Mails importants
        </CardTitle>
        {mail.connected && (
          <Button variant="secondary" className="h-9 px-3.5 text-sm" onClick={onOpenAll}>
            Voir tous les mails
          </Button>
        )}
      </CardHeader>
      {!inbox && [0, 1, 2].map((i) => <Skeleton key={i} className="h-16 bg-secondary" />)}
      {mail.connected === false && <p className="text-muted-foreground">Aucune boîte mail n’est encore connectée.</p>}
      {inbox?.error && (
        <p role="alert" className="text-destructive">
          {inbox.error}
        </p>
      )}
      {mail.connected && !inbox?.error && useful.length === 0 && <p className="text-muted-foreground">Aucun mail récent.</p>}
      <div className="-mx-2 flex flex-col gap-0.5">
        {important.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onOpenMail(m.id)}
            className="press cursor-pointer rounded-xl px-3 py-2.5 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-baseline justify-between gap-3">
              <strong className="flex min-w-0 items-center gap-2 truncate text-[15px] leading-tight font-medium">
                {m.unread && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[#7ab5ff]" />}
                <span className="truncate">{m.from}</span>
              </strong>
              <span className="text-xs whitespace-nowrap text-muted-foreground">{formatMailDate(m.date)}</span>
            </span>
            <span className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{notes[m.id]?.summary ?? m.subject}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
