import { expect, test } from "vitest";

import type { Action } from "./actions";
import { localModel, restore, save, turnsOf, type Link } from "./chat";
import type { Call, Wire } from "./engine";
import type { World } from "./tools";

type Run = Parameters<ReturnType<typeof localModel>["run"]>[0];
type Step = { content: { text: string }[]; metadata: { custom: Record<string, unknown> } };
const said = (role: "user" | "assistant", value: string, custom = {}, id = value) => ({ id, role, content: [{ type: "text" as const, text: value }], metadata: { custom } });

/** Un PC de test : `did` reçoit les actions faites. */
function setup(link: Partial<Link> = {}) {
  const did: Action[] = [];
  const answers: Record<string, string> = {};
  const facts = { games: [{ id: "a", name: "Alpha" }], mail: { inbox: null } };
  const world = { now: () => new Date(2026, 11, 28, 21), facts: () => facts, shortcuts: () => [], apps: async () => [], act: async (action: Action) => (did.push(action), { text: "C’est lancé.", executed: action }) } as unknown as World;
  const model = localModel({ act: async () => null, world: () => world, answers: () => answers, settle: (id, text) => void (answers[id] = text), ...link });
  const ask = async (messages: unknown[], stop = new AbortController(), most = Infinity) => {
    const seen: Step[] = [];
    for await (const step of model.run({ messages, abortSignal: stop.signal } as unknown as Run) as AsyncGenerator<Step>) if (seen.push(step) === most) stop.abort();
    return seen;
  };
  return { did, answers, ask };
}

test("répond sans l'IA quand la demande est simple", async () => {
  const { ask } = setup({ act: async (text) => (text === "coupe le son" ? { text: "Le son est coupé.", actions: [{ type: "switch", name: "sound", on: false }] } : null), send: () => Promise.reject(new Error("inutile")) });
  const [only, more] = await ask([said("user", "coupe le son")]);
  expect(only).toMatchObject({ content: [{ text: "Le son est coupé." }], metadata: { custom: { acted: true, used: [{ name: "basculer", args: { quoi: "son", actif: false } }] } } });
  expect(more).toBeUndefined();
});

test("laisse le modèle choisir un outil, puis montre ce qui a été fait", async () => {
  const replies: { text: string; calls: Call[] }[] = [{ text: "", calls: [{ name: "ouvrir", args: { nom: "alpha" } }] }, { text: "Bon jeu !", calls: [] }];
  const sent: Wire[][] = [];
  const { did, ask } = setup({ send: async (messages, _, say) => {
    sent.push([...messages]);
    const { text, calls } = replies.shift()!;
    if (text) say(text);
    return { status: "said", calls };
  } });
  const seen = await ask([said("user", "j'ai envie d'une partie d'Alpha")]);
  expect(did).toEqual([{ type: "game", id: "a", name: "Alpha" }]);
  expect(seen.some((s) => s.metadata.custom.step === "J’ouvre…")).toBe(true);
  expect(seen.at(-1)).toMatchObject({ content: [{ text: "Bon jeu !" }], metadata: { custom: { acted: true, step: null, actions: [{ type: "game" }] } } });
  expect(sent[1].at(-1)).toMatchObject({ role: "tool", tool_name: "ouvrir", content: "Fait. C’est lancé." });
});

test("attend un oui écrit, et ne fait rien sur un non", async () => {
  const kill: Action = { type: "killApp", name: "Discord", app: "Discord" };
  const pending = [said("user", "ferme discord"), said("assistant", "Fermer ?", { ask: [kill] }, "q")];
  const yes = setup();
  expect((await yes.ask([...pending, said("user", "oui vas-y")])).at(-1)).toMatchObject({ content: [{ text: "C’est lancé." }] });
  expect(yes.did).toEqual([kill]);
  // Une seconde fois, il n'y a plus rien à accepter.
  await setup({ answers: () => ({ q: "Tu as dit oui." }), send: async () => ({ status: "playing" }) }).ask([...pending, said("user", "oui")]);
  const no = setup();
  await no.ask([...pending, said("user", "non")]);
  expect([no.did, no.answers.q]).toEqual([[], "D’accord, je ne fais rien."]);
});

test("écrit la réponse peu à peu, et s'arrête à la demande", async () => {
  const seen = (await setup().ask([said("user", "Bonjour")], new AbortController(), 3)).map((s) => s.content[0].text);
  expect(seen).toHaveLength(3);
  expect(seen[2].startsWith(seen[1])).toBe(true);
});

test("ne donne jamais Spotify à l'IA, même quand la demande a échoué", () => {
  const used = [{ name: "fermer", args: { nom: "Discord" }, result: "Fait.", kind: "act" as const }];
  const messages = [said("user", "mets ma playlist sport"), said("assistant", "Je lance ta playlist **Sport**."), said("user", "ferme discord"), said("assistant", "Fermer ?", { used }, "q"), said("assistant", "", {}, "vide")];
  expect(turnsOf(messages, { q: "Discord est fermé." })).toEqual([
    { role: "user", text: "ferme discord" },
    { role: "assistant", text: "Fermer ?\nDiscord est fermé.", used, outside: false },
  ]);
  // Une vieille réponse sans origine connue compte comme venue d'ailleurs.
  expect(turnsOf([said("assistant", "Bonjour")])).toMatchObject([{ outside: true }]);
});

test("se souvient, après une réouverture, qu'un texte vient d'ailleurs", () => {
  const used = [{ name: "lire_mails", args: {}, result: "x".repeat(900), kind: "outside" as const }];
  const messages = [said("user", "mes mails ?"), said("assistant", "Un mail.", { used }), said("user", "combien ?"), said("assistant", "12 €", { used: [], outside: true })];
  const back = turnsOf(restore(save(messages)) as unknown as Parameters<typeof turnsOf>[0]);
  expect(back[1]).toMatchObject({ used: [{ kind: "outside", result: "x".repeat(300) }] });
  expect(back[3]).toMatchObject({ outside: true });
});
