import { CalendarCheck, CalendarClock, ChevronLeft, ChevronRight, CircleCheck, EyeOff, Plus, Repeat } from "lucide-react";
import { useMemo, useState } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Card, TitleIcon } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { formatPrice } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { inMonth, monthDays, WEEK } from "@/lib/month";
import { localDay } from "@/lib/planning";
import { readAmount, type Entry } from "@/lib/purchases";
import { formatDay } from "@/lib/sorting";
import { charges, monthly, next, subscriptions, type Charge, type Rhythm, type Subscription } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
const PERIODS: Record<Rhythm, string> = { week: "par semaine", month: "par mois", quarter: "par trimestre", year: "par an" };
const STATES = {
  paid: { label: "Prélevé", Icon: CircleCheck, look: "bg-white/8 text-foreground/80" },
  sure: { label: "Date connue", Icon: CalendarCheck, look: "bg-live/25" },
  likely: { label: "Date estimée", Icon: CalendarClock, look: "outline-1 -outline-offset-1 outline-dashed outline-white/35" },
} as const;

const Logo = ({ sub, className }: { sub: Subscription; className?: string }) => <Avatar name={sub.name} address={sub.past[0]?.address} trusted={sub.manual} className={className} />;

/** Le calendrier des prélèvements. */
export function SubscriptionsCalendar({ state: { ledger, manual, hidden }, onOpen }: { state: MailState; onOpen: (entry: Entry) => void }) {
  const [ahead, setAhead] = useState(0);
  const subs = useMemo(() => subscriptions(ledger, manual, hidden), [ledger, manual, hidden]);
  const now = new Date();
  const today = localDay(now);
  const first = new Date(now.getFullYear(), now.getMonth() + ahead, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
  const all = charges(subs, localDay(first), localDay(last), now);
  const cells = monthDays(first).map((day) => (inMonth(day, first) ? day : null));
  const title = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <Card className="gap-3 rounded-2xl p-5 xl:min-h-0 max-wide:xl:col-span-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pl-1">
        <h2 className="flex flex-1 items-center gap-3 text-lg">
          <TitleIcon icon={Repeat} />
          <span className="first-letter:uppercase">{title}</span>
        </h2>
        <ul className="flex flex-wrap gap-x-4 text-sm text-foreground/80">
          {Object.values(STATES).map(({ label, Icon }) => (
            <li key={label} className="flex items-center gap-1.5">
              <Icon aria-hidden className="size-4" /> {label}
            </li>
          ))}
        </ul>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-9" aria-label="Mois précédent" disabled={ahead <= -12} onClick={() => setAhead(ahead - 1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" className="size-9" aria-label="Mois suivant" disabled={ahead >= 12} onClick={() => setAhead(ahead + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div aria-hidden className="grid grid-cols-7 gap-1.5 px-1 text-sm text-foreground/75">
        {WEEK.map((d) => (
          <span key={d} className="px-1.5">{d}</span>
        ))}
      </div>
      <ol aria-label={`Prélèvements de ${title}`} className="grid min-h-0 flex-1 auto-rows-[minmax(72px,1fr)] grid-cols-7 gap-1.5 xl:scroll-area">
        {cells.map((day, i) =>
          day ? (
            <li key={day} className={cn("flex min-w-0 flex-col gap-1 rounded-lg bg-white/4 p-1.5", day < today && "opacity-70", day === today && "outline-2 -outline-offset-2 outline-ring")}>
              <span className={cn("px-0.5 text-sm tabular-nums", day === today ? "font-medium text-ring" : "text-foreground/75")}>
                {Number(day.slice(8))}
                {day === today && <span className="sr-only">, aujourd’hui</span>}
              </span>
              {all.filter((c) => c.day === day).map((c) => (
                <Chip key={c.sub.key} charge={c} onOpen={onOpen} />
              ))}
            </li>
          ) : (
            <li key={i} aria-hidden />
          ),
        )}
      </ol>
    </Card>
  );
}

/** Ce que coûtent les abonnements, et leur liste. */
export function SubscriptionsList({ state, onOpen }: { state: MailState; onOpen: (entry: Entry) => void }) {
  const { ledger, manual, hidden, searched } = state;
  const [adding, setAdding] = useState(false);
  const subs = useMemo(() => subscriptions(ledger, manual, hidden), [ledger, manual, hidden]);
  const today = localDay(new Date());
  const active = subs.filter((s) => !s.silent);
  const costs = monthly(subs);
  const gone = Object.keys(hidden).length;

  return (
    <>
      <Card className="gap-4 rounded-2xl p-5 xl:min-h-0 xl:flex-1">
        <div className="flex items-start justify-between gap-3 pl-1">
          <div>
            <h2 className="flex items-center gap-3 text-lg">
                <TitleIcon icon={Repeat} />
                Tes abonnements
              </h2>
            <p className="mt-2 text-[40px] leading-none font-light tracking-[-0.02em] tabular-nums">{formatPrice(costs[0]?.value ?? 0, costs[0]?.currency ?? "EUR")}</p>
            <p className="mt-2 text-sm text-foreground/75">
              par mois en moyenne{costs.length > 1 && `, et ${costs.slice(1).map((c) => formatPrice(c.value, c.currency)).join(", ")}`}
            </p>
          </div>
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Plus /> Ajouter
          </Button>
        </div>
        {!searched.subs && state.connected && <p className="px-1 text-sm text-foreground/75">Lecture des mails de l’année : d’autres abonnements peuvent encore apparaître.</p>}
        {subs.length > 0 ? (
          <ul className="-mx-1 flex flex-col gap-1 xl:scroll-area xl:min-h-0 xl:flex-1">
            {[...active, ...subs.filter((s) => s.silent)].map((s) => (
              <Row key={s.key} sub={s} day={next(s, today)} state={state} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          <p className="px-1 text-foreground/80">Aucun abonnement trouvé dans tes mails. Tu peux en ajouter un toi-même.</p>
        )}
        {gone > 0 && (
          <button type="button" className={cn("cursor-pointer self-start rounded-sm px-1 text-sm text-ring underline-offset-4 hover:underline", FOCUS)} onClick={() => Object.keys(hidden).forEach((key) => state.hideSub(key, false))}>
            {gone === 1 ? "Remettre l’abonnement retiré" : `Remettre les ${gone} abonnements retirés`}
          </button>
        )}
      </Card>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <AddForm state={state} onDone={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Chip({ charge: { sub, state, day }, onOpen }: { charge: Charge; onOpen: (entry: Entry) => void }) {
  const { label, Icon, look } = STATES[state];
  const price = formatPrice(sub.value, sub.currency);
  const text = `${sub.name}, ${price}, ${label.toLowerCase()}, ${formatDay(day).text}`;
  const mail = sub.past[0];
  const inside = (
    <>
      <Logo sub={sub} className="size-6 text-xs" />
      <span className="hidden min-w-0 flex-1 truncate text-sm sm:block">{price}</span>
      <Icon aria-hidden className="hidden size-3.5 shrink-0 opacity-80 2xl:block" />
    </>
  );
  const shape = cn("flex w-full min-w-0 items-center gap-1.5 rounded-md p-1 text-left", look);
  return mail ? (
    <button type="button" title={text} aria-label={`${text}. Ouvrir le dernier mail`} onClick={() => onOpen(mail)} className={cn(shape, "cursor-pointer hover:brightness-125", FOCUS)}>
      {inside}
    </button>
  ) : (
    <span title={text} className={shape}>
      {inside}
      <span className="sr-only">{text}</span>
    </span>
  );
}

function Row({ sub, day, state, onOpen }: { sub: Subscription; day: string; state: MailState; onOpen: (entry: Entry) => void }) {
  const when = formatDay(day).text;
  const mail = sub.past[0];
  const remove = () => (sub.manual ? state.saveManual(state.manual.filter((m) => m.id !== sub.key)) : state.hideSub(sub.key, true));
  return (
    <li className={cn("group flex items-center gap-3 rounded-lg px-1.5 py-2 hover:bg-secondary", sub.silent && "opacity-75")}>
      <Logo sub={sub} className="size-9 text-base" />
      <div className="min-w-0 flex-1">
        {mail ? (
          <button type="button" title="Ouvrir le dernier mail" onClick={() => onOpen(mail)} className={cn("block max-w-full cursor-pointer truncate rounded-sm text-left leading-snug underline-offset-4 hover:underline", FOCUS)}>
            {sub.name}
          </button>
        ) : (
          <span className="block truncate leading-snug">{sub.name}</span>
        )}
        <span className="block truncate text-sm text-foreground/75">{sub.silent ? "Plus de prélèvement vu depuis longtemps" : sub.stated ? `Prélevé ${when}` : `Sans doute ${when}`}</span>
      </div>
      <div className="text-right">
        <span className="block leading-snug tabular-nums">{formatPrice(sub.value, sub.currency)}</span>
        <span className="block text-sm text-foreground/75">
          {PERIODS[sub.period]}
          {sub.guessed && <span title="Le rythme n’est pas écrit dans tes mails."> ?</span>}
        </span>
      </div>
      <Button variant="ghost" size="icon" className="size-9" aria-label={`Retirer ${sub.name}`} title="Résilié ou mal reconnu : le retirer d’ici" onClick={remove}>
        <EyeOff />
      </Button>
    </li>
  );
}

function AddForm({ state, onDone }: { state: MailState; onDone: () => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [period, setPeriod] = useState<Rhythm>("month");
  const [day, setDay] = useState(localDay(new Date()));
  const [wrong, setWrong] = useState(false);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const amount = readAmount(price) ?? readAmount(`${price} €`);
    if (!amount) return setWrong(true);
    state.saveManual([...state.manual, { id: `main:${Date.now()}`, name: name.trim(), ...amount, period, day }]);
    onDone();
  };
  return (
    <>
      <DialogTitle>Ajouter un abonnement</DialogTitle>
      <DialogDescription>Pour ceux dont tu ne reçois pas de mail.</DialogDescription>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="sub-name">Nom</Label>
          <Input id="sub-name" required maxLength={60} placeholder="Salle de sport" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="sub-price">Montant</Label>
            <Input id="sub-price" required inputMode="decimal" placeholder="24,90" aria-invalid={wrong} value={price} onChange={(e) => (setPrice(e.target.value), setWrong(false))} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sub-day">Prochain prélèvement</Label>
            <Input id="sub-day" type="date" required className="scheme-dark" value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
        </div>
        {wrong && <p role="alert" className="text-destructive">Écris un montant, par exemple 24,90.</p>}
        <Segmented label="Rythme" value={period} onChange={setPeriod} options={[["week", "Semaine"], ["month", "Mois"], ["quarter", "Trimestre"], ["year", "An"]]} />
        <Button type="submit" size="lg">
          Ajouter
        </Button>
      </form>
    </>
  );
}
