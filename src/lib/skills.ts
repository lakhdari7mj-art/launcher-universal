import { invoke, isTauri } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

import type { Action } from "./actions";
import { load, store } from "./storage";

export type SkillPackId = "windows" | "files" | "system" | "media" | "productivity" | "gaming";

export type WindowInfo = {
  hwnd: number;
  title: string;
  app: string;
  /** Le nom que la personne connaît : « Google Chrome » pour « chrome ». */
  name: string;
};
/** Une app qui tourne, avec ou sans fenêtre. */
export type RunningApp = Pick<WindowInfo, "app" | "name">;

export type FoundFile = {
  path: string;
  name: string;
  folder: string;
  bytes: number;
  modified: number;
};

export type PowerPlanMode = "saver" | "balanced" | "high";

export type AudioOutput = {
  id: string;
  name: string;
  active: boolean;
};

export type SnapSide = "left" | "right" | "top" | "bottom";

export type SkillToolSpec = {
  id: string;
  label: string;
  example: string;
  requiresConfirmation?: boolean;
};

export type SkillPack = {
  id: SkillPackId;
  title: string;
  description: string;
  tint: string;
  rgb: string;
  tools: SkillToolSpec[];
};

/** Catalogue complet des packs de skills PC contrôlables par texte ou voix. */
export const SKILL_PACKS: readonly SkillPack[] = [
  {
    id: "windows",
    title: "Fenêtres & Bureau",
    description: "Lister, basculer, réduire ou fermer des fenêtres, afficher le bureau et lancer une capture d’écran.",
    tint: "#7cc4ff",
    rgb: "96 184 255",
    tools: [
      { id: "windowsList", label: "Lister les fenêtres", example: "Quelles fenêtres sont ouvertes ?" },
      { id: "windowFocus", label: "Basculer sur une fenêtre", example: "Passe sur Spotify" },
      { id: "windowSnap", label: "Snap gauche / droite", example: "Mets VS Code à gauche" },
      { id: "desktop", label: "Afficher le bureau", example: "Affiche le bureau" },
      { id: "screenshot", label: "Capture d’écran", example: "Prends une capture d’écran" },
    ],
  },
  {
    id: "files",
    title: "Presse-papiers & Fichiers",
    description: "Lire, copier ou vider le presse-papiers et retrouver un fichier récent sur le PC.",
    tint: "#f8c96b",
    rgb: "245 190 88",
    tools: [
      { id: "clipboardRead", label: "Lire le presse-papiers", example: "Lis le presse-papiers" },
      { id: "clipboardHistory", label: "Historique presse-papiers", example: "Historique du presse-papiers" },
      { id: "clipboardClear", label: "Vider le presse-papiers", example: "Vide le presse-papiers" },
      { id: "findFiles", label: "Rechercher un fichier", example: "Cherche le fichier facture" },
    ],
  },
  {
    id: "system",
    title: "Écran, Énergie & Processus",
    description: "Régler la luminosité de l’écran, changer le mode d’alimentation et fermer une application gourmande.",
    tint: "#5ce0b8",
    rgb: "76 214 174",
    tools: [
      { id: "brightness", label: "Luminosité de l’écran", example: "Mets la luminosité à 75 %" },
      { id: "powerPlan", label: "Profil d’alimentation", example: "Passe en mode performance" },
      { id: "killApp", label: "Fermer une application", example: "Ferme Discord", requiresConfirmation: true },
    ],
  },
  {
    id: "media",
    title: "Son, Musique & Interrupteurs",
    description: "Volume Windows, lecture musicale, micro, Wi-Fi, Bluetooth, mode sombre et mise en veille.",
    tint: "#f78ea6",
    rgb: "244 128 156",
    tools: [
      { id: "media", label: "Contrôler la musique", example: "Relance la musique" },
      { id: "volume", label: "Régler le volume", example: "Mets le son à 50 %" },
      { id: "audioOutput", label: "Changer de sortie audio", example: "Passe sur le casque" },
      { id: "switch", label: "Interrupteurs Windows", example: "Coupe le son" },
    ],
  },
  {
    id: "productivity",
    title: "Minuteur, Notes & Navigation",
    description: "Minuteur temps réel, notes locales, réglages Windows, changement d’onglet et annulation.",
    tint: "#9da8ff",
    rgb: "144 156 255",
    tools: [
      { id: "routine", label: "Modes / Routines 1 clic", example: "Lance le mode Focus" },
      { id: "timer", label: "Lancer un minuteur", example: "Mets un minuteur de 15 minutes" },
      { id: "note", label: "Ajouter une note", example: "Note : acheter du café" },
      { id: "setting", label: "Réglages Windows", example: "Ouvre le gestionnaire des tâches" },
    ],
  },
  {
    id: "gaming",
    title: "Jeux, Raccourcis & Alimentation",
    description: "Lancer un jeu installé ou un raccourci épinglé, verrouiller, mettre en veille ou éteindre le PC.",
    tint: "#b59dff",
    rgb: "168 142 255",
    tools: [
      { id: "game", label: "Lancer un jeu", example: "Lance Brume Haute" },
      { id: "power", label: "Alimentation du PC", example: "Éteins le PC", requiresConfirmation: true },
    ],
  },
];

