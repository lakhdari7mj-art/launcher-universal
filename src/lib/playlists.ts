export type Playlist = { uri: string; name: string; image: string | null; owner: string | null; tracks: number };
export type Track = { uri: string; name: string; artist: string; image: string | null; seconds: number };
export type Tracks = { tracks: Track[]; more: boolean };
/** Une playlist, à partir d'un titre si besoin, ou une suite de titres. */
export type Order = { playlist?: string; tracks?: string[]; shuffle?: boolean };

/** Les playlists lancées d'ici en dernier passent devant, le reste garde l'ordre de Spotify. */
export function quick(list: Playlist[], recent: string[]): Playlist[] {
  const known = recent.flatMap((uri) => list.find((p) => p.uri === uri) ?? []);
  return [...known, ...list.filter((p) => !known.includes(p))];
}

/** 201 secondes : « 3:21 ». */
export const trackLength = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Ce qui désigne un lancement, pour montrer lequel est en train de partir. */
export const orderKey = ({ playlist, tracks }: Order) => tracks?.[0] ?? playlist ?? "";
