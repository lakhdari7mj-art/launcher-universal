import { invoke, isTauri } from "@tauri-apps/api/core";

import { sampleTotal, sampleParcel } from "./samples";
import { asksForTotal, moneyAnswer, periodIn } from "./money";
import type { Ledger } from "./purchases";
import type { AiTrouble } from "./trouble";

export type Source = { id: string; from: string; subject: string; date: number; link: string };
export type Amount = { label: string; value: number; repeated: boolean; source: Source };
export type Answer = { text: string | null; amounts: Amount[]; sources: Source[]; words: string[]; read: number; found: number; /** Boîte qui n'a pas répondu. */ missing?: string | null; /** Ce que couvre un total calculé par l'app. */ note?: string };
export type Reply = ({ status: "answered" } & Answer) | AiTrouble;

/** Ce que l'app a déjà lu dans les mails. */
export type Read = { ledger: Ledger; searched: Record<string, string>; reading: boolean };

export async function askMails(question: string, { ledger, searched, reading }: Read, now = new Date()): Promise<Reply> {
  // Une addition se fait sans IA, avec les mêmes paiements que la page Budget. Aussi pendant un jeu.
  const sum = moneyAnswer(question, ledger, searched, reading, now);
  if (sum) return { status: "answered", ...sum };
  if (!isTauri()) {
    await new Promise((done) => setTimeout(done, 1200));
    return { status: "answered", ...(/combien/i.test(question) ? sampleTotal : sampleParcel) };
  }
  try {
    return await invoke<Reply>("ask_mails", { question, today: localDay(now), ...(periodIn(question, now).period ?? { from: null, to: null }), total: asksForTotal(question) });
  } catch (e) {
    return { status: "failed", reason: String(e) };
  }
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
