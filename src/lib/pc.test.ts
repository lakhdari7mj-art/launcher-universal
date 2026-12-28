// @vitest-environment node
import { expect, test, vi } from "vitest";

vi.mock("./poll", () => ({ poll: () => ({}) }));
vi.mock("./samples", () => ({}));

const { curve, share, shortName, trend } = await import("./pc");
const { formatLeft } = await import("./timer");
const { formatRate } = await import("./format");

test("raccourcit le nom du processeur", () => {
  expect(shortName("AMD Ryzen 7 5800X 8-Core Processor             ")).toBe("AMD Ryzen 7 5800X");
  expect(shortName("Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz")).toBe("Intel Core i7-8700K");
  expect(shortName("AMD Ryzen 7 7840U w/ Radeon 780M Graphics")).toBe("AMD Ryzen 7 7840U w/ Radeon 780M Graphics");
});

test("dessine la courbe, le plus récent à droite et sans sortir du cadre", () => {
  expect(curve([10], 100)).toBeNull();
  expect(curve([0, 50, 400], 100, 3)?.line).toBe("M0.00 100.00L50.00 50.00L100.00 0.00");
  expect(curve([0, 100], 100, 11)?.area).toBe("M90.00 100.00L100.00 0.00L100 100L90.00 100Z");
});

test("affiche parts, débits et temps restant", () => {
  expect([share(1, 4), share(1, 0)]).toEqual([25, 0]);
  expect(formatRate(3.4 * 1024 ** 2)).toBe("3,4 Mo/s");
  expect(formatRate(0)).toBe("0 Ko/s");
  expect([formatLeft(245_000), formatLeft(3_729_000), formatLeft(-5)]).toEqual(["4:05", "1:02:09", "0:00"]);
});

test("donne le sens d'une mesure, sans réagir au bruit", () => {
  expect(trend([10, 20, 30, 40, 50], 3)).toBeNull();
  expect(trend([10, 0, 0, 0, 0, 30], 3)).toBe("up");
  expect(trend([30, 0, 0, 0, 0, 10], 3)).toBe("down");
  expect(trend([10, 0, 0, 0, 0, 11], 3)).toBeNull();
});
