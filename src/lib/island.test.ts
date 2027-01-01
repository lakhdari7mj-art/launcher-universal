import { expect, test } from "vitest";

import type { Mail, Notes } from "./mails";
import { EMPTY, important, news, beside, priorities, snoozed, soon, upcoming, type Feed } from "./island";

const at = (time: string) => new Date(`2026-12-28T${time}`).getTime();
const parcel = (id: string, state: "arriving" | "pickup" = "arriving") => ({ ids: [id], name: "Boutique", subject: "Colis", state, day: null });

test("garde les rendez-vous proches qui ont une heure", () => {
  const moment = { key: "a", title: "Appel", place: null, day: "2026-12-28", time: "15:00", end: "15:30" };
  const events = upcoming([moment, { ...moment, key: "b", time: null, end: null }, { ...moment, key: "c", day: "2026-12-30" }, { ...moment, key: "d", time: "09:00", end: "09:30" }], at("14:50"));
  expect(events.map((e) => e.key)).toEqual(["a"]);
  expect(soon(events, at("14:44"))).toBeNull();
  expect(soon(events, at("14:45"))?.key).toBe("a");
  expect(soon(events, at("15:05"))).toBeNull();
});

test("n'annonce une nouveauté qu'une fois, et rien à la première lecture", () => {
  const first = news({ ...EMPTY, parcels: [parcel("1")] }, {});
  expect(first.fresh).toEqual([]);
  // La liste de souhaits arrive après : elle n'est pas nouvelle non plus.
  const deal = { id: 7, name: "Bocal", price: 9.99, oldPrice: 24.99, percent: 60, currency: "EUR", ends: null, url: "", image: null };
  const feed: Feed = { ...EMPTY, parcels: [parcel("1", "pickup")], deals: [deal] };
  const second = news(feed, first.told);
  expect(second.fresh.map((n) => n.key)).toEqual(["1 pickup"]);
  expect(news(feed, second.told).fresh).toEqual([]);
  expect(news({ ...feed, deals: [{ ...deal, price: 5 }] }, second.told).fresh.map((n) => n.info)).toEqual(["deal"]);
});

test("montre la plus urgente, puis la suivante", () => {
  const none = { game: false, event: false, timer: false, shelf: false, music: false, download: false, parcel: false };
  const all = { ...none, event: true, timer: true, music: true };
  expect(priorities(all, [])).toEqual(["event", "timer"]);
  expect(priorities(all, ["event"])).toEqual(["timer", "music"]);
  expect(priorities({ ...all, game: true }, [])).toEqual(["game", "event"]);
  expect(priorities(none, [])).toEqual(["home", null]);
  expect(priorities({ ...none, download: true, parcel: true }, [])).toEqual(["download", "parcel"]);
  // Épinglée ou choisie à la molette, une vue passe devant.
  expect(priorities(all, [], "pc")).toEqual(["pc", "event"]);
  expect(priorities(all, [], "event")).toEqual(["event", "timer"]);
});

test("la molette passe d'une vue à l'autre, en boucle", () => {
  expect(beside(["home", "music", "pc"], "home", 1)).toBe("music");
  expect(beside(["home", "music", "pc"], "home", -1)).toBe("pc");
  expect(beside(["home", "music", "pc"], "pc", 1)).toBe("home");
});

test("reste fermé une heure, ou jusqu'à la fin de la partie", () => {
  expect(snoozed({ until: 10 }, false, 5)).toBe(true);
  expect(snoozed({ until: 10 }, true, 11)).toBe(false);
  expect(snoozed({ game: true }, true, 0)).toBe(true);
  expect(snoozed({ game: true }, false, 0)).toBe(false);
  expect(snoozed(null, true, 0)).toBe(false);
});

test("annonce les mails récents, non lus et qui attendent une action", () => {
  const now = at("18:00");
  const mail = (id: string, hoursAgo: number, unread = true) => ({ id, from: `Expéditeur ${id}`, unread, date: now / 1000 - hoursAgo * 3600 }) as Mail;
  const notes = Object.fromEntries(["a", "b", "c", "d"].map((id) => [id, { action: `Faire ${id}`, reason: null, deadline: null }])) as unknown as Notes;
  const found = important([mail("a", 3), mail("b", 1), mail("c", 30), mail("d", 1, false), mail("e", 1)], notes, now);
  expect(found.map((m) => m.id)).toEqual(["b", "a"]);
  // Ceux qui étaient déjà là à la première lecture ne sont pas annoncés, le suivant une seule fois.
  const first = news({ ...EMPTY, mails: [found[1]] }, { parcel: [], deal: [] });
  expect(first.fresh).toEqual([]);
  const second = news({ ...EMPTY, mails: found }, first.told);
  expect(second.fresh.map((n) => n.key)).toEqual(["b"]);
  expect(news({ ...EMPTY, mails: found }, second.told).fresh).toEqual([]);
});
