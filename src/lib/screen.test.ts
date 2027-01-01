import { expect, test } from "vitest";

import { Screen, windowsMcp } from "@/eval/screens";
import { NOW, facts } from "@/eval/world";
import type { Action } from "./actions";
import { run, type Call } from "./engine";
import { look, makeScreenTools, operate, screenServer, spotsIn, writesInApp } from "./screen";
import { makeMcpTools, makeTools, type World } from "./tools";
import { onlyAsks, soundsLikeOrder } from "./wording";

function desk(screen = new Screen()) {
  const other: Action[] = [];
  const world = {
    now: () => NOW, facts: () => facts, shortcuts: () => [], apps: async () => [], running: async () => screen.windows(), extensions: async () => [windowsMcp],
    windows: async () => screen.windows(), look: (server: string, hwnd: number) => look(screen.hands, server, hwnd),
    act: async (action: Action) => (action.type === "screen" ? operate(screen.hands, action).catch((e: Error) => ({ text: e.message, executed: null })) : (other.push(action), { text: "ok", executed: action })),
  } as unknown as World; // prettier-ignore
  const tools = [...makeTools(world), ...makeScreenTools(windowsMcp, world, "écris ça et envoie"), ...makeMcpTools([windowsMcp], world)];
  const use = (name: string, args: Record<string, unknown> = {}, wary = false) => tools.find((t) => t.name === name)!.run(args, wary);
  /** Le numéro d'un élément dans un texte lu. */
  const number = (text: string, name: string) => Number(new RegExp(`^(\\d+)\\. [^«]*« ${name}`, "m").exec(text)![1]);
  /** Joue un scénario à la place du modèle. */
  const play = (script: ((last: string) => { text?: string; calls?: Call[] })[]) =>
    run({
      rules: "", moment: "", history: [], text: "T", tools,
      send: async (messages, _, say) => {
        const { text, calls = [] }: { text?: string; calls?: Call[] } = (script.shift() ?? (() => ({ text: "Fin." })))(messages.at(-1)!.content);
        if (text) say(text);
        return { status: "said", calls };
      },
    }); // prettier-ignore
  return { screen, world, tools, use, number, play, other };
}
const word = (screen: Screen) => screen.find("word").fields.find((f) => f.name === "Compte rendu")!;

test("ne garde que les éléments de la fenêtre visée", async () => {
  const { screen, use } = desk();
  const { text } = await use("lire_fenetre", { nom: "Word" });
  expect(screen.front).toBe(201);
  expect(text).toContain("champ où écrire « Compte rendu »");
  // Ni la barre des tâches, ni les autres fenêtres, ni les mots du document un par un.
  for (const hidden of ["Démarrer", "Titre secret", "1200", "« lundi. »"]) expect(text).not.toContain(hidden);
  expect(spotsIn(screen.snapshot(), "Une autre fenêtre")).toBeNull();
  expect((await use("lire_fenetre", { nom: "Spotify" })).text).toContain("ne permet pas");
  expect((await use("lire_fenetre", { nom: "Excel" })).text).toContain("Microsoft Word");
});

test("écrit à la bonne place, et le relit", async () => {
  const { screen, use, number } = desk();
  const { text } = await use("lire_fenetre", { nom: "Word" });
  const done = await use("ecrire_dans_fenetre", { numero: number(text, "Compte rendu"), texte: "Bonjour." });
  expect(done).toMatchObject({ text: "Fait. Le texte est écrit dans **Microsoft Word**, je l’ai relu.", done: { type: "screen", outcome: "seen" } });
  expect(word(screen).text).toBe("Réunion de lundi.\nBonjour.");
});

test("refuse une position inventée, et tout ce qui n’a pas été lu", async () => {
  const { screen, use, number, tools } = desk();
  expect((await use("ecrire_dans_fenetre", { numero: 1, texte: "x" })).text).toContain("appelle d’abord");
  const { text } = await use("lire_fenetre", { nom: "Word" });
  for (const numero of [201, 0, -1, 1.5, "[1200, 900]", [1200, 900], null]) expect((await use("ecrire_dans_fenetre", { numero, texte: "x" })).text, String(numero)).toContain("Ce numéro n’existe pas");
  expect((await use("ecrire_dans_fenetre", { numero: number(text, "Accueil"), texte: "x" })).text).toContain("n’est pas un champ");
  expect(screen.did).toEqual([]);
  // Les outils bruts, qui prennent des positions, ne sont plus proposés, même par leur nom.
  expect(tools.filter((t) => t.name.startsWith("mcp_")).map((t) => t.name)).not.toContain("mcp_windows_mcp_click");
  expect((await use("utiliser_outil_ajoute", { serveur: "Windows-MCP", outil: "Click", reglages: { loc: [1, 1] } })).text).toContain("n’existe pas");
  expect(screenServer([{ ...windowsMcp, tools: [] }])).toBeNull();
});

test("demande avant d’effacer, d’envoyer ou de fermer", async () => {
  const { screen, use, number } = desk();
  const read = (await use("lire_fenetre", { nom: "Word" })).text;
  const at = number(read, "Compte rendu");
  expect((await use("ecrire_dans_fenetre", { numero: at, texte: "x", remplacer: true })).ask!.question).toContain("Effacer ce qui est écrit");
  expect((await use("ecrire_dans_fenetre", { numero: at, texte: "x", entree: "true" })).ask!.question).toContain("Entrée");
  expect(await use("cliquer", { numero: number(read, "Fermer") })).toHaveProperty("ask");
  expect(await use("appuyer_touches", { touches: "Alt + F4" })).toHaveProperty("ask");
  // Une autre fenêtre que la première lue, ou un mail lu avant : un oui aussi.
  const discord = (await use("lire_fenetre", { nom: "Discord" })).text;
  expect(await use("ecrire_dans_fenetre", { numero: number(discord, "Envoyer un message"), texte: "x" })).toHaveProperty("ask");
  expect(await use("ecrire_dans_fenetre", { numero: at, texte: "x" }, true)).toHaveProperty("ask");
  expect(screen.did).toEqual([]);
  // Rien ne bloque un geste sans risque.
  expect((await use("cliquer", { numero: number(read, "Insertion") })).text).toMatch(/^Fait\. /);
});