export function skillPackFor(action: Action): SkillPackId {
  switch (action.type) {
    case "windowsList":
    case "windowAction":
    case "windowSnap":
    case "desktop":
    case "screenshot":
      return "windows";
    case "clipboardRead":
    case "clipboardClear":
    case "clipboardWrite":
    case "clipboardHistory":
    case "findFiles":
      return "files";
    case "brightness":
    case "brightnessDelta":
    case "powerPlan":
    case "killApp":
      return "system";
    case "volume":
    case "louder":
    case "switch":
    case "media":
    case "audioOutput":
    case "spotify":
      return "media";
    case "timer":
    case "timerStop":
    case "note":
    case "unnote":
    case "undo":
    case "tab":
    case "setting":
    case "routine":
    case "mcp":
    case "screen":
      return "productivity";
    case "game":
    case "shortcut":
    case "open":
    case "power":
    case "which":
      return "gaming";
  }
}

export function packTitle(id: SkillPackId): string {
  return SKILL_PACKS.find((p) => p.id === id)?.title ?? id;
}

/* ---------------- État réactif des packs activés / désactivés ---------------- */
const STORAGE_KEY = "skills-disabled";
let disabledSet: SkillPackId[] = load<SkillPackId[]>(STORAGE_KEY, []);
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};

export function isSkillEnabled(id: SkillPackId): boolean {
  return !disabledSet.includes(id);
}

export function setSkillEnabled(id: SkillPackId, enabled: boolean) {
  const next = enabled ? disabledSet.filter((x) => x !== id) : disabledSet.includes(id) ? disabledSet : [...disabledSet, id];
  disabledSet = next;
  store(STORAGE_KEY, next);
  emit();
}

export function useSkills() {
  const disabled = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => disabledSet,
    () => disabledSet,
  );
  const enabledCount = SKILL_PACKS.length - disabled.length;
  return {
    packs: SKILL_PACKS,
    disabled,
    enabledCount,
    totalCount: SKILL_PACKS.length,
    isEnabled: (id: SkillPackId) => !disabled.includes(id),
    toggle: (id: SkillPackId) => setSkillEnabled(id, disabled.includes(id)),
    setEnabled: setSkillEnabled,
  };
}

/* ---------------- Appels natifs Tauri + aperçu réaliste hors Windows ---------------- */
let mockWindows: WindowInfo[] = [
  { hwnd: 101, title: "Spotify — Marée basse", app: "Spotify", name: "Spotify" },
  { hwnd: 102, title: "Visual Studio Code — launcher-universal", app: "Code", name: "Visual Studio Code" },
  { hwnd: 103, title: "Discord — #general", app: "Discord", name: "Discord" },
  { hwnd: 104, title: "Google Chrome — Everdock", app: "chrome", name: "Google Chrome" },
];
let mockClipboard = "https://github.com/lakhdari7mj-art/launcher-universal";
let mockBrightness = 72;

