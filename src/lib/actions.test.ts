import { expect, it } from "vitest";

import { confirmation, minutesIn, opposite, said, toRunning, understand, type Action } from "./actions";
import { soundsLikeOrder } from "./wording";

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

it("ouvre une app du menu Démarrer, après ce que la personne a choisi dans Everdock", () => {
  const apps = ["Spotify", "Mail", "Visual Studio Code", "Discord"].map((name) => ({ id: `id-${name}`, name }));
  const open = (text: string) => understand(text, { ...known, apps });
  expect(open("ouvre spotify")).toEqual([{ type: "open", id: "id-Spotify", name: "Spotify" }]);
  expect(open("lance vs code")).toMatchObject([{ type: "open", name: "Visual Studio Code" }]);
  expect(open("ouvre discord")).toMatchObject([{ type: "shortcut", id: 4 }]);
  expect(open("ouvre mes mails")).toMatchObject([{ type: "tab", tab: "mails" }]);
  expect(open("ouvre photoshop")).toBeNull();
});

it("retrouve l'app à fermer sous son nom ou celui de son programme", () => {
  const running = [{ app: "chrome", name: "Google Chrome" }, { app: "chrome", name: "Google Chrome" }, { app: "Code", name: "Visual Studio Code" }, { app: "explorer", name: "Explorateur Windows" }, { app: "Discord", name: "Discord" }];
  const names = (target: string) => toRunning(target, running).map((r) => r.name);
  expect(["chrome", "Google Chrome", "vs code", "discrod", "photoshop"].map(names)).toEqual([["Google Chrome"], ["Google Chrome"], ["Visual Studio Code"], ["Discord"], []]);
});

it("demande avant d'éteindre, pas avant de couper le son", () => {
  const ask = (text: string) => confirmation(read(text)![0]) !== null;
  expect(["éteins le PC", "redémarre le PC", "mets le pc en veille", "coupe le bluetooth"].map(ask)).toEqual([true, true, true, true]);
  expect(["coupe le son", "verrouille le PC", "lance 007"].map(ask)).toEqual([false, false, false]);
  expect(said({ type: "game", id: "x", name: "A*B" })).toContain("**AB**");
});

const sw = (name: string, on: boolean) => ({ type: "switch", name, on });
const media = (action: string) => ({ type: "media", action });

it("comprend les fautes, les tournures courantes et l'inverse de chaque ordre", () => {
  const cases: [string, object][] = [
    ["remet le son", sw("sound", true)],
    ["remet moi le son stp", sw("sound", true)],
    ["remets-moi du son", sw("sound", true)],
    ["réactives le son", sw("sound", true)],
    ["rallume le son", sw("sound", true)],
    ["rend moi le son", sw("sound", true)],
    ["Tu peux remettre le son ?", sw("sound", true)],
    ["coupes le son", sw("sound", false)],
    ["coupe moi le son", sw("sound", false)],
    ["enlève le son", sw("sound", false)],
    ["vire le son", sw("sound", false)],
    ["mute", sw("sound", false)],
    ["démute", sw("sound", true)],
    ["plus fort", { type: "louder", by: 10 }],
    ["mets moins fort", { type: "louder", by: -10 }],
    ["met plus de son", { type: "louder", by: 10 }],
    ["remonte un peu le son", { type: "louder", by: 10 }],
    ["baise le son", { type: "louder", by: -10 }],
    ["c'est trop fort", { type: "louder", by: -10 }],
    ["met le son a 40", { type: "volume", to: 40 }],
    ["remet le volume à trente", { type: "volume", to: 30 }],
    ["mets le son à fond", { type: "volume", to: 100 }],
    ["coupe le micro", sw("mic", false)],
    ["remet le micro", sw("mic", true)],
    ["eteint le wifi", sw("wifi", false)],
    ["remet le wi fi", sw("wifi", true)],
    ["déconnecte le bluetooth", sw("bluetooth", false)],
    ["rallume le blutooth", sw("bluetooth", true)],
    ["met le mode sombre", sw("dark", true)],
    ["remet le thème clair", sw("dark", false)],
    ["enlève le mode sombre", sw("dark", false)],
    ["garde le pc allumé", sw("awake", true)],
    ["laisse le PC se mettre en veille", sw("awake", false)],
    ["empêche le pc de se mettre en veille", sw("awake", true)],
    ["réactive la veille", sw("awake", false)],
    ["met le pc en veille", { type: "power", action: "sleep" }],
    ["met la musique en pose", media("pause")],
    ["met pause", media("pause")],
    ["coupe la zik", media("pause")],
    ["remet la musique", media("play")],
    ["relance la music", media("play")],
    ["met la chanson d'après", media("next")],
    ["change de musique", media("next")],
    ["remet la chanson d'avant", media("previous")],
    ["met un minuteur de 10 min", { type: "timer", minutes: 10 }],
    ["annule le minuteur", { type: "timerStop" }],
    ["éteint le minuteur", { type: "timerStop" }],
    ["eteint l'ordi", { type: "power", action: "off" }],
    ["redemare le pc", { type: "power", action: "restart" }],
    ["vérouille le pc", { type: "power", action: "lock" }],
    ["lances discrod", { type: "shortcut", id: 4 }],
    ["lance-moi first ligth", { type: "game", id: "bond" }],
    ["ouvres les mails", { type: "tab", tab: "mails" }],
    ["annule", { type: "undo" }],
    ["remets comme avant", { type: "undo" }],
  ];
  for (const [text, action] of cases) expect(read(text), text).toMatchObject([action]);
});