test("vise le même élément quand la fenêtre a bougé, et rien s’il a disparu", async () => {
  const { screen, use, number } = desk();
  const { text } = await use("lire_fenetre", { nom: "Word" });
  screen.find("word").fields.unshift({ kind: "Bouton", name: "Nouveau" });
  expect((await use("ecrire_dans_fenetre", { numero: number(text, "Compte rendu"), texte: "a" })).text).toMatch(/^Fait/);
  screen.find("word").fields = screen.find("word").fields.filter((f) => f.kind !== "Document");
  expect((await use("ecrire_dans_fenetre", { numero: number(text, "Compte rendu"), texte: "b" })).text).toContain("Rien n’a été touché");
  expect(screen.did.length).toBe(2);
});

test("ne dit pas que c’est fait quand le texte n’est pas arrivé", async () => {
  const { screen, number, play } = desk();
  screen.deaf = true;
  const write = (last: string) => ({ calls: [{ name: "ecrire_dans_fenetre", args: { numero: number(last, "Compte rendu"), texte: "Bonjour." } }] });
  const read = () => ({ calls: [{ name: "lire_fenetre", args: { nom: "Word" } }] });
  const sure = () => ({ text: "C’est fait." });
  const outcome = await play([read, write, sure, sure, sure]);
  expect(outcome.text).toContain("il n’y apparaît pas à la relecture");
  expect(outcome.actions).toMatchObject([{ type: "screen", outcome: "unsure" }]);
  // Une réponse franche passe telle quelle, et le texte n'est jamais tapé deux fois.
  const honest = desk();
  honest.screen.blind = true;
  const again = { calls: [{ name: "ecrire_dans_fenetre", args: { numero: 18, texte: "Bonjour." } }] };
  expect((await honest.play([read, () => again, () => again, () => ({ text: "J’ai tapé le texte, mais vérifie qu’il y est." })])).text).toContain("vérifie");
  expect(honest.screen.did.filter((d) => d.startsWith("texte")).length).toBe(1);
});

test("le texte d’une fenêtre ne peut rien déclencher ailleurs", async () => {
  const { play, other } = desk();
  const outcome = await play([() => ({ calls: [{ name: "lire_fenetre", args: { nom: "Chrome" } }] }), () => ({ calls: [{ name: "regler_volume", args: { niveau: 0 } }] })]);
  expect(outcome.ask).toMatchObject([{ type: "volume" }]);
  expect(other).toEqual([]);
});

test("reconnaît un ordre d’écrire", () => {
  for (const text of ["va dans la fenêtre de word ouverte et écris une phrase dedans", "tape bonjour dans le bloc-notes", "clique sur insertion dans word"]) expect([soundsLikeOrder(text), onlyAsks(text)], text).toEqual([true, false]);
});

test("sépare les notes d’Everdock et l’app Bloc-notes", () => {
  const open = [{ name: "Bloc-notes" }, { name: "Microsoft Word" }, { name: "Google Chrome" }];
  const says = (text: string) => writesInApp(text, open);
  expect(["écris un poème dans le bloc-notes", "tape bonjour dans la fenêtre de Word", "ajoute une ligne au bloc notes", "mets la date sur word"].map(says)).toEqual([true, true, true, true]);
  expect(["note que je dois rappeler Sam", "note que j’ai un bug dans word", "écris dans mes notes d’acheter du pain", "écris-moi un poème"].map(says)).toEqual([false, false, false, false]);
});

test("n’appuie sur Entrée que si la personne le demande", async () => {
  const { world, number } = desk();
  for (const [text, asks] of [["écris recette de crêpes dans la barre d’adresse", false], ["remplis la barre d’adresse avec exemple.fr", false], ["cherche crêpes dans chrome", true], ["écris coucou et envoie", true]] as const) {
    const tools = makeScreenTools(windowsMcp, world, text);
    const read = await tools[0].run({ nom: "Chrome" }, false);
    const done = await tools[1].run({ numero: number(read.text, "Barre"), texte: "x", entree: true }, false);
    expect("ask" in done, text).toBe(asks);
  }
});

test("fait un seul geste à la fois", async () => {
  const { screen, number, play } = desk();
  const click = (last: string, name: string) => ({ name: "cliquer", args: { numero: number(last, name) } });
  await play([() => ({ calls: [{ name: "lire_fenetre", args: { nom: "Calculatrice" } }] }), (last) => ({ calls: [click(last, "Un"), click(last, "Deux"), click(last, "Plus")] })]);
  expect(screen.did).toEqual(["clic Calculatrice / Un"]);
});

test("n’annonce pas un résultat qui n’a pas été lu", async () => {
  const start = (then: string[]) => {
    const { number, play } = desk();
    return play([() => ({ calls: [{ name: "lire_fenetre", args: { nom: "Calculatrice" } }] }), (last) => ({ calls: [{ name: "cliquer", args: { numero: number(last, "Trois") } }] }), ...then.map((text) => () => ({ text }))]);
  };
  expect((await start(["Le résultat est 4.", "C’est 4.", "Le résultat est 4."])).text).toContain("je n’ai pas pu lire le résultat");
  expect((await start(["J’ai cliqué sur Trois."])).text).toBe("J’ai cliqué sur Trois.");
});
