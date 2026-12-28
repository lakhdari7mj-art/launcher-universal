import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { CalendarDays, Gamepad2, House, Mail, MessageCircle, Monitor, RefreshCw, ShoppingBag, Sparkles } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";

import { ChatTab } from "@/components/chat-tab";
import { Ambiance } from "@/components/effects/ambiance";
import { Glider } from "@/components/effects/glider";
import { GameDetails } from "@/components/game-details";
import { GamesTab } from "@/components/games-tab";
import { HomeTab } from "@/components/home-tab";
import { MailsTab } from "@/components/mails-tab";
import { PcTab } from "@/components/pc-tab";
import { PlanningTab } from "@/components/planning-tab";
import { PurchasesTab } from "@/components/purchases-tab";
import { TitleBar } from "@/components/title-bar";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgenda } from "@/lib/agenda";
import { useChat } from "@/lib/chat";
import { useDeals } from "@/lib/deals";
import { useWishlist } from "@/lib/wishlist";
import { useLibrary, type Game } from "@/lib/library";
import { useMails } from "@/lib/mails";
import { Running, useAwake, useMotion } from "@/lib/motion";
import { useShortcuts } from "@/lib/shortcuts";
import { useTimer } from "@/lib/timer";
import { TimesProvider } from "@/lib/times";
import { cn } from "@/lib/utils";
import { useSpotify } from "@/lib/spotify";
import { useActions } from "@/lib/use-actions";
import { useWeather } from "@/lib/weather";
import logo from "./everdock.svg";

const TABS = [
  ["home", "Home", House],
  ["pc", "PC", Monitor],
  ["mails", "Mails", Mail],
  ["planning", "Planning", CalendarDays],
  ["purchases", "Achats", ShoppingBag],
  ["games", "Games", Gamepad2],
  ["chat", "Chat", MessageCircle],
] as const;

