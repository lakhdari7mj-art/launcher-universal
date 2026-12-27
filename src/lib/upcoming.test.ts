import { expect, test } from "vitest";

import { sampleReleases } from "./samples";
import { byMonth } from "./upcoming";

test("range les sorties par mois, sans date en dernier", () => {
  const months = byMonth(sampleReleases);
  expect(months.at(-1)![0]).toBe("Date à venir");
  expect(months.flatMap(([, list]) => list)).toEqual(sampleReleases);
  expect(new Set(months.map(([label]) => label)).size).toBe(months.length);
});
