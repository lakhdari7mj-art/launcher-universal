import { expect, test } from "vitest";

import { dayOf, month, weeks, type Stats } from "./stats";

// Dimanche 27 décembre 2026.
const now = new Date(2026, 11, 27, 15);
const day = (d: number, m = 11) => dayOf(new Date(2026, m, d, 12));
const stats: Stats = {
  since: new Date(2026, 11, 10).getTime() / 1000,
  days: [
    [day(30, 10), 1, 500],
    [day(20), 1, 60],
    [day(21), 1, 30],
    [day(27), 2, 90],
    [day(26), 1, 15],
  ],
  twoWeeks: [],
  achievements: [],
  others: {},
};

test("les semaines vont du lundi au dimanche", () => {
  const list = weeks(stats, 4, now);
  expect(list.map((w) => w.minutes)).toEqual([500, 0, 60, 135]);
  expect(list.map((w) => w.known)).toEqual([false, true, true, true]);
  expect(list[3].start).toBe(day(21));
  expect(list[3].games[0]).toEqual({ id: 2, minutes: 90 });
});

test("le mois commence le premier jour", () => {
  expect(month(stats, now)).toEqual([
    { id: 1, minutes: 105 },
    { id: 2, minutes: 90 },
  ]);
});
