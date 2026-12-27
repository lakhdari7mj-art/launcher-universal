import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { sampleMails, sampleSummaries } from "./samples";
import { load, store } from "./storage";

export type Mail = { id: string; from: string; address: string; subject: string; date: number; unread: boolean; body: string; html: string | null; link: string };
/** Ouvre un lien de mail dans le navigateur. */
export function openMailLink(url: string) {
  if (isTauri()) void invoke("open_mail_link", { url });
}

export type Summary = { summary: string; action: string | null };
export type Summaries = Record<string, Summary>;

type Outcome =
  | ({ status: "done" } & Summary)
  | { status: "playing" | "ollamaClosed" }
  | { status: "modelMissing"; model: string }
  | { status: "failed"; reason: string };

export type AiState = { status: "idle" | "working" } | Exclude<Outcome, { status: "done" }>;

type Inbox = { gmail: string | null; mails: Mail[]; error: string | null };

const REFRESH_AFTER_MS = 5 * 60_000;
/** Le temps qu'un jeu lancé depuis l'app démarre vraiment. */
const PAUSE_AFTER_LAUNCH_MS = 3 * 60_000;
const MAX_SUMMARIES = 15;

/** D'abord ce qui demande une action, puis les non lus, puis les plus récents. */
export function byImportance(mails: Mail[], summaries: Summaries): Mail[] {
  const score = (m: Mail) => (summaries[m.id]?.action ? 2 : 0) + (m.unread ? 1 : 0);
  return [...mails].sort((a, b) => score(b) - score(a) || b.date - a.date);
}

export function useMails(gamesReady: boolean) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [summaries, setSummaries] = useState<Summaries>(() => (isTauri() ? load("summaries", {}) : sampleSummaries));
  const [ai, setAi] = useState<AiState>({ status: "idle" });
  const lastRead = useRef(0);
  const reading = useRef(false);
  const working = useRef(false);
  const pausedUntil = useRef(0);
  const mails = useRef<Mail[]>([]);

  const summarize = useCallback(async () => {
    if (!isTauri() || working.current || Date.now() < pausedUntil.current) return;
    const known = load<Summaries>("summaries", {});
    const todo = mails.current.slice(0, MAX_SUMMARIES).filter((m) => !known[m.id]);
    if (todo.length === 0) return setAi({ status: "idle" });
    working.current = true;
    setAi({ status: "working" });
    let end: AiState = { status: "idle" };
    try {
      for (const mail of todo) {
        if (Date.now() < pausedUntil.current) {
          end = { status: "playing" };
          break;
        }
        const outcome = await invoke<Outcome>("summarize", { id: mail.id });
        if (outcome.status === "done") {
          known[mail.id] = { summary: outcome.summary, action: outcome.action };
          store("summaries", known);
          setSummaries({ ...known });
        } else {
          end = outcome;
          // Un mail illisible n'empêche pas les suivants, le reste si.
          if (outcome.status !== "failed") break;
        }
      }
    } catch (e) {
      end = { status: "failed", reason: String(e) };
    } finally {
      if (end.status !== "ollamaClosed") void invoke("release_ai");
      working.current = false;
      setAi(end);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    lastRead.current = Date.now();
    try {
      const next = isTauri() ? await invoke<Inbox>("get_mails") : { gmail: "exemple@gmail.com", mails: sampleMails, error: null };
      // En cas de panne, les mails déjà affichés restent là.
      if (!next.error) {
        mails.current = next.mails;
        if (isTauri()) {
          const known = load<Summaries>("summaries", {});
          store("summaries", Object.fromEntries(next.mails.filter((m) => known[m.id]).map((m) => [m.id, known[m.id]])));
        }
      }
      setInbox((old) => (next.error && old ? { ...next, mails: old.mails } : next));
    } catch (e) {
      setInbox((old) => ({ gmail: old?.gmail ?? null, mails: old?.mails ?? [], error: String(e) }));
    } finally {
      reading.current = false;
    }
    void summarize();
  }, [summarize]);

  useEffect(() => {
    // Les jeux d'abord : il faut les connaître pour savoir si l'un d'eux tourne.
    if (!gamesReady) return;
    void refresh();
    const onFocus = () => void (Date.now() - lastRead.current > REFRESH_AFTER_MS ? refresh() : summarize());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [gamesReady, refresh, summarize]);

  /** À appeler avant de lancer un jeu : la carte graphique lui est laissée. */
  const pause = useCallback(() => {
    pausedUntil.current = Date.now() + PAUSE_AFTER_LAUNCH_MS;
    if (isTauri() && working.current) void invoke("release_ai");
  }, []);

  const connect = useCallback(
    async (address: string, password: string) => {
      await invoke("connect_gmail", { address, password });
      await refresh();
    },
    [refresh],
  );

  const disconnect = useCallback(async () => {
    await invoke("disconnect_gmail");
    store("summaries", {});
    mails.current = [];
    setSummaries({});
    setInbox({ gmail: null, mails: [], error: null });
  }, []);

  return { inbox, summaries, ai, refresh, summarize, pause, connect, disconnect };
}

export type MailState = ReturnType<typeof useMails>;
