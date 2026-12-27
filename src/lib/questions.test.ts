import { expect, test } from "vitest";

import { localDay, total } from "./questions";
import { sampleTotal } from "./samples";

test("additionne seulement les montants gardés", () => {
  expect(total(sampleTotal.amounts, new Set([0, 1]))).toBe(44.49);
  expect(total(sampleTotal.amounts, new Set())).toBe(0);
});

test("donne le jour du PC", () => {
  expect(localDay(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
});
