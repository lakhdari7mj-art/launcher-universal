import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, PackageOpen, ShoppingBag, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { ConnectGmail } from "@/components/connect-gmail";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatMailDate, formatPrice } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { expenses, month, parcels, STEPS, subscriptions, type Entry, type Parcel } from "@/lib/purchases";
import { formatDay } from "@/lib/sorting";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const STATES = { ordered: "Commandé", shipped: "Expédié", arriving: "En livraison", pickup: "À retirer", delivered: "Livré" };
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

type Open = (entry: Entry) => void;

function ParcelCard({ parcel, onOpen, onReceive }: { parcel: Parcel; onOpen: Open; onReceive: (isReceived: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const state = parcel.received ? "delivered" : parcel.state;
  const sure = parcel.received && !parcel.presumed;
  // « À retirer » est au même point du chemin que « En livraison ».
  const step = STEPS.indexOf(state === "pickup" ? "arriving" : state);
  const day = parcel.day && !parcel.received ? formatDay(parcel.day) : null;
  return (
    <li className={cn("tile relative flex flex-col gap-4 rounded-xl p-4.5", parcel.received && "opacity-75")}>
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={() => onOpen(parcel.last)} className={cn("min-w-0 cursor-pointer rounded-sm text-left after:absolute after:inset-0 after:rounded-xl", FOCUS)}>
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
          <span className="font-medium">{parcel.presumed ? "Sans doute livré" : STATES[state]}</span>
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

export function PurchasesTab({ state, onOpenMail }: { state: MailState; onOpenMail: (id: string) => void }) {
  const { inbox, ledger, received } = state;
  /** Mois affiché, compté depuis celui-ci. */
  const [back, setBack] = useState(0);
  const { all, packets, subs } = useMemo(() => {
    const all = expenses(ledger);
    return { all, packets: parcels(ledger, received), subs: subscriptions(all) };
  }, [ledger, received]);
  const onOpen: Open = (entry) => (inbox?.mails.some((m) => m.id === entry.id) ? onOpenMail(entry.id) : openLink(entry.link));

  if (inbox && !inbox.gmail)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="flex items-center gap-3 text-[26px]">
        <TitleIcon icon={ShoppingBag} />
        Achats
      </h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte Gmail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">L’IA de ton PC y trouvera tes colis, tes dépenses et tes abonnements.</p>
          <ConnectGmail connect={state.connect} />
        </Card>
      </div>
    );

  const now = new Date();
  const shown = new Date(now.getFullYear(), now.getMonth() - back, 1, 12);
  const { totals, shops, due, list } = month(all, shown);
  const first = Object.values(ledger).reduce((oldest, e) => Math.min(oldest, e.date), Infinity);
  const older = all.some((e) => e.entry.date * 1000 < new Date(shown.getFullYear(), shown.getMonth(), 1).getTime());
  const name = shown.toLocaleDateString("fr-FR", { month: "long", year: shown.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  // Les premiers mails lus datent du milieu d'un mois : son total n'est pas complet.
  const partial = Number.isFinite(first) && new Date(first * 1000) > new Date(shown.getFullYear(), shown.getMonth(), 1) ? new Date(first * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : null;
  const waiting = packets.filter((p) => !p.received).length;
  const top = Math.max(1, ...shops.map((s) => s.value));

  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <h1 className="flex items-center gap-3 text-[26px]">
        <TitleIcon icon={ShoppingBag} />
        Achats
      </h1>
      {!inbox ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1 xl:flex-row">
          <Card className="gap-4 rounded-2xl p-5 xl:min-h-0 xl:flex-[1.5]">
            <h2 className="flex items-baseline justify-between gap-3 px-1 text-lg">
              Colis
              {waiting > 0 && <span className="text-base text-foreground/75">{waiting} en route</span>}
            </h2>
            {packets.length > 0 ? (
              <ul className={cn("grid content-start gap-3 rounded-xl sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]", SCROLL)}>
                {packets.map((p) => (
                  <ParcelCard key={p.ids[0]} parcel={p} onOpen={onOpen} onReceive={(is) => state.receive(p.ids, is)} />
                ))}
              </ul>
            ) : (
              <p className="m-auto flex max-w-[36ch] flex-col items-center gap-3 py-10 text-center text-foreground/80">
                <PackageOpen aria-hidden strokeWidth={1.3} className="size-11 text-ring" />
                Aucun colis en route dans tes mails.
              </p>
            )}
          </Card>

          <Card className="gap-4 rounded-2xl p-5 xl:min-h-0 xl:flex-1">
            <div className="flex items-center justify-between gap-3 pl-1">
              <h2 className="text-lg first-letter:uppercase">{name}</h2>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" className="size-9" aria-label="Mois précédent" disabled={!older} onClick={() => setBack(back + 1)}>
                  <ChevronLeft />
                </Button>
                <Button variant="ghost" size="icon" className="size-9" aria-label="Mois suivant" disabled={back === 0} onClick={() => setBack(back - 1)}>
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <div className="px-1">
              <p className="text-[52px] leading-none font-light tracking-[-0.03em] tabular-nums">{formatPrice(totals[0]?.value ?? 0, totals[0]?.currency ?? "EUR")}</p>
              {totals.length > 1 && <p className="mt-2 text-foreground/85">et {totals.slice(1).map((t) => formatPrice(t.value, t.currency)).join(", ")}</p>}
              <p className="mt-2 text-sm text-foreground/75">
                {[due > 0 && (due === 1 ? "Dont un paiement encore attendu." : `Dont ${due} paiements encore attendus.`), partial && `Compté depuis le ${partial}, d’après tes mails.`].filter(Boolean).join(" ") || "D’après tes mails."}
              </p>
            </div>
            <div className={cn("flex flex-col gap-6 px-1", SCROLL)}>
              {shops.length > 0 && (
                <section>
                  <h3 className="mb-2.5 text-sm font-normal text-foreground/75">Où ça part</h3>
                  <ul className="flex flex-col gap-3">
                    {shops.slice(0, 6).map((s) => (
                      <li key={s.name + s.currency}>
                        <p className="flex justify-between gap-3">
                          <span className="truncate">{s.name}</span>
                          <span className="tabular-nums">{formatPrice(s.value, s.currency)}</span>
                        </p>
                        <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-live" style={{ width: `${Math.max(2, (s.value / top) * 100)}%` }} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {subs.length > 0 && back === 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-normal text-foreground/75">Abonnements repérés</h3>
                  <Lines entries={subs.map((e) => ({ entry: e.entry, value: formatPrice(e.value, e.currency) }))} onOpen={onOpen} />
                </section>
              )}
              {list.length > 0 ? (
                <section>
                  <h3 className="mb-1 text-sm font-normal text-foreground/75">Tous les paiements</h3>
                  <Lines
                    entries={list.map((e) => ({ entry: e.entry, value: `${e.payment === "refund" ? "+ " : ""}${formatPrice(e.value, e.currency)}`, detail: e.payment === "due" ? "à payer" : e.payment === "refund" ? "remboursé" : null }))}
                    onOpen={onOpen}
                  />
                </section>
              ) : (
                <p className="text-foreground/80">Aucun paiement trouvé dans tes mails de ce mois.</p>
              )}
            </div>
          </Card>
        </div>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
    </div>
  );
}

function Lines({ entries, onOpen }: { entries: { entry: Entry; value: string; detail?: string | null }[]; onOpen: Open }) {
  return (
    <ul className="-mx-2">
      {entries.map(({ entry, value, detail }) => (
        <li key={entry.id}>
          <button type="button" onClick={() => onOpen(entry)} title={entry.subject} className={cn("group flex w-full cursor-pointer items-baseline gap-3 rounded-lg px-2 py-2 text-left hover:bg-secondary", FOCUS)}>
            <span className="min-w-0 flex-1 truncate">
              {entry.from}
              <span className="ml-2 text-sm text-foreground/75">{[formatMailDate(entry.date), detail].filter(Boolean).join(", ")}</span>
            </span>
            <ExternalLink aria-hidden className="size-3.5 shrink-0 self-center opacity-0 group-hover:opacity-70" />
            <span className="tabular-nums">{value}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
