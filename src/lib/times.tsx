import { invoke, isTauri } from "@tauri-apps/api/core";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import type { Game } from "./library";
import { sampleTimes } from "./samples";

/** En minutes. */
export type Times = { story: number | null; extras: number | null; complete: number | null; players: number; url: string | null };
type Answer = { connected: boolean; times: Record<string, Times | null>; error: string | null };

export type TimesState = Answer & {
  loading: boolean;
  refresh: () => Promise<void>;
  connect: (id: string, secret: string) => Promise<void>;
  disconnect: () => Promise<void>;
};

const NONE: Answer = { connected: false, times: {}, error: null };
const Context = createContext<TimesState | null>(null);

export const useTimes = () => useContext(Context)!;

export function TimesProvider({ games, children }: { games: Game[]; children: React.ReactNode }) {
  const [answer, setAnswer] = useState<Answer>(NONE);
  const [loading, setLoading] = useState(false);
  // Un jeu installé ou retiré relance la recherche, pas un simple retour sur la fenêtre.
  const ids = games
    .map((g) => g.id)
    .sort()
    .join("|");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setAnswer(isTauri() ? await invoke<Answer>("get_times") : sampleTimes);
    } catch (e) {
      setAnswer((old) => ({ ...old, error: String(e) }));
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    if (ids) void refresh();
  }, [ids, refresh]);

  const connect = async (id: string, secret: string) => {
    if (isTauri()) await invoke("connect_igdb", { id, secret });
    void refresh();
  };
  const disconnect = async () => {
    if (isTauri()) await invoke("disconnect_igdb");
    setAnswer(NONE);
  };
  return <Context.Provider value={{ ...answer, loading, refresh, connect, disconnect }}>{children}</Context.Provider>;
}

/** Le chiffre le plus utile pour une petite place : l'histoire, sinon ce qui existe. */
export function mainTime(times: Times | null | undefined): { minutes: number; label: string } | null {
  if (times?.story) return { minutes: times.story, label: "pour finir l’histoire" };
  if (times?.extras) return { minutes: times.extras, label: "pour l’histoire et des à-côtés" };
  if (times?.complete) return { minutes: times.complete, label: "pour tout finir" };
  return null;
}

/** « 52 h », ou « 1 h 30 » pour un jeu court : au-delà, les minutes ne disent rien. */
export function formatLength(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const half = Math.round(minutes / 30) / 2;
  if (half >= 10) return `${Math.round(minutes / 60)} h`;
  return `${Math.floor(half)} h${half % 1 ? " 30" : ""}`;
}
