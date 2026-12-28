import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useRef, useState } from "react";

import type { Deal } from "./deals";
import { formatDealEnd, formatLastPlayed, formatMailDate, formatPlaytime, formatPrice, formatRate, formatReceived, formatSize } from "./format";
import type { Game } from "./library";
import type { MailState } from "./mails";
import type { Perf, Program } from "./pc";
import { sampleAnswer } from "./samples";
import type { AiTrouble } from "./tonight";
import { sky, type WeatherState } from "./weather";

/** `trouble` : ce qui a empêché ou coupé la réponse. */
export type Message = { id: number; role: "user" | "assistant"; content: string; trouble?: AiTrouble };

export type Facts = {
  now: Date;
  games: Game[];
  mail: Pick<MailState, "inbox" | "useful" | "todo" | "notes" | "done">;
  deals: Deal[] | null;
  weather: Pick<WeatherState, "city" | "weather">;
  perf: Perf | null;
  programs: Program[] | null;
};

const MAX_GAMES = 60;
const MAX_MAILS = 25;
const MAX_DEALS = 8;

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Ce que l'app sait, en texte pour l'IA. Le plus utile d'abord : la fin est coupée si c'est trop long. */
export function describe({ now, games, mail, deals, weather, perf, programs }: Facts): string {
  const parts = [`Nous sommes le ${formatReceived(now.getTime() / 1000)}, il est ${now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`];
  const section = (title: string, lines: string[], none: string) => parts.push(`## ${title}\n${lines.length ? lines.map((l) => `- ${l}`).join("\n") : none}`);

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

  const { inbox, useful, todo, notes, done } = mail;
  if (inbox?.gmail) {
    const recent = [...todo, ...useful.filter((m) => !todo.includes(m))];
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
  } else if (inbox) section("Mails", [], "Gmail n’est pas connecté. Il se connecte dans l’onglet Mails.");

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
  return parts.join("\n\n");
}

type End = { status: "said" } | AiTrouble;

/** Sans Windows, pour l'aperçu : une réponse d'exemple, mot à mot. */
async function pretend(say: (text: string) => void, stopped: () => boolean): Promise<End> {
  await new Promise((done) => setTimeout(done, 700));
  for (const word of sampleAnswer.split(/(?<= )/)) {
    if (stopped()) break;
    say(word);
    await new Promise((done) => setTimeout(done, 25));
  }
  return { status: "said" };
}

/** La conversation vit le temps de l'app : elle n'est écrite nulle part. */
export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);
  const last = useRef(0);

  const stop = useCallback(() => {
    turn.current++;
    setBusy(false);
    if (isTauri()) void invoke("stop_chat");
  }, []);

  const send = async (text: string, facts: string) => {
    const content = text.trim();
    if (!content || busy) return;
    const mine = ++turn.current;
    const id = (last.current += 2);
    const before = [...messages, { id: id - 1, role: "user" as const, content }];
    setMessages([...before, { id, role: "assistant", content: "" }]);
    setBusy(true);
    const edit = (change: (old: Message) => Message) => mine === turn.current && setMessages((all) => all.map((m) => (m.id === id ? change(m) : m)));
    const say = (piece: string) => edit((m) => ({ ...m, content: m.content + piece }));
    let end: End;
    try {
      if (isTauri()) {
        const pieces = new Channel<string>();
        pieces.onmessage = say;
        end = await invoke<End>("chat", { messages: before.map(({ role, content }) => ({ role, content })), facts, pieces });
      } else end = await pretend(say, () => mine !== turn.current);
    } catch (e) {
      end = { status: "failed", reason: String(e) };
    }
    if (mine !== turn.current) return;
    const { status } = end;
    if (status !== "said") edit((m) => ({ ...m, trouble: end as AiTrouble }));
    setBusy(false);
  };

  const clear = () => {
    if (busy) stop();
    setMessages([]);
  };
  return { messages, busy, send, stop, clear };
}

export type ChatState = ReturnType<typeof useChat>;

export type Block = { kind: "text" | "bullets" | "numbers" | "code"; lines: string[] };

/** La mise en forme demandée à l'IA, et rien de plus : paragraphes, listes et code. */
export function blocks(text: string): Block[] {
  const found: Block[] = [];
  let open = false;
  let gap = true;
  for (const line of text.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      open = !open;
      if (open) found.push({ kind: "code", lines: [] });
      gap = true;
      continue;
    }
    if (open) {
      found[found.length - 1].lines.push(line);
      continue;
    }
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.*)$/.exec(line);
    const kind = item ? (item[1] ? "bullets" : "numbers") : "text";
    const content = item ? item[2] : line.replace(/^#+\s+/, "").trim();
    if (!content) {
      gap = true;
      continue;
    }
    const previous = found[found.length - 1];
    // Une ligne vide sépare deux paragraphes, pas deux éléments d'une même liste.
    if (previous?.kind === kind && (kind !== "text" || !gap)) previous.lines.push(content);
    else found.push({ kind, lines: [content] });
    gap = false;
  }
  return found;
}
