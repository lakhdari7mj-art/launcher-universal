import type { Mail, Note, Notes } from "./mails";
import { isMeal, type Settled } from "./purchases";
import { formatDay, writtenDay } from "./sorting";

/** Les mêmes noms que dans `notes.rs`. */
export type Kind = "appointment" | "payment" | "parcel" | "reply" | "paperwork" | "other";
export type NoteTask = { title: string; kind: Kind; day: string | null; time: string | null };

/** Ce qu'il faut d'un mail pour le planning. Gardé quand le mail a plus de deux semaines, tant qu'une date est à venir. */
export type Origin = Pick<Mail, "id" | "from" | "address" | "subject" | "date" | "link">;

export type Task = NoteTask & {
  /** « mail:rang », et ceux des autres mails qui annoncent la même chose. */
  keys: string[];
  mail: Origin;
  amount: string | null;
  done: boolean;
  late: boolean;
};

export const localDay = (date: Date) => date.toLocaleDateString("sv-SE");

/** Une facture ou une démarche reste à faire, même en retard. Un rendez-vous passé n'attend plus rien. */
const STAYS: Kind[] = ["payment", "paperwork"];

/** Sans date, une tâche n'est plus d'actualité après ce nombre de jours. */
const FORGOTTEN: Record<Kind, number> = { appointment: 7, parcel: 10, reply: 14, other: 14, payment: 30, paperwork: 30 };
/** Un rendez-vous d'aujourd'hui est fini deux heures après son début. */
const LASTS_MS = 2 * 3_600_000;

/** Les tâches trouvées par l'IA, sinon l'action du mail. */
export function tasksOf(mail: Origin, note: Note): NoteTask[] {
  const found: NoteTask[] = note.tasks?.length
    ? note.tasks
    : note.action
      ? [{ title: note.action, kind: note.amount && note.deadline ? "payment" : "other", day: note.deadline ?? note.date, time: null }]
      : [];
  // L'IA écrit parfois le jour dans le titre sans le ranger à part.
  return found.map((task) => {
    if (task.day) return task;
    const sent = new Date(mail.date * 1000);
    // « En cours de livraison » veut dire le jour du mail.
    return { ...task, day: writtenDay(task.title, sent) ?? (task.kind === "parcel" && note.delivery === "arriving" ? localDay(sent) : null) };
  });
}

/** `sent` : l'envoi du mail, en secondes. Sans date dans la tâche, c'est lui qui compte. */
export function taskIsOver({ day, time, kind }: NoteTask, now = new Date(), sent = now.getTime() / 1000): boolean {
  if (day === null) return now.getTime() / 1000 - sent > FORGOTTEN[kind] * 86_400;
  if (STAYS.includes(kind)) return false;
  if (day === localDay(now) && time && kind === "appointment") return now.getTime() > new Date(`${day}T${time}`).getTime() + LASTS_MS;
  return day < localDay(now);
}

/** Déjà livré ou payé d'après ce mail ou un autre. Un repas livré n'est jamais un colis à attendre. */
function isSettled({ kind }: NoteTask, mail: Origin, note: Note, settled: Settled): boolean {
  if (kind === "payment") return note.payment === "paid" || settled.paid.has(mail.id);
  if (kind === "parcel" && (note.delivery === "delivered" || settled.arrived.has(mail.id))) return true;
  return (kind === "parcel" || kind === "other") && isMeal(mail);
}

/** Le même rendez-vous rappelé deux fois, ou le même colis suivi de mail en mail. */
function sameAs(task: NoteTask, mail: Origin, note: Note): string {
  if (task.kind === "parcel" && (note.parcel ?? note.order)) return `parcel ${note.parcel ?? note.order}`;
  const place = `${task.kind} ${mail.address.toLowerCase()} ${task.day}`;
  return (task.kind === "appointment" || task.kind === "payment") && task.day ? `${place} ${task.time ?? note.amount}` : `${place} ${task.title.toLowerCase()}`;
}

/** Tout ce qui reste à faire ou vient d'être coché, dans l'ordre. `ticked` : les tâches cochées une à une. */
export function plan(mails: Origin[], notes: Notes, done: Record<string, true>, ticked: Record<string, true>, now = new Date(), settled: Settled = { arrived: new Set(), paid: new Set() }): Task[] {
  const today = localDay(now);
  const tasks = new Map<string, Task>();
  // Du plus récent au plus ancien : le dernier mail dit le vrai.
  for (const mail of [...mails].sort((a, b) => b.date - a.date)) {
    const note = notes[mail.id];
    if (!note) continue;
    for (const [i, task] of tasksOf(mail, note).entries()) {
      const key = `${mail.id}:${i}`;
      const isDone = !!done[mail.id] || !!ticked[key];
      const same = sameAs(task, mail, note);
      const known = tasks.get(same);
      if (known) {
        known.keys.push(key);
        known.done ||= isDone;
      } else if (!taskIsOver(task, now, mail.date) && !isSettled(task, mail, note, settled)) {
        const late = task.day !== null && task.day < today;
        tasks.set(same, { ...task, keys: [key], mail, amount: task.kind === "payment" ? note.amount : null, done: isDone, late });
      }
    }
  }
  const rank = (t: Task) => `${t.day ?? "9999"} ${t.time ?? "24:00"}`;
  return [...tasks.values()].sort((a, b) => rank(a).localeCompare(rank(b)) || b.mail.date - a.mail.date);
}

/** Les mails à retenir même quand Gmail ne les donne plus : une date encore à venir y est attachée. */
export function toKeep(mails: Origin[], notes: Notes, now = new Date()): Record<string, Origin> {
  const old = localDay(new Date(now.getFullYear(), now.getMonth() - 2, now.getDate()));
  const kept = mails.filter((mail) => notes[mail.id] && tasksOf(mail, notes[mail.id]).some((t) => t.day !== null && t.day > old && !taskIsOver(t, now)));
  return Object.fromEntries(kept.map(({ id, from, address, subject, date, link }) => [id, { id, from, address, subject, date, link }]));
}

export type Day = { day: string; name: string; date: string; tasks: Task[] };

/** Les sept prochains jours, puis le reste. */
export function split(tasks: Task[], now = new Date()) {
  const open = tasks.filter((t) => !t.done);
  const days = Array.from({ length: 7 }, (_, i): Day => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = localDay(date);
    const name = i < 2 ? formatDay(day, now).text : date.toLocaleDateString("fr-FR", { weekday: "long" });
    return { day, name: name[0].toUpperCase() + name.slice(1), date: date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }), tasks: open.filter((t) => t.day === day) };
  });
  return {
    days,
    late: open.filter((t) => t.late),
    later: open.filter((t) => t.day !== null && t.day > days[6].day),
    undated: open.filter((t) => t.day === null),
    done: tasks.filter((t) => t.done),
  };
}
