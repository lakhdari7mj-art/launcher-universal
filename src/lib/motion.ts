import { invoke, isTauri } from "@tauri-apps/api/core";
import { createContext, useEffect, useState, useSyncExternalStore } from "react";

import { load, store } from "./storage";

const SYSTEM = window.matchMedia("(prefers-reduced-motion: reduce)");
/** Vrai quand les animations du fond tournent. */
export const Running = createContext(false);

const GAME_CHECK_MS = 30_000;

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

/** Faux dès que la fenêtre est en arrière-plan ou qu'un jeu tourne : plus aucune animation. */
export function useAwake() {
  const [awake, setAwake] = useState(() => document.hasFocus());
  useEffect(() => {
    let timer = 0;
    let turn = 0;
    const update = async () => {
      window.clearTimeout(timer);
      const mine = ++turn;
      if (document.hidden || !document.hasFocus()) return setAwake(false);
      const playing = isTauri() && (await invoke<boolean>("game_running").catch(() => false));
      if (mine !== turn) return;
      setAwake(!playing);
      // Fenêtre au premier plan pendant un jeu : on attend sa fin, sans rien animer.
      if (playing) timer = window.setTimeout(() => void update(), GAME_CHECK_MS);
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
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("asleep", !awake);
  }, [awake]);
  return awake;
}
