import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { plan, taskIsOver, tasksOf, toKeep, type NoteTask, type Origin, type Task } from "./planning";
import { record, sameMail, settledMails, type Entry, type Ledger, type Payment, type Period, type Settled } from "./purchases";
import { sampleLedger, sampleMails, sampleNotes } from "./samples";
import { formatDay, obvious, writtenDay, type Category } from "./sorting";
import { load, store } from "./storage";
import { found, monthKey, wanted, type Search } from "./older";
import type { Manual } from "./subscriptions";
import { formatReceived } from "./format";

export type Mail = {
  id: string;
  from: string;
  address: string;
  subject: string;
  date: number;
  unread: boolean;
  body: string;
  html: string | null;
  link: string;
  /** Envoyé à une liste, avec un lien pour se désabonner. */
  list: boolean;
  /** Rangé par Gmail dans Promotions ou Réseaux sociaux. */
  ad: boolean;
};
/** Ouvre un lien de mail dans le navigateur. */
export function openMailLink(url: string) {
  if (isTauri()) void invoke("open_mail_link", { url });
}

/** Ce que l'IA a retenu d'un mail. Les dates sont écrites « AAAA-MM-JJ ». */
export type Note = {
  summary: string;
  action: string | null;
  reason: string | null;
  deadline: string | null;
  category: Category;
  amount: string | null;
  order: string | null;
  parcel: string | null;
  date: string | null;
  /** Absent des notes d'avant la version 0.18 : le mail est alors relu. */
  tasks?: NoteTask[];
  payment?: Payment | null;
  recurring?: boolean;
  delivery?: Entry["delivery"];
  /** Absents des notes d'avant la version 0.23. */
  period?: Period | null;
  service?: string | null;
  next?: string | null;
  spending?: Entry["spending"];
  shop?: string | null;
  /** `READING` au moment de la lecture. */
  version?: number;
};
export type Notes = Record<string, Note>;

type Outcome =
  | ({ status: "done" } & Note)
  | { status: "playing" | "ollamaClosed" }
  | { status: "modelMissing"; model: string }
  | { status: "failed"; reason: string };

export type AiState = { status: "idle" } | { status: "working"; left: number } | Exclude<Outcome, { status: "done" }>;

type Inbox = { gmail: string | null; outlook: boolean; mails: Mail[]; error: string | null };

const REFRESH_AFTER_MS = 5 * 60_000;
/** Le temps qu'un jeu lancé depuis l'app démarre vraiment. */
const PAUSE_AFTER_LAUNCH_MS = 3 * 60_000;
/** Mails lus d'affilée par l'IA, avant de libérer la carte graphique. */
const BATCH = 40;
/** Entre deux lots de mails anciens, la carte graphique est libre. */
const REST_MS = 30_000;
/** Un mail que l'IA n'arrive pas à lire n'est pas repris sans fin : chaque essai recharge le modèle. */
const MAX_TRIES = 2;

/** À augmenter quand l'IA lit mieux : les mails de la boîte et du mois sont alors relus une fois. */
const READING = 4;
/** Oublie ce qui empêcherait de relire. La recherche d'abonnements, sur un an, n'est pas refaite. */
function readAgain() {
  if (load<number>("mail-reading", 1) === READING) return;
  const { subs } = load<Record<string, string>>("mail-searches", {});
  store("mail-searches", subs ? { subs } : {});
  store("mail-older-read", {});
  store("mail-tries", {});
  store("mail-reading", READING);
}
const isRecent = (read?: { version?: number }) => read?.version === READING;

/** Retire de la mémoire ce qui concerne des mails qui ne sont plus affichés. */
function keep<T>(all: Record<string, T>, ids: Set<string>): Record<string, T> {
  // Une tâche s'appelle « mail:rang » : elle suit son mail.
  return Object.fromEntries(Object.entries(all).filter(([key]) => ids.has(key.replace(/:\d+$/, "")) || ids.has(key)));
}

/** Le choix fait à la main pour cet expéditeur, sinon une règle, sinon l'IA. `null` : pas encore trié. */
export function categoryOf(mail: Mail, senders: Record<string, Category>, notes: Notes): Category | null {
  const address = mail.address.toLowerCase();
  // L’adresse vient du mail : sans cette vérification, « constructor » trouverait autre chose qu’un choix.
  return (Object.hasOwn(senders, address) ? senders[address] : null) ?? obvious(mail) ?? notes[mail.id]?.category ?? null;
}

