import { normalize } from "./format";
import type { Mail, Note, Notes } from "./mails";
import type { Spending } from "./spending";

/** Les mêmes noms que dans `notes.rs`. */
export type Payment = "paid" | "due" | "refund";
export type Delivery = "ordered" | "shipped" | "arriving" | "pickup" | "delivered";

/** Ce que l'app retient d'un mail d'achat ou de livraison, pour en garder l'historique. */
export type Entry = Pick<Mail, "id" | "from" | "address" | "subject" | "date" | "link"> & {
  amount: string | null;
  payment: Payment | null;
  recurring: boolean;
  /** Absents des mails lus avant la version 0.23. */
  period?: Period | null;
  service?: string | null;
  /** Prochain prélèvement écrit dans le mail. */
  next?: string | null;
  /** Type de dépense lu par l'IA. */
  spending?: Exclude<Spending, "subscriptions"> | null;
  order: string | null;
  parcel: string | null;
  delivery: Delivery | null;
  /** Jour prévu de la livraison : « AAAA-MM-JJ ». */
  day: string | null;
};
/** Le rythme d'un abonnement. « ended » : résilié. */
export type Period = "week" | "month" | "quarter" | "year" | "ended";
export type Ledger = Record<string, Entry>;

const DAY = 86_400;
/** De quoi comparer sur un an. */
const KEEP_DAYS = 400;

/** Ajoute à l'historique les mails lus par l'IA. Un mail relu ou reclassé remplace ce qui en était retenu. */
export function record(old: Ledger, mails: Mail[], notes: Notes, now = Date.now() / 1000): Ledger {
  const next = Object.fromEntries(Object.entries(old).filter(([, e]) => now - e.date < KEEP_DAYS * DAY));
  for (const mail of mails) {
    const note = notes[mail.id];
    if (!note || note.payment === undefined) continue;
    delete next[mail.id];
    const entry = entryOf(mail, note);
    if (entry) next[mail.id] = entry;
  }
  return next;
}

/** `null` quand le mail ne parle ni d'argent, ni de colis, ni d'un abonnement qui s'arrête. */
export function entryOf({ id, from, address, subject, date, link }: Mail, note: Note): Entry | null {
  if (!note.payment && !note.delivery && note.period !== "ended") return null;
  return {
      id, from, address, subject, date, link,
      amount: note.amount, payment: note.payment ?? null, recurring: note.recurring ?? false,
      period: note.period ?? null, service: note.service ?? null, next: note.next ?? (note.payment === "due" ? note.deadline : null), spending: note.spending ?? null,
      order: note.order, parcel: note.parcel, delivery: note.delivery ?? null,
      day: note.delivery ? (note.date ?? note.tasks?.find((t) => t.kind === "parcel")?.day ?? null) : null,
  }; // prettier-ignore
}

const CURRENCIES: [RegExp, string][] = [
  [/€|\beur(os?)?\b/i, "EUR"],
  [/£|\bgbp\b/i, "GBP"],
  [/\bchf\b/i, "CHF"],
  [/\bcad\b|ca\$/i, "CAD"],
  [/\$|\busd\b/i, "USD"],
];

/** « 1 029,99 € », « €29.99 » ou « 1,029.99 USD ». Une monnaie inconnue n'est pas comptée. */
export function readAmount(text: string): { value: number; currency: string } | null {
  const currency = CURRENCIES.find(([sign]) => sign.test(text))?.[1];
  const digits = /\d[\d\s.,'’]*/.exec(text)?.[0].replace(/[\s'’]/g, "").replace(/[.,]$/, "");
  if (!currency || !digits) return null;
  // Le dernier signe suivi d'un ou deux chiffres sépare les centimes, les autres séparent les milliers.
  const cents = /[.,](\d{1,2})$/.exec(digits);
  const whole = (cents ? digits.slice(0, cents.index) : digits).replace(/[.,]/g, "");
  const value = Number(`${whole}.${cents?.[1] ?? 0}`);
  return Number.isFinite(value) && value > 0 ? { value, currency } : null;
}

const MEAL = /\b(deliveroo|uber ?eats|just ?eat|takeaway|too ?good ?to ?go|domino'?s|pizza hut|burger king|mc ?do(?:nald'?s?)?|kfc|sushi ?shop|frichti|eatsalad|o'?tacos)\b/;

/** Un repas livré : il arrive dans l'heure, et presque jamais avec un mail qui le confirme. */
export const isMeal = ({ from, address, subject }: Pick<Mail, "from" | "address" | "subject">) => MEAL.test(normalize(`${from} ${address} ${subject}`).replace(/’/g, "'"));

export type Expense = { entry: Entry; /** Tous les mails qui parlent de ce paiement. */ ids: string[]; value: number; currency: string; payment: Payment; recurring: boolean };

/** Une commande, sa facture et son expédition parlent du même argent : il n'est compté qu'une fois. */
export function expenses(ledger: Ledger): Expense[] {
  const counted: Expense[] = [];
  for (const entry of Object.values(ledger).sort((a, b) => a.date - b.date)) {
    const amount = entry.payment && entry.amount ? readAmount(entry.amount) : null;
    if (!amount || !entry.payment) continue;
    const refund = entry.payment === "refund";
    const known = counted.find((e) => {
      if ((e.payment === "refund") !== refund || e.currency !== amount.currency) return false;
      if (entry.order && e.entry.order) return entry.order === e.entry.order;
      const near = entry.date - e.entry.date < 20 * DAY;
      return near && e.value === amount.value && e.entry.address.toLowerCase() === entry.address.toLowerCase();
    });
    if (!known) counted.push({ entry, ids: [entry.id], ...amount, payment: entry.payment, recurring: entry.recurring });
    else {
      known.ids.push(entry.id);
      // « À payer » devient « payé ». Le premier mail garde sa date.
      if (entry.payment === "paid") known.payment = "paid";
      known.recurring ||= entry.recurring;
    }
  }
  return counted.reverse();
}

