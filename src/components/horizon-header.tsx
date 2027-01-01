import { useAuiState } from "@assistant-ui/react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Mic, Minus, RefreshCw, Search, Settings, Sparkles, Square, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Glider } from "@/components/effects/glider";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SidebarMusic } from "@/components/widgets/sidebar-music";
import logo from "@/everdock-icon.png";
import { isLight } from "@/lib/motion";
import type { SpotifyState } from "@/lib/spotify";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import { formatLeft, type TimerState } from "@/lib/timer";
import { cn } from "@/lib/utils";
import type { WeatherState } from "@/lib/weather";

export const HORIZON_TAB_ORDER: readonly SectionId[] = [
  "home",
  "games",
  "shop",
  "pc",
  "mails",
  "planning",
  "parcels",
  "budget",
  "chat",
];

type HorizonHeaderProps = {
  tab: SectionId;
  unreadCount: number;
  timer: TimerState;
  weather: WeatherState;
  drawerOpen: boolean;
  voiceOpen: boolean;
  onOpenPalette: () => void;
  onToggleDrawer: () => void;
  onToggleVoice: () => void;
  onOpenSettings: () => void;
  onOpenHome: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  spotify: SpotifyState;
};

function formatClock(date: Date) {
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * En-tête intégré Horizon : sans bordure ni barre flottante, posé directement sur le fond.
 * Contient le logo Everdock, les onglets horizontaux, les actions rapides, la météo, l'heure et les contrôles fenêtre.
 */
export function HorizonHeader({
  tab,
  unreadCount,
  timer,
  weather,
  drawerOpen,
  voiceOpen,
  onOpenPalette,
  onToggleDrawer,
  onToggleVoice,
  onOpenSettings,
  onOpenHome,
  refreshing,
  onRefresh,
  spotify,
}: HorizonHeaderProps) {
  const [maximized, setMaximized] = useState(false);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const aiRunning = useAuiState((s) => s.thread.isRunning);

  useEffect(() => {
    const updateClock = () => setClock(formatClock(new Date()));
    const id = window.setInterval(updateClock, 30_000);
    window.addEventListener("focus", updateClock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", updateClock);
    };
  }, []);

  // Fenêtre étroite : la rangée défile jusqu'à l'onglet ouvert.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector('[data-state="active"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  useEffect(() => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    const update = () =>
      void win.isMaximized().then((full) => {
        setMaximized(full);
        document.documentElement.classList.toggle("maximized", full);
      });
    update();
    const unlisten = win.onResized(update);
    return () => void unlisten.then((stop) => stop());
  }, []);

  const act = (action: "minimize" | "toggleMaximize" | "close") => () => {
    if (isTauri()) void getCurrentWindow()[action]();
  };
  const windowButtons = [
    ["Réduire", Minus, act("minimize")],
    [maximized ? "Restaurer" : "Agrandir", maximized ? Copy : Square, act("toggleMaximize")],
    ["Fermer", X, act("close")],
  ] as const;

  return (
    <header
      data-tauri-drag-region
      className="pointer-events-auto relative z-50 flex h-16 shrink-0 items-center justify-between gap-3 px-5 pt-1 lg:px-7"
    >
      {/* Gauche : logo Everdock + séparateur + onglets intégrés */}
      <div className="flex min-w-0 items-center gap-3 xl:gap-5">
        <div className="pointer-events-none flex shrink-0 items-center gap-2.5">
          <img src={logo} alt="" draggable={false} className="size-6 shrink-0" />
          <span className="text-[15px] font-semibold tracking-[0.14em] text-white/95 uppercase max-[1240px]:hidden">Everdock</span>
        </div>

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/15" />

        <TabsList
          ref={row}
          aria-label="Navigation principale"
          className="flex w-auto flex-row items-center gap-1 overflow-x-auto [scrollbar-width:none]"
        >
          {HORIZON_TAB_ORDER.map((id) => {
            const theme = SECTION_THEMES[id];
            const isActive = tab === id;
            return (
              <TabsTrigger
                key={id}
                value={id}
                aria-label={theme.label}
                title={`${theme.label} (Ctrl + ${theme.shortcut})`}
                className={cn(
                  "relative h-10 w-auto shrink-0 rounded-none bg-transparent px-1.75 text-sm min-[1180px]:px-2.5 min-[1180px]:text-[15px] min-[1420px]:px-3.5 font-normal tracking-[-0.01em] transition-colors duration-150",
                  isActive ? "font-medium text-white" : "text-white/52 hover:text-white/88",
                )}
              >
                <span className="relative flex items-center gap-1.5">
                  <span>{theme.label}</span>
                  {id === "mails" && unreadCount > 0 && (
                    <span
                      aria-hidden
                      className="size-1.5 rounded-full bg-[#7ab5ff] shadow-[0_0_8px_rgb(122_181_255/0.8)]"
                    />
                  )}
                  {id === "home" && timer.running && <span aria-hidden className="size-1.5 rounded-full bg-[#5ce0b8]" />}
                  {id === "chat" && aiRunning && <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-[#9da8ff]" />}
                </span>
                {isActive && (
                  <Glider
                    group="horizon-tab"
                    radius={999}
                    className="pointer-events-none top-auto! right-2.5! bottom-0.5! left-2.5! h-[2.5px]! bg-white shadow-[0_0_14px_2px_rgb(255_255_255/0.75)]"
                  />
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>

      {/* Droite : lecture en cours, minuteur actif, icônes épurées, météo, heure et contrôles fenêtre */}
      <div className="flex shrink-0 items-center gap-1.5">
        <SidebarMusic orb spotify={spotify} expanded={false} />
        {timer.running && <HorizonTimerPill end={timer.running.end} onClick={onOpenHome} />}

        <HeaderIconButton label="Rechercher (Ctrl+K)" title="Palette de commandes (Ctrl+K)" onClick={onOpenPalette}>
          <Search strokeWidth={1.8} className="size-[18px]" />
        </HeaderIconButton>

        <HeaderIconButton label="Actualiser" title="Actualiser tout : mails, agenda, jeux, météo et promos" onClick={onRefresh}>
          <RefreshCw strokeWidth={1.8} className={cn("size-[17px]", refreshing && "animate-spin")} />
        </HeaderIconButton>

        <HeaderIconButton
          label="Prompt vocal (Alt+V)"
          title="Prompt vocal (Alt+V)"
          active={voiceOpen}
          onClick={onToggleVoice}
        >
          <span className="relative grid place-items-center">
            <Mic strokeWidth={1.8} className={cn("size-[18px]", voiceOpen && "text-[#5ce0b8]")} />
            {voiceOpen && <span aria-hidden className="voice-ring pointer-events-none absolute -inset-2 rounded-full border border-[#9da8ff]/70" />}
          </span>
        </HeaderIconButton>

        <HeaderIconButton
          label="Chat IA rapide (Ctrl+J)"
          title="Chat IA rapide (Ctrl+J)"
          active={drawerOpen}
          onClick={onToggleDrawer}
        >
          <span className="relative grid place-items-center">
            <Sparkles strokeWidth={1.8} className={cn("size-[18px]", drawerOpen && "text-[#cbd1ff]")} />
            {aiRunning && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-1.5 animate-pulse rounded-full bg-[#9da8ff]" />}
          </span>
        </HeaderIconButton>

        <HeaderIconButton label="Paramètres d’interface" title="Paramètres d’interface" onClick={onOpenSettings}>
          <Settings strokeWidth={1.75} className="size-[17px]" />
        </HeaderIconButton>

        {weather.weather && weather.city && (
          <button
            type="button"
            onClick={onOpenHome}
            title="Voir la météo sur l’accueil"
            className="press ml-2 hidden cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[14px] text-white/75 transition-colors hover:bg-white/8 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-ring min-[1350px]:inline-flex"
          >
            <span className="font-medium text-white/90 tabular-nums">{Math.round(weather.weather.temperature)}°</span>
            <span className="text-white/65">{weather.city.name}</span>
          </button>
        )}

        <span className="ml-2 hidden text-[15px] font-medium text-white/92 tabular-nums min-[1180px]:inline">{clock}</span>

        <div className="ml-3 flex items-center gap-0.5">
          {windowButtons.map(([label, Icon, onClick], i) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={onClick}
              className={cn(
                "grid size-8 cursor-pointer place-items-center rounded-full text-white/55 transition-[background-color,color] duration-150 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
                i === 2 && "hover:bg-[#d93829] hover:text-white",
              )}
            >
              <Icon strokeWidth={1.7} className={i === 1 && maximized ? "-scale-x-100" : undefined} />
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function HeaderIconButton({
  label,
  title,
  active,
  onClick,
  children,
}: {
  label: string;
  title: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        "press grid size-9 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-white/16 text-white ring-1 ring-inset ring-white/25"
          : "text-white/75 hover:bg-white/10 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

function HorizonTimerPill({ end, onClick }: { end: number; onClick: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      setNow(Date.now());
      id = window.setTimeout(tick, isLight() || !document.hasFocus() ? 5000 : 1000 - (Date.now() % 1000));
    };
    tick();
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("focus", tick);
    };
  }, [end]);

  return (
    <button
      type="button"
      onClick={onClick}
      title="Voir le minuteur sur l’accueil"
      className="press mr-1 flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[rgb(76_214_174/0.18)] px-3 text-[13px] font-medium text-[#8ef0d2] ring-1 ring-inset ring-[rgb(76_214_174/0.35)] tabular-nums outline-none hover:bg-[rgb(76_214_174/0.25)] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Timer aria-hidden className="size-3.5" />
      <span>{formatLeft(Math.max(0, end - now))}</span>
    </button>
  );
}
