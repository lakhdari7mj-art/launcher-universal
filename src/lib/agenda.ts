import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { sampleAgenda } from "./samples";
import { localDay } from "./planning";

export type Moment = {
  key: string;
  title: string;
  place: string | null;
  /** « AAAA-MM-JJ ». Un événement de plusieurs jours a une entrée par jour. */
  day: string;
  /** « HH:MM ». `null` : toute la journée. */
  time: string | null;
  end: string | null;
};

type Agenda = { connected: boolean; calendars: string[]; error: string | null };

/** Jours montrés à l'avance dans les listes et le chat. */
const AHEAD = 45;
/** Mois lus avant et après celui-ci, pour la vue par mois. */
export const MONTHS_BACK = 2;
export const MONTHS_AHEAD = 6;
const REFRESH_AFTER_MS = 10 * 60_000;
const MAX_REPEATS = 5000;
const MAX_DAYS = 60;

const clock = (date: Date) => date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const after = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Les événements d'un agenda au format iCal entre deux jours, à l'heure du PC. Sans dates : d'aujourd'hui à dans quelques semaines. */
export async function readCalendar(text: string, now = new Date(), from = after(now, 0), to = after(now, AHEAD)): Promise<Moment[]> {
  // Chargé seulement si un agenda est connecté.
  const { default: ICAL } = await import("ical.js");
  const root = new ICAL.Component(ICAL.parse(text) as unknown[]);
  for (const zone of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);
  const moments: Moment[] = [];

  const add = (event: InstanceType<typeof ICAL.Event>, start: InstanceType<typeof ICAL.Time>, end: InstanceType<typeof ICAL.Time> | null) => {
    if (event.component.getFirstPropertyValue("status") === "CANCELLED") return;
    const [begins, ends] = [start.toJSDate(), end?.toJSDate() ?? start.toJSDate()];
    if (ends < from || begins >= to || (ends.getTime() === from.getTime() && begins < from)) return;
    const title = event.summary?.trim() || "Sans titre";
    const base = { title, place: event.location?.trim() || null };
    // La fin d'une journée entière est le lendemain, exclu.
    const last = new Date(Math.max(begins.getTime(), ends.getTime() - 1));
    for (let i = 0; i < MAX_DAYS; i++) {
      const date = after(begins, i);
      if (date > last && i > 0) break;
      if (date < from) continue;
      const day = localDay(date);
      const sameDay = localDay(last) === localDay(begins);
      moments.push({ ...base, key: `${event.uid} ${start.toString()} ${day}`, day, time: start.isDate || i > 0 ? null : clock(begins), end: start.isDate || !sameDay || ends <= begins ? null : clock(ends) });
    }
  };

  const events = root.getAllSubcomponents("vevent").map((c) => new ICAL.Event(c));
  const main = new Map(events.filter((e) => !e.isRecurrenceException()).map((e) => [e.uid, e]));
  for (const event of events) {
    if (!event.isRecurrenceException()) continue;
    const series = main.get(event.uid);
    if (series) series.relateException(event);
    // La série elle-même n'est pas dans l'agenda : seule cette date y a été invitée.
    else add(event, event.startDate, event.endDate);
  }
  for (const event of main.values()) {
    if (!event.isRecurring()) {
      add(event, event.startDate, event.endDate);
      continue;
    }
    const dates = event.iterator();
    for (let i = 0; i < MAX_REPEATS; i++) {
      const next = dates.next();
      if (!next || next.toJSDate() >= to) break;
      // Une longue série se calcule depuis son début : seules les dates proches sont détaillées.
      if (next.toJSDate() < after(from, -MAX_DAYS)) continue;
      const { item, startDate, endDate } = event.getOccurrenceDetails(next);
      add(item, startDate, endDate);
    }
  }
  return order(moments);
}

const order = (moments: Moment[]) => moments.sort((a, b) => `${a.day} ${a.time ?? ""}`.localeCompare(`${b.day} ${b.time ?? ""}`) || a.title.localeCompare(b.title, "fr"));

export function useAgenda(ready: boolean) {
  /** `all` : tous les mois lus. */
  const [state, setState] = useState<{ connected: boolean; all: Moment[]; error: string | null } | null>(null);
  const lastRead = useRef(0);

  const refresh = useCallback(async () => {
    lastRead.current = Date.now();
    if (!isTauri()) return setState({ connected: true, all: order(sampleAgenda()), error: null });
    const now = new Date();
    // Une semaine de plus de chaque côté : un mois affiché déborde sur ses voisins.
    const from = new Date(now.getFullYear(), now.getMonth() - MONTHS_BACK, -6);
    const to = new Date(now.getFullYear(), now.getMonth() + MONTHS_AHEAD + 1, 8);
    const plain = (date: Date) => localDay(date).replaceAll("-", "");
    try {
      const { connected, calendars, error } = await invoke<Agenda>("get_agenda", { from: plain(from), to: plain(to) });
      const read = await Promise.all(calendars.map((c) => readCalendar(c, now, from, to).catch(() => null)));
      const all = order(read.flatMap((m) => m ?? []));
      const trouble = error ?? (read.includes(null) ? "Un agenda n’a pas pu être lu en entier." : null);
      // En cas de panne, les événements déjà affichés restent là.
      setState((old) => ({ connected, all: trouble && all.length === 0 ? (old?.all ?? []) : all, error: trouble }));
    } catch (e) {
      setState((old) => ({ connected: old?.connected ?? false, all: old?.all ?? [], error: String(e) }));
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refresh();
    const onFocus = () => Date.now() - lastRead.current > REFRESH_AFTER_MS && void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [ready, refresh]);

  const connect = useCallback(
    async (address: string) => {
      if (isTauri()) await invoke("connect_agenda", { address });
      await refresh();
    },
    [refresh],
  );
  const disconnect = useCallback(async () => {
    if (isTauri()) await invoke("disconnect_agenda");
    setState({ connected: false, all: [], error: null });
  }, []);

  // Le chat et les listes ne regardent que les prochaines semaines.
  const moments = useMemo(() => {
    const now = new Date();
    const [first, end] = [localDay(now), localDay(after(now, AHEAD))];
    return (state?.all ?? []).filter((m) => m.day >= first && m.day < end);
  }, [state]);
  return { ...(state ?? { connected: false, all: [], error: null }), moments, loaded: state !== null, refresh, connect, disconnect };
}

export type AgendaState = ReturnType<typeof useAgenda>;
