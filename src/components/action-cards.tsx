import {
  Activity,
  ArrowUpRight,
  Bluetooth,
  BluetoothOff,
  CalendarDays,
  Check,
  Coffee,
  Disc3,
  Gamepad2,
  House,
  Lock,
  Mail,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Moon,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Settings,
  ShoppingBag,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Sun,
  Timer,
  TimerOff,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { GameArt } from "@/components/game-art";
import { StoreIcon } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { SwitchMark } from "@/components/ui/switch-mark";
import type { Action, Tab } from "@/lib/actions";
import { formatPlaytime } from "@/lib/format";
import type { Game } from "@/lib/library";
import { isLight } from "@/lib/motion";
import { sound, type Switches } from "@/lib/pc";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import { formatLeft, type TimerState } from "@/lib/timer";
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
      return <ShortcutActionCard name={action.name} />;
    case "tab":
      return <TabActionCard tab={action.tab} ctx={ctx} />;
    case "note":
    case "unnote":
      return <NoteActionCard action={action} ctx={ctx} />;
    case "undo":
      return <UndoActionCard />;
    case "setting":
      return <SettingActionCard name={action.name} />;
    case "power":
      return <PowerActionCard action={action.action} />;
    case "which":
      return <WhichActionCard names={action.names} ctx={ctx} />;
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
function ShortcutActionCard({ name }: { name: string }) {
  return (
    <motion.div
      {...CARD_ENTER}
      className="flex items-center justify-between gap-3 rounded-2xl border border-[#7cc4ff]/26 bg-[#101622] p-3.5"
      style={{ backgroundImage: "radial-gradient(90% 110% at 0% 0%, rgb(96 184 255 / 0.16), transparent 65%)" }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <motion.span
          initial={{ x: -4, y: 4, opacity: 0.4 }}
          animate={{ x: 0, y: 0, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-[rgb(96_184_255/0.16)] text-[#bae4ff] ring-1 ring-inset ring-[rgb(96_184_255/0.3)]"
        >
          <Rocket className="size-4.5" />
        </motion.span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-[#7cc4ff] uppercase">Raccourci ouvert</p>
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[rgb(76_214_174/0.15)] px-2.5 py-1 text-[11px] font-medium text-[#8ef0d2]">
        <Check className="size-3" /> Lancé
      </span>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. NAVIGATION ONGLET — Couleur & icône de l'univers cible                  */
/* -------------------------------------------------------------------------- */
const TAB_ICONS: Record<Tab, LucideIcon> = {
  home: House,
  pc: Monitor,
  mails: Mail,
  planning: CalendarDays,
  purchases: ShoppingBag,
  games: Gamepad2,
};

function TabActionCard({ tab, ctx }: { tab: Tab; ctx: ActionCardContext }) {
  const theme = SECTION_THEMES[tab];
  const Icon = TAB_ICONS[tab];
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
