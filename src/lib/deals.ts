import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { sampleDeals } from "./samples";

export type Deal = {
  id: string;
  name: string;
  store: "Steam" | "Epic";
  percent: number;
  price: number;
  oldPrice: number;
  currency: string;
  ends: number | null;
  url: string;
  image: string | null;
  near: string | null;
};

const REFRESH_AFTER_MS = 3600_000;

export function openLink(url: string) {
  if (isTauri()) void invoke("open_link", { url });
}

/** `ready` : les jeux sont lus, ce qui permet de rapprocher les promos de ceux auxquels tu joues. */
export function useDeals(ready: boolean) {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [failed, setFailed] = useState(false);
  const lastRead = useRef(0);

  const refresh = useCallback(async () => {
    lastRead.current = Date.now();
    try {
      setDeals(isTauri() ? await invoke<Deal[]>("get_deals") : sampleDeals);
      setFailed(false);
    } catch {
      lastRead.current = 0;
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refresh();
    const onFocus = () => {
      if (Date.now() - lastRead.current > REFRESH_AFTER_MS) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [ready, refresh]);

  return { deals, failed, refresh };
}
