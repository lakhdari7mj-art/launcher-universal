import { expect, it } from "vitest";

import { brandNamed, brandOf } from "./brands";
import { monthSearch, wanted } from "./older";
import { expenses, type Entry } from "./purchases";
import { slices, spendingOf } from "./spending";
import { charges, monthly, next, shift, subscriptions } from "./subscriptions";

const now = new Date(2026, 11, 28, 12);
const entry = (id: string, day: string, more: Partial<Entry>): Entry => ({
  id, from: "Musique", address: "m@m.fr", subject: id, date: new Date(`${day}T09:00`).getTime() / 1000, link: "", amount: "9,99 €", payment: "paid", recurring: true, period: "month", service: "Musique", order: null, parcel: null, delivery: null, day: null, ...more,
}); // prettier-ignore
const ledger = (...entries: Entry[]) => Object.fromEntries(entries.map((e) => [e.id, e]));

it("garde un abonnement par service, avec le dernier prix", () => {
  const subs = subscriptions(
    ledger(
      entry("octobre", "2026-10-20", {}),
      entry("décembre", "2026-12-20", { amount: "10,99 €", service: "Musique Premium" }),
      entry("films", "2026-12-05", { service: "Films", amount: "13,49 €", next: "2027-01-07" }),
      entry("vieux", "2026-06-05", { address: "v@v.fr", service: "Vieux" }),
      entry("arrêté", "2026-11-05", { address: "a@a.fr", service: "Arrêté" }),
      entry("fin", "2026-11-25", { address: "a@a.fr", service: "Arrêté", period: "ended", payment: null, amount: null }),
    ),
    [{ id: "main:1", name: "Sport", value: 30, currency: "EUR", period: "month", day: "2026-12-31" }],
    {},
    now,
  );
  expect(subs.map((s) => [s.name, s.value, next(s, "2026-12-28"), s.stated, s.silent])).toEqual([
    ["Sport", 30, "2026-12-31", true, false],
    ["Vieux", 9.99, "2027-01-05", false, true],
    ["Films", 13.49, "2027-01-07", true, false],
    ["Musique Premium", 10.99, "2027-01-20", false, false],
  ]);
  expect(monthly(subs)[0].value).toBeCloseTo(54.48);
  const found = charges(subs, "2026-12-01", "2027-01-31", now);
  expect(found.map((c) => `${c.day} ${c.sub.name} ${c.state}`)).toEqual([
    "2026-12-05 Films paid",
    "2026-12-20 Musique Premium paid",
    "2026-12-31 Sport sure",
    "2027-01-07 Films sure",
    "2027-01-20 Musique Premium likely",
    "2027-01-31 Sport sure",
  ]);
});

it("ne compte pas comme prélevé ce qui est seulement annoncé", () => {
  const subs = subscriptions(ledger(entry("facture", "2026-12-27", { next: "2026-12-31" }), entry("avant", "2026-11-27", { next: "2026-11-30" })), [], {}, now);
  expect(charges(subs, "2026-11-01", "2027-01-31", now).map((c) => `${c.day} ${c.state}`)).toEqual(["2026-11-30 paid", "2026-12-31 sure", "2027-01-31 likely"]);
});

it("devine le rythme quand il n'est pas écrit", () => {
  const paid = (id: string, day: string) => entry(id, day, { period: null });
  expect(subscriptions(ledger(paid("a", "2025-12-15"), paid("b", "2026-12-14")), [], {}, now)[0]).toMatchObject({ period: "year", guessed: true });
  expect(subscriptions(ledger(paid("a", "2026-12-14")), [], {}, now)[0]).toMatchObject({ period: "month", guessed: true });
  expect(shift("2027-01-31", "month", 1)).toBe("2027-02-28");
});

it("range les dépenses par catégorie", () => {
  const once = (id: string, from: string, site: string, amount: string, more: Partial<Entry> = {}) => entry(id, "2026-12-20", { from, address: `x@${site}`, amount, recurring: false, period: null, service: null, order: id, ...more });
  const all = expenses(
    ledger(
      once("1", "Deliveroo", "deliveroo.fr", "20 €"),
      once("2", "Amazon", "amazon.fr", "50 €"),
      once("3", "Amazon", "amazon.fr", "10 €", { payment: "refund" }),
      once("4", "Steam", "steampowered.com", "30 €"),
      once("5", "EDF", "edf.fr", "60 €", { recurring: true }),
      once("6", "Films", "films.fr", "10 €", { recurring: true }),
      once("7", "Inconnu", "inconnu.fr", "5 €"),
      once("8", "Ailleurs", "ailleurs.com", "$5"),
    ),
  );
  expect(slices(all, "EUR").map((s) => [s.spending, s.value])).toEqual([["meals", 20], ["shopping", 40], ["games", 30], ["subscriptions", 10], ["bills", 60], ["other", 5]]);
  expect(spendingOf(all.find((e) => e.entry.id === "7")!)).toBe("other");
});

it("ne donne un logo qu'au vrai site", () => {
  expect(brandOf("no-reply@info.netflix.com")?.name).toBe("Netflix");
  expect(brandOf("ship@amazon.co.uk")?.name).toBe("Amazon");
  for (const fake of ["x@netflix.com.pirate.ru", "netflix@gmail.com", "x@netflix-paiement.com", ""]) expect(brandOf(fake)?.name ?? null, fake).not.toBe("Netflix");
  expect(brandNamed("Spotify")?.name).toBe("Spotify");
});

it("cherche les mails depuis le 1er du mois", () => {
  const [month, subs] = wanted({}, now);
  expect([new Date(month.from * 1000).getDate(), month.key, subs.subscriptions]).toEqual([1, "2026-12", true]);
  expect(subs.to).toBe(month.from);
  expect(wanted({ "2026-12": "2026-12-28", subs: "2026-12-01" }, now)).toEqual([]);
  // Dès le début du mois : la boîte ne montre ni les mails archivés, ni plus de 40 mails.
  expect(wanted({ subs: "x" }, new Date(2027, 0, 5)).map((s) => s.key)).toEqual(["2027-01"]);
  expect(new Date(monthSearch(new Date(2026, 10, 1), now).to * 1000).getMonth()).toBe(11);
});

it("range une mutuelle à part, et ignore un numéro lu comme un prix", () => {
  const all = ledger(
    entry("mutuelle", "2026-12-20", { from: "Mutuelle Exemple", address: "a@mutuelle.example", service: "Ma santé", amount: "45,50 €" }),
    entry("numéro", "2026-12-20", { address: "n@n.fr", service: "Numéro", amount: "48120733,00 €" }),
    entry("musique", "2026-12-20", {}),
  );
  expect(subscriptions(all, [], {}, now).map((s) => s.name)).toEqual(["Musique"]);
  expect(slices(expenses(all), "EUR").map((s) => [s.spending, s.value])).toEqual([["subscriptions", 9.99], ["insurance", 45.5]]);
});
