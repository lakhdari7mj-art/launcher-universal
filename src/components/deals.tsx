import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink, type useDeals } from "@/lib/deals";
import { formatDealEnd, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DealsState = ReturnType<typeof useDeals>;

export function DealsCard({
  state: { deals, failed, refresh },
  title,
  limit,
  action,
  className,
}: {
  state: DealsState;
  title: string;
  limit?: number;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      {deals ? (
        deals.length === 0 ? (
          <p className="text-muted-foreground">Aucune promo en ce moment.</p>
        ) : (
          <div className="-mx-3 flex min-h-0 flex-col overflow-y-auto">
            {deals.slice(0, limit).map((deal, i) => (
              <a
                key={deal.id}
                href={deal.url}
                draggable={false}
                onClick={(e) => {
                  e.preventDefault();
                  openLink(deal.url);
                }}
                style={{ "--i": Math.min(i, 8) } as React.CSSProperties}
                className="rise mx-1 flex items-center gap-3.5 rounded-md px-2 py-3 outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
              >
                <strong className="w-19 shrink-0 rounded-md bg-linear-to-br from-[#ffa27f] to-primary py-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] text-center font-heading text-[17px] font-bold text-primary-foreground">
                  {deal.percent === 100 ? "Offert" : `-${deal.percent} %`}
                </strong>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-heading text-lg leading-tight font-semibold">{deal.name}</span>
                  <span className="block text-[15px] text-muted-foreground">
                    {[deal.near ? `Proche de ${deal.near}` : `Sur ${deal.store}`, formatDealEnd(deal.ends)].filter(Boolean).join(". ")}
                  </span>
                </span>
                <span className="text-right whitespace-nowrap">
                  <strong className="block text-lg font-semibold">{formatPrice(deal.price, deal.currency)}</strong>
                  {deal.oldPrice > 0 && <s className="text-sm text-muted-foreground">{formatPrice(deal.oldPrice, deal.currency)}</s>}
                </span>
              </a>
            ))}
          </div>
        )
      ) : failed ? (
        <>
          <p className="text-muted-foreground">Les promos n’ont pas pu être chargées. Vérifie ta connexion internet.</p>
          <Button variant="secondary" className="self-start" onClick={() => void refresh()}>Réessayer</Button>
        </>
      ) : (
        [0, 1, 2].map((i) => <Skeleton key={i} className={cn("h-16 bg-secondary")} />)
      )}
    </Card>
  );
}
