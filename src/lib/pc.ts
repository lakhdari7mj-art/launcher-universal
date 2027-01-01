import { invoke, isTauri } from "@tauri-apps/api/core";

import { poll } from "./poll";
import { samplePerf, samplePrograms, sampleSound, sampleSwitches } from "./samples";
import { load, store } from "./storage";

export type Perf = {
  /** Charges en pour cent. */
  cpu: number;
  cpuName: string;
  threads: number;
  memoryUsed: number;
  memoryTotal: number;
  /** `null` : Windows ne donne pas cette mesure. */
  gpu: { name: string; load: number | null; memoryUsed: number | null; memoryTotal: number; temperature: number | null } | null;
  drives: { name: string; total: number; free: number }[];
  /** Octets par seconde. */
  down: number;
  up: number;
  /** Secondes depuis le démarrage. */
  uptime: number;
};

export type Program = { name: string; cpu: number; memory: number };
export type Sound = { volume: number | null; muted: boolean; track: { title: string; artist: string; playing: boolean; /** En secondes. */ position: number | null; length: number | null; /** Le lecteur accepte d'aller à un autre moment. */ seekable?: boolean } | null };

/** `null` : ce PC n'a pas cet élément. */
export type Switches = Record<"sound" | "mic" | "wifi" | "bluetooth" | "dark" | "awake", boolean | null>;

/** Points gardés pour les courbes. */
export const HISTORY = 60;
const BEHIND_MS = 5000;

export const followsBehind = () => load("perf-behind", false);
export const followBehind = (on: boolean) => store("perf-behind", on);

let history: Perf[] = [];
export const perf = poll(
  async () => {
    const next = isTauri() ? await invoke<Perf>("get_perf") : samplePerf();
    history = [...history, next].slice(-HISTORY);
    return history;
  },
  { every: 2000, light: 5000, behind: () => (followsBehind() ? BEHIND_MS : null) },
);

export const programs = poll(async () => (isTauri() ? invoke<Program[]>("get_programs") : samplePrograms), { every: 6000, light: null });

export const sound = poll(async () => (isTauri() ? invoke<Sound>("get_sound") : sampleSound), {
  every: 3000,
  light: 10_000,
  // Posé à côté d'une autre fenêtre, le lecteur reste visible : sans cette lecture, il garderait le morceau d'avant.
  alongside: true,
});

export const switches = poll(async () => (isTauri() ? invoke<Switches>("get_switches") : sampleSwitches), { every: 5000, light: 15_000 });

/** Le sens d'une mesure depuis une dizaine de secondes. `null` : stable. */
export function trend(values: number[], least: number): "up" | "down" | null {
  const change = values.length < 6 ? 0 : values[values.length - 1] - values[values.length - 6];
  return Math.abs(change) < least ? null : change > 0 ? "up" : "down";
}

/** « Intel(R) Core(TM) i7 CPU @ 3.40GHz » devient « Intel Core i7 ». */
export function shortName(name: string): string {
  return name
    .replace(/\((R|TM|C)\)/gi, "")
    .replace(/ (\d+-Core )?(CPU|Processor)\b.*$/i, "")
    .replace(/ with Radeon.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Part d'un total, en pour cent. */
export const share = (part: number, total: number) => (total > 0 ? Math.min(100, (part / total) * 100) : 0);

/** Courbe et surface d'un dessin de 100 sur 100, le point le plus récent à droite. */
export function curve(values: number[], top: number, length = HISTORY): { line: string; area: string } | null {
  if (values.length < 2) return null;
  const x = (i: number) => 100 - ((values.length - 1 - i) / (length - 1)) * 100;
  const points = values.map((v, i) => `${x(i).toFixed(2)} ${(100 - Math.min(1, Math.max(0, v / top)) * 100).toFixed(2)}`);
  const line = `M${points.join("L")}`;
  return { line, area: `${line}L100 100L${x(0).toFixed(2)} 100Z` };
}
