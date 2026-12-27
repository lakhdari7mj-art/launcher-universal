import { expect, test } from "vitest";

import { formatLength, mainTime } from "./times";

test("arrondit les durées", () => {
  expect([40, 60, 85, 100, 599, 3110].map(formatLength)).toEqual(["40 min", "1 h", "1 h 30", "1 h 30", "10 h", "52 h"]);
});

test("choisit l'histoire, sinon ce qui existe", () => {
  const times = { story: null, extras: 90, complete: 600, players: 3, url: null };
  expect(mainTime({ ...times, story: 60 })!.minutes).toBe(60);
  expect(mainTime(times)!.label).toContain("à-côtés");
  expect(mainTime({ ...times, extras: null, complete: null })).toBe(null);
  expect(mainTime(undefined)).toBe(null);
});