export default function App() {
  const motionChoice = useMotion();
  const [tab, setTab] = useState("home");
  // L'onglet arrive d'en haut ou d'en bas, selon sa place dans la barre.
  const [from, setFrom] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [detailed, setDetailed] = useState<string | null>(null);
  const [openMail, setOpenMail] = useState<string | null>(null);
  const { games, drives, steamFound, loaded, loading, error, refresh, launch } = useLibrary();
  // Même si la lecture des jeux échoue, les promos et les mails s'affichent.
  const ready = loaded || error !== null;
  const { awake, light } = useAwake(ready);
  const animated = motionChoice.moving && !light;
  const deals = useDeals(ready);
  const wishlist = useWishlist();
  const mail = useMails(ready);
  const agenda = useAgenda(ready);
  const shortcuts = useShortcuts();
  const weather = useWeather();
  const timer = useTimer();
  const chat = useChat();

  const play = (game: Game, fromChat = false) => {
    mail.pause();
    chat.pause(fromChat);
    return launch(game);
  };
  const refreshAll = () => {
    void refresh();
    void deals.refresh();
    void mail.refresh();
    void agenda.refresh();
    void weather.refresh();
  };

  const openTab = (next: string) => {
    const place = (value: string) => TABS.findIndex(([v]) => v === value);
    setFrom(Math.sign(place(next) - place(tab)) * 22);
    setTab(next);
  };
  const openGame = (game: Game) => {
    setSelected(game.id);
    setDetailed(game.id);
  };

  const spotify = useSpotify();
  const { act, run } = useActions({ games, shortcuts, timer, spotify, play: (game) => play(game, true), openTab });
  useEffect(() => {
    chat.act.current = act;
  });

  const showMail = (id: string) => {
    setOpenMail(id);
    openTab("mails");
  };

  const unread = mail.useful.some((m) => m.unread);
  const empty =
    loaded || error ? (
      <Card className="min-h-[430px] flex-[999_1_560px] items-start justify-center">
        <CardTitle>{error ? "La lecture de tes jeux a échoué" : "Aucun jeu trouvé"}</CardTitle>
        <p className="max-w-[60ch] text-muted-foreground">
          {error ??
            (steamFound
              ? "Steam est installé, mais aucun jeu Steam ou Xbox n’a été trouvé."
              : "Steam n’a pas été trouvé sur ce PC, et aucun jeu Xbox non plus.")}
        </p>
        <Button variant="secondary" onClick={() => void refresh()}>
          Chercher à nouveau
        </Button>
      </Card>
    ) : (
      <Skeleton className="min-h-[430px] flex-[999_1_560px]" />
    );

  return (
    <MotionConfig reducedMotion={animated ? "never" : "always"}>
      <Running.Provider value={awake && animated}>
        <AssistantRuntimeProvider runtime={chat.runtime}>
          <TimesProvider games={games}>
            <Tabs value={tab} orientation="vertical" style={{ "--from": `${from}px` } as React.CSSProperties} onValueChange={openTab} className="h-dvh">
              <Ambiance game={(tab === "games" && games.find((g) => g.id === selected)) || games[0]} />
              <TitleBar />
              <GameDetails game={games.find((g) => g.id === detailed) ?? null} launch={play} onClose={() => setDetailed(null)} />
              <div className="flex min-h-0 flex-1">
                <motion.nav layoutRoot aria-label="Navigation" className="glass mr-4 mb-5 ml-4 flex w-16 shrink-0 flex-col items-center justify-between overflow-hidden rounded-2xl py-4 [--glow:50%_40%]">
                  <img src={logo} alt="" draggable={false} className="mb-6 size-9" />
                  <TabsList aria-label="Onglets" className="mb-auto">
                    {TABS.map(([value, label, Icon]) => (
                      <TabsTrigger key={value} value={value} aria-label={label} title={label}>
                        {tab === value && <Glider group="tab" radius={0} className="absolute! border-l-[3px] border-white bg-linear-to-r from-white/14 to-transparent" />}
                        <Icon strokeWidth={1.6} />
                        {value === "mails" && unread && <span aria-hidden className="absolute! top-2 right-4 size-2 rounded-full bg-primary" />}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  <div className="flex flex-col items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-pressed={motionChoice.moving}
                      aria-label="Animations"
                      title={
                        !motionChoice.moving
                          ? "Activer les animations"
                          : light
                            ? "Animations en pause : un jeu tourne ou la carte graphique est chargée"
                            : "Arrêter les animations"
                      }
                      onClick={() => motionChoice.choose(!motionChoice.moving)}
                    >
                      <Sparkles className={cn("size-5!", !animated && "opacity-50")} />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Actualiser" title="Actualiser" disabled={loading} onClick={refreshAll}>
                      <RefreshCw className={cn("size-5!", loading && "animate-spin motion-reduce:animate-none")} />
                    </Button>
                  </div>
                </motion.nav>
                <main className="min-w-0 flex-1">
                  <TabsContent value="home">
                    <HomeTab
                      games={games}
                      launch={play}
                      empty={empty}
                      mail={mail}
                      deals={deals}
                      shortcuts={shortcuts}
                      weather={weather}
                      onOpenGame={openGame}
                      onOpenMail={showMail}
                      onOpenTab={openTab}
                    />
                  </TabsContent>
                  <TabsContent value="pc">
                    <PcTab spotify={spotify} games={games} shortcuts={shortcuts} weather={weather} timer={timer} animations={{ on: motionChoice.moving, paused: light, choose: motionChoice.choose }} />
                  </TabsContent>
                  <TabsContent value="mails">
                    <MailsTab mail={mail} selected={openMail} onSelect={setOpenMail} />
                  </TabsContent>
                  <TabsContent value="games">
                    <GamesTab
                      games={games}
                      drives={drives}
                      deals={deals}
                      wishlist={wishlist}
                      launch={play}
                      onDetails={(g) => setDetailed(g.id)}
                      empty={empty}
                      selected={selected}
                      onSelect={setSelected}
                    />
                  </TabsContent>
                  <TabsContent value="planning">
                    <PlanningTab state={mail} agenda={agenda} onOpenMail={showMail} />
                  </TabsContent>
                  <TabsContent value="purchases">
                    <PurchasesTab state={mail} onOpenMail={showMail} />
                  </TabsContent>
                  <TabsContent value="chat">
                    <ChatTab chat={chat} run={run} facts={{ games, mail, agenda: agenda.moments, deals: deals.deals, owned: deals.owned, weather }} />
                  </TabsContent>
                </main>
              </div>
              {motionChoice.asks && <MotionNotice choose={motionChoice.choose} />}
            </Tabs>
          </TimesProvider>
        </AssistantRuntimeProvider>
      </Running.Provider>
    </MotionConfig>
  );
}

/** Sans ce mot, le fond immobile passerait pour un oubli. */
function MotionNotice({ choose }: { choose: (on: boolean) => void }) {
  return (
    <div
      role="status"
      className="rise fixed bg-popover right-6 bottom-6 left-24 z-40 ml-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border p-4"
    >
      <p className="flex-1 basis-60">Windows est réglé pour réduire les animations, donc le fond reste immobile.</p>
      <Button onClick={() => choose(true)}>Animer quand même</Button>
      <Button variant="ghost" onClick={() => choose(false)}>
        Laisser immobile
      </Button>
    </div>
  );
}
