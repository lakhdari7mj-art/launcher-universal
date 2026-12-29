import { expect, it } from "vitest";

import type { Mail, Note } from "./mails";
import { expenses, month, parcels, readAmount, record, settledMails, type Entry } from "./purchases";

const now = new Date(2026, 11, 28, 12);
const at = (daysAgo: number) => now.getTime() / 1000 - daysAgo * 86400;
const entry = (id: string, daysAgo: number, more: Partial<Entry>): Entry => ({
  id, from: "Boutique", address: "a@b.fr", subject: id, date: at(daysAgo), link: "", amount: null, payment: null, recurring: false, order: null, parcel: null, delivery: null, day: null, ...more,
}); // prettier-ignore
const ledger = (...entries: Entry[]) => Object.fromEntries(entries.map((e) => [e.id, e]));

it("lit les montants", () => {
  const cases: [string, number | null][] = [["29,99 €", 29.99], ["€1,029.50", 1029.5], ["1 029,9 EUR", 1029.9], ["1.250 €", 1250], ["12 euros", 12], ["12", null], ["gratuit €", null]];
  for (const [text, value] of cases) expect(readAmount(text)?.value ?? null, text).toBe(value);
  expect(readAmount("$5.00")?.currency).toBe("USD");
});

it("ne compte qu'une fois la commande, la facture et l'expédition", () => {
  const all = expenses(
    ledger(
      entry("commande", 6, { amount: "89,90 €", payment: "due", order: "EX-1" }),
      entry("facture", 5, { amount: "89,90 €", payment: "paid", order: "EX-1", address: "facture@b.fr" }),
      entry("rappel", 4, { amount: "89,90 €", payment: "paid" }),
      entry("autre", 3, { amount: "89,90 €", payment: "paid", order: "EX-2" }),
      entry("retour", 1, { amount: "10 €", payment: "refund", order: "EX-2" }),
      entry("prix", 1, { amount: "500 €", from: "Pub" }),
      entry("novembre", 40, { amount: "7 €", payment: "paid" }),
    ),
  );
  const { totals, list, due } = month(all, now);
  expect(list.map((e) => e.entry.id)).toEqual(["retour", "autre", "commande"]);
  expect(totals[0].value).toBeCloseTo(169.8);
  expect(due).toBe(0);
});

it("suit un colis de mail en mail", () => {
  const all = ledger(
    entry("c", 6, { delivery: "ordered", order: "EX-1", from: "Clavier & Co" }),
    entry("e", 4, { delivery: "shipped", order: "EX-1", parcel: "XY123", from: "Clavier & Co" }),
    entry("t", 1, { delivery: "arriving", parcel: "XY123", from: "Colissimo", address: "s@colissimo.fr", day: "2026-12-28" }),
    entry("d", 2, { delivery: "delivered", parcel: "Z9", from: "Autre", address: "z@z.fr" }),
    entry("o", 60, { delivery: "shipped", parcel: "OLD1", address: "o@o.fr" }),
  );
  const found = parcels(all, {}, now);
  expect(found.map((p) => [p.name, p.state, p.number, p.received])).toEqual([["Clavier & Co", "arriving", "XY123", false], ["Autre", "delivered", "Z9", true]]);
  expect(parcels(all, { e: true }, now).every((p) => p.received)).toBe(true);
});

it("retient les achats, et les oublie si le mail est relu autrement", () => {
  const mail = { id: "a", from: "B", address: "b", subject: "", date: at(1), link: "" } as Mail;
  const note = { amount: "5 €", payment: "paid", delivery: null, order: null, parcel: null, date: null } as Note;
  const kept = record(ledger(entry("trop vieux", 500, {})), [mail], { a: note }, at(0));
  expect(Object.keys(kept)).toEqual(["a"]);
  expect(record(kept, [], {}, at(0))).toEqual(kept);
  expect(record(kept, [mail], { a: { ...note, payment: null } }, at(0))).toEqual({});
});

it("ne garde ni un repas, ni une livraison annoncée il y a plusieurs jours", () => {
  const all = ledger(
    entry("repas", 1, { delivery: "ordered", from: "Deliveroo", amount: "20 €", payment: "paid" }),
    entry("annoncé", 3, { delivery: "arriving", address: "x@x.fr" }),
    entry("hier", 1, { delivery: "arriving", address: "y@y.fr" }),
    entry("en retard", 12, { delivery: "shipped", address: "w@w.fr", day: "2026-12-20" }),
  );
  expect(parcels(all, {}, now).map((p) => [p.ids[0], p.received, p.presumed])).toEqual([["hier", false, false], ["en retard", true, true], ["annoncé", true, true]]);
  expect(expenses(all)).toHaveLength(1);
  expect(settledMails(all, { hier: true }, now)).toEqual({ arrived: new Set(["annoncé", "hier", "en retard"]), paid: new Set(["repas"]) });
});

it("ne ramène pas un colis en arrière pour une facture tardive", () => {
  const found = parcels(ledger(entry("envoi", 2, { delivery: "shipped", order: "EX-9" }), entry("facture", 1, { delivery: "ordered", order: "EX-9" })), {}, now);
  expect(found.map((p) => p.state)).toEqual(["shipped"]);
});

