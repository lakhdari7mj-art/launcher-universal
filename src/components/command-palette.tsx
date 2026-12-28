import {
  Blocks,
  CalendarDays,
  Clipboard,
  CornerDownLeft,
  Gamepad2,
  Headphones,
  House,
  Lock,
  Mail,
  MessageCircle,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Pause,
  Play,
  Rocket,
  Search,
  ShoppingBag,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { Action } from "@/lib/actions";
import { useClipboardHistory } from "@/lib/clipboard-history";
import { formatPlaytime, normalize } from "@/lib/format";
import type { Game } from "@/lib/library";
import type { MailState } from "@/lib/mails";
import { ROUTINES, type RoutineId } from "@/lib/routines";
import type { Shortcuts } from "@/lib/shortcuts";
import { setClipboard } from "@/lib/skills";
import { SECTION_THEMES, type SectionId } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type PaletteProps = {
  open: boolean;
  onClose: () => void;
  games: Game[];
  shortcuts: Shortcuts;
  mail: MailState;
  onLaunchGame: (game: Game) => Promise<void>;
  onOpenGame: (game: Game) => void;
  onOpenMail: (id: string) => void;
  onOpenTab: (tab: SectionId) => void;
  onRunAction: (action: Action) => Promise<string>;
  onAskAi: (prompt: string) => void;
  onStartVoice: () => void;
  onOpenSkills: () => void;
  onRunRoutine: (id: RoutineId) => void;
};

type Entry = {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  Icon: LucideIcon;
  tint: string;
  run: () => void;
  altRun?: () => void;
};

const TAB_ICONS: Record<SectionId, LucideIcon> = {
  home: House,
  pc: Monitor,
  mails: Mail,
  planning: CalendarDays,
  purchases: ShoppingBag,
  games: Gamepad2,
  chat: MessageCircle,
};

/**
 * Palette de commandes globale (Ctrl+K).
 * Ouverture instantanée sans animation (surface clavier haute fréquence).
 */
export function CommandPalette({
  open,
  onClose,
  games,
  shortcuts,
  mail,
  onLaunchGame,
  onOpenGame,
  onOpenMail,
  onOpenTab,
  onRunAction,
  onAskAi,
  onStartVoice,
  onOpenSkills,
  onRunRoutine,
}: PaletteProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const clipboardItems = useClipboardHistory();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    // Focus synchrone dès le montage.
    inputRef.current?.focus();
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const q = normalize(query.trim());
    const match = (text: string) => !q || normalize(text).includes(q);
    const out: Entry[] = [];

    if (query.trim().length > 0) {
      out.push({
        id: "ask-ai",
        group: "Assistant IA",
        title: `Demander à Everdock IA : « ${query.trim()} »`,
        subtitle: "Ouvre le tiroir Chat IA et envoie la question",
        badge: "IA",
        Icon: Sparkles,
        tint: SECTION_THEMES.chat.accent,
        run: () => {
          const text = query.trim();
          onClose();
          onAskAi(text);
        },
      });
    }

    if (match("voix vocal micro dictee parler assistant ia")) {
      out.push({
        id: "voice-prompt",
        group: "Assistant IA",
        title: "Prompt vocal IA",
        subtitle: "Parle pour poser une question ou exécuter un ordre",
        badge: "Alt V",
        Icon: Mic,
        tint: SECTION_THEMES.chat.accent,
        run: () => {
          onClose();
          onStartVoice();
        },
      });
    }

    if (match("skills tools outils packs windows fenetres presse papiers luminosite")) {
      out.push({
        id: "open-skills",
        group: "Assistant IA",
        title: "Skills & Tools PC",
        subtitle: "Activer, désactiver et tester les packs de contrôle Windows",
        badge: "Skills",
        Icon: Blocks,
        tint: SECTION_THEMES.pc.accent,
        run: () => {
          onClose();
          onOpenSkills();
        },
      });
    }

    // Navigation rapide
    const tabs: SectionId[] = ["home", "pc", "mails", "planning", "purchases", "games", "chat"];
    for (const id of tabs) {
      const theme = SECTION_THEMES[id];
      if (!match(`${theme.label} ${theme.description}`)) continue;
      out.push({
        id: `tab:${id}`,
        group: "Navigation",
        title: theme.label,
        subtitle: theme.description,
        badge: `Ctrl ${theme.shortcut}`,
        Icon: TAB_ICONS[id],
        tint: theme.accent,
        run: () => {
          onClose();
          onOpenTab(id);
        },
      });
    }

    // Modes / Routines en 1 clic
    for (const routine of ROUTINES) {
      if (!match(`${routine.name} ${routine.subtitle} mode routine ${routine.aliases.join(" ")}`)) continue;
      out.push({
        id: `routine:${routine.id}`,
        group: "Modes & Routines",
        title: routine.name,
        subtitle: routine.subtitle,
        badge: "Mode",
        Icon: Sparkles,
        tint: routine.tint,
        run: () => {
          onClose();
          onRunRoutine(routine.id);
        },
      });
    }

    // Actions rapides PC
    const quickActions: { id: string; title: string; subtitle: string; Icon: LucideIcon; tint: string; action: Action }[] = [
      { id: "act:audio", title: "Changer de sortie audio", subtitle: "Basculer entre casque, enceintes et écran", Icon: Headphones, tint: SECTION_THEMES.purchases.accent, action: { type: "audioOutput" } },
      { id: "act:mute", title: "Couper le son", subtitle: "Désactive l’audio Windows", Icon: VolumeX, tint: SECTION_THEMES.pc.accent, action: { type: "switch", name: "sound", on: false } },
      { id: "act:unmute", title: "Rétablir le son", subtitle: "Réactive l’audio Windows", Icon: Volume2, tint: SECTION_THEMES.pc.accent, action: { type: "switch", name: "sound", on: true } },
      { id: "act:mic", title: "Couper le micro", subtitle: "Coupe l’entrée micro", Icon: MicOff, tint: SECTION_THEMES.pc.accent, action: { type: "switch", name: "mic", on: false } },
      { id: "act:pause", title: "Mettre la musique en pause", subtitle: "Contrôle le lecteur actif", Icon: Pause, tint: SECTION_THEMES.pc.accent, action: { type: "media", action: "pause" } },
      { id: "act:timer15", title: "Minuteur 15 minutes", subtitle: "Démarre un compte à rebours", Icon: Timer, tint: SECTION_THEMES.planning.accent, action: { type: "timer", minutes: 15 } },
      { id: "act:timer25", title: "Minuteur 25 minutes (Pomodoro)", subtitle: "Session focus de 25 min", Icon: Timer, tint: SECTION_THEMES.planning.accent, action: { type: "timer", minutes: 25 } },
      { id: "act:dark", title: "Activer le mode sombre Windows", subtitle: "Thème système sombre", Icon: Moon, tint: SECTION_THEMES.chat.accent, action: { type: "switch", name: "dark", on: true } },
      { id: "act:lock", title: "Verrouiller le PC", subtitle: "Verrouille immédiatement la session", Icon: Lock, tint: SECTION_THEMES.purchases.accent, action: { type: "power", action: "lock" } },
    ];
    for (const item of quickActions) {
      if (!match(`${item.title} ${item.subtitle}`)) continue;
      out.push({
        id: item.id,
        group: "Actions rapides",
        title: item.title,
        subtitle: item.subtitle,
        Icon: item.Icon,
        tint: item.tint,
        run: () => {
          onClose();
          void onRunAction(item.action).then((msg) => toast(msg, { tone: "success" }));
        },
      });
    }

    // Jeux installés
    const matchingGames = games.filter((g) => match(`${g.name} ${g.store}`)).slice(0, q ? 8 : 4);
    for (const game of matchingGames) {
      out.push({
        id: `game:${game.id}`,
        group: "Jeux",
        title: game.name,
        subtitle: [game.store, game.playtimeMinutes ? `${formatPlaytime(game.playtimeMinutes)} de jeu` : null].filter(Boolean).join(" · "),
        badge: "Jouer",
        Icon: Play,
        tint: SECTION_THEMES.games.accent,
        run: () => {
          onClose();
          toast(`Lancement de ${game.name}`, { detail: `Via ${game.store}`, tone: "accent" });
          void onLaunchGame(game).catch(() => toast(`Impossible de lancer ${game.name}`, { tone: "error" }));
        },
        altRun: () => {
          onClose();
          onOpenGame(game);
        },
      });
    }

    // Raccourcis
    const matchingShortcuts = (shortcuts.list ?? []).filter((s) => match(`${s.name} ${s.kind}`)).slice(0, q ? 6 : 3);
    for (const shortcut of matchingShortcuts) {
      out.push({
        id: `shortcut:${shortcut.id}`,
        group: "Raccourcis",
        title: shortcut.name,
        subtitle: shortcut.kind === "site" ? shortcut.target : "Raccourci épinglé",
        Icon: Rocket,
        tint: SECTION_THEMES.home.accent,
        run: () => {
          onClose();
          toast(`Ouverture de ${shortcut.name}`, { tone: "accent" });
          void shortcuts.open(shortcut).catch(() => toast(`Impossible d’ouvrir ${shortcut.name}`, { tone: "error" }));
        },
      });
    }

    // Mails importants / récents
    const importantMails = [...mail.todo, ...mail.useful.filter((m) => !mail.todo.includes(m))]
      .filter((m) => match(`${m.from} ${m.subject} ${mail.notes[m.id]?.summary ?? ""}`))
      .slice(0, q ? 5 : 2);
    for (const m of importantMails) {
      out.push({
        id: `mail:${m.id}`,
        group: "Mails",
        title: m.from,
        subtitle: mail.notes[m.id]?.action ?? m.subject,
        badge: mail.todo.includes(m) ? "À traiter" : m.unread ? "Non lu" : undefined,
        Icon: Mail,
        tint: SECTION_THEMES.mails.accent,
        run: () => {
          onClose();
          onOpenMail(m.id);
        },
      });
    }

    // Historique du presse-papiers
    const matchingClips = clipboardItems.filter((c) => match(`presse papiers clipboard copie ${c.text}`)).slice(0, q ? 5 : 2);
    for (const clip of matchingClips) {
      out.push({
        id: `clip:${clip.id}`,
        group: "Presse-papiers",
        title: clip.text,
        subtitle: "Cliquer pour recopier",
        badge: "Copier",
        Icon: Clipboard,
        tint: SECTION_THEMES.planning.accent,
        run: () => {
          onClose();
          void setClipboard(clip.text).then(() => toast("Élément recopié", { tone: "success", duration: 1800 }));
        },
      });
    }

    return out;
  }, [query, games, shortcuts, mail, clipboardItems, onClose, onAskAi, onStartVoice, onOpenSkills, onRunRoutine, onOpenTab, onRunAction, onLaunchGame, onOpenGame, onOpenMail]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const grouped = entries.reduce<{ group: string; items: { entry: Entry; index: number }[] }[]>((acc, entry, index) => {
    const last = acc.at(-1);
    if (last && last.group === entry.group) last.items.push({ entry, index });
    else acc.push({ group: entry.group, items: [{ entry, index }] });
    return acc;
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (entries.length ? (i + 1) % entries.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
    } else if (e.key === "Enter" && entries[active]) {
      e.preventDefault();
      if (e.shiftKey && entries[active].altRun) entries[active].altRun();
      else entries[active].run();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes"
      className="fixed inset-0 z-80 flex items-start justify-center bg-black/60 px-4 pt-[11vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="flex max-h-[min(620px,74vh)] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#11151e] shadow-[0_32px_80px_-20px_rgb(0_0_0/0.92),inset_0_1px_0_rgb(255_255_255/0.1)]">
        <div className="flex items-center gap-3 border-b border-white/8 px-4 py-3.5">
          <Search aria-hidden className="size-4.5 shrink-0 text-(--accent-color)" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Chercher un jeu, un onglet, un mail, ou poser une question à l’IA…"
            aria-label="Rechercher une commande"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none select-text placeholder:text-muted-foreground"
          />
          <kbd className="kbd">Échap</kbd>
        </div>

        <div ref={listRef} role="listbox" className="scroll-area flex-1 p-2">
          {grouped.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Aucun résultat trouvé.</p>
          ) : (
            grouped.map(({ group, items }) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/75 uppercase">{group}</p>
                {items.map(({ entry, index }) => {
                  const selected = index === active;
                  const Icon = entry.Icon;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-idx={index}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => entry.run()}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-[background-color,color] duration-100 outline-none",
                        selected ? "bg-white/10 text-foreground shadow-[inset_0_0_0_1px_rgb(255_255_255/0.09)]" : "text-foreground/85 hover:bg-white/6",
                      )}
                    >
                      <span
                        aria-hidden
                        className="grid size-8 shrink-0 place-items-center rounded-lg"
                        style={{
                          color: entry.tint,
                          backgroundColor: `color-mix(in srgb, ${entry.tint} 14%, transparent)`,
                          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${entry.tint} 22%, transparent)`,
                        }}
                      >
                        <Icon strokeWidth={1.8} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{entry.title}</span>
                        {entry.subtitle && <span className="block truncate text-xs text-muted-foreground">{entry.subtitle}</span>}
                      </span>
                      {entry.badge && <span className="kbd shrink-0">{entry.badge}</span>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-black/25 px-4 py-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <kbd className="kbd">↑↓</kbd> Naviguer
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="kbd">
                <CornerDownLeft className="size-3" />
              </kbd>{" "}
              Exécuter
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <kbd className="kbd">Maj ↵</kbd> Fiche du jeu
            </span>
          </div>
          <span className="text-foreground/55">Everdock · Commandes rapides</span>
        </footer>
      </div>
    </div>
  );
}
