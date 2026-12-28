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
  /** Jeux achetés mais pas installés, pour le chat. */
  const [owned, setOwned] = useState<string[]>([]);
  /** La dernière promo marquée « Je l'ai déjà », tant qu'on peut l'annuler. */
  const [removed, setRemoved] = useState<{ deal: Deal; at: number } | null>(null);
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

  /** `id` : « steam:123 » ou « epic:… ». Vaut pour les promos, les sorties, les idées et le chat. */
  const own = useCallback((id: string, name: string, isOwned: boolean) => {
    if (isTauri()) void invoke("own_game", { id: id.startsWith("steam:") ? Number(id.slice(6)) : null, name, owned: isOwned }).catch(() => {});
    setOwned((old) => [...old.filter((n) => n !== name), ...(isOwned ? [name] : [])]);
  }, []);
  const ownDeal = useCallback(
    (deal: Deal) => {
      own(deal.id, deal.name, true);
      setRemoved({ deal, at: deals?.indexOf(deal) ?? 0 });
      setDeals(deals?.filter((d) => d !== deal) ?? null);
    },
    [deals, own],
  );
  const undoOwn = useCallback(() => {
    if (!removed) return;
    own(removed.deal.id, removed.deal.name, false);
    setDeals((old) => old && old.toSpliced(removed.at, 0, removed.deal));
    setRemoved(null);
  }, [removed, own]);

  useEffect(() => {
    if (!ready) return;
    if (isTauri()) void invoke<string[]>("get_owned").then(setOwned, () => {});
    void refresh();
    const onFocus = () => {
      if (Date.now() - lastRead.current > REFRESH_AFTER_MS) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [ready, refresh]);

  return { deals, failed, refresh, owned, own, ownDeal, removed: removed?.deal ?? null, undoOwn };
}
