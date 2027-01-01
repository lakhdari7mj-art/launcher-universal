import { CalendarClock, ExternalLink, FileText, ListTodo, Package, ReceiptEuro, Reply, type LucideIcon } from "lucide-react";

import { CheckButton } from "@/components/effects/check-button";
import { offerUndo, SettleList, SettleRow, useSettle } from "@/components/effects/settle";
import type { Moment } from "@/lib/agenda";
import { openLink } from "@/lib/deals";
import { mailSite } from "@/lib/mail-html";
import type { MailState } from "@/lib/mails";
import type { Kind, Task } from "@/lib/planning";
import { formatDay } from "@/lib/sorting";
import { cn } from "@/lib/utils";

/** Dans l'ordre des sections. */
export const KINDS: Record<Kind, { label: string; plural: string; Icon: LucideIcon; color: string }> = {
  appointment: { label: "Rendez-vous", plural: "Rendez-vous", Icon: CalendarClock, color: "#b9b6ff" },
  payment: { label: "Paiement", plural: "Paiements", Icon: ReceiptEuro, color: "#9fe0b4" },
  parcel: { label: "Colis", plural: "Colis", Icon: Package, color: "#ffd98a" },
  reply: { label: "Réponse", plural: "Réponses", Icon: Reply, color: "#f5a9d0" },
  paperwork: { label: "Démarche", plural: "Démarches", Icon: FileText, color: "#8fd3f0" },
  other: { label: "À faire", plural: "À faire", Icon: ListTodo, color: "#d5dde3" },
};

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

export type Rest = { state: MailState; onOpenMail: (id: string) => void };

const clock = (time: string) => time.replace(/^0/, "").replace(":", " h ").replace(/ 00$/, "");

/** Une tâche. Le rond la coche, le reste ouvre son mail. */
function Item({ task, state, onOpenMail, dated = false }: Rest & { task: Task; dated?: boolean }) {
  const { label, Icon, color } = KINDS[task.kind];
  const here = state.inbox?.mails.some((m) => m.id === task.mail.id);
  const when = task.late ? "En retard" : [dated && task.day ? sentence(formatDay(task.day).text) : null, task.time && clock(task.time)].filter(Boolean).join(", ");
  const { settling, mark } = useSettle();
  return (
    <SettleRow settling={settling} scene={task.kind} className="tile rounded-xl p-3 hover:bg-[#1a242b]">
      <div className="flex min-h-6 items-center gap-2.5">
        <CheckButton
          checked={task.done}
          settling={settling}
          label={`Fait : ${task.title}`}
          title={task.done ? "Remettre à faire" : undefined}
          onClick={() => {
            mark(!task.done);
            state.tick(task, !task.done);
            if (!task.done) offerUndo("Tâche faite", task.title, () => state.tick(task, false));
          }}
          className="-m-2"
        />
        <span className={cn("min-w-0 flex-1 truncate text-sm tabular-nums", task.late ? "text-[#ffe3a8]" : when ? "font-medium" : "text-foreground/75")}>{when || (dated ? "Sans date" : label)}</span>
        <Icon aria-label={label} strokeWidth={1.7} className={cn("size-4.5 shrink-0", (task.late || !when) && "xl:max-[1500px]:hidden")} style={{ color }} />
      </div>
      <button
        type="button"
        onClick={() => (here ? onOpenMail(task.mail.id) : openLink(task.mail.link))}
        className={cn(
          "mt-2.5 block cursor-pointer rounded-sm text-left leading-snug font-medium break-words after:absolute after:inset-0 after:rounded-xl",
          FOCUS,
          (task.done || settling) && "text-muted-foreground line-through",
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
    </SettleRow>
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

export type Entry = { task: Task } | { moment: Moment };
/** Tâches et événements d'un même jour, dans l'ordre des heures. */
export const blend = (tasks: Task[], moments: Moment[]): Entry[] =>
  [...moments.map((moment) => ({ moment, at: `${moment.day} ${moment.time ?? ""}` })), ...tasks.map((task) => ({ task, at: `${task.day ?? "9999"} ${task.late ? "" : (task.time ?? "24")}` }))]
    .sort((a, b) => a.at.localeCompare(b.at));

export const Entries = ({ entries, dated, ...rest }: Rest & { entries: Entry[]; dated?: boolean }) => (
  <SettleList>
    {entries.map((e) => ("task" in e ? <Item key={e.task.keys[0]} task={e.task} dated={dated || e.task.late} {...rest} /> : <Event key={e.moment.key} moment={e.moment} dated={dated} />))}
  </SettleList>
);

export const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);
