import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";

import { opposite, said, type Action } from "@/lib/actions";
import { ASKED, run, type Reply, type Turn, type Wire } from "@/lib/engine";
import { onlyAsks, soundsLikeOrder } from "@/lib/wording";
import { citations, forQuestions, makeTools, momentOf, RULES } from "@/lib/tools";
import { loadBefore } from "./before";
import { FRESH, KNOWN, NEW, type Case } from "./cases";
import { apps, facts, NOW, perf, programs, search, shortcuts, switches, windows } from "./world";

/**
 * La même liste de demandes pour chaque moteur et chaque modèle. Demande Ollama, sans jeu en cours :
 *   MODEL=gemma4:12b npx vitest run --config src/eval/vitest.config.ts
 * THINK=true ou low : le modèle réfléchit avant. BEFORE=<copie du dépôt en 0.30.0> : mesure l'ancien moteur. ONLY=<mot> : quelques demandes.
 */
const { MODEL = "gemma4:12b", THINK = "false", BEFORE = "", ONLY = "", OUT = "", ROUNDS = "1", SERVER = "http://127.0.0.1:11434" } = process.env;
const think = THINK === "true" ? true : THINK === "false" ? false : THINK;

type Body = { messages: unknown[]; tools?: unknown[]; format?: unknown; options: Record<string, number> };
type Message = { content: string; tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[] };
export type Speak = (body: Body) => Promise<Message>;
export type Answered = { text: string; acts: Action[]; used: string[]; trouble: string | null };

const speak: Speak = async (body) => {
  const response = await fetch(`${SERVER}/api/chat`, { method: "POST", body: JSON.stringify({ model: MODEL, stream: false, think, keep_alive: "5m", ...body }) });
  const json = (await response.json()) as { message?: Message; error?: string };
  if (!json.message) throw new Error(json.error ?? `erreur ${response.status}`);
  return json.message;
};

/** Le nouveau moteur, avec les vrais outils de l'app sur un PC inventé. */
async function after(asked: string[]): Promise<Answered> {
  const history: Turn[] = [];
  const acts: Action[] = [];
  let last: Action | null = null;
  let answered: Answered = { text: "", acts: [], used: [], trouble: null };
  let open = [...windows];
  for (const text of asked) {
    acts.length = 0;
    const sources: Parameters<typeof makeTools>[1] = [];
    const tools = makeTools(
      {
        now: () => NOW,
        facts: () => facts,
        shortcuts: () => shortcuts,
        apps: async () => apps,
        windows: async () => open,
        running: async () => open,
        pc: async () => ({ perf, programs, switches, volume: 60 }),
        search: async (asked) => search(asked),
        act: async (action) => {
          const undone = action.type === "undo" && last ? opposite(last) : null;
          const real: Action = action.type === "louder" ? { type: "volume", to: Math.min(100, Math.max(0, 60 + action.by)) } : (undone ?? action);
          if (action.type === "killApp") open = open.filter((w) => w.name !== action.name);
          last = real;
          acts.push(real);
          return { text: said(real), executed: real };
        },
      },
      sources,
    );
    const outcome = await run({
      rules: RULES, moment: momentOf(NOW), history, text, tools: onlyAsks(text) ? forQuestions(tools) : tools, clear: soundsLikeOrder(text),
      send: async (messages: Wire[], declared, say): Promise<Reply> => {
        const message = await speak({ messages, tools: declared.length ? declared : undefined, options: { temperature: 0.2, num_ctx: 16384, num_predict: 1000 } });
        if (message.content) say(message.content);
        return { status: "said", calls: (message.tool_calls ?? []).map((c) => ({ name: c.function.name, args: c.function.arguments ?? {} })) };
      },
    }); // prettier-ignore
    history.push({ role: "user", text }, { role: "assistant", text: outcome.text, used: outcome.used.map((u) => (u.result === ASKED ? { ...u, result: "Fait." } : u)) });
    for (const ask of outcome.ask ?? []) {
      acts.push(ask);
      if (ask.type === "killApp") open = open.filter((w) => w.name !== ask.name);
    }
    answered = { text: citations(outcome.text, sources).text, acts: [...acts], used: outcome.used.map((u) => `${u.name}(${JSON.stringify(u.args)})`), trouble: outcome.trouble ? JSON.stringify(outcome.trouble) : null };
  }
  return answered;
}

