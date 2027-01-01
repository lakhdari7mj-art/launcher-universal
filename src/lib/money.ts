import { formatPrice, normalize } from "./format";
import type { Answer, Amount } from "./questions";
import { monthKey } from "./older";
import { localDay } from "./planning";
import { expenses, type Expense, type Ledger } from "./purchases";
import { isGameSeller } from "./sorting";
import { SPENDING_NAMES, spendingOf, type Spending } from "./spending";

/**
 * « Combien j'ai dépensé en jeux ce mois-ci ? » : la réponse est une addition, pas un texte à deviner.
 * Elle vient des mêmes paiements que la page Budget. `null` dès qu'un mot n'est pas compris : l'IA cherche alors dans les mails.
 */

/** Des jours compris, « AAAA-MM-JJ ». */
export type Period = { from: string; to: string };
export type MoneyQuestion = Period & { spendings: Spending[]; shop: string; /** La question ne donnait pas de période. */ assumed: boolean };

const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const plain = (text: string) => normalize(text).replace(/[’`]/g, "'").replace(/[?!.…«»"]/g, " ").replace(/\s+/g, " ").trim();

/** La période dite dans une question, et la question sans elle. */
export function periodIn(question: string, now = new Date()): { period: Period | null; rest: string } {
  const text = plain(question);
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const monday = d - ((now.getDay() + 6) % 7);
  const between = (from: Date, to: Date): Period => ({ from: localDay(from), to: localDay(to) });
  const cases: [RegExp, (found: RegExpExecArray) => Period | null][] = [
    [/\b(?:ces |les )?(\d{1,3}) derniers (jours|mois)\b/, ([, n, unit]) => between(unit === "mois" ? new Date(y, m - Number(n), d) : new Date(y, m, d - Number(n) + 1), now)],
    [/\b(?:ce mois(?:[- ]ci)?|(?:le )?mois en cours)\b/, () => between(new Date(y, m, 1), now)],
    [/\b(?:le )?mois (?:dernier|passe|precedent|d'avant)\b/, () => between(new Date(y, m - 1, 1), new Date(y, m, 0))],
    [/\b(?:cette semaine|(?:la )?semaine en cours)\b/, () => between(new Date(y, m, monday), now)],
    [/\b(?:la )?semaine (?:derniere|passee|precedente|d'avant)\b/, () => between(new Date(y, m, monday - 7), new Date(y, m, monday - 1))],
    [/\b(?:cette annee|(?:l')?annee en cours)\b/, () => between(new Date(y, 0, 1), now)],
    [/\b(?:l')?an(?:nee)? (?:derniere?|passee?|precedente)\b/, () => between(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31))],
    [/\baujourd'hui\b/, () => between(now, now)],
    [/\bhier\b/, () => between(new Date(y, m, d - 1), new Date(y, m, d - 1))],
    [
      new RegExp(`\\b(?:au mois (?:de |d')|en |de |d')?(${MONTHS.join("|")})(?: (20\\d\\d))?\\b`),
      ([, name, year]) => {
        const month = MONTHS.indexOf(name);
        // Sans année, le dernier mois de ce nom.
        const first = new Date(year ? Number(year) : month > m ? y - 1 : y, month, 1);
        const last = new Date(first.getFullYear(), month + 1, 0);
        return first > now ? null : between(first, last > now ? now : last);
      },
    ],
    [/\ben (20\d\d)\b/, ([, year]) => (Number(year) > y ? null : between(new Date(Number(year), 0, 1), Number(year) === y ? now : new Date(Number(year), 11, 31)))],
  ];
  for (const [pattern, days] of cases) {
    const found = pattern.exec(text);
    if (!found) continue;
    // « Le 12 décembre », « depuis le mois dernier » ou « entre » et « et » disent autre chose que le mois entier.
    if (/\b(?:depuis|avant|apres|entre|jusqu'?a?u?)\b/.test(text) || /\b(?:\d{1,2}|1er) $/.test(text.slice(0, found.index))) return { period: null, rest: text };
    return { period: days(found), rest: text.replace(found[0], " ").replace(/\s+/g, " ").trim() };
  }
  return { period: null, rest: text };
}

/** Vrai si la question demande une somme dépensée. « Combien de jeux » compte autre chose, « combien dois-je payer » aussi. */
export function asksForTotal(question: string): boolean {
  const text = plain(question);
  return (
    (/\b(?:combien|total|montant)\b/.test(text) || /^(?:mes|quelles? (?:sont|est|etaient) mes) depenses\b/.test(text)) &&
    /\b(?:depenses?|depensees?|paye|payee?s?|claque|achats?|achetee?s?|coute)\b/.test(text) &&
    !/\bcombien d(?:e |')(?!argent|sous|euros?|thunes?|fric)/.test(text) &&
    !/\b(?:dois|doit|devrai|reste|faut|a payer|vais|va|prochaine?s?)\b/.test(text)
  );
}

const KINDS: [Spending, RegExp][] = [
  ["games", /\b(?:jeux?(?: videos?)?|gaming)\b/],
  ["meals", /\b(?:repas|nourriture|bouffe|courses|livraisons? de repas)\b/],
  ["subscriptions", /\babonnements?\b/],
  ["transport", /\b(?:transports?|voyages?|deplacements?)\b/],
  ["bills", /\b(?:factures?|logement)\b/],
  ["insurance", /\b(?:assurances?|mutuelles?|sante)\b/],
  ["leisure", /\bloisirs?\b/],
  ["shopping", /\bshopping\b/],
];
const FILLERS = new Set(
  "combien j ai g jai je est ce que qu en de des du d le la les l un une pour sur chez dans a au aux mes mon ma moi me m c ca et total totale montant somme argent euro euros sous thune thunes fric tout toute toutes tous quel quelle quels quelles sont etait etaient deja depense depenses depensee depensees paye payes payee payees claque achat achats achete achetes achetee achetees coute fait stp svp mails mail dis peux tu dire video videos".split(" "),
);

export function moneyQuestion(question: string, now = new Date()): MoneyQuestion | null {
  if (!asksForTotal(question)) return null;
  const { period, rest } = periodIn(question, now);
  let left = rest;
  const spendings = KINDS.filter(([, words]) => {
    const said = words.test(left);
    left = left.replace(words, " ");
    return said;
  }).map(([name]) => name);
  const shop = left.split(/[^a-z0-9]+/).filter((w) => w && !FILLERS.has(w)).join(" ");
  if (/\b(?:depuis|avant|apres|entre|jusqu)\b/.test(shop)) return null;
  const month = { from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: localDay(now) };
  return { ...(period ?? month), spendings, shop, assumed: !period };
}

const dayOf = (e: Expense) => localDay(new Date(e.entry.date * 1000));
const nameOf = (e: Expense) => e.entry.shop ?? e.entry.from;
const long = (day: string, year: boolean) => {
  const date = new Date(`${day}T12:00`);
  const text = date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: year ? "numeric" : undefined });
  return text.replace(/^1 /, "1er ");
};

/** Les mois passés de cette période qui n'ont pas été lus en entier : leur total serait trop petit. */
export function unreadMonths({ from, to }: Period, searched: Record<string, string>, now = new Date()): string[] {
  const missing: string[] = [];
  for (let month = new Date(`${from.slice(0, 7)}-01T12:00`); localDay(month) <= to; month = new Date(month.getFullYear(), month.getMonth() + 1, 1, 12))
    if (monthKey(month) !== monthKey(now) && !searched[monthKey(month)]) missing.push(monthKey(month));
  return missing;
}

/** `searched` : les mois déjà lus en entier. `reading` : des mails attendent encore l'IA. */
export function moneyAnswer(question: string, ledger: Ledger, searched: Record<string, string>, reading: boolean, now = new Date()): Answer | null {
  const asked = moneyQuestion(question, now);
  return !asked || unreadMonths(asked, searched, now).length ? null : spent(asked, ledger, reading, now);
}

/** Les paiements d'une période, et leur total. `null` : ce marchand n'est dans aucun paiement. */
export function spent({ from, to, spendings, shop }: Omit<MoneyQuestion, "assumed">, ledger: Ledger, reading: boolean, now = new Date()): Answer | null {
  const all = expenses(ledger);
  const words = shop.split(" ").filter(Boolean);
  const about = (e: Expense) => {
    const known = normalize(`${e.entry.from} ${e.entry.address} ${e.entry.shop ?? ""} ${e.entry.service ?? ""}`).split(/[^a-z0-9]+/);
    return words.every((w) => known.includes(w));
  };
  // Un marchand inconnu est peut-être un objet, « mon vélo » : l'IA lira les mails.
  if (words.length && !all.some(about)) return null;
  const during = all.filter((e) => dayOf(e) >= from && dayOf(e) <= to && (!words.length || about(e)));
  const list = during.filter((e) => !spendings.length || spendings.includes(spendingOf(e)));
  const euros = list.filter((e) => e.currency === "EUR");
  const amounts = euros.map(
    (e): Amount => ({
      label: e.payment === "refund" ? `${nameOf(e)}, remboursé` : e.payment === "due" ? `${nameOf(e)}, à payer` : nameOf(e),
      value: e.payment === "refund" ? -e.value : e.value,
      repeated: false,
      source: { id: e.entry.id, from: e.entry.from, subject: e.entry.subject, date: e.entry.date, link: e.entry.link },
    }),
  );

  const year = from.slice(0, 4) !== String(now.getFullYear());
  const when = from === to ? `le ${long(from, year)}` : `du ${long(from, year && from.slice(0, 4) !== to.slice(0, 4))} au ${long(to, year)}`;
  const kinds = spendings.map((s) => SPENDING_NAMES[s]).join(" et ");
  const notes = [`${kinds ? `${kinds}, ${when}` : when[0].toUpperCase() + when.slice(1)}, d’après les paiements trouvés dans tes mails.`];
  const others = list.filter((e) => e.currency !== "EUR" && e.payment !== "refund");
  if (others.length) notes.push(`Et aussi ${others.map((e) => `${formatPrice(e.value, e.currency)} (${nameOf(e)})`).join(", ")}, hors du total.`);
  const due = euros.filter((e) => e.payment === "due").length;
  if (due) notes.push(due === 1 ? "Un de ces paiements est encore attendu." : `${due} de ces paiements sont encore attendus.`);
  // Un abonnement de jeu est rangé avec les abonnements : le dire évite de croire qu'il manque.
  const passes = spendings.includes("games") && !spendings.includes("subscriptions") ? during.filter((e) => spendingOf(e) === "subscriptions" && isGameSeller(e.entry) && e.payment !== "refund") : [];
  if (passes.length) notes.push(`Sans compter ${passes.map((e) => `${formatPrice(e.value, e.currency)} (${nameOf(e)})`).join(", ")}, rangé dans Abonnements.`);
  if (reading) notes.push("Je lis encore tes mails : le total peut bouger.");
  return { text: amounts.length ? null : others.length ? "Aucun paiement en euros." : "Aucun paiement trouvé.", amounts, sources: [], words: [], read: 0, found: 0, missing: null, note: notes.join(" ") };
}

/** La même réponse en texte, pour le chat. */
export function moneyText({ amounts, text, note }: Answer): string {
  if (!amounts.length) return [text, note].filter(Boolean).join(" ");
  const sum = amounts.reduce((all, a) => all + Math.round(a.value * 100), 0) / 100;
  const lines = amounts.slice(0, 12).map((a) => `- ${a.label.replace(/[*_`[\]<>|]/g, "")} : ${formatPrice(a.value, "EUR")}`);
  if (amounts.length > 12) lines.push(`- et ${amounts.length - 12} autres`);
  return [`**${formatPrice(sum, "EUR")}**`, lines.join("\n"), note].filter(Boolean).join("\n\n");
}
