import { Check, Tag } from "lucide-react";

import { SceneArt } from "@/components/game-art";
import { StoreBadge } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink, type useDeals } from "@/lib/deals";
import { formatDealEnd, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DealsState = ReturnType<typeof useDeals>;

export function DealsCard({ state, title, limit, action, tint }: { state: DealsState; title: string; limit: number; action: React.ReactNode; tint: string }) {
  return (
    <Card className="max-h-full min-h-0">
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Tag} tint={tint} />
          {title}
        </CardTitle>
        {action}
      </CardHeader>
      <DealList state={state} limit={limit} />
    </Card>
  );
}

export function DealList({ state: { deals, failed, refresh, ownDeal, removed, undoOwn }, limit }: { state: DealsState; limit?: number }) {
  return (
    <>
      {deals ? (
        deals.length === 0 ? (
          <p className="text-muted-foreground">Aucune promo en ce moment.</p>
        ) : (
          <div className="-mx-3 flex min-h-0 flex-col scroll-area wide:grid wide:grid-cols-[repeat(auto-fill,minmax(min(100%,440px),1fr))] wide:content-start">
            {removed && (
              <p role="status" className="mx-3 mb-1 flex wide:col-span-full items-center justify-between gap-3 text-sm text-foreground/80">
                <span className="truncate">Noté, tu as déjà {removed.name}.</span>
                <button type="button" onClick={undoOwn} className="cursor-pointer rounded-sm text-ring underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring">
                  Annuler
                </button>
              </p>
            )}
            {deals.slice(0, limit).map((deal, i) => (
              <div key={deal.id} className="group relative mx-1">
                <a
                  href={deal.url}
                  draggable={false}
                  onClick={(e) => {
                    e.preventDefault();
                    openLink(deal.url);
                  }}
                  style={{ "--i": Math.min(i, 8) } as React.CSSProperties}
                  className="rise flex items-center gap-3.5 rounded-md px-2 py-3 outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="relative shrink-0">
                    <span className="block h-14 w-20 overflow-hidden rounded-md bg-secondary">
                      {deal.image ? (
                        <img
                          src={deal.image}
                          alt=""
                          loading="lazy"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="size-full object-cover"
                          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                        />
                      ) : (
                        <SceneArt id={deal.id} className="size-full" />
                      )}
                    </span>
                    <StoreBadge store={deal.store} className="absolute -right-1.5 -bottom-1.5 size-6 bg-[#0a1217]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg leading-tight font-medium">{deal.name}</span>
                    {deal.near && <span className="block truncate text-[15px] text-muted-foreground">Proche de {deal.near}</span>}
                    <span className="block truncate text-[15px] text-muted-foreground">{formatDealEnd(deal.ends)}</span>
                  </span>
                  <span className="text-right whitespace-nowrap">
                    <strong className="inline-block rounded-lg bg-linear-to-br from-(--accent-strong) to-(--accent-color) px-2 py-0.5 text-[14px] font-semibold text-primary-foreground">
                      {deal.percent === 100 ? "Offert" : `-${deal.percent} %`}
                    </strong>
                    <span className="mt-1 block text-[15px]">
                      {deal.oldPrice > 0 && <s className="mr-1.5 text-sm text-muted-foreground">{formatPrice(deal.oldPrice, deal.currency)}</s>}
                      <strong className="font-semibold">{formatPrice(deal.price, deal.currency)}</strong>
                    </span>
                  </span>
                </a>
                <Button
                  variant="secondary"
                  onClick={() => ownDeal(deal)}
                  aria-label={`J’ai déjà ${deal.name}`}
                  className="absolute top-1/2 right-32 h-9 -translate-y-1/2 bg-popover px-3 text-sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:right-2"
                >
                  <Check /> Je l’ai déjà
                </Button>
              </div>
            ))}
          </div>
        )
      ) : failed ? (
        <>
          <p className="text-muted-foreground">Les promos n’ont pas pu être chargées. Vérifie ta connexion internet.</p>
          <Button variant="secondary" className="self-start" onClick={() => void refresh()}>
            Réessayer
          </Button>
        </>
      ) : (
        [0, 1, 2].map((i) => <Skeleton key={i} className={cn("h-16 bg-secondary")} />)
      )}
    </>
  );
}
