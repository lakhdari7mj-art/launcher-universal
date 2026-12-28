import type { Moment } from "./agenda";
import type { Kind, Task } from "./planning";
import { localDay } from "./planning";
import type { Parcel } from "./purchases";
import { formatDay } from "./sorting";

export type Ahead = { key: string; kind: Kind; title: string; day: string; time: string | null; when: string; tab: "planning" | "parcels" };

const hours = (time: string) => time.replace(/^0/, "").replace(":", " h ").replace(/ 00$/, "");

/** Ce qui arrive : rendez-vous, tâches datées et colis, du plus proche au plus lointain. */
export function ahead({ moments, tasks, parcels }: { moments: Moment[]; tasks: Task[]; parcels: Parcel[] }, now = new Date()): Ahead[] {
  const today = localDay(now);
  const clock = now.toTimeString().slice(0, 5);
  const list: Omit<Ahead, "when">[] = [
    ...moments
      .filter((m) => m.day > today || (m.day === today && (m.end ?? m.time ?? "24") > clock))
      .map((m) => ({ key: m.key, kind: "appointment" as const, title: m.title, day: m.day, time: m.time, tab: "planning" as const })),
    ...tasks
      // Les colis viennent de leur propre liste, et un rendez-vous peut aussi être dans l'agenda.
      .filter((t) => !t.done && t.day && t.day >= today && t.kind !== "parcel" && !moments.some((m) => t.kind === "appointment" && m.day === t.day && m.time === t.time))
      .map((t) => ({ key: t.keys[0], kind: t.kind, title: t.title, day: t.day!, time: t.time, tab: "planning" as const })),
    ...parcels
      .filter((p) => !p.received && (p.state === "pickup" || (p.day && p.day >= today)))
      .map((p) => ({ key: p.ids[0], kind: "parcel" as const, title: p.state === "pickup" ? `${p.name}, à retirer` : p.name, day: p.day && p.day >= today ? p.day : today, time: null, tab: "parcels" as const })),
  ];
  const at = (a: Omit<Ahead, "when">) => `${a.day} ${a.time ?? "24"}`;
  return list
    .sort((a, b) => at(a).localeCompare(at(b)))
    .map((a) => {
      const day = a.day === today ? "" : formatDay(a.day, now).text.replace(/^le /, "");
      return { ...a, when: [day || (a.time ? "" : "aujourd’hui"), a.time && hours(a.time)].filter(Boolean).join(", ") };
    });
}
