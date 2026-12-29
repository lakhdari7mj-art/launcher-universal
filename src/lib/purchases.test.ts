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
  expect(parcels(all, {}, now).map((p) => [p.ids[0], p.received, p.presumed])).toEqual([["hier", false, false], ["annoncé", true, true]]);
  expect(expenses(all)).toHaveLength(1);
  expect(settledMails(all, { hier: true }, now)).toEqual({ arrived: new Set(["annoncé", "hier"]), paid: new Set(["repas"]) });
});

it("ne ramène pas un colis en arrière pour une facture tardive", () => {
  const found = parcels(ledger(entry("envoi", 2, { delivery: "shipped", order: "EX-9" }), entry("facture", 1, { delivery: "ordered", order: "EX-9" })), {}, now);
  expect(found.map((p) => p.state)).toEqual(["shipped"]);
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
