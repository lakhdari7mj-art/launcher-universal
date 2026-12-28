import type { Action } from "./actions";
import { normalize } from "./format";

export type RoutineId = "focus" | "gaming" | "evening" | "meeting";

export type RoutineStep = {
  label: string;
  action: Action;
};

export type Routine = {
  id: RoutineId;
  name: string;
  subtitle: string;
  tint: string;
  rgb: string;
  aliases: string[];
  steps: RoutineStep[];
};

export const ROUTINES: readonly Routine[] = [
  {
    id: "focus",
    name: "Mode Focus",
    subtitle: "Minuteur 25 min · Mode sombre · Rester allumé",
    tint: "#5ce0b8",
    rgb: "76 214 174",
    aliases: ["focus", "travail", "boulot", "pomodoro", "concentration"],
    steps: [
      { label: "Minuteur 25 minutes", action: { type: "timer", minutes: 25 } },
      { label: "Mode sombre activé", action: { type: "switch", name: "dark", on: true } },
      { label: "Mise en veille bloquée", action: { type: "switch", name: "awake", on: true } },
      { label: "Profil équilibré", action: { type: "powerPlan", mode: "balanced" } },
    ],
  },
  {
    id: "gaming",
    name: "Mode Gaming",
    subtitle: "Haute performance · Pause musique · Volume 70 %",
    tint: "#b59dff",
    rgb: "168 142 255",
    aliases: ["gaming", "jeu", "jeux", "gamer", "partie"],
    steps: [
      { label: "Profil haute performance", action: { type: "powerPlan", mode: "high" } },
      { label: "Musique mise en pause", action: { type: "media", action: "pause" } },
      { label: "Volume réglé à 70 %", action: { type: "volume", to: 70 } },
      { label: "Mise en veille bloquée", action: { type: "switch", name: "awake", on: true } },
    ],
  },
  {
    id: "evening",
    name: "Mode Soir",
    subtitle: "Luminosité 35 % · Volume 35 % · Mode sombre",
    tint: "#f8c96b",
    rgb: "245 190 88",
    aliases: ["soir", "soiree", "detente", "cinema", "film", "chill", "nuit"],
    steps: [
      { label: "Luminosité à 35 %", action: { type: "brightness", to: 35 } },
      { label: "Volume à 35 %", action: { type: "volume", to: 35 } },
      { label: "Mode sombre activé", action: { type: "switch", name: "dark", on: true } },
      { label: "Profil économie d’énergie", action: { type: "powerPlan", mode: "saver" } },
    ],
  },
  {
    id: "meeting",
    name: "Mode Réunion",
    subtitle: "Micro & Son activés · Volume 65 % · Pause musique",
    tint: "#7cc4ff",
    rgb: "96 184 255",
    aliases: ["reunion", "call", "appel", "visio", "meeting"],
    steps: [
      { label: "Musique mise en pause", action: { type: "media", action: "pause" } },
      { label: "Son et micro activés", action: { type: "switch", name: "mic", on: true } },
      { label: "Volume réglé à 65 %", action: { type: "volume", to: 65 } },
      { label: "Mise en veille bloquée", action: { type: "switch", name: "awake", on: true } },
    ],
  },
];

export function getRoutine(id: RoutineId): Routine {
  return ROUTINES.find((r) => r.id === id) ?? ROUTINES[0];
}

export function matchRoutine(text: string): Routine | null {
  const norm = normalize(text);
  return ROUTINES.find((r) => r.aliases.some((alias) => norm === alias || norm.includes(alias))) ?? null;
}
