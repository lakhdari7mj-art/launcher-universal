import type { Deal } from "@/lib/samples";

export function DealList({ deals }: { deals: Deal[] }) {
  return deals.map((deal) => (
    <article key={deal.name} className="flex items-center gap-3.5 border-t pt-3.5">
      <strong className="w-19 shrink-0 rounded-md bg-primary py-2.5 text-center font-heading text-[17px] font-bold text-primary-foreground">
        {deal.cut}
      </strong>
      <div className="min-w-0 flex-1">
        <h3 className="text-lg">{deal.name}</h3>
        <p className="text-[15px] text-muted-foreground">{deal.note}</p>
      </div>
      <div className="text-right whitespace-nowrap">
        <strong className="block text-lg font-semibold">{deal.now}</strong>
        <s className="text-sm text-muted-foreground">{deal.was}</s>
      </div>
    </article>
  ));
}
