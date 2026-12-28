import { describe, expect, it } from "vitest";

import { asksForTotal, moneyAnswer, moneyQuestion, moneyText, periodIn } from "./money";
import { expenses, month, record, type Entry, type Ledger } from "./purchases";
import type { Mail, Note } from "./mails";
import { obvious } from "./sorting";
import { slices, spendingOf } from "./spending";
import { total } from "./questions";

/** Lundi 28 décembre 2026. */
const now = new Date(2026, 11, 28, 12);
const entry = (id: string, day: string, from: string, address: string, amount: string, more: Partial<Entry> = {}): Entry => ({
  id, from, address, subject: id, date: new Date(`${day}T12:00`).getTime() / 1000, link: "", amount, payment: "paid", recurring: false, order: null, parcel: null, delivery: null, day: null, ...more,
}); // prettier-ignore
const ledger = (...list: Entry[]): Ledger => Object.fromEntries(list.map((e) => [e.id, e]));

/** Une clé achetée par PayPal : deux mails, un seul achat. */
const key = [
  entry("commande", "2026-12-27", "No-Reply K4G", "no-reply@k4g.com", "18,37 €", { order: "QX81LMNO" }),
  entry("reçu", "2026-12-27", "PayPal", "service@paypal.fr", "18,37 €", { order: "4XY11223AB", shop: "K4G LTD", spending: "other" }),
];
const all = ledger(
  ...key,
  entry("steam", "2026-12-04", "Steam", "noreply@steampowered.com", "19,99 €", { order: "1" }),
  entry("novembre", "2026-11-20", "Steam", "noreply@steampowered.com", "50,00 €", { order: "2" }),
  entry("pass", "2026-12-10", "Xbox", "billing@xbox.com", "20,99 €", { recurring: true, period: "month" }),
  entry("fnac", "2026-12-12", "Fnac", "commande@fnac.com", "30,00 €", { order: "3" }),
  entry("retour", "2026-12-15", "Fnac", "commande@fnac.com", "10,00 €", { payment: "refund" }),
);
const ask = (question: string, searched = {}, list = all) => moneyAnswer(question, list, searched, false, now);
const sum = (question: string, searched = {}, list = all) => {
  const answer = ask(question, searched, list);
  return answer && total(answer.amounts, new Set(answer.amounts.keys()));
};

describe("question sur une somme", () => {
  it("trouve les jeux achetés par PayPal, une seule fois, comme la page Budget", () => {
    expect(sum("Combien j’ai dépensé en jeux ce mois-ci ?")).toBe(38.36);
    const games = slices(month(expenses(all), now).list, "EUR").find((s) => s.spending === "games");
    expect(games?.value).toBeCloseTo(38.36);
    expect(ask("Combien j’ai dépensé en jeux ce mois-ci ?")?.note).toContain("20,99");
    expect(moneyText(ask("combien g dépensé en jeux")!)).toContain("38,36");
  });

  it("comprend la période, le marchand et le remboursement", () => {
    expect(sum("combien j'ai dépensé ce mois-ci")).toBe(79.35);
    expect(sum("Combien ai-je payé chez Fnac en décembre ?")).toBe(20);
    expect(sum("combien j'ai dépensé en jeux le mois dernier", { "2026-11": "2026-12-28" })).toBe(50);
    expect(sum("combien j'ai dépensé hier")).toBe(18.37);
    expect(sum("combien j'ai dépensé en transport ce mois-ci")).toBe(0);
  });

  it("laisse l'IA chercher ce que l'app ne sait pas calculer", () => {
    // Novembre n'a pas été lu en entier : le total serait faux.
    expect(ask("combien j'ai dépensé en jeux le mois dernier")).toBeNull();
    for (const text of ["combien m'a coûté mon vélo", "combien de jeux j'ai achetés ce mois-ci", "combien je dois payer ce mois-ci", "où est mon colis ?", "combien j'ai dépensé depuis novembre", "combien j'ai dépensé le 12 décembre", "combien j'ai dépensé en jeux et en chaussures"]) expect(ask(text), text).toBeNull();
    expect([asksForTotal("combien m'a coûté mon vélo"), asksForTotal("combien de colis j'ai achetés")]).toEqual([true, false]);
    expect(moneyQuestion("Quel est le total de mes achats ?", now)).toMatchObject({ from: "2026-12-01", to: "2026-12-28", assumed: true, spendings: [], shop: "" });
  });

  it("lit les périodes", () => {
    const cases: [string, [string, string] | null][] = [
      ["la semaine dernière", ["2026-12-21", "2026-12-27"]], ["cette semaine", ["2026-12-28", "2026-12-28"]], ["en mars", ["2026-03-01", "2026-03-31"]], ["en février 2025", ["2025-02-01", "2025-02-28"]],
      ["cette année", ["2026-01-01", "2026-12-28"]], ["les 7 derniers jours", ["2026-12-22", "2026-12-28"]], ["en 2025", ["2025-01-01", "2025-12-31"]], ["chez le dentiste", null], ["avant mars", null],
    ]; // prettier-ignore
    for (const [text, days] of cases) expect(periodIn(text, now).period, text).toEqual(days && { from: days[0], to: days[1] });
  });
});

