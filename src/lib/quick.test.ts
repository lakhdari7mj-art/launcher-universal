import { expect, it } from "vitest";

import { quickAnswer } from "./quick";
import { sampleCities, sampleWeather } from "./samples";

const now = new Date(2026, 11, 28, 20, 5);
const days = sampleWeather.days.map((d, i) => ({ ...d, date: `2026-12-${28 + i}` }));
const known = { city: sampleCities[0], weather: { ...sampleWeather, days } };
const ask = (text: string) => quickAnswer(text, now, known);

it("donne l'heure, la date et la météo sans l'IA", () => {
  for (const text of ["Il est quelle heure ?", "quelle heure est-il", "Quelle heure il est stp", "c'est quoi l'heure ?", "T'as l'heure ?"]) expect(ask(text), text).toBe("Il est 20 h 05.");
  for (const text of ["On est quel jour ?", "quel jour on est", "on est le combien ?", "Quelle est la date d'aujourd'hui ?"]) expect(ask(text), text).toBe("On est le lundi 28 décembre 2026.");
  expect(ask("quel temps fait-il ?")).toContain("Lyon, il fait 7 °C");
  expect(ask("Météo demain")).toContain("Demain à Lyon");
  expect(quickAnswer("quel temps fait-il ?", now, { city: null, weather: null })).toBeNull();
});

it("laisse le reste à l'IA", () => {
  for (const text of ["À quelle heure part mon train ?", "quelle heure est-il à Tokyo ?", "quel jour est mon rendez-vous ?", "il fait combien dans mon PC ?", "la météo de samedi", "bonjour"]) expect(ask(text), text).toBeNull();
});
