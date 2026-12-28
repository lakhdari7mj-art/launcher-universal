import { useLocalRuntime, type ChatModelAdapter, type ThreadMessage } from "@assistant-ui/react";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useRef, useState } from "react";

import type { Action } from "./actions";
import type { Moment } from "./agenda";
import type { Deal } from "./deals";
import { formatDealEnd, formatLastPlayed, formatMailDate, formatPlaytime, formatPrice, formatRate, formatReceived, formatSize } from "./format";
import type { Game } from "./library";
import type { MailState } from "./mails";
import type { Perf, Program } from "./pc";
import { expenses, month, parcels } from "./purchases";
import { SPENDING_NAMES, slices, spendingOf } from "./spending";
import { next, subscriptions } from "./subscriptions";
import { sampleAnswer } from "./samples";
import { localDay } from "./planning";
import type { AiTrouble } from "./trouble";
import { sky, type WeatherState } from "./weather";

export type Facts = {
  now: Date;
  games: Game[];
  mail: Pick<MailState, "inbox" | "useful" | "todo" | "notes" | "done" | "tasks" | "ledger" | "received" | "manual" | "hidden"> & { connected?: boolean | null };
  agenda: Moment[];
  deals: Deal[] | null;
  /** Jeux achetés mais pas installés. */
  owned?: string[];
  weather: Pick<WeatherState, "city" | "weather">;
  perf: Perf | null;
  programs: Program[] | null;
};

const MAX_GAMES = 60;
const MAX_OWNED = 60;
const MAX_MAILS = 25;
const MAX_TASKS = 25;
const MAX_MOMENTS = 25;
const MAX_DEALS = 8;
/** Le chat reçoit 24 000 signes au plus : de quoi garder la fin, sur l'instant présent. */
const MAX_LASTING = 21_000;
const MAX_PAYMENTS = 30;

const PARCEL = { ordered: "commandé", shipped: "expédié", arriving: "en livraison", pickup: "à retirer", delivered: "livré" };

const PERIOD = { week: "par semaine", month: "par mois", quarter: "par trimestre", year: "par an" };

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Ce que l'app sait, en texte pour l'IA. Le plus utile d'abord : les derniers sujets sont coupés si c'est trop long.
 * Ce qui change à chaque instant est à la fin : Ollama garde en tête un début qui n'a pas bougé, et répond plus vite.
 */
