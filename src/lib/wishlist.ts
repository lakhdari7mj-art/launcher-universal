import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { sampleWishlist } from "./samples";

export type Wish = {
  id: number;
  name: string;
  price: number | null;
  oldPrice: number | null;
  percent: number;
  currency: string;
  ends: number | null;
  url: string;
  image: string | null;
  target: number | null;
  /** Au prix voulu, ou en promo si aucun prix n'est choisi. */
  wantedPrice: boolean;
};

export type Wishlist = { alerts: boolean; steamFound: boolean; wishes: Wish[] | null };

const REFRESH_AFTER_MS = 3600_000;

export function useWishlist() {
  const [list, setList] = useState<Wishlist | null>(null);
  const [failed, setFailed] = useState(false);
  const lastRead = useRef(0);

  const refresh = useCallback(async () => {
    lastRead.current = Date.now();
    try {
      setList(isTauri() ? await invoke<Wishlist>("get_wishlist") : sampleWishlist);
      setFailed(false);
    } catch {
      lastRead.current = 0;
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => {
      if (Date.now() - lastRead.current > REFRESH_AFTER_MS) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const setTarget = useCallback(async (id: number, price: number | null) => {
    if (isTauri()) await invoke("set_target", { id, price });
    setList((l) => l && { ...l, wishes: l.wishes && l.wishes.map((w) => (w.id === id ? withTarget(w, price) : w)) });
  }, []);

  const setAlerts = useCallback(
    async (on: boolean) => {
      const shown = Object.fromEntries((list?.wishes ?? []).filter((w) => w.wantedPrice).map((w) => [w.id, w.price]));
      if (isTauri()) await invoke("set_alerts", { on, shown });
      setList((l) => l && { ...l, alerts: on });
    },
    [list],
  );

  return { list, failed, refresh, setTarget, setAlerts };
}

export function withTarget(wish: Wish, target: number | null): Wish {
  const wantedPrice = wish.price !== null && (target === null ? wish.percent > 0 : wish.price <= target);
  return { ...wish, target, wantedPrice };
}

/** « 12,50 € » devient 12.5. Vide : toute promo compte. `undefined` : ce n'est pas un prix. */
export function readPrice(text: string): number | null | undefined {
  const clean = text.replace(/[\s€]/g, "").replace(",", ".");
  if (!clean) return null;
  return /^\d{1,4}(\.\d{1,2})?$/.test(clean) ? Number(clean) : undefined;
}
