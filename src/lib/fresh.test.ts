import { expect, test } from "vitest";

import { isStale } from "./fresh";

const MINUTE = 60_000;

test("relit ce qui a vieilli, sans insister après un échec", () => {
  const now = 1000 * MINUTE;
  expect(isStale(now, now - 29 * MINUTE, now - 29 * MINUTE, 30 * MINUTE)).toBe(false);
  expect(isStale(now, now - 30 * MINUTE, now - 30 * MINUTE, 30 * MINUTE)).toBe(true);
  // Échec : la dernière lecture vaut 0, mais l'essai date d'une minute.
  expect(isStale(now, 0, now - MINUTE, 30 * MINUTE)).toBe(false);
  expect(isStale(now, 0, now - 5 * MINUTE, 30 * MINUTE)).toBe(true);
});
