import { useLocalRuntime, type ChatModelAdapter, type ThreadMessage, type ThreadMessageLike } from "@assistant-ui/react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { understand, type Action } from "./actions";
import { converse } from "./converse";
import { ASKED, declare, run, type Outcome, type Progress, type Send, type Turn, type Used } from "./engine";
import { sampleAnswer } from "./samples";
import { makeScreenTools, SCREEN_RULES, screenServer, writesInApp } from "./screen";
import { load, store } from "./storage";
import { asCall, citations, forQuestions, makeMcpTools, makeTools, momentOf, RULES, type World } from "./tools";
import { onlyAsks, soundsLikeOrder } from "./wording";

type Written = Pick<ThreadMessage, "role" | "content"> & { id?: string; metadata?: { custom?: Record<string, unknown> } };
/** Ce qu'une réponse garde avec elle. `ask` : des actions attendent un oui. `actions` : ce qui a été fait, pour les cartes. */
type Kept = { acted?: boolean; ask?: Action[]; actions?: Action[]; used?: Used[]; /** Reprend des mots écrits par d'autres. */ outside?: boolean; step?: string | null; trouble?: Outcome["trouble"] };

const textOf = ({ content }: Written) => content.map((part) => (part.type === "text" ? part.text : "")).join("").trim();
const keptIn = (message?: Written) => (message?.metadata?.custom ?? {}) as Kept;

/** Une demande de musique, comprise ou non : ni elle ni sa réponse ne vont à l'IA, Spotify l'interdit. */
const aboutSpotify = (text: string) => understand(text, { games: [], shortcuts: [] })?.some((a) => a.type === "spotify") ?? false;

/** Les actions faites sans l'IA, comme si elle avait appelé ses outils : « rouvre-le » n'a de sens que si elle les connaît. */
const usedFor = (actions: Action[], text: string): Used[] =>
  actions.flatMap((action) => {
    const call = asCall(action);
    return call ? [{ ...call, result: `Fait. ${text}`, kind: "act" as const }] : [];
  });

/** La conversation telle que l'IA la relit. `answers` : ce qui a suivi une demande d'accord. */
export function turnsOf(messages: readonly Written[], answers: Record<string, string> = {}): Turn[] {
  const turns: Turn[] = [];
  let skipped = false;
  for (const message of messages) {
    const text = textOf(message);
    if (message.role === "user") {
      skipped = aboutSpotify(text);
      if (text && !skipped) turns.push({ role: "user", text });
    } else if (message.role === "assistant" && !skipped) {
      const after = message.id ? answers[message.id] : undefined;
      const { used: calls, outside } = keptIn(message);
      // Un oui donné sur la carte : l'action a eu lieu.
      const accepted = after && !/^(?:D’accord, je ne|Je n’ai pas pu|Un instant)/.test(after);
      const used = accepted ? calls?.map((u) => (u.result === ASKED ? { ...u, result: "Fait." } : u)) : calls;
      // Une réponse gardée par une version d'avant ne dit pas d'où viennent ses mots : elle compte comme venue d'ailleurs.
      if (text || used?.length) turns.push({ role: "assistant", text: [text, after].filter(Boolean).join("\n"), used: used ?? [], outside: outside || !used });
    }
  }
  return turns;
}

/** Une réponse sans IA. */
export type Acted = { text: string; /** Reprend des mots écrits par d'autres, un marchand par exemple. */ outside?: boolean; /** Une réponse, pas une action. */ told?: boolean; ask?: Action[]; actions?: Action[] };
/** `spoken` : la demande a été dictée, pas écrite. */
export type Act = (text: string, spoken?: boolean) => Promise<Acted | null>;

