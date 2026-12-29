import { CalendarClock, Heart, ShoppingBag, Tag, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { DealList, type DealsState } from "@/components/deals";
import { Finder } from "@/components/finder";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Upcoming } from "@/components/upcoming";
import { WishlistPanel, type WishlistState } from "@/components/wishlist";

const Column = ({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) => (
  <Card className="p-5 lg:h-full lg:min-h-0">
    <CardTitle className="min-h-9">
      <TitleIcon icon={icon} />
      {title}
    </CardTitle>
    {children}
  </Card>
);

/** Les jeux que la personne n'a pas encore : en chercher un, puis les promos, les souhaits et les sorties. */
export function ShopTab({ deals, wishlist }: { deals: DealsState; wishlist: WishlistState }) {
  return (
    <>
      <h1 className="flex min-h-11 items-center gap-3 pr-6 pl-2 text-[26px]">
        <TitleIcon icon={ShoppingBag} />
        Boutique
      </h1>
      <div className="scroll-area flex min-h-0 flex-1 flex-col gap-(--gap) pr-6 pb-6 pl-2">
        <Finder own={deals.own} />
        <div className="grid gap-(--gap) lg:min-h-105 lg:flex-1 lg:basis-0 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
          <Column icon={Tag} title="Promos">
            <DealList state={deals} />
          </Column>
          <Column icon={Heart} title="Tes souhaits">
            <WishlistPanel state={wishlist} />
          </Column>
          <Column icon={CalendarClock} title="Prochaines sorties">
            <Upcoming />
          </Column>
        </div>
      </div>
    </>
  );
}
