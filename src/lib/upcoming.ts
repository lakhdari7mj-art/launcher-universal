import { invoke, isTauri } from "@tauri-apps/api/core";

import { sampleReleases } from "./samples";

export type Release = {
  id: number;
  name: string;
  image: string | null;
  url: string;
  /** Secondes depuis 1970, seulement si le jour ou le mois est annoncé. */
  date: number | null;
  precision: "day" | "month" | "unknown";
  near: string | null;
  wished: boolean;
};

const VALID_MS = 6 * 3600_000;
let known: { at: number; list: Promise<Release[]> } | null = null;

/** Demandé seulement à l'ouverture du calendrier, puis gardé quelques heures. */
export function getUpcoming(): Promise<Release[]> {
  if (!isTauri()) return Promise.resolve(sampleReleases);
  if (!known || Date.now() - known.at > VALID_MS) {
    const list = invoke<Release[]>("get_upcoming");
    known = { at: Date.now(), list };
    list.catch(() => (known = null));
  }
  return known.list;
}

/** « Janvier 2027 », puis les jeux de ce mois. Les jeux sans date finissent la liste. */
export function byMonth(releases: Release[]): [string, Release[]][] {
  const months = new Map<string, Release[]>();
  for (const release of releases) {
    const text = release.date ? new Date(release.date * 1000).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : "date à venir";
    const label = text[0].toUpperCase() + text.slice(1);
    months.set(label, [...(months.get(label) ?? []), release]);
  }
  return [...months];
}
