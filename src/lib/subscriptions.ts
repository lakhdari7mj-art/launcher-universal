import { normalize } from "./format";
import { localDay } from "./planning";
import { spendingOf } from "./spending";
import { expenses, readAmount, type Entry, type Ledger, type Period } from "./purchases";

export type Rhythm = Exclude<Period, "ended">;

/** Un abonnement ajouté à la main, pour ce que les mails ne disent pas. */
export type Manual = { id: string; name: string; value: number; currency: string; period: Rhythm; day: string };

export type Subscription = {
  key: string;
  name: string;
  value: number;
  currency: string;
  period: Rhythm;
  /** Le rythme n'est écrit nulle part : il est déduit des dates, ou supposé mensuel. */
  guessed: boolean;
  /** Jour connu à partir duquel compter les suivants. */
  base: string;
  /** Vrai si ce jour est écrit dans un mail ou donné à la main, et encore à venir. */
  stated: boolean;
  /** Les prélèvements déjà vus, du plus récent au plus ancien. */
  past: Entry[];
  manual: boolean;
  /** Plus de nouvelles depuis longtemps : peut-être arrêté. */
  silent: boolean;
};

const DAY = 86_400_000;
const LENGTH: Record<Rhythm, number> = { week: 7, month: 30, quarter: 91, year: 365 };
const noon = (day: string) => new Date(`${day}T12:00`);

/** Le même jour, un ou plusieurs rythmes plus loin. Le 31 devient le dernier jour d'un mois plus court. */
export function shift(day: string, period: Rhythm, times: number): string {
  const date = noon(day);
  if (period === "week") return localDay(new Date(date.getTime() + times * 7 * DAY));
  const months = times * { month: 1, quarter: 3, year: 12 }[period];
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return localDay(new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), last), 12));
}

/** Le nom utile : « Abonnement Netflix Premium » et « Netflix » parlent de la même chose. */
const plain = (name: string) => normalize(name).replace(/\b(abonnement|subscription|premium|standard|mensuel|annuel|inc|sas|sa|team|equipe|facture)\b/g, "").replace(/[^a-z0-9]/g, "");

function rhythm(entries: Entry[]): { period: Rhythm; guessed: boolean } {
  const written = entries.find((e) => e.period && e.period !== "ended")?.period as Rhythm | undefined;
  if (written) return { period: written, guessed: false };
  const gaps = entries.slice(1).map((e, i) => (entries[i].date - e.date) / 86_400).filter((g) => g > 5);
  const gap = gaps.length ? Math.min(...gaps) : 30;
  const period = (Object.keys(LENGTH) as Rhythm[]).reduce((best, p) => (Math.abs(LENGTH[p] - gap) < Math.abs(LENGTH[best] - gap) ? p : best), "month");
  return { period, guessed: true };
}

