import { invoke, isTauri } from "@tauri-apps/api/core";
import { useRef } from "react";

import { confirmation, fromGuess, fromToolCall, mentions, opposite, quote, said, understand, type Action, type Guess, type Tab } from "./actions";
import type { Act } from "./chat";
import { getClipboardHistory, recordClipboard } from "./clipboard-history";
import { normalize } from "./format";
import type { Game } from "./library";
import { sound, switches, type Sound } from "./pc";
import { withName, type Order } from "./playlists";
import { getRoutine } from "./routines";
import type { Shortcuts } from "./shortcuts";
import {
  controlWindow,
  findFiles,
  getBrightness,
  getClipboard,
  isSkillEnabled,
  killApp,
  listAudioOutputs,
  listWindows,
  packTitle,
  setAudioOutput,
  setBrightness,
  setClipboard,
  setPowerPlan,
  showDesktop,
  skillPackFor,
  snapWindow,
  takeScreenshot,
} from "./skills";
import { getTracks, search, type SpotifyState } from "./spotify";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import type { AiTrouble } from "./trouble";
import { hint, soundsLikeOrder } from "./wording";

type Hands = { games: Game[]; shortcuts: Shortcuts; timer: TimerState; spotify: SpotifyState; play: (game: Game) => Promise<void>; openTab: (tab: Tab) => void };

/** `executed` : ce que la carte du chat montre, rien si l'action n'a pas eu lieu. */
type Done = { text: string; executed: Action | null };

const call = async (command: string, args: Record<string, unknown>) => {
  if (isTauri()) await invoke(command, args);
};

const WINDOW_ALIASES: Record<string, string[]> = {
  "vs code": ["visual studio code", "code"],
  vscode: ["visual studio code", "code"],
  edge: ["msedge", "microsoft edge"],
  explorateur: ["explorer", "explorateur de fichiers"],
};

function findWindow<T extends { app: string; title: string }>(windows: T[], target: string): T | undefined {
  const needle = normalize(target);
  const candidates = [needle, ...(WINDOW_ALIASES[needle] ?? [])];
  const direct = windows.find((w) => {
    const hay = `${normalize(w.app)} ${normalize(w.title)}`;
    return candidates.some((c) => hay.includes(c));
  });
  if (direct) return direct;
  const words = needle.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length === 0) return undefined;
  return windows.find((w) => {
    const hay = `${normalize(w.app)} ${normalize(w.title)}`;
    return words.every((word) => hay.includes(word));
  });
}

