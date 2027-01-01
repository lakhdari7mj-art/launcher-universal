import { AssistantRuntimeProvider, useAuiState } from "@assistant-ui/react";
import { listen } from "@tauri-apps/api/event";
import {
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { motion, MotionConfig } from "motion/react";
import { Fragment, useCallback, useEffect, useState } from "react";

import { ChatDrawer } from "@/components/chat-drawer";
import { ChatTab } from "@/components/chat-tab";
import { CommandPalette } from "@/components/command-palette";
import { BudgetTab } from "@/components/budget-tab";
import { Ambiance } from "@/components/effects/ambiance";
import { Glider } from "@/components/effects/glider";
import { GameDetails } from "@/components/game-details";
import { GamesTab } from "@/components/games-tab";
import { HomeTab } from "@/components/home-tab";
import { HorizonHeader } from "@/components/horizon-header";
import { MailsTab } from "@/components/mails-tab";
import { ParcelsTab } from "@/components/parcels-tab";
import { PcTab } from "@/components/pc-tab";
import { PlanningTab } from "@/components/planning-tab";
import { SettingsDialog } from "@/components/settings-dialog";
import { ShopTab } from "@/components/shop-tab";
import { SidebarMusic } from "@/components/widgets/sidebar-music";
import { SkillsPanel } from "@/components/skills-panel";
import { StartupSplash } from "@/components/startup-splash";
import { TitleBar } from "@/components/title-bar";
import { VoicePrompt } from "@/components/voice-prompt";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToastHost } from "@/components/ui/toast";
import { useAgenda } from "@/lib/agenda";
import { useChat } from "@/lib/chat";
import { useDeals } from "@/lib/deals";
import { useInterfaceMode } from "@/lib/interface-mode";
import { useIslandFeed, useIslandSettings } from "@/lib/island";
import { useLibrary, type Game } from "@/lib/library";
import { useMails } from "@/lib/mails";
import { moneyAnswer, moneyText } from "@/lib/money";
import { Running, useAwake, useMotion } from "@/lib/motion";
import { useOllama } from "@/lib/ollama";
import { getRoutine, type RoutineId } from "@/lib/routines";
import { useShortcuts } from "@/lib/shortcuts";
import { load, store } from "@/lib/storage";
import { GROUPS, SECTION_THEMES, SECTIONS, type SectionId } from "@/lib/theme";
import { useTimer } from "@/lib/timer";
import { TimesProvider } from "@/lib/times";
import { quickAnswer } from "@/lib/quick";
import { useSpotify, type SpotifyState } from "@/lib/spotify";
import { toast } from "@/lib/toast";
import { useActions } from "@/lib/use-actions";
import { cn } from "@/lib/utils";
import { useWeather } from "@/lib/weather";
import { useWishlist } from "@/lib/wishlist";
import logo from "./everdock-icon.png";

const showEverdock = () => void (isTauri() && invoke("show_everdock"));

