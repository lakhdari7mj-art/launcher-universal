// @ts-expect-error Les types de Node ne sont pas installés : seul cet essai lit un fichier.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { columnsFor, fill, spans } from "./grid";

test("les colonnes sont les mêmes dans la page et dans le style", () => {
  expect([500, 1024, 1250, 1920, 2560, 3440, 5120].map(columnsFor)).toEqual([2, 4, 6, 6, 12, 16, 24]);
  const css: string = readFileSync("src/index.css", "utf8");
  for (const width of [680, 1060, 2200, 3100, 4400]) expect(css).toContain(`@media (min-width: ${width}px) { :root { --cols: ${columnsFor(width)}; } }`);
});

test("les widgets remplissent la ligne sans trou", () => {
  const [small, large] = [[1, 2], [2, 4]];
  expect(fill([small, large, small, large], 6)).toEqual([1, 2, 1, 2]);
  expect(fill([small, large, small], 6)).toEqual([2, 2, 2]);
  expect(fill([small, large], 6)).toEqual([2, 4]);
  expect(fill([small, large, small], 4)).toEqual([1, 2, 1]);
  expect(fill([small], 6)).toEqual([2]);
  // Aligné sur l'image du jeu, qui prend quatre colonnes.
  expect(fill([[1, 2, 4], large], 6, 4)).toEqual([4, 2]);
  expect(fill([[1, 2, 4], large, [1, 2, 4], large], 6, 4)).toEqual([1, 2, 1, 2]);
});

test("un format donne ses colonnes et ses demi-cases", () => {
  expect(spans("4x2")).toEqual({ width: 4, half: 4 });
  expect(spans("2x½")).toEqual({ width: 2, half: 1 });
});
