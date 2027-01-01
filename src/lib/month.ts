import type { Moment } from "./agenda";
import { localDay, type Task } from "./planning";
import type { Charge } from "./subscriptions";

export const WEEK = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

/** Les jours à montrer pour un mois : des semaines entières, du lundi au dimanche. */
export function monthDays(first: Date): string[] {
  const [year, month] = [first.getFullYear(), first.getMonth()];
  const before = (new Date(year, month, 1).getDay() + 6) % 7;
  const weeks = Math.ceil((before + new Date(year, month + 1, 0).getDate()) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => localDay(new Date(year, month, i - before + 1, 12)));
}

export const inMonth = (day: string, first: Date) => day.slice(0, 7) === localDay(first).slice(0, 7);

export const addDays = (day: string, days: number) => {
  const [year, month, date] = day.split("-").map(Number);
  return localDay(new Date(year, month - 1, date + days, 12));
};

/** Mois entre deux jours : 1 pour le mois d'après. */
export const monthsBetween = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

export type DayItems = { moments: Moment[]; tasks: Task[]; charges: Charge[] };

/** Ce qui tombe chaque jour. Une facture à payer du même service remplace son prélèvement. */
export function byDay(days: string[], moments: Moment[], tasks: Task[], charges: Charge[]): Map<string, DayItems> {
  const all = new Map(days.map((day): [string, DayItems] => [day, { moments: [], tasks: [], charges: [] }]));
  for (const m of moments) all.get(m.day)?.moments.push(m);
  for (const t of tasks) if (t.day) all.get(t.day)?.tasks.push(t);
  for (const c of charges) {
    const items = all.get(c.day);
    const senders = new Set(c.sub.past.map((e) => e.address.toLowerCase()));
    if (items && !items.tasks.some((t) => t.kind === "payment" && senders.has(t.mail.address.toLowerCase()))) items.charges.push(c);
  }
  return all;
}
