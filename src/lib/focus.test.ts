import { expect, test } from "vitest";

import { framing, subject } from "./focus";

const picture = (width: number, height: number, from: number, to: number) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = x >= from && x < to ? ((x * 7 + y * 13) % 5) * 50 : 60 + x / 4;
      data.set([value, value, value, 255], (y * width + x) * 4);
    }
  return data;
};

test("trouve le sujet, même loin du milieu", () => {
  expect(subject(picture(120, 40, 84, 104), 120, 40)).toBeCloseTo(0.78, 1);
  expect(subject(picture(120, 40, 10, 30), 120, 40)).toBeCloseTo(0.17, 1);
  // Rien ne ressort : le milieu.
  expect(subject(new Uint8ClampedArray(120 * 40 * 4), 120, 40)).toBeCloseTo(0.5, 1);
});

test("place le sujet au milieu du cadre sans découvrir un bord", () => {
  expect(framing(0.5, 3, 0.5)).toBe(50);
  expect(framing(0.99, 3, 0.5)).toBe(100);
  // Image 6 fois plus large que le cadre, sujet aux trois quarts : le cadre commence à 4 largeurs sur 5.
  expect(framing(0.75, 3, 0.5)).toBeCloseTo(80, 5);
  expect(framing(0.8, 0.5, 0.5)).toBe(50);
});
