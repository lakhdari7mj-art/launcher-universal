import { Check, ClipboardCheck, Copy, MapPin, Package, PackageCheck, PackageOpen, Repeat, ShoppingBag, Truck, Undo2, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { Avatar } from "@/components/avatar";
import { ConnectMail } from "@/components/connect-mail";
import { SpendingCard } from "@/components/spending-card";
import { SubscriptionsView } from "@/components/subscriptions-view";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import type { MailState } from "@/lib/mails";
import { parcels, STEPS, type Delivery, type Entry, type Parcel } from "@/lib/purchases";
import { formatDay } from "@/lib/sorting";
import { load, store } from "@/lib/storage";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** Dans l'ordre des sections : ce qui demande d'agir d'abord. */
const STATES: Record<Delivery, { label: string; title: string; Icon: LucideIcon; color: string }> = {
  pickup: { label: "À retirer", title: "À retirer", Icon: MapPin, color: "#ffe3a8" },
  arriving: { label: "En livraison", title: "En livraison", Icon: Truck, color: "#8fd3f0" },
  shipped: { label: "Expédié", title: "Expédiés", Icon: Package, color: "#b9b6ff" },
  ordered: { label: "Commandé", title: "Commandés", Icon: ClipboardCheck, color: "#f5a9d0" },
  delivered: { label: "Livré", title: "Livrés", Icon: PackageCheck, color: "#9fe0b4" },
};
const stateOf = (parcel: Parcel): Delivery => (parcel.received ? "delivered" : parcel.state);
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

type Open = (entry: Entry) => void;

function ParcelCard({ parcel, onOpen, onReceive }: { parcel: Parcel; onOpen: Open; onReceive: (isReceived: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const state = stateOf(parcel);
  const sure = parcel.received && !parcel.presumed;
  // « À retirer » est au même point du chemin que « En livraison ».
  const step = STEPS.indexOf(state === "pickup" ? "arriving" : state);
  const day = parcel.day && !parcel.received ? formatDay(parcel.day) : null;
  return (
    <li className={cn("tile relative flex flex-col gap-4 rounded-xl p-4.5", parcel.received && "opacity-75")}>
      <div className="flex items-start gap-3">
        <Avatar name={parcel.name} address={parcel.address} />
        <button type="button" onClick={() => onOpen(parcel.last)} className={cn("min-w-0 flex-1 cursor-pointer rounded-sm text-left after:absolute after:inset-0 after:rounded-xl", FOCUS)}>
          <span className="block truncate text-lg leading-tight font-medium">{parcel.name}</span>
          <span className="mt-0.5 line-clamp-2 text-sm text-foreground/75">{parcel.subject}</span>
          <span className="sr-only">. Ouvrir le dernier mail</span>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="relative z-10 -mt-1.5 -mr-1.5 size-9"
          aria-label={sure ? `Pas encore reçu : ${parcel.name}` : `Reçu : ${parcel.name}`}
          title={sure ? "Pas encore reçu" : "Je l’ai reçu"}
          onClick={() => onReceive(!sure)}
        >
          {sure ? <Undo2 /> : <Check />}
        </Button>
      </div>
      <div className="mt-auto">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-medium">{parcel.presumed ? "Sans doute livré" : STATES[state].label}</span>
          {day && <span className={cn("text-sm", day.soon ? "text-[#ffe3a8]" : "text-foreground/75")}>{day.past ? `Prévu ${day.text}` : day.text[0].toUpperCase() + day.text.slice(1)}</span>}
        </p>
        <div aria-hidden className="mt-2 flex gap-1.5">
          {STEPS.map((name, i) => (
            <span key={name} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-live" : "bg-white/12")} />
          ))}
        </div>
      </div>
      {parcel.number && (
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard.writeText(parcel.number!).then(
              () => {
                setCopied(true);
                toast("Numéro de suivi copié", { detail: parcel.number ?? undefined, tone: "success", duration: 2200 });
              },
              () => {},
            )
          }
          aria-label={copied ? "Copié" : `Copier le numéro de suivi ${parcel.number}`}
          className={cn("relative z-10 -my-1 flex min-w-0 cursor-pointer items-center gap-2 self-start rounded-sm py-1 text-sm text-foreground/75 tabular-nums hover:text-foreground", FOCUS)}
        >
          <span className="truncate">{parcel.number}</span>
          {copied ? <Check aria-hidden className="size-4 shrink-0" /> : <Copy aria-hidden className="size-4 shrink-0" />}
        </button>
      )}
    </li>
  );
}

const SCROLL = "xl:scroll-area xl:min-h-0 xl:flex-1";

/** Les colis, une section par étape. Une étape vide ne prend pas de place. */
function Parcels({ state, onOpen }: { state: MailState; onOpen: Open }) {
  const packets = useMemo(() => parcels(state.ledger, state.received), [state.ledger, state.received]);
  const waiting = packets.filter((p) => !p.received).length;
  return (
    <Card className="gap-4 rounded-2xl p-5 xl:min-h-0 xl:flex-[1.3]">
      <h2 className="flex items-center gap-3 px-1 text-lg">
        <TitleIcon icon={Package} />
        <span className="flex-1">Colis</span>
        {waiting > 0 && <span className="text-base text-foreground/75">{waiting} en route</span>}
      </h2>
      {packets.length > 0 ? (
        <div className={cn("flex flex-col gap-6", SCROLL)}>
          {(Object.keys(STATES) as Delivery[]).map((step) => {
            const list = packets.filter((p) => stateOf(p) === step);
            const { title, Icon, color } = STATES[step];
            return (
              list.length > 0 && (
                <section key={step} aria-label={title}>
                  <h3 className="mb-3 flex items-center gap-2.5 px-1 text-base font-normal">
                    <span className="grid size-8 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                      <Icon aria-hidden strokeWidth={1.7} className="size-4.5" />
                    </span>
                    {title}
                    <span className="text-foreground/75 tabular-nums">{list.length}</span>
                  </h3>
                  <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
                    {list.map((p) => (
                      <ParcelCard key={p.ids[0]} parcel={p} onOpen={onOpen} onReceive={(is) => state.receive(p.ids, is)} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </div>
      ) : (
        <p className="m-auto flex max-w-[36ch] flex-col items-center gap-3 py-10 text-center text-foreground/80">
          <PackageOpen aria-hidden strokeWidth={1.3} className="size-11 text-ring" />
          Aucun colis en route dans tes mails.
        </p>
      )}
    </Card>
  );
}

export function PurchasesTab({ state, onOpenMail }: { state: MailState; onOpenMail: (id: string) => void }) {
  const { inbox } = state;
  const [view, setView] = useState<"spending" | "subscriptions">(() => load("purchases-view", "spending"));
  const onOpen: Open = (entry) => (inbox?.mails.some((m) => m.id === entry.id) ? onOpenMail(entry.id) : openLink(entry.link));

  if (state.connected === false)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="flex items-center gap-3 text-[26px]">
        <TitleIcon icon={ShoppingBag} />
        Achats
      </h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">L’IA de ton PC y trouvera tes colis, tes dépenses et tes abonnements.</p>
          <ConnectMail mail={state} />
        </Card>
      </div>
    );

  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-[26px]">
          <TitleIcon icon={ShoppingBag} />
          Achats
        </h1>
        <Segmented
          label="Afficher"
          value={view}
          onChange={(next) => {
            store("purchases-view", next);
            setView(next);
          }}
          options={[
            ["spending", <><Wallet aria-hidden className="size-4" /> Dépenses et colis</>],
            ["subscriptions", <><Repeat aria-hidden className="size-4" /> Abonnements</>],
          ]}
        />
      </div>
      {!inbox ? (
        <Skeleton className="h-96" />
      ) : view === "subscriptions" ? (
        <SubscriptionsView state={state} onOpen={onOpen} />
      ) : (
        <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1 xl:flex-row">
          <SpendingCard state={state} onOpen={onOpen} className="xl:min-h-0 xl:flex-1" />
          <Parcels state={state} onOpen={onOpen} />
        </div>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
    </div>
  );
}
