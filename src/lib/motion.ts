import { invoke, isTauri } from "@tauri-apps/api/core";
import { createContext, useEffect, useState, useSyncExternalStore } from "react";

import { load, store } from "./storage";

const SYSTEM = window.matchMedia("(prefers-reduced-motion: reduce)");
/** Vrai quand les animations du fond tournent. */
export const Running = createContext(false);

/** Un jeu tourne, ou l'app peine à suivre : tout doit rester au plus léger. */
export const isLight = () => document.documentElement.classList.contains("light");

const GAME_CHECK_MS = 30_000;
const SPEED_CHECK_MS = 20_000;
const SLOW_FPS = 40;
const RETRY_AFTER_MS = 2 * 60_000;

const onSystem = (changed: () => void) => {
  SYSTEM.addEventListener("change", changed);
  return () => SYSTEM.removeEventListener("change", changed);
};

/** Le réglage de Windows, sauf si la personne a choisi dans l'app. */
export function useMotion() {
  const reduced = useSyncExternalStore(onSystem, () => SYSTEM.matches);
  const [choice, setChoice] = useState(() => load<boolean | null>("motion", null));
  const moving = choice ?? !reduced;
  useEffect(() => {
    document.documentElement.classList.toggle("still", !moving);
  }, [moving]);
  return {
    moving,
    /** Windows arrête les animations et la personne n'a encore rien choisi. */
    asks: reduced && choice === null,
    choose: (on: boolean) => {
      store("motion", on);
      setChoice(on);
    },
  };
}

/** Images par seconde sur environ une seconde. */
const measure = () =>
  new Promise<number>((done) => {
    const start = performance.now();
    let frames = 0;
    const step = (now: number) => (now - start < 1000 ? (frames++, requestAnimationFrame(step)) : done((frames * 1000) / (now - start)));
    requestAnimationFrame(step);
  });

/**
 * `awake` : la fenêtre est au premier plan et rien d'autre n'a besoin de la carte graphique.
 * `light` : un jeu tourne, même derrière, ou l'app n'arrive plus à suivre. Tout devient fixe.
 * `ready` : les jeux sont connus. Avant, on ne saurait pas dire si l'un d'eux tourne.
 */
export function useAwake(ready: boolean) {
  const [focused, setFocused] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [strained, setStrained] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    let turn = 0;
    const update = async () => {
      window.clearTimeout(timer);
      const mine = ++turn;
      if (document.hidden || !document.hasFocus()) return setFocused(false);
      const game = isTauri() && (await invoke<boolean>("game_running").catch(() => false));
      if (mine !== turn) return;
      setPlaying(game);
      setFocused(true);
      // Fenêtre au premier plan pendant un jeu : on attend sa fin, sans rien animer.
      if (game) timer = window.setTimeout(() => void update(), GAME_CHECK_MS);
    };
    const listener = () => void update();
    listener();
    window.addEventListener("focus", listener);
    window.addEventListener("blur", listener);
    document.addEventListener("visibilitychange", listener);
    return () => {
      turn = -1;
      window.clearTimeout(timer);
      window.removeEventListener("focus", listener);
      window.removeEventListener("blur", listener);
      document.removeEventListener("visibilitychange", listener);
    };
  }, [ready]);

  const light = playing || strained;
  const awake = focused && !light;
  // Un jeu inconnu de l'app, un rendu vidéo : si les images ne suivent plus, l'app s'allège d'elle-même.
  useEffect(() => {
    if (!awake) return;
    let current = true;
    let timer = 0;
    let slow = 0;
    const check = async () => {
      const rate = await measure();
      if (!current) return;
      slow = rate < SLOW_FPS ? slow + 1 : 0;
      if (slow === 2) return setStrained(true);
      timer = window.setTimeout(() => void check(), slow ? 500 : SPEED_CHECK_MS);
    };
    timer = window.setTimeout(() => void check(), 1500);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [awake]);
  // Nouvel essai plus tard, au retour sur la fenêtre.
  useEffect(() => {
    if (!strained) return;
    const since = Date.now();
    const retry = () => Date.now() - since > RETRY_AFTER_MS && setStrained(false);
    window.addEventListener("focus", retry);
    return () => window.removeEventListener("focus", retry);
  }, [strained]);

  useEffect(() => {
    document.documentElement.classList.toggle("asleep", !awake);
    document.documentElement.classList.toggle("light", light);
  }, [awake, light]);
  return { awake, light };
}
