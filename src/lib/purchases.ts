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
  /** Le marchand payé, quand le mail le nomme. */
  shop?: string | null;
  /** Version de la lecture : un mail lu par une version d'avant est relu. */
  version?: number;
  /** Type de dépense lu par l'IA. */
  spending?: Exclude<Spending, "subscriptions"> | null;
  order: string | null;
  parcel: string | null;
  /** « cancelled » : son colis ne viendra pas. « returned » : renvoyé, donc déjà reçu. */
  delivery: Delivery | "cancelled" | "returned" | null;
  /** Jour prévu de la livraison : « AAAA-MM-JJ ». */
  day: string | null;
};
/** Le rythme d'un abonnement. « ended » : résilié. */
export type Period = "week" | "month" | "quarter" | "year" | "ended";
export type Ledger = Record<string, Entry>;

const DAY = 86_400;
/** De quoi comparer sur un an. */
const KEEP_DAYS = 400;

/** Gmail donne un autre numéro au même mail selon le dossier : son lien, lui, ne change pas. */
export const sameMail = (a: Pick<Mail, "link">, b: Pick<Mail, "link">) => a.link.includes("rfc822msgid") && a.link === b.link;

/** Ajoute à l'historique les mails lus par l'IA. Un mail relu ou reclassé remplace ce qui en était retenu. */
export function record(old: Ledger, mails: Mail[], notes: Notes, now = Date.now() / 1000): Ledger {
  const next = Object.fromEntries(Object.entries(old).filter(([, e]) => now - e.date < KEEP_DAYS * DAY));
  for (const mail of mails) {
    const note = notes[mail.id];
    if (!note || note.payment === undefined) continue;
    delete next[mail.id];
    for (const e of Object.values(next)) if (sameMail(e, mail)) delete next[e.id];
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
      period: note.period ?? null, service: note.service ?? null, next: note.next ?? (note.payment === "due" ? note.deadline : null), spending: note.spending ?? null, shop: note.shop ?? null, version: note.version,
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

/** Au-delà, ce n'est pas une dépense mais un numéro mal lu. La même limite que dans `reading.rs`. */
const TOO_MUCH = 100_000;

/** « 1 029,99 € », « €29.99 » ou « 1,029.99 USD ». Une monnaie inconnue n'est pas comptée. */
export function readAmount(text: string): { value: number; currency: string } | null {
  const currency = CURRENCIES.find(([sign]) => sign.test(text))?.[1];
  const digits = /\d[\d\s.,'’]*/.exec(text)?.[0].replace(/[\s'’]/g, "").replace(/[.,]$/, "");
  if (!currency || !digits) return null;
  // Le dernier signe suivi d'un ou deux chiffres sépare les centimes, les autres séparent les milliers.
  const cents = /[.,](\d{1,2})$/.exec(digits);
  const whole = (cents ? digits.slice(0, cents.index) : digits).replace(/[.,]/g, "");
  const value = Number(`${whole}.${cents?.[1] ?? 0}`);
  return Number.isFinite(value) && value > 0 && value < TOO_MUCH ? { value, currency } : null;
}

const MEAL = /\b(deliveroo|uber ?eats|just ?eat|takeaway|too ?good ?to ?go|domino'?s|pizza hut|burger king|mc ?do(?:nald'?s?)?|kfc|sushi ?shop|frichti|eatsalad|o'?tacos)\b/;

/** Un repas livré : il arrive dans l'heure, et presque jamais avec un mail qui le confirme. */
export const isMeal = ({ from, address, subject }: Pick<Mail, "from" | "address" | "subject">) => MEAL.test(normalize(`${from} ${address} ${subject}`).replace(/’/g, "'"));

/** Ils encaissent pour un marchand, qui envoie souvent son propre mail. */
const PROCESSOR = /\b(paypal|klarna|alma|scalapay|stripe|sumup|paddle|fastspring|xsolla)\b/;
const isProcessor = (e: Entry) => PROCESSOR.test(normalize(e.address.split("@").at(-1) ?? ""));

/** Le reçu du payeur et le mail du marchand parlent-ils du même achat ? */
function samePurchase(a: Entry, b: Entry, sameAmount: boolean): boolean {
  if (isProcessor(a) === isProcessor(b)) return false;
  const [payer, seller] = isProcessor(a) ? [a, b] : [b, a];
  const days = Math.abs(a.date - b.date) / DAY;
  const words = (text: string) => normalize(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(ltd|sas|sarl|inc|gmbh|com|www|mail|info|contact|noreply|reply|service|group|store|shop|boutique|france|europe|the)$/.test(w));
  const names = words(`${seller.from} ${seller.address.split("@").at(-1)} ${seller.shop ?? ""}`);
  const named = words(payer.shop ?? payer.subject).some((w) => names.includes(w));
  // Le nom légal diffère parfois de l'enseigne : au centime près et le même jour, c'est quand même le même achat.
  return sameAmount ? days <= (named ? 5 : 1) : named && days <= 1;
}

/** PayPal écrit parfois deux fois pour un seul paiement : l'autorisation, puis le reçu. */
const samePayer = (a: Entry, b: Entry) => (a.order && b.order ? a.order === b.order : a.amount === b.amount && (a.shop ?? "") === (b.shop ?? "") && Math.abs(a.date - b.date) < 2 * DAY);

export type Expense = { entry: Entry; /** Tous les mails qui parlent de ce paiement. */ ids: string[]; value: number; currency: string; payment: Payment; recurring: boolean; /** Le reçu PayPal ou Klarna déjà réuni au mail du marchand. */ payer?: Entry };

/** Une commande, sa facture et son expédition parlent du même argent : il n'est compté qu'une fois. */
export function expenses(ledger: Ledger): Expense[] {
  const counted: Expense[] = [];
  for (const entry of Object.values(ledger).sort((a, b) => a.date - b.date)) {
    const amount = entry.payment && entry.amount ? readAmount(entry.amount) : null;
    if (!amount || !entry.payment) continue;
    const refund = entry.payment === "refund";
    const known = counted.find((e) => {
      if ((e.payment === "refund") !== refund) return false;
      const same = e.currency === amount.currency && e.value === amount.value;
      // Payé dans une autre monnaie que le prix affiché : PayPal convertit.
      if (e.payer && isProcessor(entry)) return samePayer(entry, e.payer);
      if (isProcessor(entry) !== isProcessor(e.entry)) return !e.payer && (same || e.currency !== amount.currency) && samePurchase(entry, e.entry, same);
      if (e.currency !== amount.currency) return false;
      if (entry.order && e.entry.order) return entry.order === e.entry.order;
      // Une facture puis son paiement peuvent être loin, deux paiements du même prix sont deux achats.
      const settles = e.payment === "due" || entry.payment === "due";
      const near = entry.date - e.entry.date < (settles ? 20 : 5) * DAY;
      const shops = !entry.shop || !e.entry.shop || normalize(entry.shop) === normalize(e.entry.shop);
      return near && shops && same && e.entry.address.toLowerCase() === entry.address.toLowerCase();
    });
    if (!known) counted.push({ entry, ids: [entry.id], ...amount, payment: entry.payment, recurring: entry.recurring });
    else {
      known.ids.push(entry.id);
      // « À payer » devient « payé ». Le premier mail garde sa date.
      if (entry.payment === "paid") known.payment = "paid";
      known.recurring ||= entry.recurring;
      if (isProcessor(entry) !== isProcessor(known.entry)) {
        // Un reçu ne paie qu'un seul achat.
        known.payer ??= isProcessor(entry) ? entry : known.entry;
        // Le mail du marchand dit mieux ce qui a été acheté, celui du payeur ce qui a été débité.
        if (isProcessor(known.entry)) known.entry = entry;
        if (amount.currency === "EUR" && known.currency !== "EUR") Object.assign(known, amount);
      }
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
export type Parcel = { ids: string[]; name: string; address: string; subject: string; state: Delivery; day: string | null; number: string | null; last: Entry; received: boolean; /** La date est passée ou le suivi est muet : sans doute arrivé, à confirmer. */ presumed: boolean };

const CARRIER = /colissimo|la ?poste|chronopost|dhl|ups|dpd|gls|mondial ?relay|fedex|relais ?colis|colis ?prive|point ?relais|suivi/;

/** Le nom du site, sans son sous-domaine : une boutique confirme, expédie et livre avec des adresses différentes. */
function siteOf(address: string): string {
  const parts = address.toLowerCase().split("@").at(-1)!.split(".").slice(0, -1);
  const name = parts.at(-1) ?? "";
  return /^(com?|org|net)$/.test(name) ? (parts.at(-2) ?? name) : name;
}
const isCarrier = (e: Entry) => CARRIER.test(normalize(`${e.from} ${e.address}`));
const numbersOf = (e: Entry) => [e.order, e.parcel].flatMap((n) => (n ? [n.replace(/[^a-z0-9]/gi, "").toLowerCase()] : []));
/** Les mots du produit : « Commandé : « Lampe pliante… » » et « Livré : « Lampe pliante… » » en partagent. */
const productOf = (e: Entry) => normalize(/[«“"](.+?)[»”"]/.exec(e.subject)?.[1] ?? "").split(/[^a-z0-9]+/).filter((w) => w.length > 2);
/** Au-delà, deux mails d'une même boutique parlent sans doute de deux achats. */
const SAME_PARCEL = 21 * DAY;
/** Sans nouvelles depuis tout ce temps, un colis est sans doute arrivé. */
const SILENT = 14 * DAY;

const numbersMatch = (groups: Entry[][], numbers: string[]) => groups.some((g) => g.some((e) => numbersOf(e).some((n) => numbers.includes(n))));

/** Le colis dont parle ce mail, quand aucun numéro ne le dit. */
function likely(entry: Entry, groups: Entry[][]): Entry[] | undefined {
  const product = productOf(entry);
  const open = groups.filter((g) => {
    const last = g[g.length - 1];
    const conflict = (["parcel", "order"] as const).some((key) => entry[key] !== null && g.some((e) => e[key] !== null));
    return !conflict && entry.date - last.date < SAME_PARCEL && (last.delivery !== "delivered" || entry.date - last.date < DAY);
  });
  const shared = (g: Entry[]) => product.length > 0 && g.some((e) => productOf(e).some((w) => product.includes(w)));
  const differs = (g: Entry[]) => product.length > 0 && !shared(g) && g.some((e) => productOf(e).length > 0);
  const here = open.filter((g) => g.some((e) => siteOf(e.address) === siteOf(entry.address)) && !differs(g));
  const named = here.filter(shared);
  if (named.length) return named.at(-1);
  // Deux confirmations le même jour, ou pour la même date de livraison : la commande et son paiement, sauf si les sommes diffèrent.
  if (entry.delivery === "ordered") return here.findLast((g) => (entry.date - g[0].date < DAY || (entry.day !== null && g.some((e) => e.day === entry.day))) && (!entry.amount || g.every((e) => !e.amount || e.amount === entry.amount)));
  if (here.length) return here.at(-1);
  // Un transporteur ne nomme pas toujours la boutique : s'il n'y a qu'un colis attendu, et pour le même jour, c'est lui.
  if (!isCarrier(entry)) return undefined;
  const otherDay = (g: Entry[]) => entry.day !== null && g.some((e) => e.day !== null) && !g.some((e) => e.day === entry.day);
  const waiting = open.filter((g) => !g.some(isCarrier) && !otherDay(g) && g[g.length - 1].delivery !== "delivered");
  return waiting.length === 1 ? waiting[0] : undefined;
}

/** Les mails d'un même colis réunis. */
function grouped(ledger: Ledger, received: Record<string, true>, now: Date): Parcel[] {
  let groups: Entry[][] = [];
  for (const entry of Object.values(ledger).filter((e) => e.delivery && !isMeal(e)).sort((a, b) => a.date - b.date)) {
    const numbers = numbersOf(entry);
    const same = groups.filter((g) => numbersMatch([g], numbers));
    const guess = same.length ? undefined : likely(entry, groups);
    if (guess) same.push(guess);
    // Un retour ne dit rien d'un colis attendu, sauf si son numéro désigne une commande : elle était donc arrivée.
    if (entry.delivery === "returned" && !numbersMatch(same, numbers)) continue;
    // Un mail qui donne la commande et le suivi réunit ce qui était séparé.
    const [first, ...rest] = same;
    if (!first) groups.push([entry]);
    else {
      first.push(...rest.flat(), entry);
      first.sort((a, b) => a.date - b.date);
      groups = groups.filter((g) => !rest.includes(g));
    }
  }
  const dayOf = (date: Date) => date.toLocaleDateString("sv-SE");
  const before = (days: number) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
  return groups
    .filter((g) => !g.some((e) => e.delivery === "cancelled"))
    .map((g): Parcel => {
      const last = g[g.length - 1];
      const shop = g.find((e) => !isCarrier(e)) ?? g[0];
      // Le jour d'envoi du mail n'est une livraison que s'il annonce une livraison en cours.
      const day = [...g].reverse().find((e) => e.day && (e.delivery === "arriving" || e.delivery === "pickup" || e.day > dayOf(new Date(e.date * 1000))))?.day ?? null;
      // Livré, sauf si un autre numéro de suivi est parti ensuite : la commande est en plusieurs colis.
      const done = g.findLast((e, i) => (e.delivery === "delivered" || e.delivery === "returned") && !g.slice(i + 1).some((l) => l.delivery !== "ordered" && l.parcel && e.parcel && l.parcel !== e.parcel));
      // Une facture ou une confirmation tardive ne ramène pas en arrière un colis déjà parti.
      const step = done ?? g.findLast((e) => e.delivery !== "ordered") ?? last;
      const sure = !!done || g.some((e) => received[e.id]);
      const sent = dayOf(new Date(last.date * 1000));
      const presumed = !sure && (step.delivery === "arriving" ? (day ?? sent) < before(1) : day !== null ? day < before(2) : now.getTime() / 1000 - last.date > SILENT);
      return {
        presumed, ids: g.map((e) => e.id), name: shop.from, address: shop.address, subject: shop.subject, last, day,
        state: step.delivery === "returned" ? "delivered" : (step.delivery as Delivery), number: g.findLast((e) => e.parcel)?.parcel ?? null,
        received: sure || presumed,
      }; // prettier-ignore
    });
}

export function parcels(ledger: Ledger, received: Record<string, true>, now = new Date()): Parcel[] {
  const lately = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 10).toLocaleDateString("sv-SE");
  return grouped(ledger, received, now)
    .filter((p) => {
      const age = now.getTime() / 1000 - p.last.date;
      // Un colis reçu reste quelques jours. Un colis sans doute reçu attend un peu plus longtemps d'être confirmé.
      if (p.received && !p.presumed) return age < 5 * DAY;
      return p.day !== null ? p.day >= lately : age < 21 * DAY;
    })
    .sort((a, b) => Number(a.received) - Number(b.received) || (a.day ?? "9999").localeCompare(b.day ?? "9999") || b.last.date - a.last.date);
}
