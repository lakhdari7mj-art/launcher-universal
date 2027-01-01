import { invoke, isTauri } from "@tauri-apps/api/core";

import { converse } from "./converse";
import { run } from "./engine";
import { sampleTotal, sampleParcel } from "./samples";
import { moneyAnswer } from "./money";
import { citations, forMails, makeTools, momentOf, RULES, type World } from "./tools";
import type { AiTrouble } from "./trouble";

export type Source = { id: string; from: string; subject: string; date: number; link: string };
export type Amount = { label: string; value: number; repeated: boolean; source: Source };
export type Answer = { text: string | null; amounts: Amount[]; sources: Source[]; words: string[]; read: number; found: number; /** Boîte qui n'a pas répondu. */ missing?: string | null; /** Ce que couvre un total calculé par l'app. */ note?: string };
export type Reply = ({ status: "answered" } & Answer) | AiTrouble;

export async function askMails(question: string, world: World): Promise<Reply> {
  const { ledger, searched, unfinished } = world.facts().mail;
  // Une addition se fait sans IA, avec les mêmes paiements que la page Budget. Aussi pendant un jeu.
  const sum = moneyAnswer(question, ledger, searched, unfinished, world.now());
  if (sum) return { status: "answered", ...sum };
  if (!isTauri()) {
    await new Promise((done) => setTimeout(done, 1200));
    return { status: "answered", ...(/combien/i.test(question) ? sampleTotal : sampleParcel) };
  }
  // Le même moteur que le chat, avec les seuls outils qui lisent.
  const given: Source[] = [];
  const { text, trouble } = await run({ rules: RULES, moment: momentOf(world.now()), history: [], text: question, tools: forMails(makeTools(world, given)), send: converse });
  void invoke("rest_ai").catch(() => {});
  if (trouble) return trouble;
  const cited = citations(text, given);
  return { status: "answered", text: cited.text || "Je n’ai pas trouvé la réponse dans tes mails.", amounts: [], sources: cited.sources, words: [], read: 0, found: 0, note: "Réponse de l’IA de ton PC, d’après tes mails." };
}

/** « 2026-12-27 », à l'heure du PC. */
export function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Additionne en centimes : les nombres à virgule se trompent parfois d'un rien. */
export function total(amounts: Amount[], kept: Set<number>): number {
  return amounts.reduce((sum, a, i) => sum + (kept.has(i) ? Math.round(a.value * 100) : 0), 0) / 100;
}