export function describe({ now, games, mail, agenda, deals, owned, weather, perf, programs }: Facts): string {
  const parts = [`Nous sommes le ${formatReceived(now.getTime() / 1000)}.`];
  const section = (title: string, lines: string[], none: string) => parts.push(`## ${title}\n${lines.length ? lines.map((l) => `- ${l}`).join("\n") : none}`);

  if (agenda.length)
    section(
      "Google Agenda, les prochains événements",
      agenda.slice(0, MAX_MOMENTS).map((m) => oneLine(`${m.day}, ${m.time ? `${m.time}${m.end ? ` à ${m.end}` : ""}` : "toute la journée"} : ${m.title}${m.place ? `, ${m.place}` : ""}`)),
      "",
    );
  const { inbox, useful, todo, notes, done, tasks, ledger, received, manual, hidden } = mail;
  if (inbox && (inbox.gmail || inbox.outlook)) {
    section(
      "Planning, ce qui reste à faire d’après les mails",
      tasks
        .filter((t) => !t.done)
        .slice(0, MAX_TASKS)
        .map((t) => oneLine(`${t.day ?? "sans date"}${t.time ? ` à ${t.time}` : ""} : ${t.title}${t.amount ? `, ${t.amount}` : ""}${t.late ? " (en retard)" : ""}, d’après un mail de ${t.mail.from}`)),
      "Rien à faire.",
    );
    const recent = [...todo, ...useful.filter((m) => !todo.includes(m))];
    const paid = expenses(ledger);
    const { totals, shops } = month(paid, now);
    const sum = (items: { value: number; currency: string }[]) => items.map((i) => formatPrice(i.value, i.currency)).join(" et ");
    section(
      "Achats et colis, d’après les mails",
      [
        ...(totals.length ? [`Dépensé ce mois-ci : ${sum(totals)}, dont ${shops.slice(0, 5).map((s) => `${s.name} ${sum([s])}`).join(", ")}`] : []),
        ...(totals[0] ? slices(month(paid, now).list, totals[0].currency).map((s) => `Dont ${SPENDING_NAMES[s.spending]} : ${formatPrice(s.value, totals[0].currency)}`) : []),
        ...month(paid, now).list.slice(0, MAX_PAYMENTS).map((e) => `${localDay(new Date(e.entry.date * 1000))}, ${e.payment === "refund" ? "remboursé par" : e.payment === "due" ? "à payer à" : "payé à"} ${e.entry.shop ?? e.entry.from} : ${formatPrice(e.value, e.currency)} (${SPENDING_NAMES[spendingOf(e)]})`),
        ...subscriptions(ledger, manual, hidden, now).filter((s) => !s.silent).slice(0, 15).map((s) => `Abonnement ${s.name} : ${sum([s])} ${PERIOD[s.period]}, prochain prélèvement ${s.stated ? "" : "estimé "}le ${next(s, localDay(now))}`),
        ...parcels(ledger, received, now).filter((p) => !p.received).slice(0, 8).map((p) => `Colis de ${p.name}, ${PARCEL[p.state]}${p.day ? `, prévu le ${p.day}` : ""}${p.number ? `, suivi ${p.number}` : ""}`),
      ].map(oneLine),
      "Rien trouvé.",
    );
    section(
      "Derniers mails, ceux qui attendent une action d’abord",
      recent.slice(0, MAX_MAILS).map((m) => {
        const note = notes[m.id];
        const state = [m.unread && "non lu", done[m.id] && "déjà traité"].filter(Boolean).join(", ");
        const action = note?.action && todo.includes(m) ? ` À faire : ${note.action}${note.deadline ? ` avant le ${note.deadline}` : ""}.` : "";
        return oneLine(`${formatMailDate(m.date, now)}, de ${m.from}, « ${m.subject} »${state && ` (${state})`} : ${note?.summary ?? m.body.slice(0, 200)}${action}`);
      }),
      "Aucun mail récent.",
    );
  } else if (inbox) section("Mails", [], "Aucune boîte mail n’est connectée. Elle se connecte dans l’onglet Mails.");

  section(
    "Jeux installés, du plus récemment joué au plus ancien",
    games.slice(0, MAX_GAMES).map((g) =>
      [
        `${g.name} (${g.store})`,
        formatLastPlayed(g.lastPlayed, now).toLowerCase(),
        ...(g.playtimeMinutes ? [`${formatPlaytime(g.playtimeMinutes)} de jeu`] : []),
        ...(g.sizeBytes ? [formatSize(g.sizeBytes)] : []),
      ].join(", "),
    ),
    "Aucun jeu trouvé.",
  );
  if (owned?.length) section("Jeux que la personne a déjà, mais qui ne sont pas installés", [owned.slice(0, MAX_OWNED).join(", ")], "");
  if (deals?.length) section("Promos du moment", deals.slice(0, MAX_DEALS).map((d) => [`${d.name} (${d.store})`, d.percent === 100 ? "offert" : `${formatPrice(d.price, d.currency)}, -${d.percent} %`, formatDealEnd(d.ends, now)].filter(Boolean).join(", ")), "");
  if (weather.weather && weather.city)
    section(
      `Météo à ${weather.city.name}`,
      [
        `Maintenant : ${Math.round(weather.weather.temperature)} °C, ${sky(weather.weather.code).label.toLowerCase()}`,
        ...weather.weather.days.map((d) => `${d.date} : de ${Math.round(d.low)} à ${Math.round(d.high)} °C, ${sky(d.code).label.toLowerCase()}`),
      ],
      "",
    );
  const lasting = parts.join("\n\n").slice(0, MAX_LASTING);
  parts.length = 0;
  if (perf) {
    const { gpu } = perf;
    section(
      "PC en ce moment",
      [
        `Processeur : ${perf.cpuName}, occupé à ${Math.round(perf.cpu)} %`,
        ...(gpu
          ? [`Carte graphique : ${gpu.name}, occupée à ${Math.round(gpu.load)} %, ${formatSize(gpu.memoryUsed)} de mémoire utilisés sur ${formatSize(gpu.memoryTotal)}${gpu.temperature === null ? "" : `, ${Math.round(gpu.temperature)} °C`}. Tu en utilises toi-même une bonne part pour répondre`]
          : []),
        `Mémoire : ${formatSize(perf.memoryUsed)} utilisés sur ${formatSize(perf.memoryTotal)}`,
        ...perf.drives.map((d) => `Disque ${d.name} ${formatSize(d.free)} libres sur ${formatSize(d.total)}`),
        `Réseau : ${formatRate(perf.down)} reçus, ${formatRate(perf.up)} envoyés`,
        `Allumé depuis ${formatPlaytime(Math.floor(perf.uptime / 60))}`,
      ],
      "",
    );
  }
  if (programs?.length) section("Programmes les plus gourmands", programs.map((p) => `${p.name} : ${formatSize(p.memory)} de mémoire, processeur ${Math.round(p.cpu)} %`), "");
  parts.push(`Il est ${now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`);
  return [lasting, ...parts].join("\n\n");
}

