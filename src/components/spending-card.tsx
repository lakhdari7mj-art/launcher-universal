import { Bus, ChevronLeft, ChevronRight, CircleEllipsis, ExternalLink, Gamepad2, HeartPulse, House, Repeat, ShoppingBag, Utensils, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMailDate, formatPrice } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { monthKey, monthSearch } from "@/lib/older";
import { localDay } from "@/lib/planning";
import { expenses, month, type Entry, type Expense } from "@/lib/purchases";
import { formatDay } from "@/lib/sorting";
import { slices, spendingOf, type Slice, type Spending } from "@/lib/spending";
import { cn } from "@/lib/utils";

/** Couleurs vérifiées pour les daltoniens, dans cet ordre, sur le fond des cartes. */
const LOOK: Record<Spending, { label: string; Icon: LucideIcon; color: string }> = {
  meals: { label: "Repas et courses", Icon: Utensils, color: "#d55181" },
  shopping: { label: "Shopping", Icon: ShoppingBag, color: "#3987e5" },
  games: { label: "Jeux vidéo", Icon: Gamepad2, color: "#a39000" },
  subscriptions: { label: "Abonnements", Icon: Repeat, color: "#9085e9" },
  transport: { label: "Transport et voyages", Icon: Bus, color: "#199e70" },
  bills: { label: "Logement et factures", Icon: House, color: "#e66767" },
  leisure: { label: "Santé et loisirs", Icon: HeartPulse, color: "#0f9bb5" },
  other: { label: "Divers", Icon: CircleEllipsis, color: "#7d8a94" },
};
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
/** Au-delà, une année de mails ne dit plus rien. */
const MAX_BACK = 12;

const percent = (share: number) => (share < 0.01 ? "< 1 %" : `${Math.round(share * 100)} %`);

