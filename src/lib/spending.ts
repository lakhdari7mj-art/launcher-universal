import { normalize } from "./format";
import { isMeal, type Expense } from "./purchases";
import { isGameSeller } from "./sorting";

/** Les catégories de dépenses, dans l'ordre du graphique. Les mêmes noms que dans `notes.rs`, sauf « subscriptions ». */
export const SPENDINGS = ["meals", "shopping", "games", "subscriptions", "transport", "bills", "insurance", "leisure", "other"] as const;
export type Spending = (typeof SPENDINGS)[number];

export const SPENDING_NAMES: Record<Spending, string> = {
  meals: "Repas et courses", shopping: "Shopping", games: "Jeux vidéo", subscriptions: "Abonnements", transport: "Transport et voyages", bills: "Logement et factures", insurance: "Assurances et santé", leisure: "Sport et loisirs", other: "Divers",
}; // prettier-ignore

/** Des enseignes sans ambiguïté : inutile de demander à l'IA. */
const RULES: [Spending, RegExp][] = [
  ["insurance", /\b(assurances?|mutuelles?|prevoyance|sante|cpam|ameli|pharmacies?|maif|macif|matmut|maaf|axa|gmf|allianz|harmonie mutuelle|malakoff|mgen)\b/],
  ["bills", /\b(edf|engie|totalenergies|total energies|veolia|suez|ohm energie|octopus energy|free mobile|freebox|sfr|sosh|bouygues ?telecom|red by sfr|syndic|loyer)\b/],
  ["transport", /\b(sncf|ouigo|ratp|navigo|trainline|blablacar|flixbus|air france|ryanair|easyjet|transavia|bolt|heetch|lime|airbnb|booking\.com|hotels?\.com|station[- ]service)\b/],
  ["meals", /\b(carrefour|auchan|e\.? ?leclerc|lidl|aldi|monoprix|picard|intermarche|franprix|casino|getir|flink|la fourche|hellofresh)\b/],
  ["shopping", /\b(amazon|ebay|cdiscount|fnac|darty|boulanger|aliexpress|temu|shein|zalando|vinted|leboncoin|etsy|ikea|leroy merlin|castorama|decathlon|zara|h&m|uniqlo|sephora|ldlc|materiel\.net|topachat|back ?market|rakuten|asos)\b/],
];

type Bought = { entry: Pick<Expense["entry"], "from" | "address" | "subject" | "shop" | "spending" | "service">; recurring: boolean };
export function spendingOf(expense: Bought): Spending {
  const { entry, recurring } = expense;
  const text = normalize(`${entry.from} ${entry.address.split("@").at(-1)} ${entry.shop ?? ""} ${entry.service ?? ""}`);
  if (isMeal(entry)) return "meals";
  const rule = RULES.find(([, names]) => names.test(text))?.[0];
  if (rule === "bills" || rule === "insurance") return rule;
  if (recurring) return entry.spending === "bills" || entry.spending === "insurance" ? entry.spending : "subscriptions";
  if (rule) return rule;
  if (isGameSeller(entry)) return "games";
  if (/\buber\b/.test(text)) return "transport";
  return entry.spending ?? "other";
}

export type Slice = { spending: Spending; value: number; /** Entre 0 et 1. */ share: number };

/** Ce que pèse chaque catégorie, dans une seule monnaie. Un remboursement se retire de la sienne. */
export function slices(list: Expense[], currency: string): Slice[] {
  const sums = new Map<Spending, number>();
  for (const e of list) if (e.currency === currency) sums.set(spendingOf(e), (sums.get(spendingOf(e)) ?? 0) + (e.payment === "refund" ? -e.value : e.value));
  const kept = SPENDINGS.map((spending) => ({ spending, value: sums.get(spending) ?? 0 })).filter((s) => s.value > 0);
  const total = kept.reduce((sum, s) => sum + s.value, 0);
  return kept.map((s) => ({ ...s, share: s.value / total }));
}