/** Fait ce que la personne a demandé dans le chat, avec les mêmes commandes que les boutons de l'app. */
export function useActions({ games, shortcuts, timer, spotify, play, openTab }: Hands): {
  act: Act;
  run: (action: Action) => Promise<string>;
  runTool: (name: string, args: Record<string, unknown>) => Promise<Action | null>;
} {
  const known = { games, shortcuts: shortcuts.list ?? [] };

  // Ce que le chat vient de faire, pour « remets-le » et « annule ».
  const last = useRef<{ action: Action; undo: Action | null } | null>(null);

  /** Cherche ce qui est demandé, d'abord chez la personne, et le lance. */
  const playSpotify = async ({ kind, wanted }: Extract<Action, { type: "spotify" }>): Promise<Done> => {
    const no = (text: string): Done => ({ text, executed: null });
    if (!spotify.playlists) return no("Spotify n’est pas connecté. Clique sur son icône en bas de la barre de gauche pour le connecter.");
    const go = async (order: Order, text: string): Promise<Done> => {
      const refused = await spotify.start(order);
      if (refused) return no(`Je n’ai pas pu lancer la musique : ${refused}`);
      const action: Action = { type: "spotify", kind, wanted };
      last.current = { action, undo: opposite(action) };
      return { text, executed: { type: "media", action: "play" } };
    };
    if (kind === "liked") {
      const { tracks } = await getTracks(null, 0);
      return tracks.length ? go({ tracks: tracks.map((t) => t.uri), shuffle: true }, "Je lance tes titres likés, dans le désordre.") : no("Tu n’as pas encore de titre liké sur Spotify.");
    }
    if (!wanted) return no("Laquelle ? Écris « mets ma playlist » suivi de son nom.");
    if (kind === "playlist") {
      const mine = withName(spotify.playlists, wanted);
      if (mine.length > 1) return no(said({ type: "which", names: mine.map((p) => p.name) }));
      if (mine.length === 1) return go({ playlist: mine[0].uri }, `Je lance ta playlist ${quote(mine[0].name)}.`);
    }
    const found = await search(wanted);
    if (kind === "playlist" && found.playlists.length) return go({ playlist: found.playlists[0].uri }, `Je lance la playlist ${quote(found.playlists[0].name)}, trouvée sur Spotify.`);
    const [first] = found.tracks;
    return first ? go({ tracks: found.tracks.map((t) => t.uri) }, `Je lance ${quote(first.name)}, de ${quote(first.artist)}.`) : no(`Je n’ai rien trouvé pour ${quote(wanted)} sur Spotify.`);
  };

  const apply = async (action: Action): Promise<Done> => {
    switch (action.type) {
      case "game": {
        const game = games.find((g) => g.id === action.id);
        if (!game) return { text: "Ce jeu n’est plus installé.", executed: null };
        await play(game);
        break;
      }
      case "shortcut": {
        const shortcut = known.shortcuts.find((s) => s.id === action.id);
        if (!shortcut) return { text: "Ce raccourci n’existe plus.", executed: null };
        await shortcuts.open(shortcut);
        break;
      }
      case "tab":
        openTab(action.tab);
        break;
      case "volume":
      case "louder": {
        const now = isTauri() ? await invoke<Sound>("get_sound") : { volume: 40 };
        if (now.volume === null) return { text: "Je ne trouve pas de sortie audio.", executed: null };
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
        if (!track) return { text: "Aucune musique n’est ouverte sur le PC.", executed: null };
        // Windows ne sait que basculer : ne rien faire si c'est déjà bon.
        if (action.action === "play" && track.playing) return { text: "La musique joue déjà.", executed: null };
        if (action.action === "pause" && !track.playing) return { text: "La musique est déjà en pause.", executed: null };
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
        if (!timer.running) return { text: "Aucun minuteur n’est lancé.", executed: null };
        timer.stop();
        break;
      case "note": {
        const old = load<string>("notepad", "");
        store("notepad", `${old}${old && !old.endsWith("\n") ? "\n" : ""}${action.text}`);
        break;
      }
      case "unnote": {
        const old = load<string>("notepad", "");
        if (!old.endsWith(action.text)) return { text: "Tes notes ont changé depuis : retire-la dans les notes de l’accueil.", executed: null };
        store("notepad", old.slice(0, old.length - action.text.length).replace(/\n$/, ""));
        break;
      }
      case "undo": {
        const undo = last.current?.undo;
        if (!undo) return { text: "Je n’ai rien à annuler.", executed: null };
        const res = await apply(undo);
        return { text: res.text, executed: res.executed && action };
      }
      case "setting":
        await call("open_setting", { name: action.name });
        break;
      case "power":
        await call("power_action", { action: action.action });
        break;
      case "windowsList": {
        const windows = await listWindows();
        const resolved: Action = { type: "windowsList", windows };
        return { text: said(resolved), executed: resolved };
      }
      case "windowAction": {
        const windows = await listWindows();
        const match = findWindow(windows, action.target);
        if (!match) return { text: `Aucune fenêtre ouverte ne correspond à « ${action.target} ».`, executed: action };
        await controlWindow(match.hwnd, action.action);
        const resolved: Action = { ...action, hwnd: match.hwnd, title: match.title };
        return { text: said(resolved), executed: resolved };
      }
      case "desktop":
        await showDesktop();
        break;
      case "screenshot":
        await takeScreenshot();
        break;
      case "clipboardRead": {
        const text = await getClipboard();
        if (text) recordClipboard(text);
        const resolved: Action = { type: "clipboardRead", text };
        return { text: said(resolved), executed: resolved };
      }
      case "clipboardClear":
        await setClipboard("");
        break;
      case "clipboardWrite":
        await setClipboard(action.text);
        recordClipboard(action.text);
        break;
      case "clipboardHistory": {
        const current = await getClipboard().catch(() => "");
        if (current) recordClipboard(current);
        const items = getClipboardHistory();
        const resolved: Action = { type: "clipboardHistory", items };
        return { text: said(resolved), executed: resolved };
      }
      case "findFiles": {
        const files = await findFiles(action.query);
        const resolved: Action = { type: "findFiles", query: action.query, files };
        return { text: said(resolved), executed: resolved };
      }
      case "brightness":
      case "brightnessDelta": {
        const current = action.type === "brightness" ? action.to : (await getBrightness().catch(() => 60)) + action.by;
        const to = await setBrightness(current);
        const resolved: Action = { type: "brightness", to };
        return { text: said(resolved), executed: resolved };
      }
      case "powerPlan":
        await setPowerPlan(action.mode);
        break;
      case "killApp": {
        const count = await killApp(action.name);
        const resolved: Action = { type: "killApp", name: action.name, count };
        return { text: said(resolved), executed: resolved };
      }
      case "windowSnap": {
        const windows = await listWindows();
        const match = findWindow(windows, action.target);
        if (!match) return { text: `Aucune fenêtre ouverte ne correspond à « ${action.target} ».`, executed: action };
        await snapWindow(match.hwnd, action.side);
        const resolved: Action = { ...action, hwnd: match.hwnd, title: match.title };
        return { text: said(resolved), executed: resolved };
      }
      case "audioOutput": {
        const outputs = await listAudioOutputs();
        if (!action.target) {
          const resolved: Action = { type: "audioOutput", outputs };
          return { text: said(resolved), executed: resolved };
        }
        const needle = normalize(action.target);
        const match = outputs.find((o) => normalize(o.name).includes(needle));
        if (!match) {
          const resolved: Action = { type: "audioOutput", outputs };
          return { text: `Sortie « ${action.target} » non trouvée. Choisis-la ci-dessous :`, executed: resolved };
        }
        await setAudioOutput(match.id).catch(() => {});
        const updated = outputs.map((o) => ({ ...o, active: o.id === match.id }));
        const resolved: Action = { type: "audioOutput", target: action.target, outputs: updated, selected: match.name };
        return { text: said(resolved), executed: resolved };
      }
      case "routine": {
        const routine = getRoutine(action.id);
        const steps: { label: string; ok: boolean }[] = [];
        for (const step of routine.steps) {
          try {
            await apply(step.action);
            steps.push({ label: step.label, ok: true });
          } catch {
            steps.push({ label: step.label, ok: false });
          }
        }
        const resolved: Action = { type: "routine", id: action.id, steps };
        return { text: said(resolved), executed: resolved };
      }
    }
    if (action.type !== "which") last.current = { action, undo: opposite(action) };
    return { text: said(action), executed: action };
  };

  const runDetailed = async (action: Action): Promise<Done> => {
    try {
      return await apply(action);
    } catch (e) {
      return { text: `Je n’ai pas pu le faire : ${e}`, executed: null };
    }
  };

  const run = async (action: Action) => (await runDetailed(action)).text;

  const act: Act = async (text, spoken) => {
    let actions = understand(text, known, last.current?.action);
    // Spotify interdit de commander ses titres à la voix : il faut l'écrire.
    if (spoken && actions?.some((a) => a.type === "spotify")) return { text: "Spotify n’autorise pas les commandes vocales. Écris cette demande dans le chat, ou choisis la musique dans le lecteur en bas de la barre de gauche." };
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
      const pack = skillPackFor(target);
      if (!isSkillEnabled(pack)) {
        lines.push(`Le pack de skills **${packTitle(pack)}** est désactivé. Réactive-le dans le panneau Skills.`);
        continue;
      }
      const ask = confirmation(target);
      // Une seule question à la fois, et rien après elle : la suite dépend de la réponse.
      if (ask) return { text: [...lines, ask.question].join("\n\n"), ask: target, actions: executed.length ? executed : undefined };
      const res = await runDetailed(action);
      lines.push(res.text);
      if (res.executed) executed.push(res.executed);
    }
    return { text: lines.join("\n\n"), actions: executed.length ? executed : undefined };
  };
  const runTool = async (name: string, args: Record<string, unknown>): Promise<Action | null> => {
    const action = fromToolCall(name, args);
    if (!action) return null;
    if (!isSkillEnabled(skillPackFor(action)) || confirmation(action)) return null;
    const res = await runDetailed(action);
    return res.executed;
  };

  return { act, run, runTool };
}
