import { invoke, isTauri } from "@tauri-apps/api/core";
import { useRef } from "react";

import { confirmation, opposite, quote, said, toRunning, understand, type Action, type Tab } from "./actions";
import type { Act } from "./chat";
import { getClipboardHistory, recordClipboard } from "./clipboard-history";
import { normalize } from "./format";
import type { Game } from "./library";
import { sound, switches, type Perf, type Program, type Sound, type Switches } from "./pc";
import { withName, type Order } from "./playlists";
import { callExtension, listExtensions } from "./mcp";
import type { Reply as MailReply } from "./questions";
import { getRoutine } from "./routines";
import { look, operate, type Hands } from "./screen";
import { knownApps, type Shortcuts } from "./shortcuts";
import {
  controlWindow,
  findFiles,
  getBrightness,
  getClipboard,
  isSkillEnabled,
  killApp,
  listAudioOutputs,
  listRunning,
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
  type RunningApp,
} from "./skills";
import { getTracks, search, type SpotifyState } from "./spotify";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import { localDay } from "./planning";
import { samplePerf, samplePrograms } from "./samples";
import type { Done, Facts, FoundMail, Payment, World } from "./tools";

type Given = { games: Game[]; shortcuts: Shortcuts; timer: TimerState; spotify: SpotifyState; play: (game: Game) => Promise<void>; openTab: (tab: Tab) => void; facts: Facts };

const call = async (command: string, args: Record<string, unknown>) => {
  if (isTauri()) await invoke(command, args);
};

/** Le moteur coupe déjà ce que le modèle ne peut pas lire. */
const MAX_EXTENSION = 9000;

const hands: Hands = {
  front: (hwnd) => invoke<string>("front_window", { hwnd }),
  owns: (hwnd, x, y) => invoke<boolean>("window_has_point", { hwnd, x, y }),
  write: (hwnd, text, replace, enter) => invoke<boolean | null>("write_in_window", { hwnd, text, replace, enter }),
  call: callExtension,
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
};
/** Le temps qu'une app met à montrer sa fenêtre. */
const OPENING_MS = 15_000;

const several = (found: RunningApp[]): Action => ({ type: "which", names: found.map((f) => f.name) });

/** L'action avec l'app précise qu'elle vise. `null` : aucune app ouverte ne porte ce nom. */
async function aimed(action: Action): Promise<Action | null> {
  if (action.type === "killApp" && !action.app) {
    const found = toRunning(action.name, await listRunning());
    return found.length > 1 ? several(found) : found.length ? { ...action, name: found[0].name, app: found[0].app } : null;
  }
  if ((action.type === "windowAction" || action.type === "windowSnap") && !action.hwnd) {
    const found = toRunning(action.target, await listWindows());
    return found.length > 1 ? several(found) : found.length ? { ...action, target: found[0].name, hwnd: found[0].hwnd } : null;
  }
  return action;
}

const pcNow: World["pc"] = async () => {
  if (!isTauri()) return { perf: samplePerf(), programs: samplePrograms, switches: null, volume: null };
  const read = () => Promise.all([invoke<Perf>("get_perf").catch(() => null), invoke<Program[]>("get_programs").catch(() => [])]);
  // L'occupation se mesure entre deux lectures.
  await read();
  await new Promise((done) => setTimeout(done, 500));
  const [[perf, programs], state, audio] = await Promise.all([read(), invoke<Switches>("get_switches").catch(() => null), invoke<Sound>("get_sound").catch(() => null)]);
  // Le morceau en cours reste ici : l'IA n'a pas le droit de le lire.
  return { perf, programs, switches: state, volume: audio?.volume ?? null };
};

