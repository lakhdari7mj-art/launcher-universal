import { invoke, isTauri } from "@tauri-apps/api/core";

import { poll } from "./poll";

/** Les images par seconde. `denied` : Windows attend l'accord de la personne. `waiting` : ce jeu ne les annonce pas, ou pas encore. */
export type Reading = { state: "denied" } | { state: "waiting" } | { state: "on"; fps: number; low: number | null };
export type Download = { id: number; name: string; done: number; total: number };
/** `on` : `null` sans micro. `user` : l'app qui l'écoute. */
export type Mic = { on: boolean | null; user: string | null };
export type Kept = { name: string; folder: boolean };

const TRY = isTauri() ? null : new URLSearchParams(location.search);
const shaky = (value: number, by: number) => Math.round(value + (Math.random() - 0.5) * by);

export const frames = poll<Reading>(
  async () => (isTauri() ? invoke<Reading>("get_frames") : TRY!.get("fps") === "denied" ? { state: "denied" } : { state: "on", fps: shaky(142, 8), low: shaky(98, 6) }),
  { every: 1000, light: 1000 },
);
/** Rien pendant une partie : Steam met ses téléchargements en pause. */
export const downloads = poll<Download[]>(
  async () => (isTauri() ? invoke<Download[]>("get_downloads") : TRY?.has("steam") ? [{ id: 1, name: "Brume Haute", done: 31.4e9, total: 84e9 }] : []),
  { every: 10_000, light: null },
);
export const mic = poll<Mic>(async () => (isTauri() ? invoke<Mic>("get_mic") : { on: true, user: TRY?.has("mic") ? "Discussion" : null }), { every: 3000, light: 6000 });
