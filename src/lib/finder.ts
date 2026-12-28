import { invoke, isTauri } from "@tauri-apps/api/core";

import { sampleSuggestions } from "./samples";
import type { AiTrouble } from "./trouble";

/** Un jeu du magasin Steam que la personne n'a pas. */
export type Suggestion = {
  id: number;
  name: string;
  image: string | null;
  url: string;
  price: number | null;
  oldPrice: number | null;
  percent: number;
  /** Avis positifs en pour cent, et nombre d'avis. */
  reviews: [number, number] | null;
  reason: string;
};

export type Finding = { status: "found"; games: Suggestion[] } | AiTrouble;

export async function findGames(wish: string, seen: number[]): Promise<Finding> {
  if (!isTauri()) {
    await new Promise((done) => setTimeout(done, 900));
    return { status: "found", games: sampleSuggestions };
  }
  try {
    return await invoke<Finding>("find_games", { wish, seen });
  } catch (e) {
    return { status: "failed", reason: String(e) };
  }
}
