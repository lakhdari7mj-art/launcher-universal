import { expect, it } from "vitest";

import type { Mail, Note } from "./mails";
import { plan, split, toKeep, type NoteTask } from "./planning";

const now = new Date(2026, 11, 28, 12);
const mail = (id: string, daysAgo = 0, address = `${id}@example.com`): Mail => ({
  id, address, subject: id, from: id, body: "", html: null, link: "", date: now.getTime() / 1000 - daysAgo * 86400, unread: false, list: false, ad: false,
}); // prettier-ignore
const task = (title: string, kind: NoteTask["kind"], day: string | null, time: string | null = null): NoteTask => ({ title, kind, day, time });
const note = (tasks: NoteTask[] | undefined, more: Partial<Note> = {}): Note => ({
  summary: "", action: null, reason: null, deadline: null, category: "other", amount: null, order: null, parcel: null, date: null, tasks, ...more,
}); // prettier-ignore
const titles = (tasks: { title: string }[]) => tasks.map((t) => t.title);

it("range par jour, avec le retard, la suite et ce qui n'a pas de date", () => {
  const notes = {
    a: note([task("Dîner", "appointment", "2027-01-03", "20:00"), task("Appeler", "other", null)]),
    b: note([task("Déjeuner", "appointment", "2027-01-03", "12:00"), task("Dentiste", "appointment", "2027-01-04")]),
    c: note([task("Payer", "payment", "2026-12-20"), task("Rendez-vous passé", "appointment", "2026-12-27")], { amount: "10 €" }),
  };
  const { days, late, later, undated } = split(plan([mail("a"), mail("b"), mail("c", 10)], notes, {}, {}, now), now);
  expect(days.map((d) => d.name)).toEqual(["Aujourd’hui", "Demain", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]);
  expect(titles(days[6].tasks)).toEqual(["Déjeuner", "Dîner"]);
  expect(titles(late)).toEqual(["Payer"]);
  expect(titles(later)).toEqual(["Dentiste"]);
  expect(titles(undated)).toEqual(["Appeler"]);
});

it("ne compte qu'une fois un rappel ou un colis suivi", () => {
  const visit = note([task("Aller chez le dentiste", "appointment", "2027-01-05", "14:30")]);
  const again = note([task("Se rendre au cabinet", "appointment", "2027-01-05", "14:30")]);
  const sent = note([task("Recevoir le colis", "parcel", "2026-12-30")], { parcel: "XY123" });
  const moved = note([task("Recevoir la manette", "parcel", "2026-12-31")], { parcel: "XY123" });
  const tasks = plan([mail("a", 5, "c@d.fr"), mail("b", 1, "c@d.fr"), mail("c", 3), mail("d", 1)], { a: visit, b: again, c: sent, d: moved }, {}, { "a:0": true }, now);
  expect(titles(tasks)).toEqual(["Recevoir la manette", "Se rendre au cabinet"]);
  expect(tasks[1]).toMatchObject({ keys: ["b:0", "a:0"], done: true });
});

it("se contente de l'action quand le mail n'a pas encore été relu", () => {
  const notes = { a: note(undefined, { action: "Rendre le livre avant le 30 décembre" }) };
  expect(plan([mail("a")], notes, {}, {}, now)).toMatchObject([{ title: "Rendre le livre avant le 30 décembre", day: "2026-12-30", done: false }]);
  expect(plan([mail("a")], notes, { a: true }, {}, now)[0].done).toBe(true);
});

it("retient un vieux mail tant que sa date est à venir", () => {
  const notes = {
    a: note([task("Contrôle technique", "appointment", "2027-02-10")]),
    b: note([task("Passé", "appointment", "2026-12-20")]),
    c: note([task("Sans date", "other", null)]),
  };
  expect(Object.keys(toKeep([mail("a", 30), mail("b", 30), mail("c", 30)], notes, now))).toEqual(["a"]);
});

it("retire ce qui est livré, payé ou passé, même sans mail qui le dise", () => {
  const parcel = (day: string | null = null) => [task("Recevoir la commande", "parcel", day)];
  const from = (id: string, daysAgo: number, name: string) => ({ ...mail(id, daysAgo), from: name });
  const mails = [from("repas", 1, "Deliveroo"), from("repas du jour", 0, "Uber Eats"), mail("livraison d'hier", 1), mail("en route", 2), mail("oublié", 12), mail("arrivé", 3), mail("payé", 3), mail("ce matin"), mail("tantôt"), mail("à payer", 12)];
  const notes = {
    repas: note(parcel(), { delivery: "ordered" }),
    "repas du jour": note([task("Recevoir le repas", "other", "2026-12-28")]),
    "livraison d'hier": note(parcel(), { delivery: "arriving" }),
    "en route": note([task("Recevoir la lampe", "parcel", null)], { delivery: "shipped" }),
    oublié: note(parcel(), { delivery: "shipped" }),
    arrivé: note(parcel("2026-12-30"), { delivery: "shipped" }),
    payé: note([task("Payer", "payment", "2026-12-20")]),
    "ce matin": note([task("Dentiste", "appointment", "2026-12-28", "09:00")]),
    tantôt: note([task("Coiffeur", "appointment", "2026-12-28", "11:00")]),
    "à payer": note([task("Payer la cantine", "payment", null)]),
  };
  const tasks = plan(mails, notes, {}, {}, now, { arrived: new Set(["arrivé"]), paid: new Set(["payé"]) });
  expect(titles(tasks)).toEqual(["Coiffeur", "Recevoir la lampe", "Payer la cantine"]);
});
