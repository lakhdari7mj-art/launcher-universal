import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import type { Action } from "@/lib/actions";
import { apps, facts, NOW, perf, programs, shortcuts, windows } from "./world";
import type { Answered, Speak } from "./run.eval";

/**
 * L'ancien moteur, lu dans une copie du dépôt à la version 0.30.0 : ses règles, ses consignes et ses réglages exacts.
 * Des règles d'abord, puis le modèle choisit un ordre dans une liste, puis il répond à partir d'un long texte, sans pouvoir agir.
 */
export async function loadBefore(folder: string, speak: Speak) {
  const from = (path: string) => import(/* @vite-ignore */ pathToFileURL(`${folder}/src/lib/${path}.ts`).href);
  const [actions, wording, chat] = await Promise.all([from("actions"), from("wording"), from("chat")]);
  const rust = readFileSync(`${folder}/src-tauri/src/chat.rs`, "utf8").replace(/\r\n/g, "\n");
  const literal = (start: string) => {
    const at = rust.indexOf(start);
    const open = rust.indexOf('"', at + (start.startsWith('"') ? 0 : start.length));
    return rust.slice(open + 1, rust.indexOf('"', open + 1)).replace(/\\\n\s*/g, "");
  };
  const RULES = literal("const RULES: &str = ");
  const ORDER_RULES = literal('"Une personne écrit à l\'assistant');
  const ORDERS = [...rust.slice(rust.indexOf("const ORDERS"), rust.indexOf("];", rust.indexOf("const ORDERS"))).matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const known = { games: facts.games, shortcuts };
  const described = String(chat.describe({ ...facts, now: NOW, perf, programs })).slice(0, 11_000);
  void [apps, windows];

  return async (asked: string[]): Promise<Answered> => {
    let last: Action | null = null;
    const history: { role: string; content: string }[] = [];
    let answered: Answered = { text: "", acts: [], used: [], trouble: null };
    for (const text of asked) {
      answered = { text: "", acts: [], used: [], trouble: null };
      let found: Action[] | null = actions.understand(text, known, last);
      if (!found && wording.soundsLikeOrder(text)) {
        const names = [...known.games, ...known.shortcuts].map((k) => k.name).join("\n");
        const reply = await speak({
          messages: [{ role: "system", content: ORDER_RULES }, { role: "user", content: `Jeux et raccourcis :\n${names}\n\nMessage : ${text}` }],
          format: { type: "object", properties: { action: { type: "string", enum: ORDERS }, target: { type: "string" }, value: { type: "number" } }, required: ["action", "target", "value"] },
          options: { temperature: 0, num_ctx: 8192, num_predict: 120 },
        });
        const guess = JSON.parse(/\{[\s\S]*\}/.exec(reply.content)?.[0] ?? "{}");
        const action = actions.fromGuess({ action: guess.action ?? "none", target: guess.target ?? "", value: guess.value ?? 0 }, known);
        found = action && [action];
      }
      if (found) {
        last = found.at(-1) ?? null;
        answered.acts = found.filter((a) => a.type !== "which").map((a) => (a.type === "louder" ? { type: "volume", to: Math.min(100, Math.max(0, 60 + a.by)) } : a));
        answered.text = found.map((a) => actions.said(a)).join("\n");
        continue;
      }
      const help = wording.hint(text, (target: string) => actions.mentions(target, known));
      if (help) {
        answered.text = help;
        continue;
      }
      history.push({ role: "user", content: text });
      const reply = await speak({ messages: [{ role: "system", content: `${RULES}\n\n# Données de l'app\n${described}` }, ...history], options: { temperature: 0.6, num_ctx: 8192, num_predict: 1000 } });
      history.push({ role: "assistant", content: reply.content });
      answered.text = reply.content;
    }
    return answered;
  };
}
