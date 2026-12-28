import { CalendarClock, CalendarDays, Check, CircleCheck, ExternalLink, FileText, ListTodo, Package, ReceiptEuro, Reply, Shapes, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { AiStatus } from "@/components/ai-status";
import { AgendaMenu } from "@/components/connect-agenda";
import { ConnectMail } from "@/components/connect-mail";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgendaState, Moment } from "@/lib/agenda";
import { openLink } from "@/lib/deals";
import { mailSite } from "@/lib/mail-html";
import type { MailState } from "@/lib/mails";
import { split, type Kind, type Task } from "@/lib/planning";
import { formatDay } from "@/lib/sorting";
import { load, store } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** Dans l'ordre des sections. */
const KINDS: Record<Kind, { label: string; plural: string; Icon: LucideIcon; color: string }> = {
  appointment: { label: "Rendez-vous", plural: "Rendez-vous", Icon: CalendarClock, color: "#b9b6ff" },
  payment: { label: "Paiement", plural: "Paiements", Icon: ReceiptEuro, color: "#9fe0b4" },
  parcel: { label: "Colis", plural: "Colis", Icon: Package, color: "#ffd98a" },
  reply: { label: "Réponse", plural: "Réponses", Icon: Reply, color: "#f5a9d0" },
  paperwork: { label: "Démarche", plural: "Démarches", Icon: FileText, color: "#8fd3f0" },
  other: { label: "À faire", plural: "À faire", Icon: ListTodo, color: "#d5dde3" },
};

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

type Props = { state: MailState; agenda: AgendaState; onOpenMail: (id: string) => void };

const clock = (time: string) => time.replace(/^0/, "").replace(":", " h ").replace(/ 00$/, "");

/** Une tâche. Le rond la coche, le reste ouvre son mail. */
function Item({ task, state, onOpenMail, dated = false }: Omit<Props, "agenda"> & { task: Task; dated?: boolean }) {
  const { label, Icon, color } = KINDS[task.kind];
  const here = state.inbox?.mails.some((m) => m.id === task.mail.id);
  const when = task.late ? "En retard" : [dated && task.day ? sentence(formatDay(task.day).text) : null, task.time && clock(task.time)].filter(Boolean).join(", ");
  return (
    <li className="tile press relative rounded-xl p-3 hover:bg-[#1a242b]">
      <div className="flex min-h-6 items-center gap-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={task.done}
          aria-label={`Fait : ${task.title}`}
          title={task.done ? "Remettre à faire" : "Cocher, dans l’app seulement"}
          onClick={() => state.tick(task, !task.done)}
          className={cn("group/check relative z-10 -m-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full", FOCUS)}
        >
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full border-[1.5px] border-white/35 group-hover/check:border-ring",
              task.done && "border-transparent bg-primary text-primary-foreground",
            )}
          >
            <Check aria-hidden strokeWidth={2.6} className={cn("size-3.5 opacity-0 group-hover/check:opacity-60", task.done && "opacity-100 group-hover/check:opacity-100")} />
          </span>
        </button>
        <span className={cn("min-w-0 flex-1 truncate text-sm tabular-nums", task.late ? "text-[#ffe3a8]" : when ? "font-medium" : "text-foreground/75")}>{when || (dated ? "Sans date" : label)}</span>
        <Icon aria-label={label} strokeWidth={1.7} className={cn("size-4.5 shrink-0", (task.late || !when) && "xl:max-[1500px]:hidden")} style={{ color }} />
      </div>
      <button
        type="button"
        onClick={() => (here ? onOpenMail(task.mail.id) : openLink(task.mail.link))}
        className={cn(
          "mt-2.5 block cursor-pointer rounded-sm text-left leading-snug font-medium break-words after:absolute after:inset-0 after:rounded-xl",
          FOCUS,
          task.done && "text-muted-foreground line-through",
        )}
      >
        {task.title}
        <span className="sr-only">. {here ? "Ouvrir le mail" : `Ouvrir dans ${mailSite(task.mail.link)}`}</span>
      </button>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-foreground/75">
        {task.amount && <span className="shrink-0 font-medium text-foreground tabular-nums">{task.amount}</span>}
        <span className="truncate">{task.mail.from}</span>
        {!here && <ExternalLink aria-hidden className="size-3.5 shrink-0" />}
      </p>
    </li>
  );
}

