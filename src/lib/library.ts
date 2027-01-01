import { subjectOf } from "./focus";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { logoBox } from "./logo";
import { sampleDetails, sampleLibrary, sampleLogo } from "./samples";
import { getStats } from "./stats";
import { load, store } from "./storage";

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

export type Details = {
  description: string;
  developers: string[];
  released: string | null;
  genres: string[];
  modes: string[];
  controller: string | null;
  metacritic: number | null;
  metacriticUrl: string | null;
  /** Part d'avis positifs en pour cent, et nombre d'avis. */
  reviews: [number, number] | null;
  achievements: number | null;
  screenshots: [string, string][];
  url: string;
};

const REFRESH_AFTER_MS = 60_000;
const SIZE_VALID_MS = 7 * 24 * 3600_000;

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

const FORGOTTEN_DAYS = 60;

/** Les jeux installés qui ne servent plus, les plus gros d'abord. Une date inconnue compte aussi, l'écran le dit. */
export function forgotten(games: Game[], now = Date.now() / 1000): Game[] {
  return games.filter((g) => now - (g.lastPlayed ?? 0) > FORGOTTEN_DAYS * 86_400).sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0));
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
      // Steam ne date pas les parties : l'app note les compteurs à chaque lecture.
      void getStats().catch(() => null);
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

export type Logo = { url: string; width: number; height: number };
const logos = new Map<string, Promise<Logo | null>>();
/** Largeur utile du dessin, pour un écran très fin. */
const LOGO_WIDTH = 900;

/** Le nom dessiné du jeu. Rien s'il n'y en a pas, ou s'il est trop sombre pour se lire sur le fond. */
export function gameLogo(id: string): Promise<Logo | null> {
  let logo = logos.get(id);
  if (!logo) {
    logo = (async () => {
      const source = isTauri() ? URL.createObjectURL(new Blob([await invoke<ArrayBuffer>("get_logo", { id })], { type: "image/png" })) : sampleLogo(id);
      if (!source) return null;
      try {
        return await trimmed(source);
      } finally {
        if (isTauri()) URL.revokeObjectURL(source);
      }
    })().catch(() => {
      // Sans internet, il sera redemandé au prochain passage sur ce jeu.
      logos.delete(id);
      return null;
    });
    logos.set(id, logo);
  }
  return logo;
}

/** Retire le vide autour du logo : sans cela, sa taille à l'écran dépendrait de ses marges. */
async function trimmed(url: string): Promise<Logo | null> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, LOGO_WIDTH / image.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const box = logoBox(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width);
  if (!box) return null;
  const cut = document.createElement("canvas");
  [cut.width, cut.height] = [box.width, box.height];
  cut.getContext("2d")!.drawImage(canvas, -box.x, -box.y);
  const blob = await new Promise<Blob | null>((done) => cut.toBlob(done, "image/webp", 0.95));
  return blob && { url: URL.createObjectURL(blob), width: box.width, height: box.height };
}

const thumbs = new Map<string, Promise<string | null>>();

/** La grande image réduite une fois pour toutes : une longue liste de jeux reste légère en mémoire. */
export function gameThumb(id: string): Promise<string | null> {
  let thumb = thumbs.get(id);
  if (!thumb) {
    thumb = gameImage(id, true).then(async (url) => {
      if (!url) return null;
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 400;
        const scale = Math.max(640 / image.naturalWidth, 400 / image.naturalHeight);
        const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
        canvas.getContext("2d")!.drawImage(image, (640 - width) / 2, (400 - height) / 2, width, height);
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.86));
        return blob && URL.createObjectURL(blob);
      } catch {
        return null;
      }
    });
    thumbs.set(id, thumb);
  }
  return thumb;
}

const covers = new Map<string, Promise<string | null>>();

/** L'image en hauteur. À défaut, l'image large est montrée entière, au centre, sur un fond tiré d'elle-même. */
export function gameCover(id: string): Promise<string | null> {
  if (!isTauri()) return Promise.resolve(null);
  let cover = covers.get(id);
  if (!cover) {
    cover = invoke<ArrayBuffer>("get_game_cover", { id })
      .then((bytes) => URL.createObjectURL(new Blob([bytes])))
      .catch(async () => {
        const url = await gameImage(id, false);
        return url && centred(url).catch(() => null);
      });
    covers.set(id, cover);
  }
  return cover;
}

export type Portrait = { url: string; focus: number };
const portraits = new Map<string, Promise<Portrait | null>>();

const heightOf = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image.naturalHeight;
};

/** Pour un cadre plus haut que large : la plus nette de la jaquette et de l'image large. Steam ne garde souvent qu'une jaquette de 300 x 450. */
export function gamePortrait(id: string): Promise<Portrait | null> {
  if (!isTauri()) return Promise.resolve(null);
  let portrait = portraits.get(id);
  if (!portrait) {
    portrait = (async () => {
      const cover = await invoke<ArrayBuffer>("get_game_cover", { id }).then((bytes) => URL.createObjectURL(new Blob([bytes])), () => null);
      const wide = await gameImage(id, true);
      const [tall, broad] = await Promise.all([cover, wide].map((url) => (url ? heightOf(url).catch(() => 0) : 0)));
      if (wide && broad > tall) return { url: wide, focus: await subjectOf(wide).catch(() => 0.5) };
      return cover && tall ? { url: cover, focus: 0.5 } : null;
    })();
    portraits.set(id, portrait);
  }
  return portrait;
}

export async function centred(url: string): Promise<string | null> {
  const [width, height] = [450, 600];
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const draw = (scale: number) =>
    context.drawImage(
      image,
      (width - image.naturalWidth * scale) / 2,
      (height - image.naturalHeight * scale) / 2,
      image.naturalWidth * scale,
      image.naturalHeight * scale,
    );
  const [fit, fill] = [Math.min(width / image.naturalWidth, height / image.naturalHeight), Math.max(width / image.naturalWidth, height / image.naturalHeight)];
  // Flouté une seule fois, ici : à l'écran ce n'est qu'une image.
  context.filter = "blur(24px) brightness(0.7)";
  draw(fill * 1.15);
  context.filter = "none";
  draw(fit);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.88));
  return blob && URL.createObjectURL(blob);
}

const details = new Map<string, Promise<Details | null>>();

/** `null` si le magasin Steam ne connaît pas ce jeu. */
export function gameDetails(id: string): Promise<Details | null> {
  if (!isTauri()) return new Promise((done) => setTimeout(() => done(sampleDetails), 300));
  let found = details.get(id);
  if (!found) {
    found = invoke<Details | null>("get_details", { id });
    found.catch(() => details.delete(id));
    details.set(id, found);
  }
  return found;
}
