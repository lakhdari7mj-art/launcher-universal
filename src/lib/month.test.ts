import { expect, it } from "vitest";

import { addDays, byDay, inMonth, monthDays, monthsBetween } from "./month";
import type { Task } from "./planning";
import type { Charge } from "./subscriptions";

it("montre des semaines entières, du lundi au dimanche", () => {
  const january = new Date(2027, 0, 1);
  const days = monthDays(january);
  expect([days.length, days[0], days.at(-1)]).toEqual([35, "2026-12-28", "2027-01-31"]);
  expect(days.filter((d) => inMonth(d, january))).toHaveLength(31);
  // Février 2027 tient en quatre semaines, mai en six.
  expect([monthDays(new Date(2027, 1, 1)).length, monthDays(new Date(2027, 4, 1)).length]).toEqual([28, 42]);
  // Changement d'heure : aucun jour doublé ni sauté.
  expect(new Set(monthDays(new Date(2027, 2, 1))).size).toBe(35);
  expect([addDays("2026-12-31", 1), addDays("2027-03-01", -1)]).toEqual(["2027-01-01", "2027-02-28"]);
  expect([monthsBetween("2026-12-28", "2027-01-01"), monthsBetween("2027-01-01", "2026-11-30")]).toEqual([1, -2]);
});

it("ne compte pas deux fois une facture à payer", () => {
  const task = { kind: "payment", day: "2027-01-05", mail: { address: "Facture@fibre.example" } } as Task;
  const charge = (address: string) => ({ day: "2027-01-05", sub: { past: [{ address }] } }) as Charge;
  const items = byDay(["2027-01-05"], [], [task], [charge("facture@fibre.example"), charge("musique@example.com")]).get("2027-01-05");
  expect([items?.tasks.length, items?.charges.length]).toEqual([1, 1]);
});