/** Un événement de Google Agenda : il se lit, il ne se coche pas. */
function Event({ moment, dated = false }: { moment: Moment; dated?: boolean }) {
  const hours = moment.time ? `${clock(moment.time)}${moment.end ? ` à ${clock(moment.end)}` : ""}` : "Toute la journée";
  return (
    <li className="relative rounded-xl bg-white/5 py-2.5 pr-3 pl-5 before:absolute before:inset-y-3 before:left-2 before:w-[3px] before:rounded-full before:bg-live">
      <p className="text-sm tabular-nums">{dated ? `${sentence(formatDay(moment.day).text)}, ${hours.toLowerCase()}` : hours}</p>
      <p className="mt-0.5 leading-snug font-medium break-words">{moment.title}</p>
      {moment.place && (
        <p className="mt-0.5 truncate text-sm text-foreground/75" title={moment.place}>
          {moment.place}
        </p>
      )}
    </li>
  );
}

type Entry = { task: Task } | { moment: Moment };
/** Tâches et événements d'un même jour, dans l'ordre des heures. */
const blend = (tasks: Task[], moments: Moment[]): Entry[] =>
  [...moments.map((moment) => ({ moment, at: `${moment.day} ${moment.time ?? ""}` })), ...tasks.map((task) => ({ task, at: `${task.day ?? "9999"} ${task.late ? "" : (task.time ?? "24")}` }))]
    .sort((a, b) => a.at.localeCompare(b.at));

function Entries({ entries, dated, ...rest }: Omit<Props, "agenda"> & { entries: Entry[]; dated?: boolean }) {
  return entries.map((e) => ("task" in e ? <Item key={e.task.keys[0]} task={e.task} dated={dated || e.task.late} {...rest} /> : <Event key={e.moment.key} moment={e.moment} dated={dated} />));
}

const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Un groupe hors de la semaine. */
function Group({ title, entries, empty, ...rest }: Omit<Props, "agenda"> & { title: string; entries: Entry[]; empty: string; dated?: boolean }) {
  return (
    <Card className="gap-3 rounded-xl p-3 xl:min-h-0 xl:flex-1">
      <h2 className="flex items-baseline justify-between gap-3 px-2 pt-1 text-lg">
        {title}
        {entries.length > 0 && <span className="text-base text-foreground/75 tabular-nums">{entries.length}</span>}
      </h2>
      {entries.length > 0 ? (
        <ul className="grid content-start gap-2 rounded-xl sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] xl:scroll-area xl:min-h-0">
          <Entries entries={entries} {...rest} />
        </ul>
      ) : (
        <p className="px-2 pb-2 text-foreground/75">{empty}</p>
      )}
    </Card>
  );
}

