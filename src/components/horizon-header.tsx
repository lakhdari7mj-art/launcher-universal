import { useAuiState } from "@assistant-ui/react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Mic, Minus, Music, Pause, Play, Search, Settings, SkipBack, SkipForward, Sparkles, Square, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Glider } from "@/components/effects/glider";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import logo from "@/everdock.svg";
import { isLight } from "@/lib/motion";
import { sound, type Sound } from "@/lib/pc";
import { sampleCover } from "@/lib/samples";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import { formatLeft, type TimerState } from "@/lib/timer";
import { cn } from "@/lib/utils";
import type { WeatherState } from "@/lib/weather";

export const HORIZON_TAB_ORDER: readonly SectionId[] = [
  "home",
  "games",
  "pc",
  "mails",
  "planning",
  "purchases",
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
  onOpenPc: () => void;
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
  onOpenPc,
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
      className="pointer-events-auto relative z-50 flex h-16 shrink-0 items-center justify-between gap-4 px-7 pt-1"
    >
      {/* Gauche : logo Everdock + séparateur + onglets intégrés */}
      <div className="flex min-w-0 items-center gap-5">
        <div className="pointer-events-none flex shrink-0 items-center gap-2.5">
          <img src={logo} alt="" draggable={false} className="size-6 shrink-0" />
          <span className="text-[15px] font-semibold tracking-[0.14em] text-white/95 uppercase">Everdock</span>
        </div>

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/15" />

        <TabsList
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
                title={`${theme.label} (Ctrl+${theme.shortcut})`}
                className={cn(
                  "relative h-10 w-auto shrink-0 rounded-none bg-transparent px-3.5 text-[15px] font-normal tracking-[-0.01em] transition-colors duration-150",
                  isActive ? "font-medium text-white" : "text-white/52 hover:text-white/88",
                )}
              >
                <span className="relative flex items-center gap-1.5">
                  <span>{theme.label}</span>
                  {id === "mails" && unreadCount > 0 && (
                    <span
                      aria-label={`${unreadCount} non lus`}
                      className="size-1.5 rounded-full bg-[#7ab5ff] shadow-[0_0_8px_rgb(122_181_255/0.8)]"
                    />
                  )}
                  {id === "pc" && timer.running && <span aria-hidden className="size-1.5 rounded-full bg-[#5ce0b8]" />}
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
        <NowPlayingOrb onOpenPc={onOpenPc} />
        {timer.running && <HorizonTimerPill end={timer.running.end} onClick={onOpenPc} />}

        <HeaderIconButton label="Rechercher (Ctrl+K)" title="Palette de commandes (Ctrl+K)" onClick={onOpenPalette}>
          <Search strokeWidth={1.8} className="size-[18px]" />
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
            onClick={onOpenPc}
            title="Voir la météo dans PC"
            className="press ml-2 hidden cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[14px] text-white/75 transition-colors hover:bg-white/8 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
          >
            <span className="font-medium text-white/90 tabular-nums">{Math.round(weather.weather.temperature)}°</span>
            <span className="text-white/65">{weather.city.name}</span>
          </button>
        )}

        <span className="ml-2 hidden text-[15px] font-medium text-white/92 tabular-nums sm:inline">{clock}</span>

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
      title="Voir le minuteur dans PC"
      className="press mr-1 flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[rgb(76_214_174/0.18)] px-3 text-[13px] font-medium text-[#8ef0d2] ring-1 ring-inset ring-[rgb(76_214_174/0.35)] tabular-nums outline-none hover:bg-[rgb(76_214_174/0.25)] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Timer aria-hidden className="size-3.5" />
      <span>{formatLeft(Math.max(0, end - now))}</span>
    </button>
  );
}

