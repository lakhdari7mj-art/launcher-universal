import { CalendarCheck, CalendarClock, ChevronLeft, ChevronRight, CircleCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Avatar } from "@/components/avatar";
import { blend, Entries, KINDS, sentence, type Rest } from "@/components/planning-items";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MONTHS_AHEAD, MONTHS_BACK, type Moment } from "@/lib/agenda";
import { openLink } from "@/lib/deals";
import { formatPrice } from "@/lib/format";
import { addDays, byDay, inMonth, monthDays, monthsBetween, WEEK, type DayItems } from "@/lib/month";
import { localDay } from "@/lib/planning";
import { charges, subscriptions, type Charge } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
const AGENDA = "#8cd0fa";
const CHARGE = "#c9d4dc";
const CHARGES = {
  paid: { label: "Prélevé", Icon: CircleCheck },
  sure: { label: "Prélèvement prévu", Icon: CalendarCheck },
  likely: { label: "Prélèvement estimé", Icon: CalendarClock },
} as const;
/** Hauteurs d'une case, en pixels : le numéro du jour, puis chaque ligne. */
const HEAD = 32;
const LINE = 24;

const written = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00`).toLocaleDateString("fr-FR", options);
const plural = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n > 1 ? many : one}` : null);

/** Le nombre de lignes qui tiennent dans une case, à sa taille du moment. */
function useLines(days: number) {
  const grid = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(2);
  useEffect(() => {
    const node = grid.current;
    if (!node) return;
    const watch = new ResizeObserver(() => {
      const cell = node.querySelector<HTMLElement>("[data-day]");
      if (cell) setLines(Math.max(1, Math.floor((cell.offsetHeight - HEAD) / LINE)));
    });
    watch.observe(node);
    return () => watch.disconnect();
  }, [days]);
  return { grid, lines };
}

type Line = { key: string; text: string; time: string | null; color: string; charge?: Charge; faded?: boolean };

/** D'abord ce qui prend la journée, puis les heures, puis les prélèvements. */
const linesOf = ({ moments, tasks, charges }: DayItems): Line[] => [
  ...blend(tasks, moments).map((e): Line =>
    "task" in e
      ? { key: e.task.keys[0], text: e.task.title, time: e.task.time, color: KINDS[e.task.kind].color, faded: e.task.done }
      : { key: e.moment.key, text: e.moment.title, time: e.moment.time, color: AGENDA },
  ),
  ...charges.map((charge): Line => ({ key: charge.sub.key, text: `${charge.sub.name}, ${formatPrice(charge.sub.value, charge.sub.currency)}`, time: null, color: CHARGE, charge })),
];

/** Un mois entier. Le jour choisi montre tout son contenu à côté. */
export function PlanningMonth({ moments, state, onOpenMail }: Rest & { moments: Moment[] }) {
  const { tasks, ledger, manual, hidden } = state;
  const now = new Date();
  const today = localDay(now);
  const [day, setDay] = useState(today);
  const byKeyboard = useRef(false);
  const ahead = monthsBetween(today, day);
  const first = new Date(`${day.slice(0, 7)}-01T12:00`);
  const days = monthDays(first);
  const subs = useMemo(() => subscriptions(ledger, manual, hidden), [ledger, manual, hidden]);
  const items = byDay(days, moments, tasks, charges(subs, days[0], days[days.length - 1], now));
  const { grid, lines } = useLines(days.length);
  const title = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  const choose = (next: string) => {
    const months = monthsBetween(today, next);
    if (months >= -MONTHS_BACK && months <= MONTHS_AHEAD) setDay(next);
  };
  const turn = (by: number) => choose(ahead + by === 0 ? today : localDay(new Date(first.getFullYear(), first.getMonth() + by, 1, 12)));
  useEffect(() => {
    if (byKeyboard.current) grid.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    byKeyboard.current = false;
  }, [day, grid]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    byKeyboard.current = true;
    choose(addDays(day, step));
  };

  return (
    <div className="flex shrink-0 flex-col gap-4 xl:min-h-0 xl:shrink xl:flex-1 xl:flex-row">
      <Card className="gap-3 rounded-2xl p-3 sm:p-5 xl:min-h-0 xl:flex-1">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <h2 className="text-2xl font-light tracking-[-0.01em] first-letter:uppercase" aria-live="polite">
            {title}
          </h2>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Mois précédent" disabled={ahead <= -MONTHS_BACK} onClick={() => turn(-1)}>
              <ChevronLeft className="size-5!" />
            </Button>
            <Button variant="secondary" disabled={day === today} onClick={() => setDay(today)}>
              Aujourd’hui
            </Button>
            <Button variant="ghost" size="icon" aria-label="Mois suivant" disabled={ahead >= MONTHS_AHEAD} onClick={() => turn(1)}>
              <ChevronRight className="size-5!" />
            </Button>
          </div>
        </div>
        <div aria-hidden className="grid grid-cols-7 text-sm text-foreground/75">
          {WEEK.map((d) => (
            <span key={d} className="px-2 max-sm:px-0 max-sm:text-center">
              {d}
            </span>
          ))}
        </div>
        <div
          ref={grid}
          key={first.getTime()}
          role="group"
          aria-label={`Jours de ${title}`}
          onKeyDown={onKeyDown}
          className="rise grid min-h-0 flex-1 auto-rows-[minmax(64px,1fr)] grid-cols-7 gap-px overflow-hidden rounded-md bg-white/9 sm:auto-rows-[minmax(92px,1fr)] xl:auto-rows-[minmax(0,1fr)]"
        >
          {days.map((d) => (
            <DayCell key={d} day={d} today={today} chosen={d === day} outside={!inMonth(d, first)} lines={linesOf(items.get(d)!)} room={lines} onChoose={() => choose(d)} />
          ))}
        </div>
      </Card>
      <DayPanel key={day} day={day} today={today} items={items.get(day)!} state={state} onOpenMail={onOpenMail} />
    </div>
  );
}

