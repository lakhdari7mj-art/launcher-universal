import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { sampleLibrary } from "./samples";

export type Store = "Steam" | "Xbox";

export type Game = {
  id: string;
  name: string;
  store: Store;
  sizeBytes: number | null;
  /** Secondes depuis 1970. */
  lastPlayed: number | null;
  playtimeMinutes: number | null;
  drive: string;
};

export type Library = {
  games: Game[];
  drives: { name: string; total: number; free: number }[];
  steamFound: boolean;
};

const REFRESH_AFTER_MS = 60_000;
const SIZE_VALID_MS = 7 * 24 * 3600_000;

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // L'app fonctionne aussi sans mémoire locale.
  }
}

type Launches = Record<string, number>;
type Sizes = Record<string, { bytes: number; at: number }>;

/** Ajoute ce que l'app a noté elle-même, puis trie du plus récent au plus ancien. */
export function mergeGames(games: Game[], launches: Launches, sizes: Sizes): Game[] {
  return games
    .map((g) => ({
      ...g,
      lastPlayed: Math.max(g.lastPlayed ?? 0, launches[g.id] ?? 0) || null,
      sizeBytes: g.sizeBytes ?? sizes[g.id]?.bytes ?? null,
    }))
    .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || a.name.localeCompare(b.name, "fr"));
}

export function useLibrary() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [launches, setLaunches] = useState<Launches>(() => load("launches", {}));
  const [sizes, setSizes] = useState<Sizes>(() => load("sizes", {}));
  const lastRead = useRef(0);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    lastRead.current = Date.now();
    setLoading(true);
    try {
      const next = isTauri() ? await invoke<Library>("get_library") : sampleLibrary;
      setLibrary(next);
      setError(null);
      const known = load<Sizes>("sizes", {});
      for (const game of next.games) {
        if (game.sizeBytes !== null || Date.now() - (known[game.id]?.at ?? 0) < SIZE_VALID_MS) continue;
        // Un dossier à la fois, pour ne pas charger le disque.
        const bytes = await invoke<number>("get_size", { id: game.id }).catch(() => null);
        if (bytes === null) continue;
        known[game.id] = { bytes, at: Date.now() };
        store("sizes", known);
        setSizes({ ...known });
      }
    } catch (e) {
      setError(String(e));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  // Pas de minuterie : on ne relit qu'au retour sur la fenêtre.
  useEffect(() => {
    void refresh();
    const onFocus = () => {
      if (Date.now() - lastRead.current > REFRESH_AFTER_MS) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const launch = useCallback(async (game: Game) => {
    if (isTauri()) await invoke("launch_game", { id: game.id });
    setLaunches((old) => {
      const next = { ...old, [game.id]: Math.floor(Date.now() / 1000) };
      store("launches", next);
      return next;
    });
  }, []);

  return {
    games: library ? mergeGames(library.games, launches, sizes) : [],
    drives: library?.drives ?? [],
    steamFound: library?.steamFound ?? true,
    loaded: library !== null,
    loading,
    error,
    refresh,
    launch,
  };
}

const images = new Map<string, Promise<string | null>>();

export function gameImage(id: string, hero: boolean): Promise<string | null> {
  if (!isTauri()) return Promise.resolve(null);
  const key = `${id}|${hero}`;
  let image = images.get(key);
  if (!image) {
    image = invoke<ArrayBuffer>("get_image", { id, hero })
      .then((bytes) => URL.createObjectURL(new Blob([bytes])))
      .catch(() => null);
    images.set(key, image);
  }
  return image;
}
