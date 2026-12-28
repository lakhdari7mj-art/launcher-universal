import { Gamepad2 } from "lucide-react";
import { useMemo } from "react";

import { Brief } from "@/components/brief";
import type { DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { RoutinesBar } from "@/components/routines-bar";
import { ShortcutsCard } from "@/components/shortcuts";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { AheadTile } from "@/components/widgets/ahead";
import { useWidgets, WidgetsBoard, WidgetsMenu } from "@/components/widgets/board";
import type { AgendaState } from "@/lib/agenda";
import { ahead } from "@/lib/ahead";
import { formatToday } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import { parcels } from "@/lib/purchases";
import type { RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import type { SpotifyState } from "@/lib/spotify";
import { SECTION_THEMES } from "@/lib/theme";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";
import { useWide } from "@/lib/wide";

/** Ce qui sert tous les jours. Le détail de chaque sujet est dans sa page. */
export function HomeTab({
  games,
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
  games: Game[];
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
  onOpenTab: (tab: "pc" | "games" | "planning" | "parcels") => void;
  onRunRoutine: (id: RoutineId) => void;
}) {
  const widgets = useWidgets();
  const wide = useWide();
  const { tasks, ledger, received } = mail;
  const coming = useMemo(() => ahead({ moments: agenda.moments, tasks, parcels: parcels(ledger, received) }), [agenda.moments, tasks, ledger, received]);
  const loading = mail.connected !== false && !mail.inbox;
  // Le premier est déjà en grand au-dessus.
  const recent = games.filter((g) => g.lastPlayed && g !== games[0]).slice(0, wide ? 8 : 6);
  const board = (
    <WidgetsBoard hidden={widgets.hidden} spotify={spotify} weather={weather} timer={timer} ahead={wide ? null : coming} loading={loading} onOpenTab={onOpenTab} />
  );
  const hero = games[0] ? <GameHero compact game={games[0]} launch={launch} onDetails={onOpenGame} className="h-full" /> : empty;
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
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pr-6 pl-2">
        <div>
          <h1 className="text-[26px]">Bonjour Abder</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{formatToday()}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RoutinesBar onRun={onRunRoutine} />
          <WidgetsMenu {...widgets} />
        </div>
      </header>
      {wide ? (
        <div className="-mt-3 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)_minmax(0,0.8fr)] gap-5 pt-3 pr-6 pb-5 pl-2">
          <div className="scroll-area flex min-h-0 flex-col gap-4 rounded-2xl *:shrink-0">
            {board}
            <ShortcutsCard shortcuts={shortcuts} />
            <div className="min-h-72 flex-1 basis-0">
              <AheadTile list={coming} loading={loading} max={24} onOpen={onOpenTab} />
            </div>
          </div>
          <div className="flex min-h-0 flex-col gap-5">
            <div className="min-h-0 flex-1">{hero}</div>
            {last}
          </div>
          {brief}
        </div>
      ) : (
        <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-4 pt-3 pr-6 pb-6 pl-2 *:shrink-0">
          {board}
          <div className="grid gap-4 lg:h-[clamp(330px,40vh,460px)] lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            {hero}
            {brief}
          </div>
          <ShortcutsCard shortcuts={shortcuts} />
          {last}
        </div>
      )}
    </>
  );
}