/** Fait ce que la personne a demandé dans le chat, avec les mêmes commandes que les boutons de l'app. */
export function useActions({ games, shortcuts, timer, spotify, play, openTab, facts }: Given): {
  act: Act;
  run: (action: Action) => Promise<string>;
  world: World;
} {
  const known = { games, shortcuts: shortcuts.list ?? [] };

  // Ce que le chat vient de faire, pour « remets-le » et « annule ».
  const last = useRef<{ action: Action; undo: Action | null } | null>(null);

  const opened = useRef(0);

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
      case "open":
        await call("open_app", { id: action.id });
        opened.current = Date.now();
        break;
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
        const match = (await listWindows()).find((w) => w.hwnd === action.hwnd);
        if (!match) return { text: `Aucune fenêtre ouverte ne correspond à « ${action.target} ».`, executed: null };
        await controlWindow(match.hwnd, action.action);
        // Le nom, pas le titre : celui de Spotify est le morceau en cours.
        const resolved: Action = { ...action, title: match.name };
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
        if (!action.app) return { text: `${quote(action.name)} n’est pas ouvert.`, executed: null };
        await killApp({ app: action.app, name: action.name });
        break;
      }
      case "windowSnap": {
        const match = (await listWindows()).find((w) => w.hwnd === action.hwnd);
        if (!match) return { text: `Aucune fenêtre ouverte ne correspond à « ${action.target} ».`, executed: null };
        await snapWindow(match.hwnd, action.side);
        const resolved: Action = { ...action, title: match.name };
        return { text: said(resolved), executed: resolved };
      }
      case "mcp": {
        const resolved: Action = { ...action, result: (await callExtension(action.server, action.tool, action.args)).slice(0, MAX_EXTENSION) };
        return { text: said(resolved), executed: resolved };
      }
      case "screen":
        return operate(hands, action);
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
        await setAudioOutput(match.id);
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
      return { text: `Je n’ai pas pu le faire : ${e instanceof Error ? e.message : e}`, executed: null };
    }
  };

  const locked = (action: Action) => {
    const pack = skillPackFor(action);
    return isSkillEnabled(pack) ? null : `Le pack de skills **${packTitle(pack)}** est désactivé. Réactive-le dans le panneau Skills.`;
  };
  const target = (action: Action) => (action.type === "undo" ? (last.current?.undo ?? action) : action);

  /** Une action déjà acceptée, ou qui ne demande pas d'accord. */
  const perform = async (action: Action): Promise<Done> => {
    const no = locked(target(action));
    return no ? { text: no, executed: null } : runDetailed(action);
  };
  const run = async (action: Action) => (await perform(action)).text;

  /** Les ordres simples, lus sans IA. Tout le reste est pour le moteur : ici, rien n'est deviné. */
  const act: Act = async (text, spoken) => {
    // Le menu Démarrer n'est lu que pour une phrase qui ouvre quelque chose.
    const apps = /(?:ouvr|lance|lancer|demarr)/.test(normalize(text)) ? await knownApps() : [];
    const read = understand(text, { ...known, apps }, last.current?.action);
    // Spotify interdit de commander ses titres à la voix : il faut l'écrire.
    if (spoken && read?.some((a) => a.type === "spotify")) return { text: "Spotify n’autorise pas les commandes vocales. Écris cette demande dans le chat, ou choisis la musique dans le lecteur en bas de la barre de gauche." };
    if (!read) return null;
    const actions = (await Promise.all(read.map(aimed)).catch((): null[] => [])).flatMap((a) => a ?? []);
    if (actions.length < read.length) return null;
    const lines: string[] = [];
    const executed: Action[] = [];
    for (const action of actions) {
      const ask = locked(target(action)) ? null : confirmation(target(action));
      // Une seule question à la fois, et rien après elle : la suite dépend de la réponse.
      if (ask) return { text: [...lines, ask.question].join("\n\n"), ask: [target(action)], actions: executed.length ? executed : undefined };
      const res = await perform(action);
      lines.push(res.text);
      if (res.executed) executed.push(res.executed);
    }
    return { text: lines.join("\n\n"), actions: executed.length ? executed : undefined };
  };

  /** Le vrai PC, pour les outils de l'IA. */
  const world: World = {
    now: () => new Date(),
    facts: () => facts,
    shortcuts: () => known.shortcuts,
    apps: knownApps,
    windows: async () => (await listWindows()).map(({ hwnd, app, name }) => ({ hwnd, app, name })),
    running: listRunning,
    pc: pcNow,
    search: async ({ words, from, to }) => invoke<{ mails: FoundMail[]; found: number; missing: string | null }>("search_mails", { words, from, to, today: localDay(new Date()) }),
    total: async (question, { from, to }) => {
      const reply = await invoke<MailReply>("total_mails", { question, from, to, today: localDay(new Date()) }).catch(() => null);
      return reply?.status === "answered" ? (reply.amounts as Payment[]) : null;
    },
    extensions: listExtensions,
    look: isTauri() ? (server, hwnd) => look(hands, server, hwnd) : undefined,
    justOpened: () => Date.now() - opened.current < OPENING_MS,
    comeBack: () => call("come_back", {}),
    act: perform,
  };

  return { act, run, world };
}
