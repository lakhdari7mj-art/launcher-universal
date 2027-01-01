import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AgendaState, Moment } from "./agenda";
import type { Mail, MailState, Notes } from "./mails";
import { parcels, type Delivery } from "./purchases";
import { load, store } from "./storage";
import type { TimerState } from "./timer";
import type { WeatherState } from "./weather";
import type { Wish } from "./wishlist";

/** Ce que l'îlot a le droit de montrer. La météo reste toujours là. */
export type Info = "game" | "event" | "timer" | "shelf" | "music" | "download" | "parcel" | "deal" | "mail" | "mic";
/** Les infos coupées sont notées, pas les autres : une nouvelle info se montre d'elle-même. */
export type IslandSettings = {
  on: boolean;
  off: Info[];
  /** La vue gardée dans la pastille tant qu'elle a quelque chose à montrer. L'îlot ne se réduit alors plus en trait. */
  pin?: View | null;
  /** L'heure, à côté de chaque info. Montrée tant qu'elle n'est pas coupée. */
  clock?: boolean;
};
/** Fermé avec la croix : jusqu'à une heure donnée, ou jusqu'à la fin de la partie. */
export type Snooze = { until: number } | { game: true } | null;

/** Ce que la fenêtre principale dit à l'îlot. Rien ne sort du PC. */
export type Feed = {
  weather: { temperature: number; code: number; daylight: boolean; city: string } | null;
  events: { key: string; title: string; place: string | null; start: number; end: number | null }[];
  parcels: { ids: string[]; name: string; subject: string; state: Delivery; day: string | null }[];
  /** `null` tant que la liste de souhaits n'est pas lue. */
  deals: Pick<Wish, "id" | "name" | "price" | "oldPrice" | "percent" | "currency" | "ends" | "url" | "image">[] | null;
  /** Les mails non lus qui attendent une action. `null` tant que la boîte n'est pas lue. */
  mails: { id: string; from: string; action: string; reason: string | null; day: string | null }[] | null;
  spotify: boolean;
};
export const EMPTY: Feed = { weather: null, events: [], parcels: [], deals: null, mails: null, spotify: false };

/** Ce que l'îlot demande à la fenêtre principale. */
export type Order =
  | { do: "start"; minutes: number }
  | { do: "extend"; minutes: number }
  | { do: "stop" }
  | { do: "received"; ids: string[] }
  | { do: "open"; tab: string }
  | { do: "mail"; id: string }
  | { do: "ask" };

const DEFAULTS: IslandSettings = { on: true, off: [] };
export const useIslandSettings = () => useShared<IslandSettings>("island", DEFAULTS);
export const useSnooze = () => useShared<Snooze>("island-snooze", null);

