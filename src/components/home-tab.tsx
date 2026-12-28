import { Gamepad2, Mail } from "lucide-react";

import { Brief } from "@/components/brief";
import { DealsCard, type DealsState } from "@/components/deals";
import { GameGrid, GameHero, type Launch } from "@/components/games";
import { PerfSummary } from "@/components/perf";
import { ShortcutsCard } from "@/components/shortcuts";
import { Tonight } from "@/components/tonight";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMailDate, formatToday } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import type { Shortcuts } from "@/lib/shortcuts";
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
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 pr-6 pl-2">
        <h1 className="text-[28px]">Bonjour Abder</h1>
        <p className="flex items-center gap-4 text-foreground/75">
          {weather.weather && weather.city && now && (
            <button
              type="button"
              onClick={() => onOpenTab("pc")}
              aria-label={`${Math.round(weather.weather.temperature)} degrés à ${weather.city.name}, ${now.label}`}
              className="press flex cursor-pointer items-center gap-2 rounded-md px-2 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <now.Icon aria-hidden strokeWidth={1.6} className="size-5" />
              {Math.round(weather.weather.temperature)}° à {weather.city.name}
            </button>
          )}
          {formatToday()}
        </p>
      </header>
      <div className="scroll-area scroll-fade -mt-3 flex min-h-0 flex-1 flex-col gap-6 pt-3 pr-6 pb-8 pl-2">
        <div className="grid shrink-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {games[0] ? <GameHero game={games[0]} launch={launch} onDetails={onOpenGame} className="min-h-[clamp(400px,54vh,640px)]" /> : empty}
          <Brief mail={mail} deals={deals} onOpenMail={onOpenMail} />
        </div>
        <div className="grid shrink-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ShortcutsCard shortcuts={shortcuts} />
          <PerfSummary onOpen={() => onOpenTab("pc")} />
        </div>
        {games.length > 1 && <Tonight games={games} launch={launch} onOpenGame={onOpenGame} />}
        {recent.length > 0 && (
          <section className="flex flex-col gap-4.5">
            <h2 className="flex items-center gap-3 text-lg">
              <TitleIcon icon={Gamepad2} />
              Derniers jeux joués
            </h2>
            <GameGrid games={recent} info="last" onPick={onOpenGame} />
          </section>
        )}
        <div className="flex flex-wrap gap-6">
          <Card className="flex-[1_1_460px]">
            <CardHeader>
              <CardTitle>
                <TitleIcon icon={Mail} />
                Mails importants
              </CardTitle>
              {mail.connected && (
                <Button variant="secondary" onClick={() => onOpenTab("mails")}>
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
            {inbox && mail.connected && !inbox.error && useful.length === 0 && <p className="text-muted-foreground">Aucun mail récent.</p>}
            <div className="-mx-2 flex flex-col">
              {important.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMail(m.id)}
                  style={{ "--i": i } as React.CSSProperties}
                  className="rise cursor-pointer rounded-md px-2 py-3 text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring"
                >
                  <span className="flex justify-between gap-3">
                    <strong className="truncate text-lg leading-tight font-medium">{m.from}</strong>
                    <span className="text-sm whitespace-nowrap text-muted-foreground">{formatMailDate(m.date)}</span>
                  </span>
                  <span className="line-clamp-2 text-foreground/85">{notes[m.id]?.summary ?? m.subject}</span>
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
