import { expect, test } from "vitest";

import { blocks, describe as facts } from "./chat";
import { sampleLibrary, sampleMails, sampleNotes } from "./samples";

const nothing = { deals: null, weather: { city: null, weather: null }, perf: null, programs: null };

test("met en forme la réponse, même à moitié écrite", () => {
  expect(blocks("Voici :\n\n- un\n- deux\n\n- trois\nFin\nsuite\n\n1. a\n2) b")).toEqual([
    { kind: "text", lines: ["Voici :"] },
    { kind: "bullets", lines: ["un", "deux", "trois"] },
    { kind: "text", lines: ["Fin", "suite"] },
    { kind: "numbers", lines: ["a", "b"] },
  ]);
  expect(blocks("**Gras** au début\n```js\n- pas une liste")).toEqual([
    { kind: "text", lines: ["**Gras** au début"] },
    { kind: "code", lines: ["- pas une liste"] },
  ]);
});

test("résume ce que l'app sait, sur une ligne par mail", () => {
  const inbox = { gmail: "exemple@gmail.com", mails: sampleMails, error: null };
  const [first] = sampleMails;
  const mail = { inbox, useful: sampleMails, todo: [first], notes: sampleNotes, done: {} };
  const text = facts({ now: new Date(2026, 11, 28, 15, 30), games: sampleLibrary.games, mail, ...nothing });
  expect(text).toContain("lundi 28 décembre 2026");
  expect(text).toContain(sampleLibrary.games[0].name);
  expect(text.split("\n").filter((l) => l.includes(`de ${first.from}, « ${first.subject} »`))).toHaveLength(1);
  expect(facts({ now: new Date(), games: [], mail: { ...mail, inbox: { ...inbox, gmail: null } }, ...nothing })).toContain("Gmail n’est pas connecté");
});
