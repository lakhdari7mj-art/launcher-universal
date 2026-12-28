import { Gamepad2, Mail, Sparkles } from "lucide-react";

import { Brief } from "@/components/brief";
import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { PerfSummary } from "@/components/perf";
import { RoutinesBar } from "@/components/routines-bar";
import { ShortcutsCard } from "@/components/shortcuts";
import { Tonight } from "@/components/tonight";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMailDate, formatToday } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import type { RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import { SECTION_THEMES } from "@/lib/theme";
import { sky, type WeatherState } from "@/lib/weather";

export function HomeTab({
  games,
  launch,
  empty,
  mail,
  deals,
  shortcuts,
  weather,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  onOpenPalette,
  onToggleChat,
  onRunRoutine,
}: {
  games: Game[];
  launch: Launch;
  empty: React.ReactNode;
  mail: MailState;
  deals: DealsState;
  shortcuts: Shortcuts;
  weather: WeatherState;
  onOpenGame: (game: Game) => void;
  onOpenMail: (id: string) => void;
  onOpenTab: (tab: "pc" | "mails" | "games") => void;
  onOpenPalette?: () => void;
  onToggleChat?: () => void;
  onRunRoutine?: (id: RoutineId) => void;
}) {
  const recent = games.filter((g) => g.lastPlayed).slice(0, 5);
  const { inbox, notes, todo, useful } = mail;
  const important = [...todo, ...useful.filter((m) => m.unread && !todo.includes(m)), ...useful.filter((m) => !m.unread && !todo.includes(m))].slice(
    0,
    3,
  );
  const now = weather.weather && sky(weather.weather.code, weather.weather.daylight);

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pr-6 pl-2">
        <div>
          <h1 className="text-[26px]">Bonjour Abder</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{formatToday()}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {weather.weather && weather.city && now && (
            <button
              type="button"
              onClick={() => onOpenTab("pc")}
              aria-label={`${Math.round(weather.weather.temperature)} degrés à ${weather.city.name}, ${now.label}`}
              className="press flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-white/[0.05] px-3 text-sm text-foreground/85 ring-1 ring-inset ring-white/8 outline-none hover:bg-white/[0.09] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <now.Icon aria-hidden strokeWidth={1.65} className="size-4.5 text-[#7cc4ff]" />
              <span className="font-medium tabular-nums">{Math.round(weather.weather.temperature)}°</span>
              <span className="text-muted-foreground">{weather.city.name}</span>
            </button>
          )}
          {onToggleChat && (
            <button
              type="button"
              onClick={onToggleChat}
              className="press flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-[rgb(144_156_255/0.14)] px-3 text-sm font-medium text-[#cbd1ff] ring-1 ring-inset ring-[rgb(144_156_255/0.28)] outline-none hover:bg-[rgb(144_156_255/0.22)] focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Sparkles aria-hidden strokeWidth={1.75} className="size-4" />
              <span>Demander à l’IA</span>
            </button>
          )}
          {onOpenPalette && (
            <button
              type="button"
              onClick={onOpenPalette}
              className="press hidden h-9 cursor-pointer items-center gap-2 rounded-xl bg-white/[0.045] px-3 text-sm text-muted-foreground ring-1 ring-inset ring-white/8 outline-none hover:bg-white/[0.09] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:flex"
            >
              <span>Commandes</span>
              <kbd className="kbd">Ctrl K</kbd>
            </button>
          )}
        </div>
      </header>

      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2">
        {onRunRoutine && <RoutinesBar onRun={onRunRoutine} className="shrink-0" />}
        <div className="grid shrink-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {games[0] ? <GameHero game={games[0]} launch={launch} onDetails={onOpenGame} className="min-h-[clamp(380px,52vh,600px)]" /> : empty}
          <Brief mail={mail} deals={deals} onOpenMail={onOpenMail} />
        </div>
        <div className="grid shrink-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ShortcutsCard shortcuts={shortcuts} />
          <PerfSummary onOpen={() => onOpenTab("pc")} />
        </div>
        {games.length > 1 && <Tonight games={games} launch={launch} onOpenGame={onOpenGame} />}
        {recent.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="flex items-center gap-3 text-lg">
              <TitleIcon icon={Gamepad2} tint={SECTION_THEMES.games.accent} />
              Derniers jeux joués
            </h2>
            <GameGrid games={recent} info="last" onPick={onOpenGame} />
          </section>
        )}
        <div className="flex flex-wrap gap-6">
          <Card className="flex-[1_1_460px]">
            <CardHeader>
              <CardTitle>
                <TitleIcon icon={Mail} tint={SECTION_THEMES.mails.accent} />
                Mails importants
              </CardTitle>
              {inbox?.gmail && (
                <Button variant="secondary" className="h-9.5 px-3.5 text-sm" onClick={() => onOpenTab("mails")}>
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
            {inbox?.gmail && !inbox.error && useful.length === 0 && <p className="text-muted-foreground">Aucun mail récent.</p>}
            <div className="-mx-2 flex flex-col gap-0.5">
              {important.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMail(m.id)}
                  className="press cursor-pointer rounded-xl px-3 py-2.5 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <strong className="truncate text-[16px] leading-tight font-medium">{m.from}</strong>
                    <span className="text-xs whitespace-nowrap text-muted-foreground">{formatMailDate(m.date)}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{notes[m.id]?.summary ?? m.subject}</span>
                </button>
              ))}
            </div>
          </Card>
          <DealsCard
            state={deals}
            title="Promos pour toi"
            limit={3}
            tint={SECTION_THEMES.purchases.accent}
            className="flex-[1_1_460px]"
            action={
              <Button variant="secondary" className="h-9.5 px-3.5 text-sm" onClick={() => onOpenTab("games")}>
                Voir toutes les promos
              </Button>
            }
          />
        </div>
      </div>
    </>
  );
}
