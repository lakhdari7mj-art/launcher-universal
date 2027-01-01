import { useEffect, useRef, type RefObject } from "react";

import { isLight } from "./light";

const CHECK_MS = 60_000;
/** Après un échec, un service en panne n'est pas redemandé sans arrêt. */
const TRY_AGAIN_MS = 5 * 60_000;

/** Ce qui est affiché a-t-il vieilli ? `lastRead` vaut 0 après un échec. */
export const isStale = (now: number, lastRead: number, lastTry: number, every: number) => now - lastRead >= every && now - lastTry >= Math.min(every, TRY_AGAIN_MS);

/**
 * Lit à l'ouverture, puis garde à jour tant que la fenêtre se voit, même à côté d'une autre.
 * Réduite, cachée, ou pendant un jeu : plus rien n'est lu, et tout reprend au retour.
 */
export function useFresh(refresh: () => Promise<void>, every: number, lastRead: RefObject<number>, { ready = true, onFocus = every }: { ready?: boolean; /** Délai plus court au retour sur la fenêtre. */ onFocus?: number } = {}) {
  const lastTry = useRef(0);
  useEffect(() => {
    if (!ready) return;
    const read = () => {
      lastTry.current = Date.now();
      void refresh();
    };
    read();
    const back = () => Date.now() - lastRead.current > onFocus && read();
    const check = () => !document.hidden && !isLight() && isStale(Date.now(), lastRead.current, lastTry.current, every) && read();
    const timer = window.setInterval(check, CHECK_MS);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", check);
    };
  }, [ready, refresh, every, onFocus, lastRead]);
}
