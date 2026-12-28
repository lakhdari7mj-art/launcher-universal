import { invoke, isTauri } from "@tauri-apps/api/core";

import { confirmation, fromGuess, said, soundsLikeOrder, understand, type Action, type Guess, type Tab } from "./actions";
import type { Act } from "./chat";
import type { Game } from "./library";
import { sound, switches, type Sound } from "./pc";
import type { Shortcuts } from "./shortcuts";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import type { AiTrouble } from "./tonight";

type Hands = { games: Game[]; shortcuts: Shortcuts; timer: TimerState; play: (game: Game) => Promise<void>; openTab: (tab: Tab) => void };

const call = async (command: string, args: Record<string, unknown>) => {
  if (isTauri()) await invoke(command, args);
};

/** Fait ce que la personne a demandé dans le chat, avec les mêmes commandes que les boutons de l'app. */
export function useActions({ games, shortcuts, timer, play, openTab }: Hands): { act: Act; run: (action: Action) => Promise<string> } {
  const known = { games, shortcuts: shortcuts.list ?? [] };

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
      case "setting":
        await call("open_setting", { name: action.name });
        break;
      case "power":
        await call("power_action", { action: action.action });
        break;
    }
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
    let actions = understand(text, known);
    if (!actions && isTauri() && soundsLikeOrder(text)) {
      const names = [...known.games, ...known.shortcuts].map((k) => k.name);
      const guess = await invoke<({ status: "ordered" } & Guess) | AiTrouble>("read_order", { text, names }).catch(() => null);
      const action = guess?.status === "ordered" ? fromGuess(guess, known) : null;
      actions = action && [action];
    }
    if (!actions) return null;
    const lines: string[] = [];
    for (const action of actions) {
      const ask = confirmation(action);
      // Une seule question à la fois, et rien après elle : la suite dépend de la réponse.
      if (ask) return { text: [...lines, ask.question].join("\n\n"), ask: action };
      lines.push(await run(action));
    }
    return { text: lines.join("\n\n") };
  };
  return { act, run };
}