export default function App() {
  const motionChoice = useMotion();
  const ui = useInterfaceMode();
  const [tab, setTab] = useState<SectionId>("home");
  const [from, setFrom] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const [detailed, setDetailed] = useState<string | null>(null);
  const [openMail, setOpenMail] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [splashOpen, setSplashOpen] = useState(() => ui.splashEnabled);
  const [railExpanded, setRailExpanded] = useState(() => load("rail-expanded", false));

  const { games, drives, steamFound, loaded, loading, error, refresh, launch } = useLibrary();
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
  const ollama = useOllama();

  const play = (game: Game, fromChat = false) => {
    mail.pause();
    chat.pause(fromChat);
    return launch(game);
  };

  const [refreshing, setRefreshing] = useState(false);
  const refreshAll = () => {
    if (refreshing) return;
    setRefreshing(true);
    void Promise.allSettled([refresh(), deals.refresh(), wishlist.refresh(), mail.refresh(), agenda.refresh(), weather.refresh()]).then(() => setRefreshing(false));
    toast("Actualisation lancée", { detail: "Jeux, mails, agenda, météo et promos", tone: "accent" });
  };

  const openTab = useCallback(
    (next: string) => {
      const target = ((SECTIONS as string[]).includes(next) ? next : "home") as SectionId;
      const place = (value: SectionId) => SECTIONS.indexOf(value);
      setFrom(Math.sign(place(target) - place(tab)) * 12);
      setTab(target);
      if (target === "chat") setDrawerOpen(false);
    },
    [tab],
  );

  const openGame = (game: Game) => {
    setSelected(game.id);
    setDetailed(game.id);
  };

  const toggleRail = () => {
    const next = !railExpanded;
    setRailExpanded(next);
    store("rail-expanded", next);
  };

  const toggleDrawer = useCallback(() => {
    if (tab === "chat") return;
    setDrawerOpen((was) => !was);
  }, [tab]);

  const spotify = useSpotify();
  /** Ce que l'IA et ses outils peuvent lire. */
  const chatFacts = { games, mail, agenda: agenda.moments, deals: deals.deals, owned: deals.owned, weather };
  const { act, run, world } = useActions({ games, shortcuts, timer, spotify, play: (game) => play(game, true), openTab, facts: chatFacts });
  chat.world.current = world;
  useEffect(() => {
    chat.act.current = async (text, spoken) => {
      const quick = quickAnswer(text, new Date(), weather);
      if (quick) return { text: quick, told: true };
      // Une somme dépensée est calculée par l'app, jamais par l'IA.
      const sum = mail.connected ? moneyAnswer(text, mail.ledger, mail.searched, mail.unfinished) : null;
      return sum ? { text: moneyText(sum), told: true, outside: true } : act(text, spoken);
    };
  });

  const chatOpen = tab === "chat" || drawerOpen || voiceOpen;
  useEffect(() => {
    if (chatOpen && ready && !light) chat.warm();
    // Seulement à l'ouverture.
  }, [chatOpen, ready, light]);

  const askAi = useCallback(
    (prompt: string, spoken = false) => {
      if (tab !== "chat") setDrawerOpen(true);
      chat.runtime.thread.append({ role: "user", content: [{ type: "text", text: prompt }], metadata: { custom: { spoken } } });
    },
    [tab, chat.runtime],
  );

  const runRoutine = useCallback(
    (id: RoutineId) => {
      const routine = getRoutine(id);
      askAi(`Lance le ${routine.name.toLowerCase()}`);
    },
    [askAi],
  );

  // Raccourcis globaux Windows (Alt+Espace -> Palette, Alt+Maj+V -> Voix) émis depuis Rust même fenêtre réduite.
  useEffect(() => {
    if (!isTauri()) return;
    const stopPalette = listen("everdock:palette", () => {
      setVoiceOpen(false);
      setPaletteOpen(true);
    });
    const stopVoice = listen("everdock:voice", () => {
      setPaletteOpen(false);
      setVoiceOpen(true);
    });
    return () => {
      void stopPalette.then((u) => u());
      void stopVoice.then((u) => u());
    };
  }, []);

  const toggleVoice = useCallback(() => {
    setPaletteOpen(false);
    setVoiceOpen((was) => !was);
  }, []);

  // Raccourcis clavier globaux : Ctrl+K (palette), Ctrl+J (tiroir Chat IA), Alt+V / Ctrl+Maj+Espace (voix), Ctrl+1..9 (onglets).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.altKey && !e.ctrlKey && !e.metaKey && key === "v") {
        e.preventDefault();
        setPaletteOpen(false);
        setVoiceOpen((was) => !was);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === "Space") {
        e.preventDefault();
        setPaletteOpen(false);
        setVoiceOpen((was) => !was);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (key === "k") {
        e.preventDefault();
        setVoiceOpen(false);
        setPaletteOpen((was) => !was);
      } else if (key === "j") {
        e.preventDefault();
        setPaletteOpen(false);
        if (tab === "chat") return;
        setDrawerOpen((was) => !was);
      } else if (key >= "1" && key <= "9") {
        const target = SECTIONS[Number(key) - 1];
        if (target) {
          e.preventDefault();
          setPaletteOpen(false);
          openTab(target);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openTab, tab]);

  const [islandSettings] = useIslandSettings();
  useIslandFeed({
    settings: islandSettings,
    timer,
    mail,
    agenda,
    wishes: wishlist.list?.wishes ?? null,
    weather,
    spotify: !!spotify.playlists,
    refresh: () => {
      void agenda.refresh();
      void wishlist.refresh();
    },
    openTab: (next) => {
      showEverdock();
      openTab(next);
    },
    openMail: (id) => {
      showEverdock();
      showMail(id);
    },
    ask: () => {
      showEverdock();
      if (tab !== "chat") setDrawerOpen(true);
    },
  });

  const showMail = (id: string) => {
    setOpenMail(id);
    openTab("mails");
  };

  const unreadCount = mail.useful.filter((m) => m.unread).length;
  const activeTheme = SECTION_THEMES[tab];
  // Sur la page entière : les fenêtres et les menus s'affichent hors des onglets et prennent la même couleur.
  useEffect(() => {
    document.documentElement.dataset.section = tab;
  }, [tab]);
  const featuredGame = games.find((g) => g.id === featuredId) ?? games[0];
  const ambianceGame = (tab === "games" && games.find((g) => g.id === selected)) || featuredGame;

  const empty =
    loaded || error ? (
      <Card className="h-full min-h-80 items-start justify-center">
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
      <Skeleton className="h-full min-h-80 w-full" />
    );

  return (
    <MotionConfig reducedMotion={animated ? "never" : "always"}>
      <Running.Provider value={awake && animated}>
        <AssistantRuntimeProvider runtime={chat.runtime}>
          <TimesProvider games={games}>
            <Tabs
              value={tab}
              orientation={ui.mode === "horizon" ? "horizontal" : "vertical"}
              data-section={tab}
              data-ui={ui.mode}
              style={{ "--from": `${from}px` } as React.CSSProperties}
              onValueChange={openTab}
              className="h-dvh"
            >
              <Ambiance game={ambianceGame} tint={activeTheme.glow} />
              <StartupSplash open={splashOpen} onDone={() => setSplashOpen(false)} />
              {ui.mode === "horizon" ? (
                <HorizonHeader
                  tab={tab}
                  unreadCount={unreadCount}
                  timer={timer}
                  weather={weather}
                  drawerOpen={drawerOpen}
                  voiceOpen={voiceOpen}
                  onOpenPalette={() => setPaletteOpen(true)}
                  onToggleDrawer={toggleDrawer}
                  onToggleVoice={toggleVoice}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenHome={() => openTab("home")}
                  refreshing={refreshing}
                  onRefresh={refreshAll}
                  spotify={spotify}
                />
              ) : (
                <TitleBar
                  timer={timer}
                  drawerOpen={drawerOpen}
                  voiceOpen={voiceOpen}
                  onOpenPalette={() => setPaletteOpen(true)}
                  onToggleDrawer={toggleDrawer}
                  onToggleVoice={toggleVoice}
                  onOpenTimer={() => openTab("home")}
                />
              )}
              <GameDetails game={games.find((g) => g.id === detailed) ?? null} launch={play} onClose={() => setDetailed(null)} />
              <SettingsDialog
                open={settingsOpen}
                onOpenChange={setSettingsOpen}
                mode={ui.mode}
                onChangeMode={ui.setMode}
                animationsOn={motionChoice.moving}
                animationsPaused={light}
                onToggleAnimations={motionChoice.choose}
                splashEnabled={ui.splashEnabled}
                onToggleSplash={ui.setSplashEnabled}
                onReplaySplash={() => setSplashOpen(true)}
              />
              <CommandPalette
                open={paletteOpen}
                onClose={() => setPaletteOpen(false)}
                games={games}
                shortcuts={shortcuts}
                mail={mail}
                onLaunchGame={(game) => play(game)}
                onOpenGame={openGame}
                onOpenMail={showMail}
                onOpenTab={openTab}
                onRunAction={run}
                onAskAi={askAi}
                onStartVoice={() => setVoiceOpen(true)}
                onOpenSkills={() => setSkillsOpen(true)}
                onRunRoutine={runRoutine}
              />
              <VoicePrompt open={voiceOpen} onClose={() => setVoiceOpen(false)} onSubmit={(text) => askAi(text, true)} />
              <SkillsPanel open={skillsOpen} onOpenChange={setSkillsOpen} onRunExample={askAi} />
              <ChatDrawer
                open={drawerOpen && tab !== "chat"}
                chat={chat}
                ollama={ollama}
                run={run}
                timer={timer}
                onOpenGame={openGame}
                onOpenMail={(id) => {
                  setDrawerOpen(false);
                  showMail(id);
                }}
                onOpenTab={openTab}
                onOpenSkills={() => setSkillsOpen(true)}
                facts={chatFacts}
                onClose={() => setDrawerOpen(false)}
                onExpand={() => openTab("chat")}
              />

              <div className="flex min-h-0 flex-1">
                {ui.mode === "classic" && (
                  <Sidebar
                    tab={tab}
                    spotify={spotify}
                    expanded={railExpanded}
                    unreadCount={unreadCount}
                    timerRunning={Boolean(timer.running)}
                    loading={loading || refreshing}
                    animated={animated}
                    light={light}
                    motionMoving={motionChoice.moving}
                    onToggleMotion={() => motionChoice.choose(!motionChoice.moving)}
                    onRefresh={refreshAll}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onToggleExpanded={toggleRail}
                  />
                )}

                <main className="min-w-0 flex-1">
                  <TabsContent value="home" data-home="true" className="relative">
                    <HomeTab
                      mode={ui.mode}
                      games={games}
                      featuredGame={featuredGame}
                      onSelectFeatured={(g) => setFeaturedId(g.id)}
                      launch={play}
                      empty={empty}
                      mail={mail}
                      agenda={agenda}
                      deals={deals}
                      shortcuts={shortcuts}
                      weather={weather}
                      timer={timer}
                      spotify={spotify}
                      onOpenGame={openGame}
                      onOpenMail={showMail}
                      onOpenTab={openTab}
                      onRunRoutine={runRoutine}
                    />
                  </TabsContent>
                  <TabsContent value="pc">
                    <PcTab
                      games={games}
                      animations={{ on: motionChoice.moving, paused: light, choose: motionChoice.choose }}
                      ui={{ mode: ui.mode, choose: ui.setMode }}
                      onRunRoutine={runRoutine}
                    />
                  </TabsContent>
                  <TabsContent value="mails">
                    <MailsTab mail={mail} world={world} selected={openMail} onSelect={setOpenMail} />
                  </TabsContent>
                  <TabsContent value="games">
                    <GamesTab
                      games={games}
                      drives={drives}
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
                  <TabsContent value="parcels">
                    <ParcelsTab state={mail} />
                  </TabsContent>
                  <TabsContent value="budget">
                    <BudgetTab state={mail} onOpenMail={showMail} />
                  </TabsContent>
                  <TabsContent value="shop">
                    <ShopTab deals={deals} wishlist={wishlist} />
                  </TabsContent>
                  <TabsContent value="chat">
                    <ChatTab
                      chat={chat}
                      ollama={ollama}
                      run={run}
                      timer={timer}
                      onOpenGame={openGame}
                      onOpenMail={showMail}
                      onOpenTab={openTab}
                      onOpenSkills={() => setSkillsOpen(true)}
                      facts={chatFacts}
                    />
                  </TabsContent>
                </main>
              </div>
              {motionChoice.asks && <MotionNotice choose={motionChoice.choose} horizon={ui.mode === "horizon"} />}
              <ToastHost />
            </Tabs>
          </TimesProvider>
        </AssistantRuntimeProvider>
      </Running.Provider>
    </MotionConfig>
  );
}