it("réunit les mails d'un même colis, même sans numéro commun", () => {
  const amazon = (id: string, daysAgo: number, box: string, more: Partial<Entry>) => entry(id, daysAgo, { address: `${box}@amazon.fr`, from: "Amazon.fr", ...more });
  const states = (...list: Entry[]) => parcels(ledger(...list), {}, now).map((p) => [p.ids.length, p.received ? "reçu" : p.state]);
  const lamp = { subject: "Commandé : « Lampe pliante... »" };
  // Des adresses différentes pour chaque étape.
  expect(states(amazon("a", 4, "commande", { delivery: "ordered", ...lamp }), amazon("b", 3, "envoi", { delivery: "shipped", subject: "Expédié : « Lampe pliante... »" }), amazon("c", 1, "livraison", { delivery: "delivered", subject: "Livré : « Lampe pliante... »" }))).toEqual([[3, "reçu"]]);
  // Deux mails d'une même commande annoncent la même livraison.
  expect(states(entry("a", 5, { delivery: "ordered", day: "2026-12-31" }), entry("b", 2, { delivery: "ordered", day: "2026-12-31" }))).toEqual([[2, "ordered"]]);
  // Un retour n'est pas une commande, et prouve que la sienne était arrivée.
  expect(states(entry("a", 9, { delivery: "ordered", order: "EX-1" }), entry("r", 1, { delivery: "returned", order: "EX-1" }), entry("s", 1, { delivery: "returned" }))).toEqual([[2, "reçu"]]);
  // Un autre produit reste un autre colis.
  expect(states(amazon("a", 4, "commande", { delivery: "ordered", ...lamp }), amazon("b", 3, "envoi", { delivery: "shipped", subject: "Expédié : « Tapis bleu »" })).length).toBe(2);
  expect(states(amazon("a", 4, "x", { delivery: "ordered", order: "402-1" }), amazon("b", 4, "x", { delivery: "ordered", order: "402-2" })).length).toBe(2);
  // La commande et son paiement, le même jour.
  expect(states(entry("a", 3, { delivery: "ordered", order: "LB-1" }), entry("b", 2.9, { delivery: "ordered" }))).toEqual([[2, "ordered"]]);
  // Le transporteur ne nomme pas la boutique : un seul colis attendu, c'est lui. À deux, on ne devine pas.
  const post = entry("t", 1, { delivery: "delivered", parcel: "8R1", from: "Colissimo", address: "s@colissimo.fr" });
  expect(states(entry("a", 4, { delivery: "ordered" }), post)).toEqual([[2, "reçu"]]);
  expect(states(entry("a", 4, { delivery: "ordered" }), entry("z", 4, { delivery: "shipped", address: "z@z.fr" }), post).length).toBe(3);
  expect(states(entry("a", 4, { delivery: "ordered", day: "2027-01-02" }), entry("t", 1, { delivery: "shipped", day: "2026-12-29", from: "Colissimo", address: "s@colissimo.fr" })).length).toBe(2);
  // Le mail d'envoi donne la commande et le suivi : tout se réunit, dans n'importe quel ordre.
  expect(states(entry("a", 5, { delivery: "ordered", order: "EX-1" }), entry("z", 5, { delivery: "ordered", address: "z@z.fr" }), entry("t", 3, { delivery: "arriving", parcel: "8R1", from: "DPD", address: "s@dpd.fr" }), entry("e", 2, { delivery: "shipped", order: "EX-1", parcel: "8R1" })).length).toBe(2);
});

it("ne garde pas en route un colis annulé ou sans nouvelles", () => {
  const open = (...list: Entry[]) => parcels(ledger(...list), {}, now).filter((p) => !p.received).map((p) => p.ids[0]);
  expect(open(entry("a", 3, { delivery: "ordered", order: "EX-1" }), entry("b", 2, { delivery: "cancelled", order: "EX-1" }))).toEqual([]);
  expect(open(entry("vieux", 16, { delivery: "shipped" }))).toEqual([]);
  expect(open(entry("passé", 6, { delivery: "shipped", day: "2026-12-24" }))).toEqual([]);
  expect(open(entry("attendu", 6, { delivery: "shipped", day: "2026-12-30" }))).toEqual(["attendu"]);
  // Livré, puis une facture : toujours livré.
  expect(open(entry("a", 3, { delivery: "delivered", order: "EX-1" }), entry("b", 1, { delivery: "shipped", order: "EX-1" }))).toEqual([]);
});

it("réunit deux mails de confirmation et d'estimation d'une même commande", () => {
  const all = ledger(
    entry("merci", 1, { delivery: "ordered", from: "Privé by Zalando", address: "a@zalando.fr", day: "2026-12-31" }),
    entry("estime", 0.9, { delivery: "ordered", from: "Privé by Zalando", address: "b@zalando.fr", day: "2026-12-31" }),
  );
  const found = parcels(all, {}, now);
  expect(found).toHaveLength(1);
  expect(found[0].ids).toEqual(["merci", "estime"]);
});
