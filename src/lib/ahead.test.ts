import { expect, it } from "vitest";

import { ahead } from "./ahead";
import type { Moment } from "./agenda";
import type { Task } from "./planning";
import type { Parcel } from "./purchases";

it("range ce qui arrive du plus proche au plus lointain, sans doublon ni passé", () => {
  const now = new Date(2026, 11, 28, 15, 0);
  const moment = (key: string, day: string, time: string | null, end: string | null = null) => ({ key, title: key, day, time, end, place: null }) as unknown as Moment;
  const task = (title: string, kind: string, day: string | null, time: string | null = null, done = false) => ({ title, kind, day, time, done, keys: [title] }) as unknown as Task;
  const parcel = (name: string, state: string, day: string | null, received = false) => ({ name, ids: [name], state, day, received }) as unknown as Parcel;
  const list = ahead(
    {
      moments: [moment("fini", "2026-12-28", "09:00", "10:00"), moment("dentiste", "2026-12-29", "09:30")],
      tasks: [task("dentiste du mail", "appointment", "2026-12-29", "09:30"), task("facture", "payment", "2026-12-30"), task("payé", "payment", "2026-12-30", null, true), task("sans date", "other", null)],
      parcels: [parcel("Fnac", "pickup", null), parcel("Reçu", "arriving", "2026-12-29", true), parcel("Zalando", "arriving", "2026-12-28")],
    },
    now,
  );
  expect(list.map((a) => [a.title, a.when])).toEqual([
    ["Fnac, à retirer", "aujourd’hui"],
    ["Zalando", "aujourd’hui"],
    ["dentiste", "demain, 9 h 30"],
    ["facture", "mercredi"],
  ]);
});