function DayCell({ day, today, chosen, outside, lines, room, onChoose }: { day: string; today: string; chosen: boolean; outside: boolean; lines: Line[]; room: number; onChoose: () => void }) {
  // « 2 autres » prend une ligne : on ne la montre que si elle en cache au moins deux.
  const shown = lines.length <= room ? lines : lines.slice(0, Math.max(0, room - 1));
  const more = lines.length - shown.length;
  return (
    <button
      type="button"
      data-day={day}
      tabIndex={chosen ? 0 : -1}
      aria-current={day === today ? "date" : undefined}
      aria-pressed={chosen}
      aria-label={`${written(day, { weekday: "long", day: "numeric", month: "long" })}, ${lines.length ? lines.map((l) => l.text).join(", ") : "rien de prévu"}`}
      onClick={onChoose}
      className={cn(
        "relative flex min-w-0 cursor-pointer flex-col gap-0.5 overflow-hidden bg-[#12191e] p-1 text-left hover:bg-[#1a242b] focus-visible:z-10 max-sm:items-center",
        outside && "bg-[#0d1216]",
        chosen && "bg-[#1b2a34] shadow-[inset_0_0_0_1.5px_var(--color-ring)] hover:bg-[#1b2a34]",
        FOCUS,
        "focus-visible:ring-inset",
      )}
    >
      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-sm tabular-nums", outside && "text-foreground/45", day === today && "bg-primary font-semibold text-primary-foreground")}>{Number(day.slice(8))}</span>
      <span className={cn("flex w-full flex-col gap-0.5 max-sm:hidden", (outside || day < today) && "opacity-60")}>
        {shown.map((l) => (
          <span key={l.key} className="flex h-[22px] items-center gap-1.5 rounded-md px-1.5 text-[13px]" style={{ background: `color-mix(in srgb, ${l.color} 17%, transparent)` }}>
            {l.charge ? <Avatar name={l.charge.sub.name} address={l.charge.sub.past[0]?.address} trusted={l.charge.sub.manual} className="size-4 text-[9px]" /> : <span className="h-3.5 w-[3px] shrink-0 rounded-full" style={{ background: l.color }} />}
            <span className={cn("min-w-0 flex-1 truncate", l.faded && "text-muted-foreground line-through")}>{l.text}</span>
            {l.time && <span className="hidden text-foreground/75 tabular-nums 2xl:block">{l.time}</span>}
          </span>
        ))}
        {more > 0 && <span className="px-1.5 text-[13px] leading-[22px] text-foreground/75">{shown.length ? `${more} autres` : plural(more, "élément")}</span>}
      </span>
      {/* Trop étroit pour du texte : une pastille par élément. */}
      <span className="flex gap-1 sm:hidden">
        {lines.slice(0, 4).map((l) => (
          <span key={l.key} className="size-1.5 rounded-full" style={{ background: l.color }} />
        ))}
      </span>
    </button>
  );
}

function DayPanel({ day, today, items, state, onOpenMail }: Rest & { day: string; today: string; items: DayItems }) {
  const { moments, tasks, charges } = items;
  const summary = [plural(moments.length, "événement"), plural(tasks.length, "tâche"), plural(charges.length, "prélèvement")].filter(Boolean).join(", ");
  return (
    <Card className="rise gap-4 rounded-2xl p-5 [--from:6px] xl:min-h-0 xl:w-[22rem] xl:shrink-0">
      <div className="px-1">
        <p className="text-sm text-foreground/75">{day === today ? "Aujourd’hui" : sentence(written(day, { weekday: "long" }))}</p>
        <h2 className="mt-1 text-[28px] leading-none font-light">{written(day, { day: "numeric", month: "long" })}</h2>
        {summary && <p className="mt-2 text-sm text-foreground/75">{summary}</p>}
      </div>
      {summary ? (
        <ul className="flex flex-col gap-2 rounded-xl xl:scroll-area xl:min-h-0">
          <Entries entries={blend(tasks, moments)} state={state} onOpenMail={onOpenMail} />
          {charges.map((c) => (
            <ChargeRow key={c.sub.key} charge={c} state={state} onOpenMail={onOpenMail} />
          ))}
        </ul>
      ) : (
        <p className="px-1 text-foreground/75">{day < today ? "Rien de gardé pour ce jour." : "Rien de prévu ce jour-là."}</p>
      )}
    </Card>
  );
}

function ChargeRow({ charge: { sub, state: when }, state, onOpenMail }: Rest & { charge: Charge }) {
  const { label, Icon } = CHARGES[when];
  const mail = sub.past[0];
  const inside = (
    <>
      <Avatar name={sub.name} address={mail?.address} trusted={sub.manual} className="size-9 text-base" />
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-snug font-medium">{sub.name}</span>
        <span className="flex items-center gap-1.5 text-sm text-foreground/75">
          <Icon aria-hidden className="size-3.5" /> {label}
        </span>
      </span>
      <span className="tabular-nums">{formatPrice(sub.value, sub.currency)}</span>
    </>
  );
  const shape = "tile flex w-full items-center gap-3 rounded-xl p-3 text-left";
  return (
    <li>
      {mail ? (
        <button type="button" title="Ouvrir le dernier mail" onClick={() => (state.inbox?.mails.some((m) => m.id === mail.id) ? onOpenMail(mail.id) : openLink(mail.link))} className={cn(shape, "press cursor-pointer hover:bg-[#1a242b]", FOCUS)}>
          {inside}
        </button>
      ) : (
        <div className={shape}>{inside}</div>
      )}
    </li>
  );
}
