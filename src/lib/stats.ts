import { invoke, isTauri } from "@tauri-apps/api/core";

import { sampleStats } from "./samples";

export type Stats = {
  /** Secondes depuis 1970 : rien n'est connu par semaine avant. */
  since: number;
  /** Jour (compté depuis 1970, heure du PC), jeu, minutes. */
  days: [number, number, number][];
  twoWeeks: [number, number][];
  achievements: { id: number; unlocked: number; total: number }[];
  others: Record<number, { name: string; image: string | null }>;
};

export type Played = { id: number; minutes: number };
export type Week = { start: number; minutes: number; games: Played[]; known: boolean };

const DAY_MS = 86400_000;
const offset = (date: Date) => -date.getTimezoneOffset();

/** `null` si aucun compte Steam n'est trouvé. */
export async function getStats(now = new Date()): Promise<Stats | null> {
  return isTauri() ? invoke<Stats | null>("get_stats", { offset: offset(now) }) : sampleStats;
}

export const dayOf = (date: Date) => Math.floor((date.getTime() + offset(date) * 60_000) / DAY_MS);

/** Le 1er janvier 1970 était un jeudi. */
const monday = (day: number) => day - ((day + 3) % 7);

function sum(days: Stats["days"], from: number, to: number): Played[] {
  const games = new Map<number, number>();
  for (const [day, id, minutes] of days) if (day >= from && day < to) games.set(id, (games.get(id) ?? 0) + minutes);
  return [...games].map(([id, minutes]) => ({ id, minutes })).sort((a, b) => b.minutes - a.minutes);
}

/** De la plus ancienne à la semaine en cours. */
export function weeks(stats: Stats, count: number, now = new Date()): Week[] {
  const current = monday(dayOf(now));
  const since = dayOf(new Date(stats.since * 1000));
  return Array.from({ length: count }, (_, i) => {
    const start = current - (count - 1 - i) * 7;
    const games = sum(stats.days, start, start + 7);
    return { start, games, minutes: games.reduce((total, g) => total + g.minutes, 0), known: start + 7 > since };
  });
}

export function month(stats: Stats, now = new Date()): Played[] {
  const today = dayOf(now);
  return sum(stats.days, today - now.getDate() + 1, today + 1);
}

/** « 21 déc. » */
export function shortDay(day: number): string {
  return new Date(day * DAY_MS).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}
