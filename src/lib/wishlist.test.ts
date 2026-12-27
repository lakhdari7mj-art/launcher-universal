import { expect, test } from "vitest";

import { sampleWishlist } from "./samples";
import { readPrice, withTarget } from "./wishlist";

test("lit un prix écrit à la française", () => {
  expect(readPrice("14,99 €")).toBe(14.99);
  expect(readPrice(" ")).toBe(null);
  expect(readPrice("pas cher")).toBe(undefined);
});

test("un prix voulu remplace la règle des promos", () => {
  const promo = sampleWishlist.wishes!.find((w) => w.percent > 0)!;
  expect(withTarget(promo, null).wantedPrice).toBe(true);
  expect(withTarget(promo, promo.price! - 1).wantedPrice).toBe(false);
  expect(withTarget({ ...promo, price: null }, 10).wantedPrice).toBe(false);
});