describe("un achat, plusieurs mails", () => {
  const values = (...list: Entry[]) => expenses(ledger(...list)).map((e) => e.value);
  it("réunit PayPal et le marchand, quel que soit l'ordre", () => {
    const later = { ...key[1], date: key[0].date - 60 };
    expect(values(key[0], later)).toEqual([18.37]);
    expect(expenses(ledger(key[0], later))[0].entry.from).toBe("No-Reply K4G");
    // Prix en dollars chez le marchand, débit en euros chez PayPal.
    expect(expenses(ledger({ ...key[0], amount: "$21.50" }, key[1]))).toMatchObject([{ value: 18.37, currency: "EUR" }]);
    // L'autorisation puis le reçu, sans numéro.
    expect(values(key[0], { ...key[1], order: null }, { ...key[1], id: "bis", order: null })).toEqual([18.37]);
  });
  it("garde deux vrais achats du même prix", () => {
    const second = [{ ...key[0], id: "c2", order: "ZZ99" }, { ...key[1], id: "r2", order: "9ZZ" }];
    expect(values(...key, ...second)).toEqual([18.37, 18.37]);
    const paypal = (id: string, shop: string) => entry(id, "2026-12-20", "PayPal", "service@paypal.fr", "9,99 €", { shop });
    expect(values(paypal("a", "Boutique Lampe"), paypal("b", "Studio Exemple"))).toEqual([9.99, 9.99]);
    const weekly = (id: string, day: string) => entry(id, day, "Panier Exemple", "a@panier.example", "15,00 €");
    expect(values(weekly("a", "2026-12-07"), weekly("b", "2026-12-14"), weekly("c", "2026-12-21"))).toHaveLength(3);
  });
  it("classe la clé dans les jeux, même avec le seul reçu PayPal", () => {
    expect(spendingOf(expenses(ledger(key[1]))[0])).toBe("games");
  });
  it("ne garde qu'une fois un mail vu dans deux dossiers", () => {
    const link = "https://mail.google.com/mail/?authuser=x#search/rfc822msgid%3Aa";
    const mail = { id: "gmail:2:5", from: "Steam", address: "noreply@steampowered.com", subject: "", date: key[0].date, link } as Mail;
    const note = { amount: "5 €", payment: "paid", order: null, parcel: null, version: 2 } as Note;
    expect(Object.keys(record(ledger({ ...key[0], id: "gmail:1:9", link }), [mail], { [mail.id]: note }, now.getTime() / 1000))).toEqual(["gmail:2:5"]);
  });
});

it("garde un reçu que Gmail range dans ses promotions", () => {
  const kind = (subject: string) => obvious({ address: "no-reply@example.com", subject, list: true, ad: true });
  expect([kind("Order W1234 completed"), kind("Merci pour votre achat"), kind("Commande en ligne : -20 %"), kind("Votre facture mode de l'hiver")]).toEqual(["purchases", "purchases", "news", "news"]);
});
