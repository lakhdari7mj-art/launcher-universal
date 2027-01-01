import { expect, test } from "vitest";

import { apps, facts, NOW, perf, programs, search, shortcuts, switches, windows } from "@/eval/world";
import { said, type Action } from "./actions";
import type { Source } from "./questions";
import { onlyAsks } from "./wording";
import type { Spending } from "./spending";
import { asCall, citations, forMails, forQuestions, makeTools, type World } from "./tools";

function pc(more: Partial<World> = {}) {
  const did: Action[] = [];
  const sources: Source[] = [];
  const world: World = {
    now: () => NOW, facts: () => facts, shortcuts: () => shortcuts, apps: async () => apps, windows: async () => windows, running: async () => windows,
    pc: async () => ({ perf, programs, switches, volume: 60 }), search: async (asked) => search(asked), act: async (action) => (did.push(action), { text: said(action), executed: action }), ...more,
  }; // prettier-ignore
  const tools = makeTools(world, sources);
  const use = (name: string, args: Record<string, unknown> = {}, wary = false) => tools.find((t) => t.name === name)!.run(args, wary);
  return { did, sources, tools, use };
}
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

test("ouvre tout de suite, mais demande avant de fermer", async () => {
  const { did, use } = pc();
  await use("ouvrir", { nom: "spotify" });
  expect(did).toEqual([{ type: "open", id: "Spotify", name: "Spotify" }]);
  expect(await use("fermer", { nom: "chrome" })).toMatchObject({ ask: { action: { type: "killApp", name: "Google Chrome", app: "chrome" } } });
  expect((await use("fermer", { nom: "photoshop" })).text).toContain("Google Chrome");
  await use("fenetre", { nom: "vs code", action: "gauche" });
  expect(did.slice(1)).toMatchObject([{ type: "windowSnap", side: "left", target: "Visual Studio Code" }]);
});

test("après un mail lu, toute action attend un oui", async () => {
  const { did, tools, use } = pc();
  const tries: Record<string, Record<string, unknown>> = { ouvrir: { nom: "discord" }, regler_volume: { niveau: 0 }, basculer: { quoi: "son", actif: false }, noter: { texte: "x" }, mode: { nom: "focus" }, presse_papiers: { action: "vider" }, fenetre: { nom: "discord", action: "reduire" }, luminosite: { niveau: 10 }, minuteur: { minutes: 5 } };
  for (const [name, args] of Object.entries(tries)) expect(await use(name, args, true), name).toHaveProperty("ask");
  // Et un mail ne peut même pas proposer le pire.
  for (const [name, args] of [["alimentation", { action: "eteindre" }], ["fermer", { nom: "discord" }], ["basculer", { quoi: "bluetooth", actif: false }]] as const) expect((await use(name, args, true)).text, name).toContain("Refusé");
  expect(did).toEqual([]);
  expect(forMails(tools).every((t) => t.kind === "outside")).toBe(true);
});

test("un outil MCP demande toujours un oui, avec ses réglages affichés", async () => {
  const { did, use } = pc({ extensions: async () => [{ id: "f", name: "Fichiers", tools: [{ name: "write_file", description: "Écrit." }] }] });
  const asked = await use("utiliser_outil_ajoute", { serveur: "fichiers", outil: "write_file", reglages: { path: "a.txt" } });
  expect(asked.ask).toMatchObject({ action: { type: "mcp", server: "f", tool: "write_file" } });
  expect(asked.ask!.question).toContain('"path": "a.txt"');
  expect((await use("utiliser_outil_ajoute", { serveur: "autre", outil: "write_file" })).text).toContain("n’existe pas");
  expect(did).toEqual([]);
});

test("compte les dépenses avec les paiements de la page Budget", async () => {
  const { sources, use } = pc();
  const games = plain((await use("depenses", { periode: "ce mois-ci", categorie: "Jeux vidéo" })).text);
  expect(games).toContain("TOTAL : 44,59 €, 2 paiements");
  expect(citations(`44,59 € [1].`, sources)).toMatchObject({ text: "44,59 €.", sources: [{ from: "Pixelkeys" }] });
  expect((await use("depenses", { periode: "un de ces jours" })).text).toContain("Période non comprise");
  expect((await use("depenses", { periode: "novembre" })).text).toContain("2026-11");
  // Un mois jamais lu est cherché à l'instant.
  const asked: unknown[] = [];
  const paid = (value: number, from: string, spending: Spending) => ({ label: from, value, repeated: false, about: false, spending, seller: from, address: "", source: { id: from, from, subject: "", date: NOW.getTime() / 1000 - 40 * 86400, link: "" } });
  const old = pc({ total: async (question, period) => (asked.push([question, period]), [paid(80, "Vélo", "shopping"), paid(20, "Steam", "other")]) });
  expect(plain((await old.use("depenses", { periode: "novembre" })).text)).toContain("TOTAL : 100,00 €");
  // Steam vend des jeux, quoi que l'IA en dise.
  expect(plain((await old.use("depenses", { periode: "novembre", categorie: "Jeux vidéo" })).text)).toContain("TOTAL : 20,00 €");
  expect(asked[0]).toEqual(["Combien d’argent dépensé en tout ?", { from: "2026-11-01", to: "2026-11-30" }]);
});

test("donne le jour en toutes lettres, et ce que contient un vieux mail", async () => {
  const { use } = pc();
  expect((await use("lire_planning")).text).toContain("mardi 29 décembre (demain), 17:00 à 17:30 : Appel avec Lina");
  expect((await use("chercher_mails", { mots: ["garage", "code"] })).text).toContain("7391");
  expect((await use("lire_mails", { filtre: "tous", expediteur: "Karim" })).text).toContain("47B12");
});

test("une question ne touche à rien, et connaît l'état du son", async () => {
  expect(["pourquoi y'a plus de son ?", "comment on ferme une app ?", "quels jeux j'ai ?"].map(onlyAsks)).toEqual([true, true, true]);
  expect(["tu peux couper le son ?", "ferme discord", "quel jeu j'ai pas fini ? lance le"].map(onlyAsks)).toEqual([false, false, false]);
  const { tools, use } = pc();
  expect(forQuestions(tools).some((t) => t.kind === "act")).toBe(false);
  expect((await use("etat_pc")).text).toContain("son COUPÉ");
  expect((await use("colis")).text).toContain("Épicerie du Pont");
});

test("relit une action faite sans l'IA comme un outil, sauf Spotify", () => {
  expect(asCall({ type: "killApp", name: "Spotify" })).toEqual({ name: "fermer", args: { nom: "Spotify" } });
  expect(asCall({ type: "spotify", kind: "playlist", wanted: "sport" })).toBeNull();
});
