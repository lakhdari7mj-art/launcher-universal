import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useRef, useState } from "react";

import { sound } from "./pc";
import { orderKey, quick, type Order, type Playlist, type Track, type Tracks } from "./playlists";
import { samplePlaylists, sampleTracks } from "./samples";
import { load, store } from "./storage";
import { useFresh } from "./fresh";

const MAX_RECENT = 12;
const REFRESH_AFTER_MS = 3600_000;
/** Une lecture lancée depuis une liste de titres emporte aussi les suivants. */
export const MAX_FOLLOWING = 100;

export const getTracks = (playlist: string | null, page: number): Promise<Tracks> =>
  isTauri() ? invoke("get_tracks", { playlist, page }) : Promise.resolve({ tracks: sampleTracks, more: false });

export const search = (words: string): Promise<{ tracks: Track[]; playlists: Playlist[] }> =>
  isTauri() ? invoke("search_spotify", { words }) : Promise.resolve({ tracks: sampleTracks.slice(0, 6), playlists: samplePlaylists.slice(0, 5) });

export const getQueue = (): Promise<Track[]> => (isTauri() ? invoke("get_queue") : Promise.resolve(sampleTracks));

export const addToQueue = async (uri: string) => {
  if (isTauri()) await invoke("add_to_queue", { uri });
};

/** `playlists` : `undefined` tant qu'on ne sait pas, `null` si Spotify n'est pas connecté. */
export function useSpotify() {
  const [playlists, setPlaylists] = useState<Playlist[] | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>(() => load("spotify-recent", []));
  /** Ce qui est en train de démarrer, désigné par `orderKey`. */
  const [starting, setStarting] = useState<string | null>(null);

  const lastRead = useRef(0);
  const refresh = useCallback(async () => {
    lastRead.current = Date.now();
    try {
      setPlaylists(isTauri() ? await invoke<Playlist[] | null>("get_playlists") : samplePlaylists);
      setError(null);
    } catch (e) {
      // Connecté, mais Spotify n'a pas donné la liste : celle d'avant reste.
      setPlaylists((old) => old ?? []);
      setError(String(e));
    }
  }, []);
  useFresh(refresh, REFRESH_AFTER_MS, lastRead);

  const connect = useCallback(
    async (clientId: string) => {
      if (isTauri()) await invoke("connect_spotify", { clientId });
      await refresh();
    },
    [refresh],
  );
  const disconnect = useCallback(async () => {
    try {
      if (isTauri()) await invoke("disconnect_spotify");
      // Spotify demande de ne rien garder du compte après la déconnexion.
      setRecent([]);
      store("spotify-recent", []);
      setPlaylists(null);
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, []);
  /** Rend l'explication si Spotify refuse, `null` si la musique est partie. */
  const start = useCallback(async (order: Order, preview?: { title: string; artist: string }): Promise<string | null> => {
    setStarting(orderKey(order));
    setError(null);
    if (preview) {
      // Mise à jour optimiste immédiate pour supprimer la sensation de latence au clic.
      sound.set((s) => ({
        ...s,
        track: { title: preview.title, artist: preview.artist, playing: true, position: 0, length: null },
      }));
    }
    try {
      if (isTauri()) await invoke("play_spotify", { order: { ...order, tracks: order.tracks?.slice(0, MAX_FOLLOWING) ?? [] } });
      const { playlist } = order;
      if (playlist)
        setRecent((old) => {
          const next = [playlist, ...old.filter((u) => u !== playlist)].slice(0, MAX_RECENT);
          store("spotify-recent", next);
          return next;
        });
      // Rafraîchissement en rafale courte pour capter le changement dès que Windows SMTC bascule.
      window.setTimeout(() => void sound.refresh(), 200);
      window.setTimeout(() => void sound.refresh(), 550);
      window.setTimeout(() => void sound.refresh(), 1100);
      return null;
    } catch (e) {
      void sound.refresh();
      setError(String(e));
      return String(e);
    } finally {
      setStarting(null);
    }
  }, []);
  return { playlists: playlists && quick(playlists, recent), error, starting, refresh, connect, disconnect, start };
}

export type SpotifyState = ReturnType<typeof useSpotify>;
