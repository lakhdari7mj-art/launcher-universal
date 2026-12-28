import { useAuiState } from "@assistant-ui/react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Mic, Minus, Search, Sparkles, Square, Timer, X } from "lucide-react";
import { useEffect, useState } from "react";

import logo from "@/everdock.svg";
import { isLight } from "@/lib/motion";
import { formatLeft, type TimerState } from "@/lib/timer";
import { cn } from "@/lib/utils";
import { version } from "../../package.json";

type TitleBarProps = {
  timer: TimerState;
  drawerOpen: boolean;
  voiceOpen: boolean;
  onOpenPalette: () => void;
  onToggleDrawer: () => void;
  onToggleVoice: () => void;
  onOpenTimer: () => void;
};

/** Barre de titre personnalisée : déplacement fenêtre, accès rapide Ctrl+K, dictée vocale Alt+V, minuteur et tiroir Chat IA. */
export function TitleBar({ timer, drawerOpen, voiceOpen, onOpenPalette, onToggleDrawer, onToggleVoice, onOpenTimer }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const aiRunning = useAuiState((s) => s.thread.isRunning);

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
  const buttons = [
    ["Réduire", Minus, act("minimize")],
    [maximized ? "Restaurer" : "Agrandir", maximized ? Copy : Square, act("toggleMaximize")],
    ["Fermer", X, act("close")],
  ] as const;

  return (
    <header data-tauri-drag-region className="pointer-events-auto relative z-60 flex h-12 shrink-0 items-center justify-between gap-2 pr-2 pl-4">
      <div className="pointer-events-none flex shrink-0 items-center gap-2 text-[13px] text-foreground/65">
        <img src={logo} alt="" className="size-4.5 shrink-0" />
        <span className="hidden font-medium text-foreground/90 sm:inline">Everdock</span>
        <span className="hidden rounded-full bg-white/6 px-2 py-0.5 text-[11px] font-medium text-foreground/55 tabular-nums lg:inline-block">
          v{version}
        </span>
        {!isTauri() && (
          <span className="hidden rounded-full bg-[rgb(var(--accent-rgb)/0.14)] px-2 py-0.5 text-[11px] font-medium text-(--accent-color) xl:inline-block">
            Aperçu
          </span>
        )}
      </div>

      {/* Déclencheur central de la palette de commandes (Ctrl+K) */}
      <button
        type="button"
        onClick={onOpenPalette}
        aria-label="Ouvrir la palette de commandes (Ctrl+K)"
        className="press group flex h-8 min-w-0 flex-1 max-w-[360px] cursor-pointer items-center gap-2 rounded-xl bg-white/[0.045] px-3 text-left text-[13px] text-muted-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.07),inset_0_0_0_1px_rgb(255_255_255/0.08)] outline-none hover:bg-white/[0.08] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search aria-hidden className="size-3.5 shrink-0 text-foreground/50 transition-colors duration-150 group-hover:text-(--accent-color)" />
        <span className="min-w-0 flex-1 truncate">Rechercher, lancer ou demander…</span>
        <kbd className="kbd hidden shrink-0 sm:inline-flex">Ctrl K</kbd>
      </button>

      <div className="flex h-full shrink-0 items-center gap-1.5">
        {timer.running && <LiveTimerPill end={timer.running.end} onClick={onOpenTimer} />}

        <button
          type="button"
          onClick={onToggleVoice}
          aria-pressed={voiceOpen}
          aria-label="Ouvrir le prompt vocal (Alt+V)"
          title="Prompt vocal (Alt+V ou Ctrl+Maj+Espace)"
          className={cn(
            "press relative flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
            voiceOpen
              ? "bg-linear-to-r from-[#9da8ff]/30 to-[#5ce0b8]/25 text-[#e6e9ff] shadow-[inset_0_0_0_1px_rgb(144_156_255/0.5)]"
              : "bg-white/[0.045] text-foreground/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] hover:bg-white/[0.09] hover:text-foreground",
          )}
        >
          <span className="relative grid place-items-center">
            <Mic aria-hidden strokeWidth={1.85} className={cn("size-3.5", voiceOpen ? "text-[#5ce0b8]" : "text-[#9da8ff]")} />
            {voiceOpen && <span aria-hidden className="voice-ring pointer-events-none absolute -inset-1.5 rounded-full border border-[#9da8ff]/70" />}
          </span>
          <kbd className="kbd hidden xl:inline-flex">Alt V</kbd>
        </button>

        <button
          type="button"
          onClick={onToggleDrawer}
          aria-pressed={drawerOpen}
          aria-label="Basculer le tiroir Chat IA (Ctrl+J)"
          title="Chat IA rapide (Ctrl+J)"
          className={cn(
            "press flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-[13px] font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
            drawerOpen
              ? "bg-[rgb(144_156_255/0.2)] text-[#cbd1ff] shadow-[inset_0_0_0_1px_rgb(144_156_255/0.4)]"
              : "bg-white/[0.045] text-foreground/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] hover:bg-white/[0.09] hover:text-foreground",
          )}
        >
          <span className="relative grid place-items-center">
            <Sparkles aria-hidden strokeWidth={1.8} className="size-3.5 text-[#9da8ff]" />
            {aiRunning && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-1.5 animate-pulse rounded-full bg-[#9da8ff]" />}
          </span>
          <span className="hidden md:inline">Chat IA</span>
          <kbd className="kbd hidden lg:inline-flex">Ctrl J</kbd>
        </button>

        <div className="ml-1 flex h-full items-center">
          {buttons.map(([label, Icon, onClick], i) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={onClick}
              className={cn(
                "grid h-9 w-10 place-items-center rounded-lg text-foreground/75 transition-[background-color,color] duration-150 outline-none hover:bg-white/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
                i === 1 && "[&_svg]:size-3.5",
                i === 2 && "hover:bg-[#d93829] hover:text-white",
              )}
            >
              <Icon strokeWidth={1.6} className={i === 1 && maximized ? "-scale-x-100" : undefined} />
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function LiveTimerPill({ end, onClick }: { end: number; onClick: () => void }) {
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
      title="Voir le minuteur dans l’onglet PC"
      className="press flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-[rgb(76_214_174/0.15)] px-2.5 text-[13px] font-medium text-[#8ef0d2] shadow-[inset_0_0_0_1px_rgb(76_214_174/0.35)] tabular-nums outline-none hover:bg-[rgb(76_214_174/0.22)] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Timer aria-hidden className="size-3.5" />
      <span>{formatLeft(Math.max(0, end - now))}</span>
    </button>
  );
}