function Donut({ parts, active, onHover, onPick, children }: { parts: Slice[]; active: Spending | null; onHover: (s: Spending | null) => void; onPick: (s: Spending) => void; children: React.ReactNode }) {
  const RADIUS = 78;
  const around = 2 * Math.PI * RADIUS;
  const gap = parts.length > 1 ? 3 : 0;
  let start = 0;
  return (
    <div className="relative size-44 @lg:size-52 shrink-0">
      {/* La liste à côté donne les mêmes chiffres et les mêmes choix au clavier. */}
      <svg aria-hidden viewBox="0 0 200 200" className="size-full -rotate-90" onPointerLeave={() => onHover(null)}>
        {parts.length === 0 && <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="24" />}
        {parts.map(({ spending, share }) => {
          const from = start;
          start += share * around;
          return (
            <circle
              key={spending}
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke={LOOK[spending].color}
              strokeWidth={active === spending ? 30 : 24}
              strokeDasharray={`${Math.max(1.5, share * around - gap)} ${around}`}
              strokeDashoffset={-from}
              className={cn("cursor-pointer transition-[opacity,stroke-width] duration-200 ease-out", active && active !== spending && "opacity-35")}
              onPointerEnter={() => onHover(spending)}
              onClick={() => onPick(spending)}
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-7 @lg:inset-9 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/** Les dépenses d'un mois, réparties par catégorie. */
export function SpendingCard({ state, onOpen, className }: { state: MailState; onOpen: (entry: Entry) => void; className?: string }) {
  const { ledger, searched } = state;
  /** Mois affiché, compté depuis celui-ci. */
  const [back, setBack] = useState(0);
  const [picked, setPicked] = useState<Spending | null>(null);
  const [hovered, setHovered] = useState<Spending | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const all = useMemo(() => expenses(ledger), [ledger]);

  const now = new Date();
  const shown = new Date(now.getFullYear(), now.getMonth() - back, 1, 12);
  const { totals, due, list } = month(all, shown);
  const currency = totals[0]?.currency ?? "EUR";
  const parts = slices(list, currency);
  const chosen = parts.find((p) => p.spending === picked) ?? null;
  const active = parts.find((p) => p.spending === hovered) ?? chosen;
  const visible = chosen ? list.filter((e) => spendingOf(e) === chosen.spending && e.currency === currency) : list;
  const name = shown.toLocaleDateString("fr-FR", { month: "long", year: shown.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  const move = (by: number) => {
    setBack(back + by);
    setPicked(null);
  };

  const search = monthSearch(shown, now);
  // Les deux premières semaines du mois en cours sont encore toutes dans la boîte.
  const covered = !!searched[monthKey(shown)] || search.from >= search.to;
  const reading = asked === search.key || back === 0;

  return (
    <Card className={cn("gap-4 rounded-2xl p-5", className)}>
      <div className="flex items-center justify-between gap-3 pl-1">
        <h2 className="text-lg">
          Dépenses <span className="text-foreground/75">de {name}</span>
        </h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-9" aria-label="Mois précédent" disabled={back === MAX_BACK} onClick={() => move(1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" className="size-9" aria-label="Mois suivant" disabled={back === 0} onClick={() => move(-1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="@container shrink-0">
        <div className="flex flex-col items-center gap-4 @sm:flex-row @lg:gap-5">
          <Donut parts={parts} active={active?.spending ?? null} onHover={setHovered} onPick={(s) => setPicked(picked === s ? null : s)}>
            <span className="text-[22px] @lg:text-[26px] leading-tight font-light tabular-nums">{formatPrice(active?.value ?? totals[0]?.value ?? 0, currency)}</span>
            <span className="text-sm text-balance text-foreground/75">{active ? percent(active.share) : "au total"}</span>
          </Donut>
          <ul className="flex w-full min-w-0 flex-1 flex-col">
            {[...parts]
              .sort((a, b) => b.value - a.value)
              .map(({ spending, value, share }) => {
                const { label, Icon, color } = LOOK[spending];
                return (
                  <li key={spending}>
                    <button
                      type="button"
                      aria-pressed={picked === spending}
                      onClick={() => setPicked(picked === spending ? null : spending)}
                      onPointerEnter={() => setHovered(spending)}
                      onPointerLeave={() => setHovered(null)}
                      className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-secondary aria-pressed:bg-secondary", FOCUS)}
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg text-white" style={{ background: color }}>
                        <Icon aria-hidden strokeWidth={1.8} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <span className="hidden text-sm text-foreground/75 tabular-nums @lg:inline">{percent(share)}</span>
                      <span className="min-w-18 text-right tabular-nums">{formatPrice(value, currency)}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      </div>

      <div className="flex flex-col gap-1 px-1 text-sm text-foreground/75">
        {totals.length > 1 && <p>Et aussi {totals.slice(1).map((t) => formatPrice(t.value, t.currency)).join(", ")}, hors du graphique.</p>}
        <p>
          {covered ? `Compté depuis le 1er ${name}, d’après tes mails.` : reading ? `Lecture des mails depuis le 1er ${name} : le total va encore bouger.` : `Les mails de ${name} n’ont pas tous été lus.`}
          {due > 0 && (due === 1 ? " Un paiement est encore attendu." : ` ${due} paiements sont encore attendus.`)}
        </p>
        {!covered && !reading && (
          <Button
            variant="secondary"
            className="mt-1 self-start"
            onClick={() => {
              setAsked(search.key);
              void state.readMonth(search);
            }}
          >
            Lire les achats de {name}
          </Button>
        )}
      </div>

      <section className="flex flex-col gap-1 px-1 xl:min-h-0 xl:flex-1">
        <h3 className="flex min-h-8 items-center justify-between gap-3 text-sm font-normal text-foreground/75">
          {chosen ? LOOK[chosen.spending].label : "Tous les paiements"}
          {chosen && (
            <button type="button" className={cn("cursor-pointer rounded-sm text-ring underline-offset-4 hover:underline", FOCUS)} onClick={() => setPicked(null)}>
              Tout afficher
            </button>
          )}
        </h3>
        {visible.length > 0 ? (
          <ul className="-mx-2 xl:scroll-area xl:min-h-0 xl:flex-1">
            {visible.map((e) => (
              <Line key={e.entry.id} expense={e} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          <p className="text-foreground/80">Aucun paiement trouvé dans tes mails de ce mois.</p>
        )}
      </section>
    </Card>
  );
}

function Line({ expense, onOpen }: { expense: Expense; onOpen: (entry: Entry) => void }) {
  const { entry, payment, value, currency } = expense;
  const later = entry.next && entry.next > localDay(new Date()) && !expense.recurring ? `prélevé ${formatDay(entry.next).text}` : null;
  const detail = payment === "due" ? "à payer" : payment === "refund" ? "remboursé" : later;
  return (
    <li>
      <button type="button" onClick={() => onOpen(entry)} title={entry.subject} className={cn("group flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-secondary", FOCUS)}>
        <Avatar name={entry.from} address={entry.address} className="size-9 text-base" />
        <span className="min-w-0 flex-1">
          <span className="block truncate leading-snug">{entry.from}</span>
          <span className="block truncate text-sm text-foreground/75">{[LOOK[spendingOf(expense)].label, formatMailDate(entry.date), detail].filter(Boolean).join(", ")}</span>
        </span>
        <ExternalLink aria-hidden className="size-3.5 shrink-0 opacity-0 group-hover:opacity-70" />
        <span className="tabular-nums">
          {payment === "refund" && "+ "}
          {formatPrice(value, currency)}
        </span>
      </button>
    </li>
  );
}
