import { expect, test } from "vitest";

import { BAR_COUNT, joinTranscript, sampleBars, voiceErrorMessage } from "./voice";

test("assemble proprement la dictée finale et intermédiaire", () => {
  expect(joinTranscript("", "bonjour")).toBe("bonjour");
  expect(joinTranscript("mets un minuteur", "de 10 minutes")).toBe("mets un minuteur de 10 minutes");
  expect(joinTranscript("  coupe le son  ", "  ")).toBe("coupe le son");
});

test("produit 9 barres normalisées dans [0.14, 1]", () => {
  const silent = sampleBars(new Uint8Array(32));
  expect(silent.bars).toHaveLength(BAR_COUNT);
  expect(silent.bars.every((b) => b >= 0.14 && b <= 1)).toBe(true);
  expect(silent.volume).toBe(0);

  const loud = sampleBars(new Uint8Array(32).fill(220));
  expect(loud.bars).toHaveLength(BAR_COUNT);
  expect(loud.bars[4]).toBeGreaterThan(silent.bars[4]);
  expect(loud.volume).toBeGreaterThan(0.8);
});

test("traduit les erreurs Web Speech en français clair", () => {
  expect(voiceErrorMessage("not-allowed")).toContain("micro");
  expect(voiceErrorMessage("no-speech")).toContain("voix");
  expect(voiceErrorMessage("aborted")).toBe("");
});
