import {
  Activity,
  AppWindow,
  ArrowUpRight,
  BatteryCharging,
  Bluetooth,
  BluetoothOff,
  Camera,
  Check,
  Clipboard,
  ClipboardCheck,
  ClipboardX,
  Coffee,
  Copy,
  Disc3,
  FileSearch,
  FolderOpen,
  Gamepad2,
  Gauge,
  Headphones,
  History,
  LayoutGrid,
  Leaf,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Speaker,
  Sun,
  Timer,
  TimerOff,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { GameArt } from "@/components/game-art";
import { StoreIcon } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { SwitchMark } from "@/components/ui/switch-mark";
import type { Action, Tab } from "@/lib/actions";
import { clearClipboardHistory, type ClipboardEntry } from "@/lib/clipboard-history";
import { formatPlaytime, formatSize } from "@/lib/format";
import { appIcon } from "@/lib/shortcuts";
import type { Game } from "@/lib/library";
import { isLight } from "@/lib/motion";
import { sound, type Switches } from "@/lib/pc";
import { getRoutine, type RoutineId } from "@/lib/routines";
import {
  controlWindow,
  openFoundFile,
  setAudioOutput,
  setBrightness,
  setClipboard,
  setPowerPlan,
  type AudioOutput,
  type FoundFile,
  type PowerPlanMode,
  type SnapSide,
  type WindowInfo,
} from "@/lib/skills";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import { formatLeft, type TimerState } from "@/lib/timer";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export type ActionCardContext = {
  games: Game[];
  timer: TimerState;
  run: (action: Action) => Promise<string>;
  onOpenGame: (game: Game) => void;
  onOpenTab: (tab: SectionId) => void;
  onSendPrompt: (prompt: string) => void;
};

const CARD_ENTER = {
  initial: { opacity: 0, y: 8, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.24, ease: [0.23, 1, 0.32, 1] as const },
};

/** Affiche une carte animée dédiée pour chaque action exécutée par le chat IA. */
export function ActionCards({ actions, ctx }: { actions: Action[]; ctx: ActionCardContext }) {
  return (
    <div className="flex flex-col gap-2.5">
      {actions.map((action, i) => (
        <ActionCard key={`${action.type}-${i}`} action={action} ctx={ctx} />
      ))}
    </div>
  );
}

function ActionCard({ action, ctx }: { action: Action; ctx: ActionCardContext }) {
  switch (action.type) {
    case "media":
      return <MusicActionCard action={action} ctx={ctx} />;
    case "game":
      return <GameActionCard action={action} ctx={ctx} />;
    case "timer":
      return <TimerActionCard minutes={action.minutes} ctx={ctx} />;
    case "timerStop":
      return <TimerStopCard ctx={ctx} />;
    case "volume":
      return <VolumeActionCard initialVolume={action.to} ctx={ctx} />;
    case "louder":
      return <VolumeActionCard initialVolume={action.by > 0 ? 60 : 30} delta={action.by} ctx={ctx} />;
    case "switch":
      return <SwitchActionCard action={action} ctx={ctx} />;
    case "shortcut":
      return <ShortcutActionCard name={action.name} label="Raccourci ouvert" />;
    case "open":
      return <ShortcutActionCard name={action.name} appId={action.id} label="App ouverte" />;
    case "tab":
      return <TabActionCard tab={action.tab} ctx={ctx} />;
    case "note":
    case "unnote":
      return <NoteActionCard action={action} ctx={ctx} />;
    case "mcp":
      return <ShortcutActionCard name={`${action.name} : ${action.tool}`} label="Outil ajouté" badge="Utilisé" />;
    case "screen":
      return <ShortcutActionCard name={action.app} label={{ write: "Texte écrit", click: "Clic", keys: "Touches", scroll: "Défilement" }[action.do]} badge={action.outcome === "seen" ? "Vérifié" : "À vérifier"} unsure={action.outcome !== "seen"} />;
    case "undo":
      return <UndoActionCard />;
    case "setting":
      return <SettingActionCard name={action.name} />;
    case "power":
      return <PowerActionCard action={action.action} />;
    case "which":
      return <WhichActionCard names={action.names} ctx={ctx} />;
    case "windowsList":
      return <WindowsListCard initialWindows={action.windows ?? []} />;
    case "windowAction":
      return <WindowActionCard action={action} />;
    case "desktop":
      return <DesktopCard />;
    case "screenshot":
      return <ScreenshotCard />;
    case "clipboardRead":
    case "clipboardClear":
    case "clipboardWrite":
      return <ClipboardCard action={action} />;
    case "findFiles":
      return <FilesSearchCard query={action.query} files={action.files ?? []} />;
    case "brightness":
      return <BrightnessCard initial={action.to} />;
    case "brightnessDelta":
      return <BrightnessCard initial={action.by > 0 ? 75 : 45} />;
    case "powerPlan":
      return <PowerPlanCard initialMode={action.mode} />;
    case "killApp":
      return <KillAppCard name={action.name} count={action.count} />;
    case "windowSnap":
      return <WindowSnapCard title={action.title ?? action.target} side={action.side} />;
    case "audioOutput":
      return <AudioOutputCard initialOutputs={action.outputs ?? []} selected={action.selected} />;
    case "clipboardHistory":
      return <ClipboardHistoryCard initialItems={action.items ?? []} />;
    case "routine":
      return <RoutineActionCard id={action.id} steps={action.steps ?? []} />;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. MUSIQUE — Disque rotatif, égaliseur 5 barres animé et contrôles directs */
/* -------------------------------------------------------------------------- */
function MusicActionCard({
  action,
  ctx,
}: {
  action: Extract<Action, { type: "media" }>;
  ctx: ActionCardContext;
}) {
  const media = sound.use().value;
  const [playing, setPlaying] = useState(action.action !== "pause");
  const [statusLabel, setStatusLabel] = useState(
    {
      play: "Lecture en cours",
      pause: "En pause",
      next: "Morceau suivant",
      previous: "Morceau précédent",
    }[action.action],
  );

  const track = media?.track;
  const control = (next: "play" | "pause" | "next" | "previous") => {
    setPlaying(next !== "pause");
    setStatusLabel(
      { play: "Lecture en cours", pause: "En pause", next: "Morceau suivant", previous: "Morceau précédent" }[next],
    );
    void ctx.run({ type: "media", action: next });
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="relative overflow-hidden rounded-2xl border border-[#f472b6]/24 bg-[#141422] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_18px_36px_-22px_rgb(0_0_0/0.85)]"
      style={{
        backgroundImage:
          "radial-gradient(95% 120% at 0% 0%, rgb(244 114 182 / 0.2), transparent 62%), radial-gradient(85% 110% at 100% 100%, rgb(144 156 255 / 0.16), transparent 62%)",
      }}
    >
      <div className="flex items-center gap-3.5">
        {/* Disque animé */}
        <div className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-[rgb(244_114_182/0.16)] ring-1 ring-inset ring-[rgb(244_114_182/0.34)]">
          {playing && (
            <span aria-hidden className="voice-ring pointer-events-none absolute -inset-1 rounded-2xl border border-[#f472b6]/45" />
          )}
          <Disc3
            aria-hidden
            strokeWidth={1.7}
            className={cn("size-6 text-[#f9a8d4]", playing && "vinyl-spin")}
          />
        </div>

        {/* Titre & égaliseur */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold tracking-wide text-[#f9a8d4] uppercase">{statusLabel}</span>
            <span aria-hidden className="flex h-3.5 items-end gap-0.5">
              {[0, 140, 280, 90, 210].map((delay, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-full w-0.5 origin-bottom rounded-full bg-linear-to-t from-[#f472b6] to-[#cbd1ff]",
                    playing ? "eq-bar" : "scale-y-[0.25] opacity-40 transition-transform duration-200",
                  )}
                  style={playing ? { animationDelay: `${delay}ms` } : undefined}
                />
              ))}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[15px] font-medium text-foreground">
            {track?.title ?? "Lecteur Windows"}
          </p>
          <p className="truncate text-xs text-muted-foreground">{track?.artist ?? "Contrôle multimédia actif"}</p>
        </div>

        {/* Contrôles interactifs */}
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Morceau précédent"
            onClick={() => control("previous")}
            className="size-8 rounded-full text-foreground/80 hover:bg-white/10"
          >
            <SkipBack className="size-3.5!" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={playing ? "Mettre en pause" : "Reprendre la lecture"}
            onClick={() => control(playing ? "pause" : "play")}
            className="size-9 rounded-full bg-linear-to-br from-[#f9a8d4] to-[#c4b5fd] text-[#140a1a] shadow-[0_8px_20px_-8px_rgb(244_114_182/0.75)] hover:brightness-108 hover:text-[#140a1a]"
          >
            {playing ? <Pause className="size-4! fill-current" /> : <Play className="size-4! translate-x-0.5 fill-current" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Morceau suivant"
            onClick={() => control("next")}
            className="size-8 rounded-full text-foreground/80 hover:bg-white/10"
          >
            <SkipForward className="size-3.5!" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. JEU — Jaquette miniature + halo de lancement + bouton Fiche             */
/* -------------------------------------------------------------------------- */
function GameActionCard({
  action,
  ctx,
}: {
  action: Extract<Action, { type: "game" }>;
  ctx: ActionCardContext;
}) {
  const game = ctx.games.find((g) => g.id === action.id);
  return (
    <motion.div
      {...CARD_ENTER}
      className="relative isolate overflow-hidden rounded-2xl border border-[#b59dff]/28 bg-[#121424] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_20px_40px_-24px_rgb(0_0_0/0.9)]"
    >
      {game && (
        <>
          <GameArt game={game} className="pointer-events-none absolute inset-0 -z-20 size-full object-cover opacity-35" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-[#0e111b]/95 via-[#0e111b]/80 to-[#0e111b]/50"
          />
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-[rgb(168_142_255/0.2)] text-[#d9ccff] ring-1 ring-inset ring-[rgb(168_142_255/0.4)]">
            <span aria-hidden className="voice-ring pointer-events-none absolute -inset-1 rounded-xl border border-[#b59dff]/50" />
            <Play aria-hidden className="size-4.5 translate-x-0.5 fill-current" />
          </span>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#d9ccff] uppercase">
              {game && <StoreIcon store={game.store} className="size-3.5" />}
              Lancement en cours
            </span>
            <p className="truncate text-base font-semibold text-foreground">{action.name}</p>
            {game?.playtimeMinutes ? (
              <p className="text-xs text-foreground/75">{formatPlaytime(game.playtimeMinutes)} de jeu cumulés</p>
            ) : null}
          </div>
        </div>

        {game && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => ctx.onOpenGame(game)}
            className="h-8.5 rounded-xl bg-white/10 px-3 text-xs hover:bg-white/16"
          >
            Voir la fiche
          </Button>
        )}
      </div>

      {/* Barre d'initialisation subtile */}
      <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.2, ease: [0.23, 1, 0.32, 1] }}
          style={{ transformOrigin: "left" }}
          className="h-full w-full rounded-full bg-linear-to-r from-[#b59dff] to-[#7cc4ff]"
        />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. MINUTEUR — Anneau SVG qui se vide en temps réel + Arrêter               */
/* -------------------------------------------------------------------------- */
function TimerActionCard({ minutes, ctx }: { minutes: number; ctx: ActionCardContext }) {
  const { running, stop } = ctx.timer;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!running) return;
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
  }, [running]);

  const active = Boolean(running);
  const leftMs = running ? Math.max(0, running.end - now) : 0;
  const ratio = running ? Math.min(1, leftMs / (running.minutes * 60_000)) : 0;
  const endClock = running ? new Date(running.end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-4 rounded-2xl border border-[#5ce0b8]/26 bg-[#10181d] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
      style={{
        backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(76 214 174 / 0.16), transparent 65%)",
      }}
    >
      <div className="flex items-center gap-3.5">
        <div className="relative grid size-13 shrink-0 place-items-center">
          <svg aria-hidden viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90">
            <circle cx="22" cy="22" r="19" fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="3" />
            <circle
              cx="22"
              cy="22"
              r="19"
              fill="none"
              stroke={active ? "#5ce0b8" : "#9da8ff"}
              strokeWidth="3"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={`${active ? Math.max(0.02, ratio) : 0} 1`}
              className="transition-[stroke-dasharray] duration-500 ease-out"
            />
          </svg>
          <Timer aria-hidden className={cn("size-4.5", active ? "text-[#8ef0d2]" : "text-muted-foreground")} />
        </div>

        <div>
          <span className="text-[11px] font-semibold tracking-wide text-[#8ef0d2] uppercase">
            {active ? "Minuteur actif" : "Minuteur terminé"}
          </span>
          <p className="text-xl font-medium tracking-tight text-foreground tabular-nums">
            {active ? formatLeft(leftMs) : `${minutes} min`}
          </p>
          <p className="text-xs text-muted-foreground">
            {active && endClock ? `Sonnera à ${endClock}` : "Arrêté ou expiré"}
          </p>
        </div>
      </div>

      {active ? (
        <Button type="button" variant="secondary" size="sm" onClick={stop} className="h-8.5 rounded-xl px-3 text-xs">
          Arrêter
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => ctx.timer.start(minutes)}
          className="h-8.5 rounded-xl px-3 text-xs"
        >
          Relancer
        </Button>
      )}
    </motion.div>
  );
}

function TimerStopCard({ ctx }: { ctx: ActionCardContext }) {
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131722] p-3.5"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-white/[0.07] text-muted-foreground">
          <TimerOff aria-hidden className="size-4.5" />
        </span>
        <div>
          <p className="text-sm font-medium text-foreground">Minuteur arrêté</p>
          <p className="text-xs text-muted-foreground">Le compte à rebours est annulé.</p>
        </div>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={() => ctx.onOpenTab("pc")} className="h-8 rounded-lg text-xs">
        Ouvrir PC
      </Button>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. VOLUME — Barre animée + contrôles rapides -10% / +10% / Mute            */
/* -------------------------------------------------------------------------- */
function VolumeActionCard({
  initialVolume,
  delta,
  ctx,
}: {
  initialVolume: number;
  delta?: number;
  ctx: ActionCardContext;
}) {
  const [level, setLevel] = useState(initialVolume);

  const step = (by: number) => {
    const next = Math.min(100, Math.max(0, level + by));
    setLevel(next);
    void ctx.run({ type: "volume", to: next });
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#5ce0b8]/24 bg-[#10181d] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
      style={{
        backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(76 214 174 / 0.14), transparent 65%)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-[rgb(76_214_174/0.16)] text-[#8ef0d2] ring-1 ring-inset ring-[rgb(76_214_174/0.3)]">
            {level === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#8ef0d2] uppercase">
              Volume Windows {delta ? (delta > 0 ? "(+)" : "(-)") : ""}
            </p>
            <p className="text-xl font-medium text-foreground tabular-nums">{level} %</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" variant="secondary" size="icon" aria-label="Baisser de 10 %" onClick={() => step(-10)} className="size-8 rounded-lg">
            <Minus className="size-3.5!" />
          </Button>
          <Button type="button" variant="secondary" size="icon" aria-label="Monter de 10 %" onClick={() => step(10)} className="size-8 rounded-lg">
            <Plus className="size-3.5!" />
          </Button>
        </div>
      </div>

      <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: Math.max(0.02, level / 100) }}
          transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
          style={{ transformOrigin: "left" }}
          className="h-full w-full rounded-full bg-linear-to-r from-[#2ab890] via-[#5ce0b8] to-[#a7f3dc]"
        />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. INTERRUPTEURS SYSTÈME — Icône dédiée + SwitchMark interactif            */
/* -------------------------------------------------------------------------- */
const SWITCH_META: Record<
  keyof Switches,
  { label: string; onText: string; offText: string; On: LucideIcon; Off: LucideIcon; tint: string; rgb: string }
> = {
  sound: { label: "Son du PC", onText: "Activé", offText: "Coupé", On: Volume2, Off: VolumeX, tint: "#5ce0b8", rgb: "76 214 174" },
  mic: { label: "Microphone", onText: "Activé", offText: "Coupé", On: Mic, Off: MicOff, tint: "#f78ea6", rgb: "244 128 156" },
  wifi: { label: "Wi-Fi", onText: "Connecté", offText: "Désactivé", On: Wifi, Off: WifiOff, tint: "#7cc4ff", rgb: "96 184 255" },
  bluetooth: { label: "Bluetooth", onText: "Activé", offText: "Désactivé", On: Bluetooth, Off: BluetoothOff, tint: "#7ab5ff", rgb: "106 168 255" },
  dark: { label: "Mode sombre Windows", onText: "Sombre", offText: "Clair", On: Moon, Off: Sun, tint: "#b59dff", rgb: "168 142 255" },
  awake: { label: "Rester allumé", onText: "Veille bloquée", offText: "Veille normale", On: Coffee, Off: Coffee, tint: "#f8c96b", rgb: "245 190 88" },
};

function SwitchActionCard({
  action,
  ctx,
}: {
  action: Extract<Action, { type: "switch" }>;
  ctx: ActionCardContext;
}) {
  const [on, setOn] = useState(action.on);
  const meta = SWITCH_META[action.name];
  const Icon = on ? meta.On : meta.Off;

  const flip = () => {
    const next = !on;
    setOn(next);
    void ctx.run({ type: "switch", name: action.name, on: next });
  };

  return (
    <motion.button
      {...CARD_ENTER}
      type="button"
      role="switch"
      aria-checked={on}
      onClick={flip}
      className="press flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{
        borderColor: on ? `rgb(${meta.rgb} / 0.34)` : "rgb(255 255 255 / 0.1)",
        backgroundColor: "#11151f",
        backgroundImage: on
          ? `radial-gradient(95% 120% at 0% 0%, rgb(${meta.rgb} / 0.18), transparent 65%)`
          : undefined,
      }}
    >
      <div className="flex items-center gap-3">
        <motion.span
          key={String(on)}
          initial={{ scale: 0.86, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className="grid size-10 place-items-center rounded-xl"
          style={{
            color: on ? meta.tint : "rgb(232 238 248 / 0.55)",
            backgroundColor: on ? `rgb(${meta.rgb} / 0.16)` : "rgb(255 255 255 / 0.06)",
            boxShadow: `inset 0 0 0 1px ${on ? `rgb(${meta.rgb} / 0.32)` : "rgb(255 255 255 / 0.08)"}`,
          }}
        >
          <Icon className="size-4.5" />
        </motion.span>
        <div>
          <p className="text-sm font-medium text-foreground">{meta.label}</p>
          <p className="text-xs" style={{ color: on ? meta.tint : "var(--muted-foreground)" }}>
            {on ? meta.onText : meta.offText} · Cliquer pour inverser
          </p>
        </div>
      </div>
      <span style={{ "--accent-color": meta.tint, "--accent-rgb": meta.rgb } as React.CSSProperties}>
        <SwitchMark on={on} />
      </span>
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. RACCOURCI — Carte fusée / lancement                                     */
/* -------------------------------------------------------------------------- */
function ShortcutActionCard({ name, label, appId, badge = "Lancé", unsure = false }: { name: string; label: string; appId?: string; badge?: string; /** Rien ne prouve que ça a marché. */ unsure?: boolean }) {
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!appId) return;
    let current = true;
    void appIcon({ id: appId, name }).then((url) => current && setIconUrl(url), () => null);
    return () => {
      current = false;
    };
  }, [appId, name]);

  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-3 rounded-2xl border border-[#7cc4ff]/26 bg-[#101622] p-3.5"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(96 184 255 / 0.16), transparent 65%)" }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <motion.span
          initial={{ scale: 0.88, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className={
            iconUrl
              ? "grid size-10 shrink-0 place-items-center"
              : "grid size-10 shrink-0 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]"
          }
        >
          {iconUrl ? (
            <img src={iconUrl} alt="" draggable={false} className="size-9 object-contain drop-shadow-[0_4px_10px_rgb(0_0_0/0.45)]" />
          ) : (
            <Rocket className="size-4.5" />
          )}
        </motion.span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">{label}</p>
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
        </div>
      </div>
      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${unsure ? "bg-white/10 text-white/70" : "bg-[rgb(76_214_174/0.15)] text-[#8ef0d2]"}`}>
        {!unsure && <Check className="size-3" />} {badge}
      </span>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. NAVIGATION ONGLET — Couleur & icône de l'univers cible                  */
/* -------------------------------------------------------------------------- */
function TabActionCard({ tab, ctx }: { tab: Tab; ctx: ActionCardContext }) {
  const theme = SECTION_THEMES[tab];
  const { Icon } = theme;
  return (
    <motion.button
      {...CARD_ENTER}
      type="button"
      onClick={() => ctx.onOpenTab(tab)}
      className="press flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{
        borderColor: `rgb(${theme.rgb} / 0.3)`,
        backgroundColor: "#11151f",
        backgroundImage: `radial-gradient(90% 110% at 0% 0%, rgb(${theme.rgb} / 0.16), transparent 65%)`,
      }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl"
          style={{
            color: theme.accent,
            backgroundColor: `rgb(${theme.rgb} / 0.16)`,
            boxShadow: `inset 0 0 0 1px rgb(${theme.rgb} / 0.3)`,
          }}
        >
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: theme.accent }}>
            Navigation
          </p>
          <p className="truncate text-sm font-medium text-foreground">Onglet {theme.label}</p>
        </div>
      </div>
      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. NOTE — Carte mémo ambre avec texte enregistré                           */
/* -------------------------------------------------------------------------- */
function NoteActionCard({
  action,
  ctx,
}: {
  action: Extract<Action, { type: "note" | "unnote" }>;
  ctx: ActionCardContext;
}) {
  const [removed, setRemoved] = useState(action.type === "unnote");

  const remove = () => {
    setRemoved(true);
    void ctx.run({ type: "unnote", text: action.text });
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f8c96b]/26 bg-[#171512] p-4"
      style={{ backgroundImage: "radial-gradient(95% 115% at 0% 0%, rgb(245 190 88 / 0.14), transparent 65%)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(245_190_88/0.16)] text-[#fde4ab] ring-1 ring-inset ring-[rgb(245_190_88/0.3)]">
            <NotebookPen className="size-4" />
          </span>
          <span className="text-[11px] font-semibold tracking-wide text-[#fde4ab] uppercase">
            {removed ? "Note retirée" : "Ajoutée à tes notes"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {!removed && (
            <Button type="button" variant="ghost" size="icon" aria-label="Retirer cette note" onClick={remove} className="size-7.5 rounded-lg">
              <Trash2 className="size-3.5!" />
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={() => ctx.onOpenTab("pc")} className="h-7.5 rounded-lg px-2.5 text-xs">
            Voir
          </Button>
        </div>
      </div>
      <p
        className={cn(
          "mt-2.5 rounded-xl bg-black/25 px-3 py-2 text-sm leading-relaxed ring-1 ring-inset ring-white/7",
          removed ? "text-muted-foreground line-through" : "text-foreground/95",
        )}
      >
        {action.text}
      </p>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. ANNULATION — Flèche rotative                                            */
/* -------------------------------------------------------------------------- */
function UndoActionCard() {
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center gap-3 rounded-2xl border border-[#9da8ff]/28 bg-[#121523] p-3.5"
    >
      <motion.span
        initial={{ rotate: 50, opacity: 0.4 }}
        animate={{ rotate: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
        className="grid size-10 place-items-center rounded-xl bg-[rgb(144_156_255/0.16)] text-[#cbd1ff] ring-1 ring-inset ring-[rgb(144_156_255/0.3)]"
      >
        <RotateCcw className="size-4.5" />
      </motion.span>
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-[#cbd1ff] uppercase">Retour arrière</p>
        <p className="text-sm font-medium text-foreground">Dernière action annulée</p>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. RÉGLAGES WINDOWS — Engrenage animé                                     */
/* -------------------------------------------------------------------------- */
const SETTING_LABELS: Record<Extract<Action, { type: "setting" }>["name"], { title: string; Icon: LucideIcon }> = {
  sound: { title: "Réglages du son", Icon: Sliders },
  display: { title: "Réglages de l’écran", Icon: Monitor },
  bluetooth: { title: "Réglages Bluetooth", Icon: Bluetooth },
  update: { title: "Windows Update", Icon: RefreshCw },
  tasks: { title: "Gestionnaire des tâches", Icon: Activity },
};

function SettingActionCard({ name }: { name: Extract<Action, { type: "setting" }>["name"] }) {
  const { title, Icon } = SETTING_LABELS[name];
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-3 rounded-2xl border border-[#7cc4ff]/24 bg-[#101622] p-3.5"
    >
      <div className="flex items-center gap-3">
        <motion.span
          initial={{ rotate: -45, opacity: 0.5 }}
          animate={{ rotate: 0, opacity: 1 }}
          transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
          className="grid size-10 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.28)]"
        >
          <Icon className="size-4.5" />
        </motion.span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Windows</p>
          <p className="text-sm font-medium text-foreground">{title}</p>
        </div>
      </div>
      <Settings aria-hidden className="size-4 text-muted-foreground/60" />
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. ALIMENTATION / SESSION — Verrouillage, veille, redémarrage, arrêt      */
/* -------------------------------------------------------------------------- */
const POWER_META: Record<
  Extract<Action, { type: "power" }>["action"],
  { title: string; detail: string; Icon: LucideIcon; tint: string; rgb: string }
> = {
  lock: { title: "Session verrouillée", detail: "Windows a été verrouillé.", Icon: Lock, tint: "#f8c96b", rgb: "245 190 88" },
  sleep: { title: "Mise en veille", detail: "Le PC passe en veille.", Icon: Moon, tint: "#9da8ff", rgb: "144 156 255" },
  restart: { title: "Redémarrage", detail: "Le PC va redémarrer.", Icon: RefreshCw, tint: "#f8c96b", rgb: "245 190 88" },
  off: { title: "Arrêt du PC", detail: "Le PC va s’éteindre.", Icon: Power, tint: "#ff8ea1", rgb: "255 142 161" },
};

function PowerActionCard({ action }: { action: Extract<Action, { type: "power" }>["action"] }) {
  const meta = POWER_META[action];
  const Icon = meta.Icon;
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center gap-3 rounded-2xl border p-3.5"
      style={{
        borderColor: `rgb(${meta.rgb} / 0.32)`,
        backgroundColor: "#141219",
        backgroundImage: `radial-gradient(90% 110% at 0% 0%, rgb(${meta.rgb} / 0.18), transparent 65%)`,
      }}
    >
      <span
        className="relative grid size-10 place-items-center rounded-xl"
        style={{
          color: meta.tint,
          backgroundColor: `rgb(${meta.rgb} / 0.16)`,
          boxShadow: `inset 0 0 0 1px rgb(${meta.rgb} / 0.34)`,
        }}
      >
        <Icon className="size-4.5" />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{meta.title}</p>
        <p className="text-xs text-muted-foreground">{meta.detail}</p>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. DÉSAMBIGUÏSATION — Choix cliquables quand plusieurs noms correspondent */
/* -------------------------------------------------------------------------- */
function WhichActionCard({ names, ctx }: { names: string[]; ctx: ActionCardContext }) {
  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#b59dff]/26 bg-[#121524] p-4"
    >
      <p className="flex items-center gap-2 text-xs font-medium text-[#d9ccff]">
        <Sparkles aria-hidden className="size-3.5" />
        Plusieurs correspondances — lequel veux-tu lancer ?
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {names.slice(0, 6).map((name) => (
          <Button
            key={name}
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => ctx.onSendPrompt(`Lance ${name}`)}
            className="h-8.5 rounded-xl bg-white/[0.07] px-3 text-xs hover:bg-[rgb(168_142_255/0.22)]"
          >
            <Gamepad2 className="size-3.5! text-[#b59dff]" />
            {name}
          </Button>
        ))}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 13. FENÊTRES OUVERTES — Liste interactive Focus / Réduire / Fermer         */
/* -------------------------------------------------------------------------- */
function WindowsListCard({ initialWindows }: { initialWindows: WindowInfo[] }) {
  const [list, setList] = useState(initialWindows);

  const act = (win: WindowInfo, mode: "focus" | "minimize" | "close") => {
    void controlWindow(win.hwnd, mode)
      .then(() => {
        if (mode === "close") setList((old) => old.filter((w) => w.hwnd !== win.hwnd));
        toast(
          mode === "focus"
            ? `Fenêtre ${win.app} affichée`
            : mode === "minimize"
              ? `Fenêtre ${win.app} réduite`
              : `Fenêtre ${win.app} fermée`,
          { tone: "accent", duration: 2000 },
        );
      })
      .catch(() => toast("Action impossible sur cette fenêtre", { tone: "error" }));
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#7cc4ff]/26 bg-[#101622] p-4"
      style={{ backgroundImage: "radial-gradient(95% 110% at 0% 0%, rgb(96 184 255 / 0.14), transparent 65%)" }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]">
            <AppWindow className="size-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Fenêtres ouvertes</p>
            <p className="text-xs text-muted-foreground tabular-nums">{list.length} fenêtre{list.length > 1 ? "s" : ""} active{list.length > 1 ? "s" : ""}</p>
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl bg-black/25 px-3 py-2.5 text-xs text-muted-foreground">Aucune autre fenêtre ouverte.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {list.slice(0, 8).map((win) => (
            <li
              key={win.hwnd}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-inset ring-white/7"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{win.app}</p>
                <p className="truncate text-xs text-muted-foreground">{win.title}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Afficher au premier plan"
                  aria-label={`Afficher ${win.app}`}
                  onClick={() => act(win, "focus")}
                  className="size-7.5 rounded-lg hover:bg-[rgb(96_184_255/0.18)] hover:text-[#bae4ff]"
                >
                  <Maximize2 className="size-3.5!" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Réduire"
                  aria-label={`Réduire ${win.app}`}
                  onClick={() => act(win, "minimize")}
                  className="size-7.5 rounded-lg"
                >
                  <Minimize2 className="size-3.5!" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Fermer la fenêtre"
                  aria-label={`Fermer ${win.app}`}
                  onClick={() => act(win, "close")}
                  className="size-7.5 rounded-lg hover:bg-destructive/18 hover:text-destructive"
                >
                  <X className="size-3.5!" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

function WindowActionCard({ action }: { action: Extract<Action, { type: "windowAction" }> }) {
  const labels = {
    focus: { tag: "Premier plan", Icon: Maximize2 },
    minimize: { tag: "Fenêtre réduite", Icon: Minimize2 },
    maximize: { tag: "Fenêtre agrandie", Icon: Maximize2 },
    close: { tag: "Fenêtre fermée", Icon: X },
  }[action.action];
  const Icon = labels.Icon;
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center gap-3 rounded-2xl border border-[#7cc4ff]/26 bg-[#101622] p-3.5"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]">
        <Icon className="size-4.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">{labels.tag}</p>
        <p className="truncate text-sm font-medium text-foreground">{action.title ?? action.target}</p>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 14. BUREAU & CAPTURE D'ÉCRAN                                               */
/* -------------------------------------------------------------------------- */
function DesktopCard() {
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center gap-3 rounded-2xl border border-[#7cc4ff]/26 bg-[#101622] p-3.5"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(96 184 255 / 0.16), transparent 65%)" }}
    >
      <span className="grid size-10 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]">
        <LayoutGrid className="size-4.5" />
      </span>
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Bureau Windows</p>
        <p className="text-sm font-medium text-foreground">Toutes les fenêtres ont été masquées</p>
      </div>
    </motion.div>
  );
}

function ScreenshotCard() {
  return (
    <motion.div
      {...CARD_ENTER}
      className="relative overflow-hidden rounded-2xl border border-[#7cc4ff]/28 bg-[#101622] p-3.5"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(96 184 255 / 0.18), transparent 65%)" }}
    >
      <motion.div
        aria-hidden
        initial={{ opacity: 0.45 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
        className="pointer-events-none absolute inset-0 bg-white"
      />
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-[rgb(96_184_255/0.18)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.32)]">
          <Camera className="size-4.5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Capture d’écran</p>
          <p className="text-sm font-medium text-foreground">Outil Capture Windows prêt</p>
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 15. PRESSE-PAPIERS — Aperçu + Copier / Vider                               */
/* -------------------------------------------------------------------------- */
function ClipboardCard({ action }: { action: Extract<Action, { type: "clipboardRead" | "clipboardClear" | "clipboardWrite" }> }) {
  const [cleared, setCleared] = useState(action.type === "clipboardClear");
  const [copied, setCopied] = useState(false);
  const content = action.type === "clipboardClear" ? "" : (action.text ?? "");

  const clear = () => {
    setCleared(true);
    void setClipboard("").then(() => toast("Presse-papiers vidé", { tone: "success", duration: 1800 }));
  };

  const copy = () => {
    if (!content) return;
    void setClipboard(content).then(() => {
      setCopied(true);
      toast("Copié dans le presse-papiers", { tone: "success", duration: 1800 });
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f8c96b]/26 bg-[#171512] p-4"
      style={{ backgroundImage: "radial-gradient(95% 110% at 0% 0%, rgb(245 190 88 / 0.14), transparent 65%)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(245_190_88/0.16)] text-[#fde4ab] ring-1 ring-inset ring-[rgb(245_190_88/0.3)]">
            {cleared ? <ClipboardX className="size-4" /> : action.type === "clipboardWrite" ? <ClipboardCheck className="size-4" /> : <Clipboard className="size-4" />}
          </span>
          <span className="text-[11px] font-semibold tracking-wide text-[#fde4ab] uppercase">
            {cleared ? "Presse-papiers vidé" : action.type === "clipboardWrite" ? "Copié dans le presse-papiers" : "Presse-papiers"}
          </span>
        </div>

        {!cleared && content && (
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" aria-label="Recopier" onClick={copy} className="size-7.5 rounded-lg">
              {copied ? <Check className="size-3.5! text-[#5ce0b8]" /> : <Copy className="size-3.5!" />}
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Vider le presse-papiers" onClick={clear} className="size-7.5 rounded-lg hover:text-destructive">
              <Trash2 className="size-3.5!" />
            </Button>
          </div>
        )}
      </div>

      {!cleared && (
        <p className="mt-2.5 max-h-32 overflow-y-auto rounded-xl bg-black/28 px-3 py-2 font-mono text-xs leading-relaxed text-foreground/90 ring-1 ring-inset ring-white/7 select-text">
          {content || "Le presse-papiers est actuellement vide."}
        </p>
      )}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 16. RECHERCHE DE FICHIERS — Résultats cliquables (Ouvrir / Explorateur)    */
/* -------------------------------------------------------------------------- */
function FilesSearchCard({ query, files }: { query: string; files: FoundFile[] }) {
  const open = (file: FoundFile, reveal: boolean) => {
    void openFoundFile(file.path, reveal)
      .then(() => toast(reveal ? `Dossier ouvert pour ${file.name}` : `Ouverture de ${file.name}`, { tone: "accent", duration: 2000 }))
      .catch(() => toast(`Impossible d’ouvrir ${file.name}`, { tone: "error" }));
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f8c96b]/26 bg-[#171512] p-4"
      style={{ backgroundImage: "radial-gradient(95% 110% at 0% 0%, rgb(245 190 88 / 0.14), transparent 65%)" }}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(245_190_88/0.16)] text-[#fde4ab] ring-1 ring-inset ring-[rgb(245_190_88/0.3)]">
          <FileSearch className="size-4" />
        </span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#fde4ab] uppercase">Recherche de fichiers · « {query} »</p>
          <p className="text-xs text-muted-foreground">
            {files.length === 0 ? "Aucun fichier trouvé dans tes dossiers" : `${files.length} résultat${files.length > 1 ? "s" : ""}`}
          </p>
        </div>
      </div>

      {files.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {files.slice(0, 6).map((file) => (
            <li
              key={file.path}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-inset ring-white/7"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                <p className="truncate text-xs text-muted-foreground tabular-nums">
                  {file.folder} · {file.bytes < 1024 ** 2 ? `${Math.max(1, Math.round(file.bytes / 1024))} Ko` : formatSize(file.bytes)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => open(file, false)}
                  className="h-7.5 rounded-lg px-2.5 text-xs"
                >
                  Ouvrir
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Afficher dans l’Explorateur"
                  aria-label={`Afficher ${file.name} dans l’Explorateur`}
                  onClick={() => open(file, true)}
                  className="size-7.5 rounded-lg"
                >
                  <FolderOpen className="size-3.5!" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 17. LUMINOSITÉ ÉCRAN — Soleil animé + barre + contrôles -10% / +10%        */
/* -------------------------------------------------------------------------- */
function BrightnessCard({ initial }: { initial: number }) {
  const [level, setLevel] = useState(initial);

  const step = (by: number) => {
    const next = Math.min(100, Math.max(0, level + by));
    setLevel(next);
    void setBrightness(next).catch((e) => toast(String(e), { tone: "warning" }));
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f8c96b]/28 bg-[#161511] p-4"
      style={{
        backgroundImage: `radial-gradient(90% 115% at 0% 0%, rgb(245 190 88 / ${(0.1 + (level / 100) * 0.16).toFixed(2)}), transparent 65%)`,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <motion.span
            animate={{ scale: 0.92 + (level / 100) * 0.16 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
            className="grid size-10 place-items-center rounded-xl bg-[rgb(245_190_88/0.18)] text-[#fde4ab] ring-1 ring-inset ring-[rgb(245_190_88/0.35)]"
          >
            <Sun className="size-5" />
          </motion.span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#fde4ab] uppercase">Luminosité de l’écran</p>
            <p className="text-xl font-medium text-foreground tabular-nums">{level} %</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" variant="secondary" size="icon" aria-label="Baisser de 10 %" onClick={() => step(-10)} className="size-8 rounded-lg">
            <Minus className="size-3.5!" />
          </Button>
          <Button type="button" variant="secondary" size="icon" aria-label="Monter de 10 %" onClick={() => step(10)} className="size-8 rounded-lg">
            <Plus className="size-3.5!" />
          </Button>
        </div>
      </div>

      <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: Math.max(0.03, level / 100) }}
          transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
          style={{ transformOrigin: "left" }}
          className="h-full w-full rounded-full bg-linear-to-r from-[#d99426] via-[#f8c96b] to-[#fff2cc]"
        />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 18. MODE D'ALIMENTATION — Sélecteur interactif Économie / Équilibré / Perf */
/* -------------------------------------------------------------------------- */
const PLANS: { id: PowerPlanMode; label: string; Icon: LucideIcon; tint: string; rgb: string }[] = [
  { id: "saver", label: "Économie", Icon: Leaf, tint: "#5ce0b8", rgb: "76 214 174" },
  { id: "balanced", label: "Équilibré", Icon: Gauge, tint: "#7cc4ff", rgb: "96 184 255" },
  { id: "high", label: "Performance", Icon: Zap, tint: "#f8c96b", rgb: "245 190 88" },
];

function PowerPlanCard({ initialMode }: { initialMode: PowerPlanMode }) {
  const [mode, setMode] = useState<PowerPlanMode>(initialMode);
  const current = PLANS.find((p) => p.id === mode) ?? PLANS[1];

  const pick = (next: PowerPlanMode) => {
    setMode(next);
    void setPowerPlan(next)
      .then(() => toast(`Profil ${PLANS.find((p) => p.id === next)?.label} activé`, { tone: "success", duration: 2000 }))
      .catch((e) => toast(String(e), { tone: "warning" }));
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border p-4"
      style={{
        borderColor: `rgb(${current.rgb} / 0.32)`,
        backgroundColor: "#11161f",
        backgroundImage: `radial-gradient(90% 115% at 0% 0%, rgb(${current.rgb} / 0.16), transparent 65%)`,
      }}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span
          className="grid size-8.5 place-items-center rounded-xl"
          style={{
            color: current.tint,
            backgroundColor: `rgb(${current.rgb} / 0.16)`,
            boxShadow: `inset 0 0 0 1px rgb(${current.rgb} / 0.32)`,
          }}
        >
          <BatteryCharging className="size-4.5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: current.tint }}>
            Profil d’alimentation
          </p>
          <p className="text-sm font-medium text-foreground">Mode {current.label}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/30 p-1 ring-1 ring-inset ring-white/8">
        {PLANS.map(({ id, label, Icon, tint, rgb }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => pick(id)}
              className={cn(
                "press flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "text-foreground" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
              )}
              style={
                active
                  ? {
                      backgroundColor: `rgb(${rgb} / 0.22)`,
                      boxShadow: `inset 0 0 0 1px rgb(${rgb} / 0.38)`,
                      color: tint,
                    }
                  : undefined
              }
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 19. FERMETURE D'APPLICATION (confirmée)                                    */
/* -------------------------------------------------------------------------- */
function KillAppCard({ name, count }: { name: string; count?: number }) {
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-3 rounded-2xl border border-[#ff8ea1]/28 bg-[#181217] p-3.5"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(255 142 161 / 0.16), transparent 65%)" }}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-destructive/16 text-[#ffb4c2] ring-1 ring-inset ring-destructive/30">
          <X className="size-4.5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#ffb4c2] uppercase">Application fermée</p>
          <p className="text-sm font-medium text-foreground">
            {name} {count && count > 1 ? `(${count} processus)` : ""}
          </p>
        </div>
      </div>
      <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(76_214_174/0.14)] px-2.5 py-1 text-[11px] font-medium text-[#8ef0d2]">
        <Check className="size-3" /> Fermé
      </span>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 20. WINDOW SNAP — Aperçu écran partagé gauche / droite / haut / bas        */
/* -------------------------------------------------------------------------- */
function WindowSnapCard({ title, side }: { title: string; side: SnapSide }) {
  const label = { left: "À gauche", right: "À droite", top: "En haut", bottom: "En bas" }[side];
  const Icon = side === "right" ? PanelRight : PanelLeft;
  const posClass = {
    left: "inset-y-1 left-1 w-[calc(50%-6px)]",
    right: "inset-y-1 right-1 w-[calc(50%-6px)]",
    top: "inset-x-1 top-1 h-[calc(50%-6px)]",
    bottom: "inset-x-1 bottom-1 h-[calc(50%-6px)]",
  }[side];

  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-4 rounded-2xl border border-[#7cc4ff]/28 bg-[#101622] p-4"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(96 184 255 / 0.16), transparent 65%)" }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]">
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Snap fenêtre · {label}</p>
          <p className="truncate text-sm font-medium text-foreground">{title}</p>
        </div>
      </div>

      {/* Mini schéma d'écran animé */}
      <div aria-hidden className="relative h-9 w-15 shrink-0 rounded-lg border border-white/15 bg-black/40">
        <motion.span
          initial={{ opacity: 0.2, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          className={cn("absolute rounded-[4px] bg-[#7cc4ff]/75 shadow-[0_0_12px_rgb(96_184_255/0.5)]", posClass)}
        />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 21. SORTIE AUDIO — Bascule interactive Casque / Enceintes / Écran          */
/* -------------------------------------------------------------------------- */
function AudioOutputCard({ initialOutputs, selected }: { initialOutputs: AudioOutput[]; selected?: string }) {
  const [outputs, setOutputs] = useState(initialOutputs);
  const activeName = outputs.find((o) => o.active)?.name ?? selected;

  const pick = (device: AudioOutput) => {
    setOutputs((old) => old.map((o) => ({ ...o, active: o.id === device.id })));
    void setAudioOutput(device.id)
      .then(() => toast(`Sortie audio : ${device.name}`, { tone: "success", duration: 2200 }))
      .catch((e) => toast(String(e), { tone: "warning", duration: 3500 }));
  };

  const iconFor = (name: string) => {
    const low = name.toLowerCase();
    if (low.includes("casque") || low.includes("head") || low.includes("airpod")) return Headphones;
    if (low.includes("ecran") || low.includes("écran") || low.includes("hdmi") || low.includes("monitor")) return Monitor;
    return Speaker;
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f78ea6]/26 bg-[#17121b] p-4"
      style={{ backgroundImage: "radial-gradient(95% 110% at 0% 0%, rgb(244 128 156 / 0.16), transparent 65%)" }}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(244_128_156/0.16)] text-[#fec2d0] ring-1 ring-inset ring-[rgb(244_128_156/0.3)]">
          <Headphones className="size-4.5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-[#fec2d0] uppercase">Sortie audio</p>
          <p className="text-xs text-muted-foreground">{activeName ? `Active : ${activeName}` : "Choisis ta sortie audio"}</p>
        </div>
      </div>

      {outputs.length === 0 ? (
        <p className="rounded-xl bg-black/25 px-3 py-2 text-xs text-muted-foreground">Aucune sortie audio détectée.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {outputs.map((device) => {
            const Icon = iconFor(device.name);
            return (
              <button
                key={device.id}
                type="button"
                onClick={() => pick(device)}
                className={cn(
                  "press flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  device.active
                    ? "bg-[rgb(244_128_156/0.18)] text-foreground ring-1 ring-inset ring-[rgb(244_128_156/0.4)]"
                    : "bg-white/[0.04] text-foreground/80 ring-1 ring-inset ring-white/7 hover:bg-white/[0.08]",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className={cn("size-4 shrink-0", device.active ? "text-[#fec2d0]" : "text-muted-foreground")} />
                  <span className="truncate font-medium">{device.name}</span>
                </span>
                {device.active && <Check className="size-4 shrink-0 text-[#fec2d0]" />}
              </button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 22. HISTORIQUE DU PRESSE-PAPIERS — 10 derniers éléments copiés             */
/* -------------------------------------------------------------------------- */
function ClipboardHistoryCard({ initialItems }: { initialItems: ClipboardEntry[] }) {
  const [items, setItems] = useState(initialItems);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const copy = (item: ClipboardEntry) => {
    void setClipboard(item.text).then(() => {
      setCopiedId(item.id);
      toast("Élément recopié", { tone: "success", duration: 1800 });
      window.setTimeout(() => setCopiedId(null), 1500);
    });
  };

  return (
    <motion.div
      {...CARD_ENTER}
      className="rounded-2xl border border-[#f8c96b]/26 bg-[#171512] p-4"
      style={{ backgroundImage: "radial-gradient(95% 110% at 0% 0%, rgb(245 190 88 / 0.14), transparent 65%)" }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8.5 place-items-center rounded-xl bg-[rgb(245_190_88/0.16)] text-[#fde4ab] ring-1 ring-inset ring-[rgb(245_190_88/0.3)]">
            <History className="size-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#fde4ab] uppercase">Historique du presse-papiers</p>
            <p className="text-xs text-muted-foreground tabular-nums">{items.length} élément{items.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        {items.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearClipboardHistory();
              setItems([]);
              toast("Historique vidé", { tone: "accent", duration: 1800 });
            }}
            className="h-7.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-destructive"
          >
            Vider
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl bg-black/25 px-3 py-2 text-xs text-muted-foreground">Aucun élément enregistré pour l’instant.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.slice(0, 8).map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-inset ring-white/7"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/90">{item.text}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Recopier"
                onClick={() => copy(item)}
                className="size-7.5 shrink-0 rounded-lg"
              >
                {copiedId === item.id ? <Check className="size-3.5! text-[#5ce0b8]" /> : <Copy className="size-3.5!" />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 23. MODE / ROUTINE — Carte multi-étapes chorégraphiée                      */
/* -------------------------------------------------------------------------- */
const ROUTINE_ICONS: Record<RoutineId, LucideIcon> = {
  focus: Timer,
  gaming: Gamepad2,
  evening: Moon,
  meeting: Video,
};

function RoutineActionCard({ id, steps }: { id: RoutineId; steps: { label: string; ok: boolean }[] }) {
  const routine = getRoutine(id);
  const Icon = ROUTINE_ICONS[id];
  const displaySteps = steps.length > 0 ? steps : routine.steps.map((s) => ({ label: s.label, ok: true }));

  return (
    <motion.div
      {...CARD_ENTER}
      className="@container rounded-2xl border p-4"
      style={{
        borderColor: `rgb(${routine.rgb} / 0.34)`,
        backgroundColor: "#111520",
        backgroundImage: `radial-gradient(95% 115% at 0% 0%, rgb(${routine.rgb} / 0.18), transparent 65%)`,
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="grid size-10 place-items-center rounded-xl"
            style={{
              color: routine.tint,
              backgroundColor: `rgb(${routine.rgb} / 0.18)`,
              boxShadow: `inset 0 0 0 1px rgb(${routine.rgb} / 0.36)`,
            }}
          >
            <Icon className="size-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: routine.tint }}>
              Routine exécutée
            </p>
            <p className="text-base font-semibold text-foreground">{routine.name}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(76_214_174/0.16)] px-2.5 py-1 text-[11px] font-semibold text-[#8ef0d2]">
          <Check className="size-3" /> Actif
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-1.5 @[430px]:grid-cols-2">
        {displaySteps.map((step, i) => (
          <motion.li
            key={step.label}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(i * 0.05, 0.2), ease: [0.23, 1, 0.32, 1] }}
            className="flex items-center gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs ring-1 ring-inset ring-white/7"
          >
            <span
              className={cn(
                "grid size-4.5 shrink-0 place-items-center rounded-full",
                step.ok ? "bg-[rgb(76_214_174/0.2)] text-[#5ce0b8]" : "bg-destructive/20 text-destructive",
              )}
            >
              {step.ok ? <Check className="size-3" /> : <X className="size-3" />}
            </span>
            <span className="truncate text-foreground/90">{step.label}</span>
          </motion.li>
        ))}
      </ul>
    </motion.div>
  );
}