const MOCK_FILES: FoundFile[] = [
  { path: "C:\\Users\\Abder\\Documents\\Facture_Internet_Decembre.pdf", name: "Facture_Internet_Decembre.pdf", folder: "Documents", bytes: 428_000, modified: 1798380000 },
  { path: "C:\\Users\\Abder\\Downloads\\Billet_Train_Lyon_Paris.pdf", name: "Billet_Train_Lyon_Paris.pdf", folder: "Téléchargements", bytes: 194_000, modified: 1798310000 },
  { path: "C:\\Users\\Abder\\Desktop\\Notes_Projet_Everdock.md", name: "Notes_Projet_Everdock.md", folder: "Bureau", bytes: 14_200, modified: 1798250000 },
  { path: "C:\\Users\\Abder\\Documents\\Budget_2026.xlsx", name: "Budget_2026.xlsx", folder: "Documents", bytes: 86_400, modified: 1798120000 },
];

export async function listWindows(): Promise<WindowInfo[]> {
  if (isTauri()) return invoke<WindowInfo[]>("list_windows");
  return [...mockWindows];
}

export async function controlWindow(hwnd: number, action: "focus" | "minimize" | "maximize" | "close"): Promise<void> {
  if (isTauri()) return invoke<void>("control_window", { hwnd, action });
  if (action === "close") mockWindows = mockWindows.filter((w) => w.hwnd !== hwnd);
}

export async function showDesktop(): Promise<void> {
  if (isTauri()) return invoke<void>("show_desktop");
}

export async function takeScreenshot(): Promise<void> {
  if (isTauri()) return invoke<void>("take_screenshot");
}

export async function getClipboard(): Promise<string> {
  if (isTauri()) return invoke<string>("get_clipboard");
  try {
    if (navigator.clipboard?.readText) {
      const txt = await navigator.clipboard.readText();
      if (txt) return txt;
    }
  } catch {
    // Repli aperçu
  }
  return mockClipboard;
}

export async function setClipboard(text: string): Promise<void> {
  if (isTauri()) return invoke<void>("set_clipboard", { text });
  mockClipboard = text;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
  } catch {
    // Aperçu sans focus
  }
}

export async function findFiles(query: string): Promise<FoundFile[]> {
  if (isTauri()) return invoke<FoundFile[]>("find_files", { query });
  const terms = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  return MOCK_FILES.filter((f) => {
    const hay = `${f.name} ${f.folder}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
    return terms.every((t) => hay.includes(t));
  });
}

export async function openFoundFile(path: string, reveal: boolean): Promise<void> {
  if (isTauri()) return invoke<void>("open_found_file", { path, reveal });
}

export async function getBrightness(): Promise<number> {
  if (isTauri()) return invoke<number>("get_brightness");
  return mockBrightness;
}

export async function setBrightness(percent: number): Promise<number> {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  if (isTauri()) return invoke<number>("set_brightness", { percent: clamped });
  mockBrightness = clamped;
  return clamped;
}

export async function setPowerPlan(mode: PowerPlanMode): Promise<void> {
  if (isTauri()) return invoke<void>("set_power_plan", { mode });
}

let mockAudioOutputs: AudioOutput[] = [
  { id: "dev-headset", name: "Casque HyperX Cloud Alpha", active: true },
  { id: "dev-speakers", name: "Enceintes Bureau (Realtek)", active: false },
  { id: "dev-monitor", name: "Écran LG UltraGear HDMI", active: false },
];

export async function snapWindow(hwnd: number, side: SnapSide): Promise<void> {
  if (isTauri()) return invoke<void>("snap_window", { hwnd, side });
}

export async function listAudioOutputs(): Promise<AudioOutput[]> {
  if (isTauri()) return invoke<AudioOutput[]>("list_audio_outputs");
  return mockAudioOutputs.map((o) => ({ ...o }));
}

export async function setAudioOutput(id: string): Promise<void> {
  if (isTauri()) return invoke<void>("set_audio_output", { id });
  mockAudioOutputs = mockAudioOutputs.map((o) => ({ ...o, active: o.id === id }));
}

/** Les apps ouvertes d'abord, puis celles qui tournent sans fenêtre. */
export async function listRunning(): Promise<RunningApp[]> {
  if (isTauri()) return invoke<RunningApp[]>("get_running_apps");
  return mockWindows.map(({ app, name }) => ({ app, name }));
}

export async function killApp({ app, name }: RunningApp): Promise<number> {
  if (isTauri()) return invoke<number>("kill_app", { name, app });
  mockWindows = mockWindows.filter((w) => w.app !== app);
  return 1;
}