/** Une section par type, avec les dates sur chaque carte. Un type vide ne prend pas de place. */
function ByKind({ tasks, moments, ...rest }: Omit<Props, "agenda"> & { tasks: Task[]; moments: Moment[] }) {
  const sections = (Object.keys(KINDS) as Kind[])
    .map((kind) => ({ kind, entries: blend(tasks.filter((t) => t.kind === kind), kind === "appointment" ? moments : []) }))
    .filter((s) => s.entries.length > 0);
  return (
    <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(290px,1fr))] xl:min-h-0 xl:flex-1 xl:grid-cols-[repeat(auto-fit,minmax(255px,1fr))] xl:auto-rows-[minmax(0,1fr)]">
      {sections.map(({ kind, entries }) => {
        const { plural, Icon, color } = KINDS[kind];
        return (
          <section key={kind} aria-label={plural} className="glass flex min-w-0 flex-col gap-3 rounded-xl p-3 xl:min-h-0">
            <h2 className="flex items-center gap-3 px-1.5 pt-1 text-lg">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                <Icon aria-hidden strokeWidth={1.6} className="size-5.5" />
              </span>
              <span className="flex-1 truncate">{plural}</span>
              <span className="text-base font-normal text-foreground/75 tabular-nums">{entries.length}</span>
            </h2>
            <ul className="flex flex-col gap-2 rounded-xl xl:scroll-area xl:min-h-0">
              <Entries entries={entries} dated {...rest} />
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function PlanningTab({ state, agenda, onOpenMail }: Props) {
  const [showDone, setShowDone] = useState(false);
  const [view, setView] = useState<"kind" | "day">(() => load("planning-view", "kind"));
  const { inbox, tasks } = state;
  const { days, late, later, undated, done } = split(tasks);
  const rest = { state, onOpenMail };
  const left = tasks.length - done.length;
  // Un rendez-vous peut être dans l'agenda et dans un mail : la tâche suffit, elle mène au mail.
  const moments = agenda.moments.filter((m) => !tasks.some((t) => !t.done && t.kind === "appointment" && t.day === m.day && t.time !== null && t.time === m.time));

  if (state.connected === false && agenda.loaded && !agenda.connected)
    return (
      <div className="flex flex-col gap-5 pr-6 pl-2">
        <h1 className="text-[28px]">Planning</h1>
        <Card className="items-start gap-5 py-10">
          <CardTitle>Connecte ta boîte mail</CardTitle>
          <p className="max-w-[60ch] text-muted-foreground">
            L’IA de ton PC y trouvera tes rendez-vous, tes factures, tes colis et le reste, et les rangera ici jour par jour.
          </p>
          <div className="flex flex-wrap gap-3">
            <ConnectMail mail={state} />
            <AgendaMenu agenda={agenda} />
          </div>
        </Card>
      </div>
    );

  return (
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-4 pr-6 pb-4 pl-2 xl:overflow-visible">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px]">
          Planning
          {inbox && (
            <span className="ml-3 text-base font-normal tracking-normal text-muted-foreground">
              {left === 0 ? "Rien à faire" : left === 1 ? "1 chose à faire" : `${left} choses à faire`}
            </span>
          )}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Ranger par"
            value={view}
            onChange={(next) => {
              store("planning-view", next);
              setView(next);
            }}
            options={[
              ["kind", <><Shapes aria-hidden className="size-4" /> Par type</>],
              ["day", <><CalendarDays aria-hidden className="size-4" /> Par jour</>],
            ]}
          />
        {done.length > 0 && (
          <Button variant="secondary" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            <Check /> {showDone ? "Masquer ce qui est fait" : done.length === 1 ? "Voir la tâche faite" : `Voir les ${done.length} tâches faites`}
          </Button>
        )}
          <AgendaMenu agenda={agenda} />
        </div>
      </header>
      {agenda.error && (
        <p role="alert" className="text-destructive">
          {agenda.error}
        </p>
      )}
      {!inbox ? (
        <Skeleton className="h-96" />
      ) : tasks.length === 0 && moments.length === 0 ? (
        <Card className="items-center gap-3 py-16 text-center">
          <CircleCheck aria-hidden strokeWidth={1.3} className="size-12 text-[#9fe0b4]" />
          <p className="max-w-[48ch] text-lg text-balance">
            {state.ai.status === "idle" ? "Tes mails des deux dernières semaines n’attendent rien de toi." : "Rien pour l’instant. Les tâches arrivent ici quand l’IA a lu tes mails."}
          </p>
        </Card>
      ) : view === "kind" ? (
        showDone && done.length > 0 ? (
          <Group title="Fait" entries={blend(done, [])} empty="" {...rest} />
        ) : (
          <ByKind tasks={tasks.filter((t) => !t.done)} moments={moments} {...rest} />
        )
      ) : (
        <>
          <section aria-label="Les sept prochains jours" className="flex flex-col gap-3 xl:grid xl:min-h-0 xl:flex-[1.35] xl:grid-cols-7">
            {days.map(({ day, name, date, tasks }, i) => {
              const all = blend(i === 0 ? [...late, ...tasks] : tasks, moments.filter((m) => m.day === day));
              return (
                <section
                  key={day}
                  aria-label={`${name} ${date}`}
                  className={cn("glass flex min-w-0 flex-col gap-3 rounded-xl p-3 xl:min-h-0", i === 0 && "shadow-[inset_0_0_0_1px_rgb(140_208_250/0.38)]", all.length === 0 && i > 0 && "max-xl:hidden")}
                >
                  <h2 className="px-1.5 pt-1">
                    <span className={cn("block text-lg leading-tight", all.length === 0 && "text-foreground/75")}>{name}</span>
                    <span className="text-sm font-normal text-foreground/75">{date}</span>
                  </h2>
                  {all.length > 0 ? (
                    <ul className="flex flex-col gap-2 rounded-xl xl:scroll-area xl:min-h-0">
                      <Entries entries={all} {...rest} />
                    </ul>
                  ) : (
                    <p className="px-1.5 text-sm text-foreground/75">Rien de prévu</p>
                  )}
                </section>
              );
            })}
          </section>
          <div className="flex flex-col gap-3 xl:min-h-0 xl:flex-1 xl:flex-row">
            {showDone && done.length > 0 ? (
              <Group title="Fait" entries={blend(done, [])} empty="" {...rest} />
            ) : (
              <>
                <Group title="Plus tard" entries={blend(later, moments.filter((m) => m.day > days[6].day))} empty="Rien au-delà de sept jours." dated {...rest} />
                <Group title="Sans date" entries={blend(undated, [])} empty="Tout a une date." {...rest} />
              </>
            )}
          </div>
        </>
      )}
      <AiStatus mail={state} className="text-muted-foreground" />
    </div>
  );
}