function useOrbCover(track: Sound["track"]) {
  const [cover, setCover] = useState<string | null>(isTauri() ? null : sampleCover);
  const key = track && `${track.artist}|${track.title}`;
  useEffect(() => {
    if (!key || !isTauri()) return;
    let url: string | null = null;
    let current = true;
    const id = window.setTimeout(() => {
      void invoke<ArrayBuffer>("get_cover").then(
        (bytes) => {
          if (!current || bytes.byteLength === 0) return;
          url = URL.createObjectURL(new Blob([bytes]));
          setCover(url);
        },
        () => null,
      );
    }, 600);
    return () => {
      current = false;
      window.clearTimeout(id);
      if (url) URL.revokeObjectURL(url);
      setCover(null);
    };
  }, [key]);
  return cover;
}

/** Pastille disque de lecture en cours (pochette + badge musique) toujours accessible dans l'en-tête Horizon. */
function NowPlayingOrb({ onOpenPc }: { onOpenPc: () => void }) {
  const { value } = sound.use();
  const track = value?.track ?? null;
  const cover = useOrbCover(track);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!track) return null;

  const control = (action: "toggle" | "next" | "previous") => {
    if (action === "toggle") sound.set((s) => ({ ...s, track: s.track && { ...s.track, playing: !s.track.playing } }));
    if (isTauri()) void invoke("control_media", { action }).then(() => sound.refresh(), () => sound.refresh());
  };

  return (
    <div ref={wrapRef} className="relative mr-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Lecture en cours : ${track.title}`}
        title={`${track.title}${track.artist ? ` — ${track.artist}` : ""}`}
        onClick={() => setOpen((v) => !v)}
        className="press relative grid size-9 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          className={cn(
            "relative block size-8 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/25 shadow-[0_6px_18px_-6px_rgb(0_0_0/0.8)]",
            track.playing && "vinyl-spin",
          )}
        >
          {cover ? (
            <img src={cover} alt="" draggable={false} className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center bg-[#182236] text-white/80">
              <Music className="size-3.5" />
            </span>
          )}
        </span>
        {/* Badge musique vert façon Spotify en bas à droite */}
        <span
          aria-hidden
          className="absolute right-0 bottom-0 grid size-3.5 place-items-center rounded-full bg-[#1ed760] text-[#07140b] ring-2 ring-[#070b14]"
        >
          <svg viewBox="0 0 16 16" fill="none" className="size-2.5">
            <path d="M3.2 6.2c3.1-.8 6.8-.6 9.6.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M4 9c2.5-.6 5.4-.4 7.7.7" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
            <path d="M4.8 11.6c1.9-.4 4.1-.3 5.9.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="rise absolute top-12 right-0 z-60 w-72 overflow-hidden rounded-2xl bg-[#0d1424]/92 p-3.5 shadow-[0_24px_54px_-16px_rgb(0_0_0/0.9)] ring-1 ring-inset ring-white/12 backdrop-blur-2xl">
          <div className="flex items-center gap-3">
            <span className="size-12 shrink-0 overflow-hidden rounded-xl bg-white/10 ring-1 ring-white/12">
              {cover ? (
                <img src={cover} alt="" draggable={false} className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-white/70">
                  <Music className="size-5" />
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{track.title}</p>
              <p className="truncate text-xs text-white/65">{track.artist || "Artiste inconnu"}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Morceau précédent"
                onClick={() => control("previous")}
                className="press grid size-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
              >
                <SkipBack className="size-4" />
              </button>
              <button
                type="button"
                aria-label={track.playing ? "Mettre en pause" : "Lire"}
                onClick={() => control("toggle")}
                className="press grid size-8.5 cursor-pointer place-items-center rounded-full bg-white text-[#070b14] hover:bg-white/90"
              >
                {track.playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-[0.5px] fill-current" />}
              </button>
              <button
                type="button"
                aria-label="Morceau suivant"
                onClick={() => control("next")}
                className="press grid size-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
              >
                <SkipForward className="size-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenPc();
              }}
              className="press cursor-pointer rounded-full bg-white/8 px-2.5 py-1 text-xs font-medium text-white/80 hover:bg-white/14 hover:text-white"
            >
              Ouvrir PC
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
