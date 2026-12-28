import { invoke, isTauri } from "@tauri-apps/api/core";
import { useRef } from "react";

import { confirmation, fromGuess, mentions, opposite, said, understand, type Action, type Guess, type Tab } from "./actions";
import type { Act } from "./chat";
import type { Game } from "./library";
import { sound, switches, type Sound } from "./pc";
import type { Shortcuts } from "./shortcuts";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import type { AiTrouble } from "./tonight";
import { hint, soundsLikeOrder } from "./wording";

type Hands = { games: Game[]; shortcuts: Shortcuts; timer: TimerState; play: (game: Game) => Promise<void>; openTab: (tab: Tab) => void };

const call = async (command: string, args: Record<string, unknown>) => {
  if (isTauri()) await invoke(command, args);
};

/** Fait ce que la personne a demandé dans le chat, avec les mêmes commandes que les boutons de l'app. */
export function useActions({ games, shortcuts, timer, play, openTab }: Hands): { act: Act; run: (action: Action) => Promise<string> } {
  const known = { games, shortcuts: shortcuts.list ?? [] };

  // Ce que le chat vient de faire, pour « remets-le » et « annule ».
  const last = useRef<{ action: Action; undo: Action | null } | null>(null);

  const apply = async (action: Action): Promise<{ text: string; executed: Action }> => {
    switch (action.type) {
      case "game": {
        const game = games.find((g) => g.id === action.id);
        if (!game) return { text: "Ce jeu n’est plus installé.", executed: action };
        await play(game);
        break;
      }
      case "shortcut": {
        const shortcut = known.shortcuts.find((s) => s.id === action.id);
        if (!shortcut) return { text: "Ce raccourci n’existe plus.", executed: action };
        await shortcuts.open(shortcut);
        break;
      }
      case "tab":
        openTab(action.tab);
        break;
      case "volume":
      case "louder": {
        const now = isTauri() ? await invoke<Sound>("get_sound") : { volume: 40 };
        if (now.volume === null) return { text: "Je ne trouve pas de sortie audio.", executed: action };
        const to = action.type === "volume" ? action.to : Math.min(100, Math.max(0, Math.round(now.volume) + action.by));
        await call("set_volume", { percent: to });
        void sound.refresh();
        const resolved: Action = { type: "volume", to };
        last.current = { action, undo: opposite(action, Math.round(now.volume)) };
        return { text: said(resolved), executed: resolved };
      }
      case "switch":
        await call("set_switch", { name: action.name, on: action.on });
        void switches.refresh();
        void sound.refresh();
        break;
      case "media": {
        const track = isTauri() ? (await invoke<Sound>("get_sound")).track : { playing: action.action !== "play" };
        if (!track) return { text: "Aucune musique n’est ouverte sur le PC.", executed: action };
        // Windows ne sait que basculer : ne rien faire si c'est déjà bon.
        if (action.action === "play" && track.playing) return { text: "La musique joue déjà.", executed: action };
        if (action.action === "pause" && !track.playing) return { text: "La musique est déjà en pause.", executed: action };
        await call("control_media", { action: action.action });
        void sound.refresh();
        break;
      }
      case "timer":
        timer.start(action.minutes);
        break;
      case "timerStop":
        if (!timer.running) return { text: "Aucun minuteur n’est lancé.", executed: action };
        timer.stop();
        break;
      case "note": {
        const old = load<string>("notepad", "");
        store("notepad", `${old}${old && !old.endsWith("\n") ? "\n" : ""}${action.text}`);
        break;
      }
      case "unnote": {
        const old = load<string>("notepad", "");
        if (!old.endsWith(action.text)) return { text: "Tes notes ont changé depuis : retire-la dans l’onglet PC.", executed: action };
        store("notepad", old.slice(0, old.length - action.text.length).replace(/\n$/, ""));
        break;
      }
      case "undo": {
        const undo = last.current?.undo;
        if (!undo) return { text: "Je n’ai rien à annuler.", executed: action };
        const res = await apply(undo);
        return { text: res.text, executed: action };
      }
      case "setting":
        await call("open_setting", { name: action.name });
        break;
      case "power":
        await call("power_action", { action: action.action });
        break;
    }
    if (action.type !== "which") last.current = { action, undo: opposite(action) };
    return { text: said(action), executed: action };
  };

  const runDetailed = async (action: Action): Promise<{ text: string; executed: Action }> => {
    try {
      return await apply(action);
    } catch (e) {
      return { text: `Je n’ai pas pu le faire : ${e}`, executed: action };
    }
  };

  const run = async (action: Action) => (await runDetailed(action)).text;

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
    const executed: Action[] = [];
    for (const action of actions) {
      const target = action.type === "undo" ? (last.current?.undo ?? action) : action;
      const ask = confirmation(target);
      // Une seule question à la fois, et rien après elle : la suite dépend de la réponse.
      if (ask) return { text: [...lines, ask.question].join("\n\n"), ask: target, actions: executed.length ? executed : undefined };
      const res = await runDetailed(action);
      lines.push(res.text);
      executed.push(res.executed);
    }
    return { text: lines.join("\n\n"), actions: executed };
  };
  return { act, run };
}