const YES = /^(?:oui|ouais|ouep|yes|ok(?:ay)?|d['’]accord|vas[- ]y|go|fais[- ]le|c['’]est bon|je confirme|confirme)(?:[ ,]+(?:oui|vas[- ]y|fais[- ]le|stp|s['’]il te pla[iî]t|merci))?[ .!]*$/i;
const NO = /^(?:non|nan|no|annule|laisse(?: tomber)?|pas maintenant|finalement non|surtout pas)(?:[ ,]+(?:merci|laisse(?: tomber)?|annule))?[ .!]*$/i;

export type Link = {
  /** Les réponses et les ordres simples, sans IA. */
  act: Act;
  world: () => World;
  answers: () => Record<string, string>;
  /** Note la réponse à une demande d'accord. */
  settle: (id: string, text: string) => void;
  send?: Send;
};

/** Relie assistant-ui à l'IA du PC. Une réponse directe ou un ordre simple d'abord, puis le moteur et ses outils. */
export function localModel({ act, world, answers, settle, send = converse }: Link): ChatModelAdapter {
  return {
    async *run({ messages, abortSignal }) {
      const last = messages.at(-1);
      if (last?.role !== "user") return;
      const text = textOf(last);
      const reply = (said: string, kept: Kept) => ({ content: [{ type: "text" as const, text: said }], metadata: { custom: kept } });

      const waiting = messages.at(-2);
      const ask = keptIn(waiting).ask;
      if (waiting && ask?.length && !answers()[waiting.id] && (YES.test(text) || NO.test(text))) {
        if (NO.test(text)) {
          settle(waiting.id, "D’accord, je ne fais rien.");
          yield reply("D’accord, je ne fais rien.", { acted: true, used: [] });
          return;
        }
        settle(waiting.id, "Tu as dit oui.");
        const done = [];
        for (const action of ask) done.push(await world().act(action));
        const [said, actions] = [done.map((d) => d.text).join("\n\n"), done.flatMap((d) => d.executed ?? [])];
        yield reply(said, { acted: true, actions: actions.length ? actions : undefined, used: usedFor(actions, said), outside: ask.some((a) => a.type === "mcp" || a.type === "screen") });
        return;
      }

      const acted = await act(text, last.metadata?.custom?.spoken === true);
      if (acted) {
        yield reply(acted.text, { acted: !acted.told, ask: acted.ask, actions: acted.actions, used: usedFor(acted.actions ?? [], acted.text), outside: acted.outside });
        return;
      }
      if (abortSignal.aborted) return;

      let now: Progress = { text: "", actions: [], used: [], step: null };
      let end: Outcome | null = null;
      let fresh = false;
      let wake = () => {};
      const stop = () => {
        if (isTauri()) void invoke("stop_chat");
        wake();
      };
      abortSignal.addEventListener("abort", stop, { once: true });
      const show = (progress: Progress) => {
        now = progress;
        fresh = true;
        wake();
      };
      const sources: Parameters<typeof citations>[1] = [];
      const working =
        isTauri() || send !== converse
          ? (async () => {
              const currentWorld = world();
              const extensions = (await currentWorld.extensions?.().catch(() => [])) ?? [];
              const screen = currentWorld.look ? screenServer(extensions) : null;
              const inApp = screen !== null && writesInApp(text, [...(await currentWorld.windows().catch(() => [])), ...(await currentWorld.apps().catch(() => []))]);
              const allTools = [...makeTools(currentWorld, sources).filter((t) => !inApp || t.name !== "noter"), ...(screen ? makeScreenTools(screen, currentWorld, text) : []), ...makeMcpTools(extensions, currentWorld)];
              const outcome = await run({
                rules: screen ? RULES + SCREEN_RULES : RULES,
                moment: momentOf(currentWorld.now()),
                history: turnsOf(messages.slice(0, -1), answers()),
                text,
                tools: onlyAsks(text) ? forQuestions(allTools) : allTools,
                send,
                clear: soundsLikeOrder(text),
                onProgress: show,
                stopped: () => abortSignal.aborted,
              });
              // La fenêtre visée est passée devant : la question doit se voir.
              if (outcome.ask?.some((a) => a.type === "screen")) await currentWorld.comeBack?.().catch(() => {});
              return outcome;
            })()
          : pretend(show, abortSignal);
      void working
        .catch((e: unknown): Outcome => ({ ...now, trouble: { status: "failed", reason: String(e) } }))
        .then((outcome) => {
          end = outcome;
          wake();
        });
      const kept = ({ actions, used, step }: Progress): Kept => ({ acted: actions.length > 0, actions: actions.length ? actions : undefined, used, step });
      try {
        while (!abortSignal.aborted && !end) {
          if (fresh) {
            fresh = false;
            yield reply(citations(now.text, sources).text, kept(now));
          } else await new Promise<void>((done) => (wake = done));
        }
      } finally {
        abortSignal.removeEventListener("abort", stop);
      }
      const how = end as Outcome | null;
      if (!how || abortSignal.aborted) return;
      const said = citations(how.text, sources).text;
      if (how.trouble) yield { ...reply(said, { ...kept(how), step: null, trouble: how.trouble }), status: { type: "incomplete" as const, reason: "other" as const } };
      else yield reply(said || (how.actions.length ? "C’est fait." : "Je n’ai pas trouvé quoi répondre. Dis-le-moi autrement."), { ...kept(how), step: null, ask: how.ask });
    },
  };
}

/** Sans Windows, pour l'aperçu : une réponse d'exemple, mot à mot. */
async function pretend(show: (progress: Progress) => void, stop: AbortSignal): Promise<Outcome> {
  const now: Progress = { text: "", actions: [], used: [], step: null };
  await new Promise((done) => setTimeout(done, 700));
  for (const word of sampleAnswer.split(/(?<= )/)) {
    if (stop.aborted) break;
    now.text += word;
    show({ ...now });
    await new Promise((done) => setTimeout(done, 25));
  }
  return now;
}

/** `used` : les outils utilisés, avec un résultat raccourci. */
export type SavedMessage = { role: "user" | "assistant"; text: string; used?: Used[]; outside?: boolean };
export type ChatSession = {
  id: string;
  title: string;
  updatedAt: number;
  messages: SavedMessage[];
};

const SESSIONS_KEY = "chat-sessions-v1";
const PRIVATE_KEY = "chat-private-mode";
const MAX_SESSIONS = 12;
const MAX_SAVED_RESULT = 300;

const createEmptySession = (): ChatSession => ({
  id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  title: "Nouvelle discussion",
  updatedAt: Date.now(),
  messages: [],
});

/** Une conversation gardée se rappelle d'où viennent ses mots. */
export const save = (messages: readonly Written[]): SavedMessage[] =>
  messages.flatMap((m) => {
    const text = textOf(m);
    const { outside, used } = keptIn(m);
    return text && (m.role === "user" || m.role === "assistant") ? [{ role: m.role, text, outside, used: used?.map((u) => ({ ...u, result: u.result.slice(0, MAX_SAVED_RESULT) })) }] : [];
  });

export const restore = (list: SavedMessage[]): ThreadMessageLike[] =>
  list.map((m) => ({ role: m.role, content: [{ type: "text", text: m.text }], ...(m.used ? { metadata: { custom: { used: m.used, outside: m.outside } } } : {}) }));

const titleFrom = (list: SavedMessage[]) => {
  const first = list.find((m) => m.role === "user")?.text.trim();
  if (!first) return "Nouvelle discussion";
  return first.length > 34 ? `${first.slice(0, 34).trimEnd()}…` : first;
};

/** Rouvrir le chat aussitôt ne recharge rien. */
const WARM_MS = 4 * 60_000;

/** Multi-conversations locales (avec mode Privé éphémère au choix). Rien ne sort du PC. */
export function useChat() {
  const act = useRef<Act>(async () => null);
  /** Donné par l'app à chaque rendu. */
  const world = useRef<World | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const settled = useRef(answers);
  const answer = (id: string, text: string) => {
    settled.current = { ...settled.current, [id]: text };
    setAnswers(settled.current);
  };
  const [privateMode, setPrivateModeState] = useState(() => load(PRIVATE_KEY, false));
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    if (load(PRIVATE_KEY, false)) return [createEmptySession()];
    const saved = load<ChatSession[]>(SESSIONS_KEY, []);
    return saved.length > 0 ? saved : [createEmptySession()];
  });
  const [activeId, setActiveId] = useState<string>(() => sessions[0].id);

  const [model] = useState(() =>
    localModel({
      act: (text, spoken) => act.current(text, spoken),
      world: () => world.current!,
      answers: () => settled.current,
      settle: answer,
    }),
  );
  const runtime = useLocalRuntime(model);
  const restored = useRef(false);

  // Restaure la dernière session au démarrage si hors mode privé.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const first = sessions.find((s) => s.id === activeId);
    if (first && first.messages.length > 0) {
      runtime.thread.reset(restore(first.messages));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extractCurrent = useCallback((): SavedMessage[] => {
    const state = runtime.thread.getState();
    return save(state.messages);
  }, [runtime]);

  // Synchronise la conversation courante dans la liste locale.
  useEffect(() => {
    return runtime.thread.subscribe(() => {
      const state = runtime.thread.getState();
      if (state.isRunning) return;
      const saved = extractCurrent();
      setSessions((prev) => {
        const next = prev.map((s) => (s.id === activeId ? { ...s, title: titleFrom(saved), updatedAt: Date.now(), messages: saved } : s));
        if (!privateMode) store(SESSIONS_KEY, next.slice(0, MAX_SESSIONS));
        return next;
      });
    });
  }, [runtime, activeId, privateMode, extractCurrent]);

  const setPrivateMode = useCallback(
    (on: boolean) => {
      setPrivateModeState(on);
      store(PRIVATE_KEY, on);
      if (on) {
        store(SESSIONS_KEY, []);
      } else {
        const current = extractCurrent();
        setSessions((prev) => {
          const synced = prev.map((s) => (s.id === activeId ? { ...s, title: titleFrom(current), messages: current } : s));
          store(SESSIONS_KEY, synced.slice(0, MAX_SESSIONS));
          return synced;
        });
      }
    },
    [activeId, extractCurrent],
  );

  const newSession = useCallback(() => {
    const current = extractCurrent();
    const fresh = createEmptySession();
    setSessions((prev) => {
      const synced = prev.map((s) =>
        s.id === activeId ? { ...s, title: titleFrom(current), updatedAt: Date.now(), messages: current } : s,
      );
      const kept = synced.filter((s) => s.messages.length > 0);
      const next = [fresh, ...kept].slice(0, MAX_SESSIONS);
      if (!privateMode) store(SESSIONS_KEY, next);
      return next;
    });
    setActiveId(fresh.id);
    runtime.thread.reset();
  }, [activeId, extractCurrent, runtime, privateMode]);

  const selectSession = useCallback(
    (id: string) => {
      if (id === activeId) return;
      const current = extractCurrent();
      const target = sessions.find((s) => s.id === id);
      if (!target) return;
      setSessions((prev) => {
        const synced = prev.map((s) =>
          s.id === activeId ? { ...s, title: titleFrom(current), updatedAt: Date.now(), messages: current } : s,
        );
        if (!privateMode) store(SESSIONS_KEY, synced.slice(0, MAX_SESSIONS));
        return synced;
      });
      setActiveId(id);
      runtime.thread.reset(restore(target.messages));
    },
    [sessions, activeId, extractCurrent, runtime, privateMode],
  );

  const deleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const rest = prev.filter((s) => s.id !== id);
        const next = rest.length > 0 ? rest : [createEmptySession()];
        if (!privateMode) store(SESSIONS_KEY, next);
        if (id === activeId) {
          setActiveId(next[0].id);
          runtime.thread.reset(restore(next[0].messages));
        }
        return next;
      });
    },
    [activeId, runtime, privateMode],
  );

  const warmed = useRef(0);
  /** Avant un jeu : la réponse s'arrête et le modèle laisse la carte graphique. */
  const pause = (fromChat = false) => {
    const { isRunning } = runtime.thread.getState();
    // Lancé depuis le chat : la réponse en cours est justement « Je lance… ».
    if (isRunning && !fromChat) runtime.thread.cancelRun();
    warmed.current = 0;
    if (isTauri()) void invoke("release_ai");
  };
  /** À l'ouverture du chat : le modèle se charge pendant que la personne écrit. Rien pendant un jeu. */
  const warm = () => {
    if (!isTauri() || Date.now() - warmed.current < WARM_MS || runtime.thread.getState().isRunning) return;
    warmed.current = Date.now();
    if (world.current) void invoke("warm_chat", { messages: [{ role: "system", content: RULES }], tools: declare(makeTools(world.current)) }).catch(() => {});
  };

  return {
    runtime,
    act,
    world,
    answers,
    answer,
    pause,
    warm,
    sessions,
    activeId,
    privateMode,
    setPrivateMode,
    newSession,
    selectSession,
    deleteSession,
  };
}

export type ChatState = ReturnType<typeof useChat>;
