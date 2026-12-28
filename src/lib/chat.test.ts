import { expect, test } from "vitest";

import { describe as facts, localModel, toSend } from "./chat";
import { plan } from "./planning";
import { sampleLibrary, sampleMails, sampleNotes } from "./samples";

const nothing = { agenda: [], deals: null, weather: { city: null, weather: null }, perf: null, programs: null };

type Run = Parameters<ReturnType<typeof localModel>["run"]>[0];
const text = (value: string) => ({ type: "text" as const, text: value });
const question = { role: "user" as const, content: [text("Bonjour")] };

test("n'envoie que le texte à l'IA", () => {
  const messages = [question, { role: "assistant" as const, content: [] }, { role: "assistant" as const, content: [text("Sa"), text("lut")] }];
  expect(toSend(messages)).toEqual([
    { role: "user", content: "Bonjour" },
    { role: "assistant", content: "Salut" },
  ]);
  const order = [question, { role: "assistant" as const, content: [text("Je lance Alpha.")], metadata: { custom: { acted: true } } }, question];
  expect(toSend(order)).toEqual([{ role: "user", content: "Bonjour" }]);
});

test("exécute un ordre sans interroger l'IA", async () => {
  const run = localModel(() => "", async (asked) => (asked === "Bonjour" ? { text: "Fait." } : null)).run({ messages: [question], abortSignal: new AbortController().signal } as unknown as Run);
  const seen = [];
  for await (const step of run as AsyncGenerator<unknown>) seen.push(step);
  expect(seen).toMatchObject([{ content: [{ text: "Fait." }], metadata: { custom: { acted: true } } }]);
});

test("écrit la réponse peu à peu, et s'arrête à la demande", async () => {
  const stop = new AbortController();
  const run = localModel(() => "").run({ messages: [question], abortSignal: stop.signal } as unknown as Run);
  const seen: string[] = [];
  for await (const step of run as AsyncGenerator<{ content: { text: string }[] }>) {
    seen.push(step.content[0].text);
    if (seen.length === 3) stop.abort();
  }
  expect(seen).toHaveLength(3);
  expect(seen[2].startsWith(seen[1])).toBe(true);
});

test("résume ce que l'app sait, sur une ligne par mail", () => {
  const inbox = { gmail: "exemple@gmail.com", outlook: false, mails: sampleMails, error: null };
  const [first] = sampleMails;
  const mail = { inbox, useful: sampleMails, todo: [first], notes: sampleNotes, done: {}, tasks: plan(sampleMails, sampleNotes, {}, {}), ledger: {}, received: {}, manual: [], hidden: {} };
  const known = facts({ now: new Date(2026, 11, 28, 15, 30), games: sampleLibrary.games, mail, ...nothing });
  expect(known).toContain("lundi 28 décembre 2026");
  expect(known).toContain(sampleLibrary.games[0].name);
  expect(known.split("\n").filter((l) => l.includes(`de ${first.from}, « ${first.subject} »`))).toHaveLength(1);
  expect(facts({ now: new Date(), games: [], mail: { ...mail, inbox: { ...inbox, gmail: null } }, ...nothing })).toContain("Aucune boîte mail");
});