type End = { status: "said" } | AiTrouble;

/** Sans Windows, pour l'aperçu : une réponse d'exemple, mot à mot. */
async function pretend(say: (text: string) => void, stop: AbortSignal): Promise<End> {
  await new Promise((done) => setTimeout(done, 700));
  for (const word of sampleAnswer.split(/(?<= )/)) {
    if (stop.aborted) break;
    say(word);
    await new Promise((done) => setTimeout(done, 25));
  }
  return { status: "said" };
}

async function ask(messages: Sent[], facts: string, say: (text: string) => void): Promise<End> {
  const pieces = new Channel<string>();
  pieces.onmessage = say;
  try {
    return await invoke<End>("chat", { messages, facts, pieces });
  } catch (e) {
    return { status: "failed", reason: String(e) };
  }
}

type Sent = { role: "user" | "assistant"; content: string };

type Written = Pick<ThreadMessage, "role" | "content"> & { metadata?: { custom?: Record<string, unknown> } };

const textOf = ({ content }: Written) => content.map((part) => (part.type === "text" ? part.text : "")).join("").trim();

/**
 * Ce qui part à l'IA : le texte seul, sans les réponses vides.
 * Les ordres déjà exécutés n'y sont pas : elle se mettrait à dire « Je lance… » sans rien lancer.
 */
export function toSend(messages: readonly Written[]): Sent[] {
  return messages.flatMap((message, i) => {
    const text = textOf(message);
    const acted = [message, messages[i + 1]].some((m) => m?.role === "assistant" && m.metadata?.custom?.acted);
    return message.role === "system" || !text || acted ? [] : [{ role: message.role, content: text }];
  });
}

/** Une réponse sans IA. `ask` : l'action attend un oui. `actions` : actions exécutées pour leurs cartes dédiées. */
export type Acted = { text: string; /** Une réponse, pas une action : l'IA la garde en mémoire pour la suite. */ told?: boolean; ask?: Action; actions?: Action[] };
/** `spoken` : la demande a été dictée, pas écrite. */
export type Act = (text: string, spoken?: boolean) => Promise<Acted | null>;

/** Relie assistant-ui à l'IA du PC. `facts` est lu au moment de chaque question, et `act` essaie d'abord d'y voir un ordre. */
export function localModel(facts: () => string, act: Act = async () => null): ChatModelAdapter {
  return {
    async *run({ messages, abortSignal }) {
      const last = messages.at(-1);
      const acted = last?.role === "user" ? await act(textOf(last), last.metadata?.custom?.spoken === true) : null;
      if (acted) {
        yield {
          content: [{ type: "text", text: acted.text }],
          metadata: { custom: { acted: !acted.told, ask: acted.ask, actions: acted.actions } },
        };
        return;
      }
      if (abortSignal.aborted) return;
      let text = "";
      let end: End | null = null;
      let wake = () => {};
      const say = (piece: string) => {
        text += piece;
        wake();
      };
      const stop = () => {
        if (isTauri()) void invoke("stop_chat");
        wake();
      };
      abortSignal.addEventListener("abort", stop, { once: true });
      const sent = toSend(messages);
      void (isTauri() ? ask(sent, facts(), say) : pretend(say, abortSignal)).then((how) => {
        end = how;
        wake();
      });
      let shown = "";
      try {
        while (!abortSignal.aborted) {
          if (text !== shown) {
            shown = text;
            yield { content: [{ type: "text", text }] };
          } else if (end) break;
          else await new Promise<void>((done) => (wake = done));
        }
      } finally {
        abortSignal.removeEventListener("abort", stop);
      }
      const how = end as End | null;
      if (how && how.status !== "said" && !abortSignal.aborted)
        yield { content: [{ type: "text", text }], status: { type: "incomplete", reason: "other" }, metadata: { custom: { trouble: how } } };
    },
  };
}

/** Rouvrir le chat aussitôt ne recharge rien. */
const WARM_MS = 4 * 60_000;

/** La conversation vit le temps de l'app : elle n'est écrite nulle part. Le service en ligne d'assistant-ui n'est pas utilisé. */
export function useChat() {
  const facts = useRef<() => string>(() => "");
  const act = useRef<Act>(async () => null);
  /** Réponse donnée à une demande de confirmation, par message. */
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [model] = useState(() => localModel(() => facts.current(), (text, spoken) => act.current(text, spoken)));
  const runtime = useLocalRuntime(model);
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
    void invoke("warm_chat", { facts: facts.current() }).catch(() => {});
  };
  const answer = (id: string, text: string) => setAnswers((old) => ({ ...old, [id]: text }));
  return { runtime, facts, act, answers, answer, pause, warm };
}

export type ChatState = ReturnType<typeof useChat>;
