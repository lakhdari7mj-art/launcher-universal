import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

import { load, store } from "./storage";

/** Millisecondes depuis 1970 pour la fin. */
type Running = { end: number; minutes: number };

export type TimerState = ReturnType<typeof useTimer>;

/** Reste en marche quel que soit l'onglet. Fermer l'app l'arrête : rien ne tourne sans elle. */
export function useTimer() {
  const [running, setRunning] = useState<Running | null>(() => {
    const saved = load<Running | null>("timer", null);
    return saved && saved.end > Date.now() ? saved : null;
  });
  const [finished, setFinished] = useState<number | null>(null);

  useEffect(() => {
    store("timer", running);
    if (!running) return;
    const timer = window.setTimeout(() => {
      setRunning(null);
      setFinished(running.minutes);
      if (isTauri()) void invoke("time_up", { minutes: running.minutes }).catch(() => null);
    }, Math.max(0, running.end - Date.now()));
    return () => window.clearTimeout(timer);
  }, [running]);

  return {
    running,
    finished,
    start: (minutes: number) => {
      setFinished(null);
      setRunning({ minutes, end: Date.now() + minutes * 60_000 });
    },
    extend: (minutes: number) => setRunning((old) => old && { minutes: old.minutes + minutes, end: old.end + minutes * 60_000 }),
    stop: () => setRunning(null),
  };
}

/** « 4:05 » ou « 1:02:09 ». */
export function formatLeft(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}
