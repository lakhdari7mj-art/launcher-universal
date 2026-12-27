import { invoke, isTauri } from "@tauri-apps/api/core";

import type { Game } from "./library";

export type AiTrouble =
  { status: "playing" } | { status: "ollamaClosed" } | { status: "modelMissing"; model: string } | { status: "failed"; reason: string };

export type Tonight = { status: "picked"; picks: { id: string; reason: string }[] } | AiTrouble;

export async function askTonight(minutes: number, mood: string, wish: string, games: Game[]): Promise<Tonight> {
  if (!isTauri()) {
    await new Promise((done) => setTimeout(done, 1200));
    const reasons = [
      "Tu es bien avancé dans l’histoire, et une session de deux heures suffit pour finir un chapitre.",
      "Des courses rapides, faciles à arrêter quand tu veux.",
      "Calme et sans pression, si tu préfères te poser.",
    ];
    return { status: "picked", picks: games.slice(0, 3).map((g, i) => ({ id: g.id, reason: reasons[i] })) };
  }
  try {
    return await invoke<Tonight>("tonight", { minutes, mood, wish });
  } catch (e) {
    return { status: "failed", reason: String(e) };
  }
}
