import { useSyncExternalStore } from "react";

import { isLight } from "./motion";

type Rhythm = {
  every: number;
  /** Rythme quand un jeu tourne. `null` : à l'arrêt. */
  light: number | null;
  /** Rythme quand la fenêtre n'est pas au premier plan. À l'arrêt par défaut. */
  behind?: () => number | null;
  /** Garde le même rythme à côté d'une autre fenêtre. */
  alongside?: boolean;
};

const PAUSED_CHECK_MS = 15_000;
/** L'îlot ne prend jamais le clavier : il compte comme au premier plan tant qu'il est affiché. */
const ISLAND = location.pathname.endsWith("/island.html");
const inFront = () => ISLAND || document.hasFocus();

/**
 * Une mesure relue seulement tant qu'un élément affiché s'en sert.
 * Fenêtre réduite, en arrière-plan ou onglet fermé : plus aucune lecture.
 */
export function poll<T>(read: () => Promise<T>, rhythm: Rhythm) {
  let value: T | null = null;
  let failed = false;
  let snapshot: { value: T | null; failed: boolean } = { value, failed };
  let timer = 0;
  let turn = 0;
  const listeners = new Set<() => void>();
  const publish = () => {
    snapshot = { value, failed };
    listeners.forEach((l) => l());
  };

  const wait = () => {
    if (document.hidden) return null;
    if (!inFront() && !rhythm.alongside) return rhythm.behind?.() ?? null;
    return isLight() ? rhythm.light : rhythm.every;
  };
  const step = async (force = false) => {
    window.clearTimeout(timer);
    const mine = ++turn;
    if (listeners.size === 0) return;
    // Première lecture même à l'arrêt : un panneau vide passerait pour une panne.
    if (wait() !== null || force || (value === null && !failed)) {
      try {
        const next = await read();
        if (mine !== turn) return;
        value = next;
        failed = false;
      } catch {
        if (mine !== turn) return;
        failed = true;
      }
      publish();
    }
    const delay = wait();
    // Le retour sur la fenêtre relance la lecture. La fin d'un jeu, elle, ne prévient pas.
    if (delay !== null || ((inFront() || rhythm.alongside) && !document.hidden)) timer = window.setTimeout(() => void step(), delay ?? PAUSED_CHECK_MS);
  };
  const resume = () => void step();

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
      window.addEventListener("focus", resume);
      window.addEventListener("blur", resume);
      document.addEventListener("visibilitychange", resume);
      void step();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      turn++;
      window.clearTimeout(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("blur", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  };

  return {
    use: () => useSyncExternalStore(subscribe, () => snapshot),
    refresh: () => step(true),
    /** Montre tout de suite ce que la personne vient de changer, sans attendre la prochaine lecture. */
    set: (edit: (old: T) => T) => {
      if (value === null) return;
      turn++;
      value = edit(value);
      publish();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void step(), 1200);
    },
  };
}
