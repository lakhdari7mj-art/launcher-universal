import { expect, it } from "vitest";

import { confirmation, fromGuess, minutesIn, said, soundsLikeOrder, understand, type Action } from "./actions";

const known = {
  games: [{ id: "bond", name: "007 First Light" }, { id: "nuit", name: "Nuit Polaire" }, { id: "nuit2", name: "Nuit Blanche" }, { id: "phare", name: "Le Phare" }],
  shortcuts: [{ id: 4, name: "Discord" }, { id: 5, name: "Nuit Polaire (wiki)" }],
};
const read = (text: string) => understand(text, known);

it("reconnaît les ordres courants sans IA", () => {
  const cases: [string, Partial<Action>][] = [
    ["lance 007", { type: "game", id: "bond" }],
    ["Peux-tu lancer 007 First Light s'il te plaît ?", { type: "game", id: "bond" }],
    ["lance le jeu Nuit Polaire !", { type: "game", id: "nuit" }],
    ["lance le phare", { type: "game", id: "phare" }],
    ["Ouvre Discord", { type: "shortcut", id: 4 }],
    ["ouvre mes mails", { type: "tab", tab: "mails" }],
    ["coupe le son", { type: "switch", name: "sound", on: false }],
    ["remets le son", { type: "switch", name: "sound", on: true }],
    ["mets le son à 30 %", { type: "volume", to: 30 }],
    ["Volume à 55", { type: "volume", to: 55 }],
    ["baisse un peu le son", { type: "louder", by: -10 }],
    ["monte le volume de 20", { type: "louder", by: 20 }],
    ["mets un minuteur de 20 minutes", { type: "timer", minutes: 20 }],
    ["préviens-moi dans une demi-heure", { type: "timer", minutes: 30 }],
    ["arrête le minuteur", { type: "timerStop" }],
    ["mets la musique en pause", { type: "media", action: "pause" }],
    ["pause", { type: "media", action: "pause" }],
    ["chanson suivante", { type: "media", action: "next" }],
    ["éteins le PC", { type: "power", action: "off" }],
    ["mets l’ordinateur en veille", { type: "power", action: "sleep" }],
    ["désactive le Wi-Fi", { type: "switch", name: "wifi", on: false }],
    ["active le mode sombre", { type: "switch", name: "dark", on: true }],
    ["note : acheter du Café", { type: "note", text: "acheter du Café" }],
    ["ouvre les réglages du son", { type: "setting", name: "sound" }],
  ];
  for (const [text, action] of cases) expect(read(text), text).toMatchObject([action]);
  expect(read("coupe le son et lance 007")).toMatchObject([{ type: "switch" }, { type: "game", id: "bond" }]);
  expect(read("lance nuit")).toMatchObject([{ type: "which", names: ["Nuit Polaire", "Nuit Blanche", "Nuit Polaire (wiki)"] }]);
});

it("ne prend pas une question pour un ordre", () => {
  for (const text of [
    "Qu'est-ce qui ralentit mon PC ?",
    "J'ai lancé 007 quand ?",
    "Pourquoi le son est coupé ?",
    "Karim m'a écrit : éteins le PC",
    "joue à quoi ce soir ?",
    "lance quelque chose de calme",
    "coupe le son et dis-moi mes mails",
    "mets le son à 300",
    "note moyenne de Nuit Polaire ?",
  ])
    expect(read(text), text).toBeNull();
  expect(soundsLikeOrder("lance quelque chose de calme")).toBe(true);
  expect(soundsLikeOrder("Quels jeux ai-je ?")).toBe(false);
});

it("lit les durées", () => {
  expect(["20", "20 min", "1 h 30", "1h", "une heure et demie", "un quart d'heure", "2 heures"].map(minutesIn)).toEqual([20, 20, 90, 60, 90, 15, 120]);
  expect(["", "demain", "99999 minutes", "0"].map(minutesIn)).toEqual([null, null, null, null]);
});

it("revérifie ce que l'IA a compris", () => {
  const guess = (action: string, target = "", value = 0) => fromGuess({ action, target, value }, known);
  expect(guess("open", "First Light")).toMatchObject({ id: "bond" });
  expect(guess("open", "C:\\Windows\\cmd.exe")).toBeNull();
  expect(guess("volume", "", 500)).toBeNull();
  expect(guess("off", "bluetooth")).toMatchObject({ type: "switch", on: false });
  expect(guess("delete_everything")).toBeNull();
  expect(guess("none")).toBeNull();
});

it("demande avant d'éteindre, pas avant de couper le son", () => {
  const ask = (text: string) => confirmation(read(text)![0]) !== null;
  expect(["éteins le PC", "redémarre le PC", "mets le pc en veille", "coupe le bluetooth"].map(ask)).toEqual([true, true, true, true]);
  expect(["coupe le son", "verrouille le PC", "lance 007"].map(ask)).toEqual([false, false, false]);
  expect(said({ type: "game", id: "x", name: "A*B" })).toContain("**AB**");
});