it("comprend « remets-le » d'après ce qui vient d'être fait", () => {
  const after = (last: Action, text: string) => understand(text, known, last);
  const cut: Action = { type: "switch", name: "wifi", on: false };
  expect(after(cut, "remet le")).toMatchObject([sw("wifi", true)]);
  expect(after(cut, "rallume")).toMatchObject([sw("wifi", true)]);
  expect(after({ type: "media", action: "pause" }, "remets-la")).toMatchObject([media("play")]);
  expect(after({ type: "timer", minutes: 5 }, "arrête-le")).toMatchObject([{ type: "timerStop" }]);
  expect(read("remets-le")).toBeNull();
  expect(after({ type: "game", id: "bond", name: "007" }, "arrête")).toBeNull();
  expect(opposite(cut)).toMatchObject(sw("wifi", true));
  expect(opposite({ type: "louder", by: 10 }, 35)).toEqual({ type: "volume", to: 35 });
  expect(opposite({ type: "power", action: "off" })).toBeNull();
});

it("ne force pas un ordre dans une phrase qui n'en est pas un", () => {
  for (const text of [
    "Pourquoi le son est coupé",
    "le son est coupé",
    "le son coupé ?",
    "ne coupe pas le son",
    "je ne veux pas éteindre le pc",
    "coupe",
    "mets",
    "remets le son du jeu Zelda",
    "allume la lumière",
    "éteins la télé",
    "plus",
    "quel est le son du jour",
    "mon PC est lent",
    "le jeu passe bien",
    "rallume le pc",
  ])
    expect(read(text), text).toBeNull();
  expect(soundsLikeOrder("remet le bruit")).toBe(true);
  expect(soundsLikeOrder("pourquoi le son est coupé")).toBe(false);
});

it("trouve la musique demandée sans IA", () => {
  const cases: [string, string, string][] = [
    ["mets ma playlist sport", "playlist", "sport"],
    ["Lance la playslit Route de nuit stp", "playlist", "route de nuit"],
    ["tu peux mettre une playlist de jazz ?", "playlist", "jazz"],
    ["mets de la musique calme pour bosser", "playlist", "calme pour bosser"],
    ["mets mes titres likés", "liked", ""],
    ["joue Marée basse sur Spotify", "track", "maree basse"],
    ["mets une playlist", "playlist", ""],
  ];
  for (const [text, kind, wanted] of cases) expect(read(text), text).toEqual([{ type: "spotify", kind, wanted }]);
  expect(read("mets la musique plus fort")).not.toMatchObject([{ type: "spotify" }]);
  expect(read("mets la musique")).toMatchObject([media("play")]);
  expect(read("ouvre Spotify")).toBeNull();
  expect(read("c'est quoi ma playlist sport ?")).toBeNull();
});
