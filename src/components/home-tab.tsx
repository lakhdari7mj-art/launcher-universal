import { Gamepad2 } from "lucide-react";

import { Brief } from "@/components/brief";
import type { DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { PerfSummary } from "@/components/perf";
import { RoutinesBar } from "@/components/routines-bar";
import { ShortcutsCard } from "@/components/shortcuts";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { useWidgets, WidgetsBoard, WidgetsMenu } from "@/components/widgets/board";
import { formatToday } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import type { RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import type { SpotifyState } from "@/lib/spotify";
import { SECTION_THEMES } from "@/lib/theme";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";

/** Ce qui sert tous les jours. Le détail de chaque sujet est dans sa page. */
export function HomeTab({
  games,
  launch,
  empty,
  mail,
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
  deals: DealsState;
  shortcuts: Shortcuts;
  weather: WeatherState;
  timer: TimerState;
  spotify: SpotifyState;
  onOpenGame: (game: Game) => void;
  onOpenMail: (id: string) => void;
  onOpenTab: (tab: "pc" | "games") => void;
  onRunRoutine: (id: RoutineId) => void;
}) {
  const widgets = useWidgets();
  // Le premier est déjà en grand au-dessus.
  const recent = games.filter((g) => g.lastPlayed && g !== games[0]).slice(0, 5);
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pr-6 pl-2">
        <div>
          <h1 className="text-[26px]">Bonjour Abder</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{formatToday()}</p>
        </div>
        <WidgetsMenu {...widgets} />
      </header>
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2 *:shrink-0">
        <RoutinesBar onRun={onRunRoutine} />
        <WidgetsBoard hidden={widgets.hidden} spotify={spotify} weather={weather} timer={timer} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {games[0] ? <GameHero game={games[0]} launch={launch} onDetails={onOpenGame} className="min-h-[clamp(380px,46vh,560px)]" /> : empty}
          <Brief mail={mail} deals={deals} onOpenMail={onOpenMail} />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ShortcutsCard shortcuts={shortcuts} />
          <PerfSummary onOpen={() => onOpenTab("pc")} />
        </div>
        {recent.length > 0 && (
          <section className="flex flex-col gap-4">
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
        )}
      </div>
    </>
  );
}
