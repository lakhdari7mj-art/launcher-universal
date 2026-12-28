import { useSyncExternalStore } from "react";

const WIDE = window.matchMedia("(min-width: 2200px)");
const onChange = (listener: () => void) => {
  WIDE.addEventListener("change", listener);
  return () => WIDE.removeEventListener("change", listener);
};

/** Vrai sur un écran très large, comme la variante `wide` d'`index.css`. À réserver à ce que le style seul ne sait pas faire. */
export const useWide = () => useSyncExternalStore(onChange, () => WIDE.matches);