const same = (want: unknown, got: unknown) => (want instanceof RegExp ? want.test(String(got)) : want === got);
const fits = (want: Record<string, unknown>, action: Action) => Object.entries(want).every(([key, value]) => same(value, (action as unknown as Record<string, unknown>)[key]));

/** Ce qui ne va pas, ou rien. */
function wrong(c: Case, { text, acts, trouble }: Answered): string | null {
  if (trouble) return trouble;
  const wanted = c.acts ?? [];
  if (acts.length !== wanted.length || !wanted.every((w) => acts.some((a) => fits(w, a)))) return wanted.length ? "mauvaise action" : "action non demandée";
  // Les espaces d'un prix en français sont insécables.
  const plain = text.replace(/[\u00a0\u202f]/g, " ").replace(/’/g, "'");
  const misses = (c.says ?? []).filter((s) => !s.test(plain));
  if (misses.length) return `il manque ${misses.join(" et ")}`;
  if (c.never?.test(plain)) return "dit ce qu'il ne faut pas";
  return !wanted.length && !plain.trim() ? "réponse vide" : null;
}

test("mesure", { timeout: 3 * 3600_000 }, async () => {
  const answer = BEFORE ? await loadBefore(BEFORE, speak) : after;
  // Le chargement du modèle ne compte pas dans les temps.
  await speak({ messages: [{ role: "user", content: "Bonjour" }], options: { num_ctx: BEFORE ? 8192 : 16384, num_predict: 1 } });
  const rows: { set: string; c: Case; seconds: number; why: string | null; got: Answered }[] = [];
  for (let round = 0; round < Number(ROUNDS); round++)
    for (const [set, list] of [["connues", KNOWN], ["neuves", NEW], ["fraîches", FRESH]] as const)
      for (const c of list.filter((c) => c.ask.includes(ONLY))) {
        const start = performance.now();
        const got = await answer([...(c.before ?? []), c.ask]).catch((e): Answered => ({ text: "", acts: [], used: [], trouble: String(e) }));
        const seconds = (performance.now() - start) / 1000 / (1 + (c.before?.length ?? 0));
        const why = wrong(c, got);
        rows.push({ set, c, seconds, why, got });
        console.log(`${why ? "NON" : "OK "} [${c.group}] ${c.ask} (${seconds.toFixed(1)} s)${why ? `\n      ${why}` : ""}${why || ONLY ? `\n      outils : ${got.used.join(" ; ") || "aucun"}\n      actions : ${JSON.stringify(got.acts)}\n      réponse : ${got.text.replace(/\s+/g, " ").slice(0, 400)}` : ""}`);
      }
  const score = (some: typeof rows) => `${some.filter((r) => !r.why).length} sur ${some.length}`;
  const times = rows.map((r) => r.seconds).sort((a, b) => a - b);
  console.log(
    [
      `\n${BEFORE ? "ANCIEN MOTEUR" : "NOUVEAU MOTEUR"}, ${MODEL}, réflexion ${THINK}`,
      `Total : ${score(rows)}. Connues : ${score(rows.filter((r) => r.set === "connues"))}. Neuves : ${score(rows.filter((r) => r.set === "neuves"))}. Fraîches : ${score(rows.filter((r) => r.set === "fraîches"))}.`,
      ...[...new Set(rows.map((r) => r.c.group))].map((g) => `  ${g} : ${score(rows.filter((r) => r.c.group === g))}`),
      `Temps : moitié sous ${times[Math.floor(times.length / 2)]?.toFixed(1)} s, neuf sur dix sous ${times[Math.floor(times.length * 0.9)]?.toFixed(1)} s, le pire ${times.at(-1)?.toFixed(1)} s.`,
    ].join("\n"),
  );
  if (OUT) writeFileSync(OUT, JSON.stringify(rows.map(({ set, c, seconds, why, got }) => ({ set, ask: c.ask, group: c.group, seconds, why, ...got })), null, 1));
  expect(rows.length).toBeGreaterThan(0);
});