/** Un abonnement par service. `hidden` : ceux que la personne a retirés. */
export function subscriptions(ledger: Ledger, manual: Manual[] = [], hidden: Record<string, true> = {}, now = new Date()): Subscription[] {
  const today = localDay(now);
  const groups: Entry[][] = [];
  const ended: Entry[] = [];
  const same = (a: Entry, b: Entry) => {
    if (a.address.toLowerCase() !== b.address.toLowerCase()) return false;
    const [x, y] = [plain(a.service ?? ""), plain(b.service ?? "")];
    // Un même expéditeur peut encaisser plusieurs services, comme Apple ou Google.
    return !x || !y ? !a.amount || !b.amount || a.amount === b.amount || (!x && !y) : x.includes(y) || y.includes(x);
  };
  // Le reçu PayPal d'un abonnement déjà annoncé par son service n'en est pas un deuxième.
  const doubles = new Set(expenses(ledger).filter((e) => e.payer).flatMap((e) => [e.payer!.id]));
  for (const entry of Object.values(ledger).filter((e) => !doubles.has(e.id)).sort((a, b) => b.date - a.date)) {
    if (entry.period === "ended") ended.push(entry);
    // Une assurance ou une mutuelle a sa propre catégorie dans les dépenses : ce n'est pas un abonnement qu'on choisit.
    else if (spendingOf({ entry, recurring: true }) === "insurance") continue;
    else if (entry.recurring && entry.payment && entry.payment !== "refund" && entry.amount && readAmount(entry.amount)) {
      const group = groups.find((g) => same(g[0], entry));
      if (group) group.push(entry);
      else groups.push([entry]);
    }
  }
  const found = groups.flatMap((past): Subscription[] => {
    const [last] = past;
    if (ended.some((e) => e.date >= last.date && same(e, last))) return [];
    const { period, guessed } = rhythm(past);
    const written = past.map((e) => e.next).filter((d): d is string => !!d).sort().at(-1);
    const sent = localDay(new Date(last.date * 1000));
    const base = written && written >= sent ? written : sent;
    const age = (now.getTime() - noon(base).getTime()) / DAY;
    return [{
      key: `${last.address.toLowerCase()} ${plain(last.service ?? "")}`, name: last.service ?? last.from, ...readAmount(last.amount!)!, period, guessed, base,
      stated: base === written && base >= today, past, manual: false, silent: age > LENGTH[period] * 1.5 + 20,
    }]; // prettier-ignore
  });
  const added = manual.map((m): Subscription => ({ key: m.id, name: m.name, value: m.value, currency: m.currency, period: m.period, guessed: false, base: m.day, stated: true, past: [], manual: true, silent: false }));
  return [...found, ...added].filter((s) => !hidden[s.key]).sort((a, b) => next(a, today).localeCompare(next(b, today)));
}

/** Le prochain prélèvement, aujourd'hui compris. */
export function next(sub: Subscription, today = localDay(new Date())): string {
  let day = sub.base;
  for (let i = 1; day < today && i < 600; i++) day = shift(sub.base, sub.period, i);
  return day;
}

export type Charge = { day: string; sub: Subscription; /** `paid` : vu dans un mail. `sure` : date écrite ou donnée. `likely` : calculée. */ state: "paid" | "sure" | "likely" };

/** Les prélèvements entre deux jours compris : ceux déjà vus, puis ceux à venir. */
export function charges(subs: Subscription[], from: string, to: string, now = new Date()): Charge[] {
  const today = localDay(now);
  const all: Charge[] = [];
  for (const sub of subs) {
    const seen = new Set<string>();
    for (const e of sub.past) {
      // « Tu seras prélevé le 31 » annonce un prélèvement, il n'a pas encore eu lieu.
      if (e.payment === "due" && !e.next) continue;
      if (e.next && e.next > today && (noon(e.next).getTime() / 1000 - e.date) / 86_400 < Math.min(20, LENGTH[sub.period] * 0.6)) continue;
      const day = e.next && e.next <= today && Math.abs(noon(e.next).getTime() / 1000 - e.date) < 10 * 86_400 ? e.next : localDay(new Date(e.date * 1000));
      // Une facture et son reçu, à quelques jours près, sont le même prélèvement.
      const twin = [...seen].some((d) => Math.abs(noon(d).getTime() - noon(day).getTime()) < Math.min(10, LENGTH[sub.period] / 2) * DAY);
      if (day > today || twin) continue;
      seen.add(day);
      all.push({ day, sub, state: "paid" });
    }
    if (sub.silent) continue;
    for (let i = 0; i < 600; i++) {
      const day = shift(sub.base, sub.period, i);
      if (day > to) break;
      if (day < today || seen.has(day)) continue;
      all.push({ day, sub, state: sub.manual || (i === 0 && sub.stated) ? "sure" : "likely" });
    }
  }
  return all.filter((c) => c.day >= from && c.day <= to).sort((a, b) => a.day.localeCompare(b.day));
}

/** Ce que coûtent les abonnements en un mois, par monnaie. */
export function monthly(subs: Subscription[]): { currency: string; value: number }[] {
  const totals = new Map<string, number>();
  for (const s of subs.filter((s) => !s.silent)) totals.set(s.currency, (totals.get(s.currency) ?? 0) + s.value * { week: 52 / 12, month: 1, quarter: 1 / 3, year: 1 / 12 }[s.period]);
  return [...totals].map(([currency, value]) => ({ currency, value })).sort((a, b) => b.value - a.value);
}
