import { Check, CircleHelp, ClipboardCheck, Copy, MapPin, Package, PackageCheck, PackageOpen, Truck, Undo2, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { useEffect, useMemo, useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { Avatar } from "@/components/avatar";
import { ConnectMail } from "@/components/connect-mail";
import { MailDialog } from "@/components/mail-dialog";
import { offerUndo, settled, SettleList, SettleRow, Tick, useSettle } from "@/components/effects/settle";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { MailState } from "@/lib/mails";
import { parcels, STEPS, type Delivery, type Entry, type Parcel } from "@/lib/purchases";
import { formatDay } from "@/lib/sorting";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** Dans l'ordre des sections : ce qui demande d'agir d'abord. */
type Section = Delivery | "presumed";
const STATES: Record<Section, { label: string; title: string; Icon: LucideIcon; color: string }> = {
  pickup: { label: "À retirer", title: "À retirer", Icon: MapPin, color: "#ffe3a8" },
  arriving: { label: "En livraison", title: "En livraison", Icon: Truck, color: "#8fd3f0" },
  shipped: { label: "Expédié", title: "Expédiés", Icon: Package, color: "#b9b6ff" },
  ordered: { label: "Commandé", title: "Commandés", Icon: ClipboardCheck, color: "#f5a9d0" },
  presumed: { label: "Sans doute reçu", title: "Sans doute reçus", Icon: CircleHelp, color: "#c9d3dc" },
  delivered: { label: "Livré", title: "Livrés", Icon: PackageCheck, color: "#9fe0b4" },
};
const stateOf = (parcel: Parcel): Section => (parcel.presumed ? "presumed" : parcel.received ? "delivered" : parcel.state);
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

type Open = (entry: Entry) => void;

function ParcelCard({ parcel, onOpen, onReceive }: { parcel: Parcel; onOpen: Open; onReceive: (isReceived: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const { settling, mark } = useSettle();
  const state = settling ? "delivered" : stateOf(parcel);
  const sure = parcel.received && !parcel.presumed;
  // « À retirer » est au même point du chemin que « En livraison ».
  const step = STEPS.indexOf(state === "pickup" ? "arriving" : state === "presumed" ? parcel.state : state);
  const day = parcel.day && !sure ? formatDay(parcel.day) : null;
  return (
    <SettleRow settling={settling} scene="parcel" className={cn("tile flex flex-col gap-4 rounded-xl p-4.5", sure && "*:opacity-75")}>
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
          onClick={() => {
            mark(!sure);
            onReceive(!sure);
            if (!sure) offerUndo("Colis reçu", parcel.name, () => onReceive(false));
          }}
        >
          {settling ? (
            <span className="tick-pop grid size-7 place-items-center rounded-full bg-[#5ce0b8] text-[#06231a]">
              <Tick drawn />
            </span>
          ) : sure ? (
            <Undo2 />
          ) : (
            <Check />
          )}
        </Button>
      </div>
      <div className="mt-auto">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-medium">{STATES[state].label}</span>
          {day && <span className={cn("text-sm", day.soon ? "text-[#ffe3a8]" : "text-foreground/75")}>{day.past ? `Prévu ${day.text}` : day.text[0].toUpperCase() + day.text.slice(1)}</span>}
        </p>
        <div aria-hidden className="mt-2 flex gap-1.5">
          {STEPS.map((name, i) => (
            <span key={name} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", settling ? "bg-[#5ce0b8]" : i <= step ? "bg-live" : "bg-white/12")}
              style={settling ? { transitionDelay: `${i * 70}ms` } : undefined} />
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
    </SettleRow>
  );
}

const SCROLL = "xl:scroll-area xl:min-h-0 xl:flex-1";

/** Les colis, une section par étape. Une étape vide ne prend pas de place. */
export function ParcelsTab({ state }: { state: MailState }) {
  const [open, setOpen] = useState<Entry | null>(null);
  const onOpen: Open = setOpen;
  const packets = useMemo(() => parcels(state.ledger, state.received), [state.ledger, state.received]);
  const still = useReducedMotionConfig();
  const waiting = packets.filter((p) => !p.received).length;
  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <h1 className="flex min-h-11 items-center gap-3 text-[26px]">
        <TitleIcon icon={Package} />
        <span>
          Colis
          {waiting > 0 && <span className="ml-3 text-base font-normal tracking-normal text-muted-foreground">{waiting} en route</span>}
        </span>
      </h1>
      {state.connected === false ? (
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">L’IA de ton PC y trouvera tes colis et leurs dates de livraison.</p>
          <ConnectMail mail={state} />
        </Card>
      ) : !state.inbox ? (
        <Skeleton className="h-96" />
      ) : packets.length > 0 ? (
          // Comme un trajet : une colonne par étape quand la place le permet.
          <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1 xl:flex-row">
            <AnimatePresence initial={false}>
            {(Object.keys(STATES) as Section[]).map((step) => {
              const list = packets.filter((p) => stateOf(p) === step);
              const { title, Icon, color } = STATES[step];
              return (
                list.length > 0 && (
                  <motion.div key={step} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={settled(still)} className="flex min-w-0 flex-col xl:min-h-0 xl:max-w-120 xl:flex-1 wide:max-w-none wide:flex-[1_1_0]">
                  <Card aria-label={title} className="gap-3 rounded-2xl p-4 xl:min-h-0 xl:flex-1">
                    <h2 className="flex items-center gap-3 px-1 text-lg">
                      <TitleIcon icon={Icon} tint={color} />
                      <span className="flex-1">{title}</span>
                      <span className="text-base text-foreground/75 tabular-nums">{list.length}</span>
                    </h2>
                    <ul className={cn("grid content-start gap-3 max-xl:sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))] wide:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]", SCROLL)}>
                      <SettleList>
                      {list.map((p) => (
                        <ParcelCard key={p.ids[0]} parcel={p} onOpen={onOpen} onReceive={(is) => state.receive(p.ids, is)} />
                      ))}
                      </SettleList>
                    </ul>
                  </Card>
                  </motion.div>
                )
              );
            })}
            </AnimatePresence>
          </div>
        ) : (
          <p className="m-auto flex max-w-[36ch] flex-col items-center gap-3 py-10 text-center text-foreground/80">
            <PackageOpen aria-hidden strokeWidth={1.3} className="size-11 text-ring" />
            Aucun colis en route dans tes mails.
          </p>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
      <MailDialog entry={open} state={state} onClose={() => setOpen(null)} />
    </div>
  );
}
