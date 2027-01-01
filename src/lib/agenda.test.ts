import { expect, it } from "vitest";

import { readCalendar } from "./agenda";

const now = new Date(2026, 11, 28, 12);
const calendar = (...events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//FR", ...events.flatMap((e) => ["BEGIN:VEVENT", ...e.split("\n"), "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const read = async (...events: string[]) => (await readCalendar(calendar(...events), now)).map(({ title, day, time, end }) => [title, day, time, end]);

it("lit un événement, une journée entière et des vacances", async () => {
  expect(
    await read(
      "UID:a\nSUMMARY:Réunion\nDTSTART:20261229T100000\nDTEND:20261229T113000",
      "UID:b\nSUMMARY:Anniversaire\nDTSTART;VALUE=DATE:20261230\nDTEND;VALUE=DATE:20261231",
      "UID:c\nSUMMARY:Vacances\nDTSTART;VALUE=DATE:20261226\nDTEND;VALUE=DATE:20261230",
      "UID:d\nSUMMARY:Hier\nDTSTART;VALUE=DATE:20261227\nDTEND;VALUE=DATE:20261228",
      "UID:e\nSUMMARY:Annulé\nSTATUS:CANCELLED\nDTSTART:20261229T100000",
    ),
  ).toEqual([
    ["Vacances", "2026-12-28", null, null],
    ["Vacances", "2026-12-29", null, null],
    ["Réunion", "2026-12-29", "10:00", "11:30"],
    ["Anniversaire", "2026-12-30", null, null],
  ]);
});

it("déroule ce qui se répète, avec ses exceptions", async () => {
  const moments = await read(
    "UID:s\nSUMMARY:Sport\nDTSTART:20240101T180000\nDTEND:20240101T190000\nRRULE:FREQ=WEEKLY;BYDAY=MO\nEXDATE:20270104T180000",
    "UID:s\nRECURRENCE-ID:20270111T180000\nSUMMARY:Sport décalé\nDTSTART:20270112T200000\nDTEND:20270112T210000",
  );
  expect(moments.slice(0, 3)).toEqual([
    ["Sport", "2026-12-28", "18:00", "19:00"],
    ["Sport décalé", "2027-01-12", "20:00", "21:00"],
    ["Sport", "2027-01-18", "18:00", "19:00"],
  ]);
});

it("lit aussi les mois passés quand on les demande", async () => {
  const text = calendar("UID:a\nSUMMARY:Novembre\nDTSTART:20261110T100000\nDTEND:20261110T110000", "UID:b\nSUMMARY:Sport\nDTSTART:20200106T180000\nRRULE:FREQ=MONTHLY;BYMONTHDAY=6");
  const moments = await readCalendar(text, now, new Date(2026, 10, 1), new Date(2027, 1, 1));
  expect(moments.map((m) => m.day)).toEqual(["2026-11-06", "2026-11-10", "2026-12-06", "2027-01-06"]);
});
