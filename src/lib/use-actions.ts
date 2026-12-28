import { invoke, isTauri } from "@tauri-apps/api/core";
import { useRef } from "react";

import { confirmation, fromGuess, mentions, opposite, quote, said, understand, type Action, type Guess, type Tab } from "./actions";
import type { Act } from "./chat";
import type { Game } from "./library";
import { sound, switches, type Sound } from "./pc";
import { withName, type Order } from "./playlists";
import type { Shortcuts } from "./shortcuts";
import { getTracks, search, type SpotifyState } from "./spotify";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import type { AiTrouble } from "./trouble";
import { hint, soundsLikeOrder } from "./wording";

type Hands = { games: Game[]; shortcuts: Shortcuts; timer: TimerState; spotify: SpotifyState; play: (game: Game) => Promise<void>; openTab: (tab: Tab) => void };

const call = async (command: string, args: Record<string, unknown>) => {
  if (isTauri()) await invoke(command, args);
};

/** Fait ce que la personne a demandé dans le chat, avec les mêmes commandes que les boutons de l'app. */
export function useActions({ games, shortcuts, timer, spotify, play, openTab }: Hands): { act: Act; run: (action: Action) => Promise<string> } {
  const known = { games, shortcuts: shortcuts.list ?? [] };

  // Ce que le chat vient de faire, pour « remets-le » et « annule ».
  const last = useRef<{ action: Action; undo: Action | null } | null>(null);

  /** Cherche ce qui est demandé, d'abord chez la personne, et le lance. */
  const playSpotify = async ({ kind, wanted }: Extract<Action, { type: "spotify" }>): Promise<string> => {
    if (!spotify.playlists) return "Spotify n’est pas connecté. Dans l’onglet PC, clique sur « Connecter Spotify » dans le widget de musique.";
    const go = async (order: Order, text: string) => {
      const refused = await spotify.start(order);
      if (refused) return `Je n’ai pas pu lancer la musique : ${refused}`;
      const action: Action = { type: "spotify", kind, wanted };
      last.current = { action, undo: opposite(action) };
      return text;
    };
    if (kind === "liked") {
      const { tracks } = await getTracks(null, 0);
      return tracks.length ? go({ tracks: tracks.map((t) => t.uri), shuffle: true }, "Je lance tes titres likés, dans le désordre.") : "Tu n’as pas encore de titre liké sur Spotify.";
    }
    if (!wanted) return "Laquelle ? Écris « mets ma playlist » suivi de son nom.";
    if (kind === "playlist") {
      const mine = withName(spotify.playlists, wanted);
      if (mine.length > 1) return said({ type: "which", names: mine.map((p) => p.name) });
      if (mine.length === 1) return go({ playlist: mine[0].uri }, `Je lance ta playlist ${quote(mine[0].name)}.`);
    }
    const found = await search(wanted);
    if (kind === "playlist" && found.playlists.length) return go({ playlist: found.playlists[0].uri }, `Je lance la playlist ${quote(found.playlists[0].name)}, trouvée sur Spotify.`);
    const [first] = found.tracks;
    return first ? go({ tracks: found.tracks.map((t) => t.uri) }, `Je lance ${quote(first.name)}, de ${quote(first.artist)}.`) : `Je n’ai rien trouvé pour ${quote(wanted)} sur Spotify.`;
  };

  const apply = async (action: Action): Promise<string> => {
    switch (action.type) {
      case "game": {
        const game = games.find((g) => g.id === action.id);
        if (!game) return "Ce jeu n’est plus installé.";
        await play(game);
        break;
      }
      case "shortcut": {
        const shortcut = known.shortcuts.find((s) => s.id === action.id);
        if (!shortcut) return "Ce raccourci n’existe plus.";
        await shortcuts.open(shortcut);
        break;
      }
      case "tab":
        openTab(action.tab);
        break;
      case "volume":
      case "louder": {
        const now = isTauri() ? await invoke<Sound>("get_sound") : { volume: 40 };
        if (now.volume === null) return "Je ne trouve pas de sortie audio.";
        const to = action.type === "volume" ? action.to : Math.min(100, Math.max(0, Math.round(now.volume) + action.by));
        await call("set_volume", { percent: to });
        void sound.refresh();
        last.current = { action, undo: opposite(action, Math.round(now.volume)) };
        return said({ type: "volume", to });
      }
      case "switch":
        await call("set_switch", { name: action.name, on: action.on });
        void switches.refresh();
        void sound.refresh();
        break;
      case "media": {
        const track = isTauri() ? (await invoke<Sound>("get_sound")).track : { playing: action.action !== "play" };
        if (!track) return "Aucune musique n’est ouverte sur le PC.";
        // Windows ne sait que basculer : ne rien faire si c'est déjà bon.
        if (action.action === "play" && track.playing) return "La musique joue déjà.";
        if (action.action === "pause" && !track.playing) return "La musique est déjà en pause.";
        await call("control_media", { action: action.action });
        void sound.refresh();
        break;
      }
      case "spotify":
        return playSpotify(action);
      case "timer":
        timer.start(action.minutes);
        break;
      case "timerStop":
        if (!timer.running) return "Aucun minuteur n’est lancé.";
        timer.stop();
        break;
      case "note": {
        const old = load<string>("notepad", "");
        store("notepad", `${old}${old && !old.endsWith("\n") ? "\n" : ""}${action.text}`);
        break;
      }
      case "unnote": {
        const old = load<string>("notepad", "");
        if (!old.endsWith(action.text)) return "Tes notes ont changé depuis : retire-la dans l’onglet PC.";
        store("notepad", old.slice(0, old.length - action.text.length).replace(/\n$/, ""));
        break;
      }
      case "undo": {
        const undo = last.current?.undo;
        return undo ? await apply(undo) : "Je n’ai rien à annuler.";
      }
      case "setting":
        await call("open_setting", { name: action.name });
        break;
      case "power":
        await call("power_action", { action: action.action });
        break;
    }
    if (action.type !== "which") last.current = { action, undo: opposite(action) };
    return said(action);
  };

  const run = async (action: Action) => {
    try {
      return await apply(action);
    } catch (e) {
      return `Je n’ai pas pu le faire : ${e}`;
    }
  };

  const act: Act = async (text) => {
    let actions = understand(text, known, last.current?.action);
    if (!actions && isTauri() && soundsLikeOrder(text)) {
      const names = [...known.games, ...known.shortcuts].map((k) => k.name);
      const guess = await invoke<({ status: "ordered" } & Guess) | AiTrouble>("read_order", { text, names }).catch(() => null);
      const action = guess?.status === "ordered" ? fromGuess(guess, known) : null;
      actions = action && [action];
    }
    if (!actions) {
      const help = hint(text, (target) => mentions(target, known));
      return help ? { text: help } : null;
    }
    const lines: string[] = [];
    for (const action of actions) {
      const ask = confirmation(action.type === "undo" ? (last.current?.undo ?? action) : action);
      // Une seule question à la fois, et rien après elle : la suite dépend de la réponse.
      if (ask) return { text: [...lines, ask.question].join("\n\n"), ask: action.type === "undo" ? (last.current?.undo ?? action) : action };
      lines.push(await run(action));
    }
    return { text: lines.join("\n\n") };
  };
  return { act, run };
}