/** Un rendez-vous passé n'attend plus rien. Une somme due reste à payer, même en retard. */
export function isOver(mail: Mail, note: Note, now = new Date()): boolean {
  if (note.amount && note.deadline) return false;
  const dated = (note.tasks ?? []).filter((t) => t.day);
  if (dated.length > 0) return dated.every((t) => taskIsOver(t, now));
  const known = [note.date, note.deadline].filter((d) => d !== null).sort().at(-1);
  // L'IA écrit parfois le jour dans une phrase sans le ranger à part.
  const day = known ?? writtenDay([mail.subject, note.action, note.reason, note.summary].join(" "), new Date(mail.date * 1000));
  return day !== null && formatDay(day, now).past;
}

/** Payé, livré ou trop vieux d'après les autres mails : la même règle que le planning. */
export function isSettled(mail: Mail, note: Note, { arrived, paid }: Settled, now = new Date()): boolean {
  if (note.payment === "due" && paid.has(mail.id)) return true;
  if (note.delivery && arrived.has(mail.id)) return true;
  const tasks = tasksOf(mail, note);
  return tasks.length > 0 && tasks.every((t) => t.day === null && taskIsOver(t, now, mail.date));
}

/** Ce qui presse d'abord, puis le plus récent. */
export function byDeadline(mails: Mail[], notes: Notes): Mail[] {
  const day = (m: Mail) => notes[m.id]?.deadline ?? "9999";
  return [...mails].sort((a, b) => day(a).localeCompare(day(b)) || b.date - a.date);
}

