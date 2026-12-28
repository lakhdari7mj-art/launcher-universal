import { localDay } from "./planning";
import { load, store } from "./storage";

/** Une recherche de mails plus vieux que la boîte. En secondes depuis 1970. */
export type Search = { key: string; from: number; to: number; subscriptions: boolean };

const DAY = 86_400;
/** La boîte montre deux semaines : un jour de plus évite un trou. */
const INBOX_DAYS = 13;
/** De quoi voir un abonnement payé une fois par an. */
const YEAR_DAYS = 400;

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
export const monthKey = (date: Date) => localDay(date).slice(0, 7);

/** Les achats d'un mois entier, à partir du 1er. Jusqu'à maintenant : la boîte ne montre ni les mails archivés, ni plus de 40 mails. */
export function monthSearch(date: Date, now = new Date()): Search {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return { key: monthKey(date), from: seconds(first), to: Math.min(seconds(end), seconds(now)), subscriptions: false };
}

/** Ce qu'il reste à chercher : le mois en cours une fois par jour, les abonnements une seule fois. */
export function wanted(done: Record<string, string>, now: Date): Search[] {
  const month = monthSearch(now, now);
  const first = seconds(new Date(now.getFullYear(), now.getMonth(), 1));
  const subs: Search = { key: "subs", from: seconds(now) - YEAR_DAYS * DAY, to: Math.min(first, seconds(now) - INBOX_DAYS * DAY), subscriptions: true };
  return [...(done[month.key] !== localDay(now) && month.from < month.to ? [month] : []), ...(done.subs ? [] : [subs])];
}

/** Note qu'une recherche est finie, et rend toutes celles qui le sont. */
export function found(key: string): Record<string, string> {
  const next = { ...load<Record<string, string>>("mail-searches", {}), [key]: localDay(new Date()) };
  store("mail-searches", next);
  return next;
}