const monthOf = (seconds: number) => new Date(seconds * 1000).toLocaleDateString("sv-SE").slice(0, 7);

export type Month = {
  /** Dépensé moins remboursé, par monnaie, la plus utilisée d'abord. */
  totals: { currency: string; value: number }[];
  shops: { name: string; value: number; currency: string }[];
  due: number;
  list: Expense[];
};

export function month(all: Expense[], date = new Date()): Month {
  const list = all.filter((e) => monthOf(e.entry.date) === monthOf(date.getTime() / 1000));
  const sums = (key: (e: Expense) => string) => {
    const map = new Map<string, number>();
    for (const e of list) map.set(key(e), (map.get(key(e)) ?? 0) + (e.payment === "refund" ? -e.value : e.value));
    return [...map].sort((a, b) => b[1] - a[1]);
  };
  const uses = (currency: string) => list.filter((e) => e.currency === currency).length;
  return {
    totals: sums((e) => e.currency).map(([currency, value]) => ({ currency, value })).sort((a, b) => uses(b.currency) - uses(a.currency)),
    shops: sums((e) => `${e.currency}${e.entry.from}`).map(([key, value]) => ({ name: key.slice(3), currency: key.slice(0, 3), value })).filter((s) => s.value > 0),
    due: list.filter((e) => e.payment === "due").length,
    list,
  };
}

export type Settled = { arrived: Set<string>; paid: Set<string> };

/** Les mails dont le colis est arrivé ou dont la somme est payée, même si c'est un autre mail qui le dit. */
export function settledMails(ledger: Ledger, received: Record<string, true>, now = new Date()): Settled {
  return {
    arrived: new Set(grouped(ledger, received, now).filter((p) => p.received).flatMap((p) => p.ids)),
    paid: new Set(expenses(ledger).filter((e) => e.payment === "paid").flatMap((e) => e.ids)),
  };
}

export const STEPS: Delivery[] = ["ordered", "shipped", "arriving", "delivered"];
export type Parcel = { ids: string[]; name: string; address: string; subject: string; state: Delivery; day: string | null; number: string | null; last: Entry; received: boolean; /** Annoncé en livraison il y a plusieurs jours, sans autre nouvelle. */ presumed: boolean };

const CARRIER = /colissimo|la ?poste|chronopost|dhl|ups|dpd|gls|mondial ?relay|fedex|relais ?colis|colis ?prive|point ?relais|suivi/;

/** Les mails d'un même colis réunis. */
function grouped(ledger: Ledger, received: Record<string, true>, now: Date): Parcel[] {
  const groups: Entry[][] = [];
  for (const entry of Object.values(ledger).filter((e) => e.delivery && !isMeal(e)).sort((a, b) => a.date - b.date)) {
    const same = groups.find((g) => {
      const shared = (key: "parcel" | "order") => entry[key] !== null && g.some((e) => e[key] === entry[key]);
      if (shared("parcel") || shared("order")) return true;
      const last = g[g.length - 1];
      // Sans numéro commun, le même expéditeur dans les deux semaines, si rien ne dit le contraire.
      const conflict = (["parcel", "order"] as const).some((key) => entry[key] !== null && g.some((e) => e[key] !== null));
      return !conflict && last.delivery !== "delivered" && entry.delivery !== "ordered" && last.address.toLowerCase() === entry.address.toLowerCase() && entry.date - last.date < 14 * DAY;
    });
    if (same) same.push(entry);
    else groups.push([entry]);
  }
  const dayOf = (date: Date) => date.toLocaleDateString("sv-SE");
  const before = (days: number) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
  return groups
    .map((g): Parcel => {
      const last = g[g.length - 1];
      const shop = g.find((e) => !CARRIER.test(normalize(`${e.from} ${e.address}`))) ?? g[0];
      const day = [...g].reverse().find((e) => e.day)?.day ?? null;
      const sure = g.some((e) => received[e.id]) || last.delivery === "delivered";
      const presumed = !sure && last.delivery === "arriving" && (day ?? dayOf(new Date(last.date * 1000))) < before(1);
      return {
        presumed, ids: g.map((e) => e.id), name: shop.from, address: shop.address, subject: shop.subject, last, day,
        state: last.delivery!, number: [...g].reverse().find((e) => e.parcel)?.parcel ?? null,
        received: sure || presumed,
      }; // prettier-ignore
    });
}

export function parcels(ledger: Ledger, received: Record<string, true>, now = new Date()): Parcel[] {
  const lately = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7).toLocaleDateString("sv-SE");
  return grouped(ledger, received, now)
    .filter((p) => {
      const age = now.getTime() / 1000 - p.last.date;
      // Un colis reçu reste quelques jours. Un suivi muet, ou une date dépassée depuis une semaine, est oublié.
      if (p.received) return age < 5 * DAY;
      return p.day !== null ? p.day >= lately : age < 21 * DAY;
    })
    .sort((a, b) => Number(a.received) - Number(b.received) || (a.day ?? "9999").localeCompare(b.day ?? "9999") || b.last.date - a.last.date);
}