export function useMails(gamesReady: boolean) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [notes, setNotes] = useState<Notes>(() => (isTauri() ? load("notes", {}) : sampleNotes));
  /** Catégorie choisie à la main, par adresse d'expéditeur. */
  const [senders, setSenders] = useState<Record<string, Category>>(() => load("mail-senders", {}));
  const [done, setDone] = useState<Record<string, true>>(() => load("mail-done", {}));
  /** Tâches du planning cochées une à une, « mail:rang ». */
  const [ticked, setTicked] = useState<Record<string, true>>(() => load("task-done", {}));
  /** Mails trop vieux pour la boîte, dont une date est encore à venir. */
  const [kept, setKept] = useState<Record<string, Origin>>(() => load("mail-kept", {}));
  /** Achats et colis vus depuis le début : Gmail ne donne que deux semaines de mails. */
  const [ledger, setLedger] = useState<Ledger>(() => (isTauri() ? load("mail-ledger", {}) : { ...sampleLedger(), ...record({}, sampleMails, sampleNotes) }));
  /** Colis marqués reçus à la main, par mail. */
  const [received, setReceived] = useState<Record<string, true>>(() => load("parcel-done", {}));
  /** Abonnements ajoutés à la main, et ceux que la personne a retirés. */
  const [manual, setManual] = useState<Manual[]>(() => load("subs-manual", []));
  const [hidden, setHidden] = useState<Record<string, true>>(() => load("subs-hidden", {}));
  /** Recherches de mails anciens terminées, avec le jour. */
  const [searched, setSearched] = useState<Record<string, string>>(() => {
    readAgain();
    return load("mail-searches", {});
  });
  /** Un mois passé que la personne vient de demander. */
  const asked = useRef<Search[]>([]);
  const older = useRef<{ mail: Mail; search: string; tries: number }[]>([]);
  const finding = useRef(false);
  const [ai, setAi] = useState<AiState>({ status: "idle" });
  const lastRead = useRef(0);
  const reading = useRef(false);
  const working = useRef(false);
  const next = useRef<() => Promise<void>>(async () => {});
  const pausedUntil = useRef(0);
  const mails = useRef<Mail[]>([]);

  const remember = useCallback((known: Notes) => {
    const useful = mails.current.filter((m) => categoryOf(m, load("mail-senders", {}), known) !== "news");
    const next = toKeep([...Object.values(load<Record<string, Origin>>("mail-kept", {})).filter((o) => !mails.current.some((m) => m.id === o.id)), ...useful], known);
    store("mail-kept", next);
    setKept(next);
    const purchases = record(load("mail-ledger", {}), useful, known);
    store("mail-ledger", purchases);
    setLedger(purchases);
    return next;
  }, []);

  /** Les mails d'avant la boîte : depuis le 1er du mois pour les dépenses, sur un an pour les abonnements. */
  const findOlder = useCallback(async () => {
    if (!isTauri() || finding.current) return;
    finding.current = true;
    try {
      for (const search of [...wanted(load("mail-searches", {}), new Date()), ...asked.current]) {
        if (older.current.some((o) => o.search === search.key)) continue;
        const got = await invoke<Mail[]>("get_older_mails", { from: search.from, to: search.to, subscriptions: search.subscriptions });
        const read = load<Record<string, number>>("mail-older-read", {});
        const chosen = load<Record<string, Category>>("mail-senders", {});
        const known = load<Ledger>("mail-ledger", {});
        const queued = new Set(older.current.map((o) => o.mail.id));
        // Un mail de la boîte est lu avec elle, même si Gmail lui donne ici un autre numéro.
        const here = (m: Mail) => mails.current.some((i) => i.id === m.id || sameMail(i, m)) || Object.values(known).some((e) => e.id !== m.id && isRecent(e) && sameMail(e, m));
        const fresh = got.filter((m) => !read[m.id] && !isRecent(known[m.id]) && !here(m) && !queued.has(m.id) && categoryOf(m, chosen, {}) !== "news");
        older.current.push(...fresh.map((mail) => ({ mail, search: search.key, tries: 0 })));
        if (fresh.length === 0) setSearched(found(search.key));
        asked.current = asked.current.filter((a) => a.key !== search.key);
      }
    } catch {
      // Repris au prochain passage : la boîte elle-même dit déjà si elle est en panne.
    } finally {
      finding.current = false;
    }
  }, []);

  /** `again` : la personne le demande, donc les mails en échec sont repris aussi. */
  const summarize = useCallback(async (again = false) => {
    if (!isTauri() || working.current || Date.now() < pausedUntil.current) return;
    const known = load<Notes>("notes", {});
    const tries = again ? {} : load<Record<string, number>>("mail-tries", {});
    const chosen = load<Record<string, Category>>("mail-senders", {});
    // Une pub reconnue n'est pas lue par l'IA : elle n'a rien à y apprendre.
    const recent = mails.current.filter((m) => !isRecent(known[m.id]) && (tries[m.id] ?? 0) < MAX_TRIES && categoryOf(m, chosen, known) !== "news");
    const todo = [...recent, ...older.current.map((o) => o.mail)].slice(0, BATCH);
    const total = recent.length + older.current.length;
    if (todo.length === 0) return setAi({ status: "idle" });
    working.current = true;
    let end: AiState = { status: "idle" };
    try {
      for (const [i, mail] of todo.entries()) {
        setAi({ status: "working", left: total - i });
        if (Date.now() < pausedUntil.current) {
          end = { status: "playing" };
          break;
        }
        const outcome = await invoke<Outcome>("summarize", { id: mail.id, received: formatReceived(mail.date), known: categoryOf(mail, chosen, {}) });
        const old = older.current.find((o) => o.mail.id === mail.id);
        const forget = () => {
          older.current = older.current.filter((o) => o.mail.id !== mail.id);
          store("mail-older-read", { ...load<Record<string, number>>("mail-older-read", {}), [mail.id]: mail.date });
          if (!older.current.some((o) => o.search === old?.search)) setSearched(found(old!.search));
        };
        if (outcome.status === "done" && old) {
          const { status: _, ...note } = outcome;
          const next = record(load("mail-ledger", {}), [mail], { [mail.id]: { ...note, version: READING } });
          store("mail-ledger", next);
          setLedger(next);
          forget();
        } else if (outcome.status === "done") {
          const { status: _, ...note } = outcome;
          known[mail.id] = { ...note, version: READING };
          store("notes", known);
          setNotes({ ...known });
        } else {
          end = outcome;
          // Un mail illisible n'empêche pas les suivants, le reste si.
          if (outcome.status !== "failed") break;
          if (old) {
            if (++old.tries >= MAX_TRIES) forget();
          } else {
            tries[mail.id] = (tries[mail.id] ?? 0) + 1;
            store("mail-tries", tries);
          }
        }
      }
    } catch (e) {
      end = { status: "failed", reason: String(e) };
    } finally {
      remember(known);
      if (end.status !== "ollamaClosed") void invoke(end.status === "playing" ? "release_ai" : "rest_ai");
      working.current = false;
      setAi(end);
      // La suite des mails anciens, si l'app est toujours devant la personne.
      if (end.status === "idle" && older.current.length > 0) window.setTimeout(() => document.hasFocus() && void next.current(), REST_MS);
    }
  }, [remember]);
  next.current = summarize;

  const refresh = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    lastRead.current = Date.now();
    try {
      const next = isTauri() ? await invoke<Inbox>("get_mails") : { gmail: "exemple@gmail.com", outlook: true, mails: sampleMails, error: null };
      // En cas de panne, les mails déjà affichés restent là.
      if (!next.error) {
        mails.current = next.mails;
        if (isTauri()) {
          const ids = new Set([...next.mails.map((m) => m.id), ...Object.keys(remember(load("notes", {})))]);
          for (const name of ["notes", "mail-tries", "mail-done", "task-done"]) store(name, keep(load(name, {}), ids));
          // Les résumés d'avant la version 0.13, remplacés par les notes.
          localStorage.removeItem("summaries");
        }
      }
      else {
        // Une boîte en panne garde ses mails d'avant, l'autre se met à jour.
        const box = (m: Mail) => m.id.split(":")[0];
        const read = new Set(next.mails.map(box));
        next.mails = [...next.mails, ...mails.current.filter((m) => !read.has(box(m)))].sort((a, b) => b.date - a.date);
        mails.current = next.mails;
      }
      setInbox(next);
    } catch (e) {
      setInbox((old) => ({ gmail: old?.gmail ?? null, outlook: old?.outlook ?? false, mails: old?.mails ?? [], error: String(e) }));
    } finally {
      reading.current = false;
    }
    // L'IA peut en avoir pour plusieurs minutes : la boîte, elle, est à jour.
    void (async () => {
      await summarize();
      await findOlder();
      if (older.current.length > 0) void summarize();
    })();
  }, [remember, summarize, findOlder]);

  /** Lit les achats d'un mois passé. */
  const readMonth = useCallback(
    async (search: Search) => {
      asked.current.push(search);
      await findOlder();
      void summarize();
    },
    [findOlder, summarize],
  );

  useEffect(() => {
    // Les jeux d'abord : il faut les connaître pour savoir si l'un d'eux tourne.
    if (!gamesReady) return;
    void refresh();
    const onFocus = () => void (Date.now() - lastRead.current > REFRESH_AFTER_MS ? refresh() : summarize());
    window.addEventListener("focus", onFocus);
    // Devant l'app comme derrière, mais jamais pendant une partie : tout reprend au retour sur la fenêtre.
    const timer = window.setInterval(() => {
      if (isTauri()) void invoke<boolean>("game_running").then((playing) => void (!playing && refresh()), () => null);
    }, REFRESH_AFTER_MS);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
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

  /** Retire une boîte. Ce que l'app sait des mails s'efface avec la dernière. */
  const disconnect = useCallback(async (box: "gmail" | "outlook") => {
    await invoke(box === "gmail" ? "disconnect_gmail" : "disconnect_outlook");
    const other = box === "gmail" ? inbox?.outlook : inbox?.gmail;
    if (other) return refresh();
    for (const name of ["notes", "mail-tries", "mail-done", "mail-senders", "task-done", "mail-kept", "mail-ledger", "parcel-done", "mail-older-read", "mail-searches", "subs-hidden"]) store(name, {});
    older.current = [];
    asked.current = [];
    setSearched({});
    setHidden({});
    mails.current = [];
    setNotes({});
    setDone({});
    setTicked({});
    setKept({});
    setLedger({});
    setReceived({});
    setSenders({});
    setInbox({ gmail: null, outlook: false, mails: [], error: null });
  }, [inbox, refresh]);

  /** Oui dès qu'une boîte est là, `null` tant qu'on ne sait pas. */
  const connected = inbox && (!!inbox.gmail || inbox.outlook);

  /** `null` : l'app choisit de nouveau elle-même. */
  const setCategory = useCallback((mail: Mail, category: Category | null) => {
    const next = { ...load<Record<string, Category>>("mail-senders", {}) };
    const address = mail.address.toLowerCase();
    if (category) next[address] = category;
    else delete next[address];
    store("mail-senders", next);
    setSenders(next);
  }, []);

  /** Coché dans l'app seulement : rien ne change dans Gmail. */
  const markDone = useCallback((id: string, isDone: boolean) => {
    setDone((old) => {
      const next = { ...old };
      if (isDone) next[id] = true;
      else delete next[id];
      store("mail-done", next);
      return next;
    });
    // Remettre un mail à traiter remet aussi ses tâches.
    if (!isDone)
      setTicked((old) => {
        const next = Object.fromEntries(Object.entries(old).filter(([key]) => !key.startsWith(`${id}:`)));
        store("task-done", next);
        return next;
      });
  }, []);

  // « Annuler » arrive plusieurs secondes après, quand d'autres tâches ont pu être cochées.
  const latest = useRef({ ticked, done, notes, kept });
  latest.current = { ticked, done, notes, kept };

  /** Coche une tâche du planning. Un mail dont tout est coché est traité. */
  const tick = useCallback(
    (task: Task, isDone: boolean) => {
      const { ticked, done, notes, kept } = latest.current;
      const nextTicked = { ...ticked };
      const nextDone = { ...done };
      for (const key of task.keys) {
        const id = key.replace(/:\d+$/, "");
        const origin = mails.current.find((m) => m.id === id) ?? kept[id] ?? task.mail;
        const all = notes[id] ? tasksOf(origin, notes[id]).map((_, i) => `${id}:${i}`) : [key];
        // Le mail était traité d'un bloc : ses autres tâches restent cochées.
        if (nextDone[id]) for (const k of all) nextTicked[k] = true;
        if (isDone) nextTicked[key] = true;
        else delete nextTicked[key];
        if (all.every((k) => nextTicked[k])) nextDone[id] = true;
        else delete nextDone[id];
      }
      store("task-done", nextTicked);
      store("mail-done", nextDone);
      latest.current = { ...latest.current, ticked: nextTicked, done: nextDone };
      setTicked(nextTicked);
      setDone(nextDone);
    },
    [],
  );

  const receive = useCallback((ids: string[], isReceived: boolean) => {
    setReceived((old) => {
      const next = { ...old };
      for (const id of ids) {
        if (isReceived) next[id] = true;
        else delete next[id];
      }
      store("parcel-done", next);
      return next;
    });
  }, []);

  const saveManual = useCallback((next: Manual[]) => {
    store("subs-manual", next);
    setManual(next);
  }, []);
  const hideSub = useCallback((key: string, isHidden: boolean) => {
    setHidden((old) => {
      const { [key]: _, ...rest } = old;
      const next = isHidden ? { ...rest, [key]: true as const } : rest;
      store("subs-hidden", next);
      return next;
    });
  }, []);

  const sorted = useMemo(() => {
    const all = inbox?.mails ?? [];
    const categories = new Map(all.map((m) => [m.id, categoryOf(m, senders, notes)]));
    const useful = all.filter((m) => categories.get(m.id) !== "news");
    const settled = settledMails(ledger, received);
    return {
      categories,
      tasks: plan([...useful, ...Object.values(kept).filter((o) => !categories.has(o.id))], notes, done, ticked, new Date(), settled),
      /** Tout sauf les newsletters et les pubs. */
      useful,
      news: all.filter((m) => categories.get(m.id) === "news"),
      todo: byDeadline(
        useful.filter((m) => notes[m.id]?.action && !done[m.id] && !isOver(m, notes[m.id]) && !isSettled(m, notes[m.id], settled)),
        notes,
      ),
    };
  }, [inbox, senders, notes, done, ticked, kept, ledger, received]);

  /** Des mails du mois attendent encore d'être lus : un total peut bouger. */
  const unfinished = isTauri() && (ai.status === "working" || !searched[monthKey(new Date())]);

  return { unfinished, inbox, connected, notes, senders, done, ai, ...sorted, refresh, summarize, pause, connect, disconnect, setCategory, markDone, tick, ledger, received, receive, manual, saveManual, hidden, hideSub, searched, readMonth };
}

export type MailState = ReturnType<typeof useMails>;