type SidebarProps = {
  tab: SectionId;
  spotify: SpotifyState;
  expanded: boolean;
  unreadCount: number;
  timerRunning: boolean;
  loading: boolean;
  animated: boolean;
  light: boolean;
  motionMoving: boolean;
  onToggleMotion: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onToggleExpanded: () => void;
};

function Sidebar({
  tab,
  spotify,
  expanded,
  unreadCount,
  timerRunning,
  loading,
  animated,
  light,
  motionMoving,
  onToggleMotion,
  onRefresh,
  onOpenSettings,
  onToggleExpanded,
}: SidebarProps) {
  const aiRunning = useAuiState((s) => s.thread.isRunning);

  return (
    <motion.nav
      layoutRoot
      aria-label="Navigation"
      className={cn(
        "glass mr-4 mb-5 ml-4 flex shrink-0 flex-col justify-between overflow-hidden rounded-2xl py-3.5 transition-[width] duration-200 ease-out [--glow:50%_30%]",
        expanded ? "w-50 px-2.5" : "w-16 items-center px-2",
      )}
    >
      <div className={cn("mb-4 flex items-center", expanded ? "justify-between px-2" : "justify-center")}>
        <div className="flex items-center gap-2.5 overflow-hidden">
          <img src={logo} alt="" draggable={false} className="size-8 shrink-0" />
          {expanded && <span className="truncate text-[15px] font-semibold tracking-tight text-foreground">Everdock</span>}
        </div>
      </div>

      <TabsList aria-label="Onglets" className="mb-auto gap-1">
        {SECTIONS.map((value) => {
          const theme = SECTION_THEMES[value];
          const { Icon } = theme;
          const isActive = tab === value;
          const starts = value !== SECTIONS[0] && GROUPS.some(([first]) => first === value);
          return (
            <Fragment key={value}>
              {starts && <span aria-hidden className={cn("my-1 h-px shrink-0 bg-white/8", expanded ? "mx-3" : "w-7 self-center")} />}
              <TabsTrigger
                value={value}
                aria-label={theme.label}
                title={`${theme.label} (Ctrl + ${theme.shortcut})`}
                className={cn(expanded ? "justify-start gap-3 px-3" : "justify-center px-0")}
              >
                {isActive && (
                  <Glider
                    group="tab"
                    radius={12}
                    className="absolute! border-l-[3px]"
                    style={{
                      borderColor: theme.accent,
                      backgroundImage: `linear-gradient(90deg, rgb(${theme.rgb} / 0.22), rgb(${theme.rgb} / 0.06))`,
                      boxShadow: `inset 0 0 0 1px rgb(${theme.rgb} / 0.24)`,
                    }}
                  />
                )}
                <Icon
                  strokeWidth={isActive ? 2 : 1.65}
                  className="shrink-0 transition-colors duration-150"
                  style={{ color: isActive ? theme.accent : undefined }}
                />
                {expanded && (
                  <>
                    <span className={cn("min-w-0 flex-1 truncate text-left text-sm", isActive ? "font-medium text-foreground" : "text-foreground/75")}>
                      {theme.label}
                    </span>
                    {value === "mails" && unreadCount > 0 ? (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                        style={{ backgroundColor: `rgb(${theme.rgb} / 0.2)`, color: theme.accent }}
                      >
                        {unreadCount}
                      </span>
                    ) : value === "home" && timerRunning ? (
                      <span className="size-2 rounded-full bg-[#5ce0b8]" />
                    ) : value === "chat" && aiRunning ? (
                      <span className="size-2 animate-pulse rounded-full bg-[#9da8ff]" />
                    ) : null}
                  </>
                )}
                {!expanded && value === "mails" && unreadCount > 0 && (
                  <span aria-hidden className="absolute! top-2 right-2.5 size-2 rounded-full" style={{ backgroundColor: theme.accent }} />
                )}
                {!expanded && value === "home" && timerRunning && (
                  <span aria-hidden className="absolute! top-2 right-2.5 size-2 rounded-full bg-[#5ce0b8]" />
                )}
                {!expanded && value === "chat" && aiRunning && (
                  <span aria-hidden className="absolute! top-2 right-2.5 size-2 animate-pulse rounded-full bg-[#9da8ff]" />
                )}
              </TabsTrigger>
            </Fragment>
          );
        })}
      </TabsList>

      <div className={cn("mt-3 flex flex-col gap-1 border-t border-white/8 pt-3", !expanded && "items-center")}>
        <SidebarMusic spotify={spotify} expanded={expanded} />
        <Button
          variant="ghost"
          size={expanded ? "default" : "icon"}
          aria-pressed={motionMoving}
          aria-label="Animations"
          title={
            !motionMoving
              ? "Activer les animations"
              : light
                ? "Animations en pause : un jeu tourne ou la carte graphique est chargée"
                : "Arrêter les animations"
          }
          onClick={onToggleMotion}
          className={cn("h-9.5 rounded-xl", expanded ? "w-full justify-start px-3 text-sm" : "size-10")}
        >
          <Sparkles className={cn("size-4.5!", !animated && "opacity-45")} />
          {expanded && <span className="truncate">{animated ? "Animations actives" : "Animations coupées"}</span>}
        </Button>

        <Button
          variant="ghost"
          size={expanded ? "default" : "icon"}
          aria-label="Actualiser"
          title="Actualiser tout"
          disabled={loading}
          onClick={onRefresh}
          className={cn("h-9.5 rounded-xl", expanded ? "w-full justify-start px-3 text-sm" : "size-10")}
        >
          <RefreshCw className={cn("size-4.5!", loading && "animate-spin motion-reduce:animate-none")} />
          {expanded && <span className="truncate">Actualiser</span>}
        </Button>

        <Button
          variant="ghost"
          size={expanded ? "default" : "icon"}
          aria-label="Paramètres d’interface"
          title="Paramètres d’interface (Horizon / Classique)"
          onClick={onOpenSettings}
          className={cn("h-9.5 rounded-xl", expanded ? "w-full justify-start px-3 text-sm" : "size-10")}
        >
          <Settings className="size-4.5!" />
          {expanded && <span className="truncate">Paramètres</span>}
        </Button>

        <Button
          variant="ghost"
          size={expanded ? "default" : "icon"}
          aria-label={expanded ? "Réduire la barre latérale" : "Déplier la barre latérale"}
          title={expanded ? "Réduire la barre" : "Déplier la barre"}
          onClick={onToggleExpanded}
          className={cn("h-9.5 rounded-xl", expanded ? "w-full justify-start px-3 text-sm" : "size-10")}
        >
          {expanded ? <PanelLeftClose className="size-4.5!" /> : <PanelLeftOpen className="size-4.5!" />}
          {expanded && <span className="truncate">Réduire</span>}
        </Button>
      </div>
    </motion.nav>
  );
}

/** Sans ce mot, le fond immobile passerait pour un oubli. */
function MotionNotice({ choose, horizon }: { choose: (on: boolean) => void; horizon?: boolean }) {
  return (
    <div
      role="status"
      className={cn(
        "rise fixed right-6 bottom-6 z-40 ml-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border bg-popover p-4 shadow-2xl in-data-[section=home]:bottom-28",
        horizon ? "left-6" : "left-24",
      )}
    >
      <p className="flex-1 basis-60">Windows est réglé pour réduire les animations, donc le fond reste immobile.</p>
      <Button onClick={() => choose(true)}>Animer quand même</Button>
      <Button variant="ghost" onClick={() => choose(false)}>
        Laisser immobile
      </Button>
    </div>
  );
}
