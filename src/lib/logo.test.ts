import { expect, test } from "vitest";

import { logoBox } from "./logo";

/** Une image de 4 x 3 : vide, sauf les places données. */
const image = (places: [x: number, y: number][], color: number[]) => {
  const pixels = Array<number>(4 * 3 * 4).fill(0);
  for (const [x, y] of places) color.forEach((v, n) => (pixels[(y * 4 + x) * 4 + n] = v));
  return pixels;
};

test("cadre le logo sans ses marges", () => {
  expect(logoBox(image([[1, 1], [2, 1], [2, 2]], [255, 240, 200, 255]), 4)).toEqual({ x: 1, y: 1, width: 2, height: 2 });
});

test("écarte un logo vide ou trop sombre pour le fond", () => {
  expect(logoBox(image([], []), 4)).toBeNull();
  expect(logoBox(image([[1, 1]], [10, 10, 14, 255]), 4)).toBeNull();
});