/** Une valeur gardée sur le PC, la même dans les deux fenêtres. */
export function useShared<T>(key: string, fallback: T): [T, (next: T) => void] {
  const first = useRef(fallback);
  const [value, setValue] = useState<T>(() => load(key, first.current));
  useEffect(() => {
    const read = (e: StorageEvent) => e.key === key && setValue(load(key, first.current));
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [key]);
  const set = useCallback(
    (next: T) => {
      store(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, set];
}

let link: BroadcastChannel | null = null;
const channel = () => (link ??= new BroadcastChannel("everdock-island"));
export const order = (what: Order) => channel().postMessage(what);

const AHEAD_MS = 24 * 3600_000;

/** Les rendez-vous des prochaines heures, avec leur heure exacte. Une journée entière n'a pas de compte à rebours. */
export function upcoming(moments: Moment[], now = Date.now()): Feed["events"] {
  const at = (day: string, time: string) => new Date(`${day}T${time}`).getTime();
  return moments.flatMap((m) => {
    if (!m.time) return [];
    const start = at(m.day, m.time);
    const end = m.end ? at(m.day, m.end) : null;
    return start > now + AHEAD_MS || (end ?? start) < now ? [] : [{ key: m.key, title: m.title, place: m.place, start, end }];
  });
}

const MAIL_STAYS_MS = 24 * 3600_000;
const MAX_MAILS = 5;

/** Les mails importants : l'IA y a trouvé une action à faire, ils sont non lus et arrivés depuis moins d'un jour. */
export const important = (todo: Mail[], notes: Notes, now = Date.now()): NonNullable<Feed["mails"]> =>
  todo
    .filter((m) => m.unread && now - m.date * 1000 < MAIL_STAYS_MS)
    .sort((a, b) => b.date - a.date)
    .slice(0, MAX_MAILS)
    .flatMap((m) => {
      const note = notes[m.id];
      return note?.action ? [{ id: m.id, from: m.from, action: note.action, reason: note.reason, day: note.deadline }] : [];
    });

const BACKGROUND_MS = 15 * 60_000;

type Sources = {
  settings: IslandSettings;
  timer: TimerState;
  mail: MailState;
  agenda: AgendaState;
  wishes: Wish[] | null;
  weather: WeatherState;
  spotify: boolean;
  /** Relit ce qui a pu changer. */
  refresh: () => void;
  openTab: (tab: string) => void;
  openMail: (id: string) => void;
  ask: () => void;
};

/** Du côté de la fenêtre principale : ouvre l'îlot, lui donne les infos et fait ce qu'il demande. */
export function useIslandFeed({ settings: { on, off }, timer, mail, agenda, wishes, weather, spotify, refresh, openTab, openMail, ask }: Sources) {
  useEffect(() => {
    if (isTauri()) void invoke("set_island", { on }).catch(() => null);
  }, [on]);

  const { ledger, received, todo, notes } = mail;
  // Pendant que l'IA lit, la liste change à chaque mail : elle est donnée d'un coup, à la fin.
  const settled = mail.inbox !== null && mail.ai.status !== "working";
  const mails = useRef<Feed["mails"]>(null);
  const said = useRef("");
  useEffect(() => {
    if (!on) return;
    const { city, weather: sky } = weather;
    if (settled) mails.current = important(todo, notes);
    const feed: Feed = {
      weather: sky && city && { temperature: sky.temperature, code: sky.code, daylight: sky.daylight, city: city.name },
      events: upcoming(agenda.moments),
      parcels: parcels(ledger, received)
        // Seulement en cours de livraison : ni commandé, ni expédié, ni à retirer.
        .filter((p) => !p.received && p.state === "arriving")
        .map(({ ids, name, subject, state, day }) => ({ ids, name, subject, state, day })),
      deals: wishes && wishes.filter((w) => w.wantedPrice).map(({ id, name, price, oldPrice, percent, currency, ends, url, image }) => ({ id, name, price, oldPrice, percent, currency, ends, url, image })),
      mails: mails.current,
      spotify,
    };
    const text = JSON.stringify(feed);
    if (text === said.current) return;
    said.current = text;
    store("island-feed", feed);
  }, [on, ledger, received, todo, notes, settled, agenda.moments, wishes, weather, spotify]);

  const act = useRef<(what: Order) => void>(() => {});
  act.current = (what) => {
    if (what.do === "start") timer.start(what.minutes);
    else if (what.do === "extend") timer.extend(what.minutes);
    else if (what.do === "stop") timer.stop();
    else if (what.do === "received") mail.receive(what.ids, true);
    else if (what.do === "open") openTab(what.tab);
    else if (what.do === "mail") openMail(what.id);
    else ask();
  };
  useEffect(() => {
    const listen = (e: MessageEvent<Order>) => act.current(e.data);
    channel().addEventListener("message", listen);
    return () => channel().removeEventListener("message", listen);
  }, []);

  // L'app est souvent réduite : sans cette relecture, une promo ne serait annoncée qu'en y revenant. Les mails ont leur propre rythme.
  const wanted = on && (["event", "deal"] as const).some((info) => !off.includes(info));
  const again = useRef(refresh);
  again.current = refresh;
  useEffect(() => {
    if (!wanted || !isTauri()) return;
    const timer = window.setInterval(() => {
      // Visible, l'app s'en charge déjà.
      if (!document.hidden) return;
      // Jamais pendant une partie.
      void invoke<boolean>("game_running").then((playing) => !playing && again.current(), () => null);
    }, BACKGROUND_MS);
    return () => window.clearInterval(timer);
  }, [wanted]);
}

export type Item = { info: "parcel"; key: string; item: Feed["parcels"][number] } | { info: "deal"; key: string; item: NonNullable<Feed["deals"]>[number] } | { info: "mail"; key: string; item: NonNullable<Feed["mails"]>[number] };
export type Told = Partial<Record<Item["info"], string[]>>;
const MAX_TOLD = 200;

/** Les nouveautés à annoncer, et ce qu'il faut retenir pour ne pas les redire. À la toute première lecture, rien n'est nouveau. */
export function news(feed: Feed, told: Told): { fresh: Item[]; told: Told } {
  const lists: Record<Item["info"], Item[] | null> = {
    parcel: feed.parcels.map((item) => ({ info: "parcel", key: `${item.ids[0]} ${item.state}`, item })),
    deal: feed.deals && feed.deals.map((item) => ({ info: "deal", key: `${item.id} ${item.price}`, item })),
    // Une ancienne version de l'app n'écrivait pas les mails.
    mail: feed.mails?.map((item) => ({ info: "mail", key: item.id, item })) ?? null,
  };
  const next = { ...told };
  const fresh: Item[] = [];
  for (const info of ["mail", "parcel", "deal"] as const) {
    const list = lists[info];
    if (!list) continue;
    const known = told[info];
    if (known) fresh.push(...list.filter((n) => !known.includes(n.key)));
    const keys = list.map((n) => n.key);
    next[info] = [...(known ?? []).filter((k) => !keys.includes(k)), ...keys].slice(-MAX_TOLD);
  }
  return { fresh, told: next };
}

export const EVENT_SOON_MS = 15 * 60_000;
const EVENT_STAYS_MS = 5 * 60_000;

/** Le rendez-vous à garder sous les yeux : dans le quart d'heure, ou commencé à l'instant. */
export const soon = (events: Feed["events"], now: number) => events.find((e) => now >= e.start - EVENT_SOON_MS && now < e.start + EVENT_STAYS_MS) ?? null;

export type View = "game" | "home" | "music" | "timer" | "event" | "shelf" | "download" | "parcel" | "deal" | "mail" | "pc" | "mic";
/** Ce qui se passe en ce moment, du plus urgent au moins urgent. */
const LIVE = ["game", "event", "timer", "shelf", "music", "download", "parcel"] as const;
export type Live = Record<(typeof LIVE)[number], boolean>;

/** Une seule info dans la pastille : celle que la personne a choisie, sinon la plus urgente. La suivante se détache dans une bulle. */
export function priorities(now: Live, off: Info[], chosen: View | null = null): [View, View | null] {
  const all: View[] = LIVE.filter((info) => now[info] && !off.includes(info));
  const main = chosen ?? all[0] ?? "home";
  return [main, all.find((view) => view !== main) ?? null];
}

/** La vue d'à côté, en boucle. */
export const beside = (views: View[], view: View, step: 1 | -1) => views[(Math.max(0, views.indexOf(view)) + step + views.length) % views.length];

export const snoozed = (snooze: Snooze, game: boolean, now: number) => snooze !== null && ("game" in snooze ? game : now < snooze.until);
