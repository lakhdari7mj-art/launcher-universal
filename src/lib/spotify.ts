import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";

import { samplePlaylists } from "./samples";

export type Playlist = { uri: string; name: string; image: string | null; owner: string | null; tracks: number };

/** `playlists` : `undefined` tant qu'on ne sait pas, `null` si Spotify n'est pas connecté. */
export function useSpotify() {
  const [playlists, setPlaylists] = useState<Playlist[] | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setPlaylists(isTauri() ? await invoke<Playlist[] | null>("get_playlists") : samplePlaylists);
      setError(null);
    } catch (e) {
      // Connecté, mais Spotify n'a pas donné la liste : celle d'avant reste.
      setPlaylists((old) => old ?? []);
      setError(String(e));
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const connect = useCallback(
    async (clientId: string) => {
      await invoke("connect_spotify", { clientId });
      await refresh();
    },
    [refresh],
  );
  const disconnect = useCallback(async () => {
    if (isTauri()) await invoke("disconnect_spotify");
    setPlaylists(null);
    setError(null);
  }, []);
  return { playlists, error, refresh, connect, disconnect };
}

export type SpotifyState = ReturnType<typeof useSpotify>;

export async function play(uri: string): Promise<void> {
  if (isTauri()) await invoke("play_playlist", { uri });
}
