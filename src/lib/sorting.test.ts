import { expect, it } from "vitest";

import { byDeadline, categoryOf, isOver, isSettled, type Mail, type Note } from "./mails";
import { formatDay, formatDeadline, obvious, writtenDay } from "./sorting";

const mail = (address: string, subject: string, more: Partial<Mail> = {}): Mail => ({
  id: subject, address, subject, from: "", body: "", html: null, link: "", date: 0, unread: false, list: false, ad: false, ...more,
}); // prettier-ignore

it("trie sans IA ce qui est évident", () => {
  const cases: [string, string, Partial<Mail>, ReturnType<typeof obvious>][] = [
    ["lina@gmail.com", "Ton colis est arrivé chez moi", {}, "personal"],
    ["noreply@example.com", "Votre facture de décembre est disponible", { list: true }, "purchases"],
    ["suivi@notif.colissimo.fr", "Bonne nouvelle", {}, "deliveries"],
    ["no-reply@example.com", "Votre commande a été expédiée", {}, "deliveries"],
    ["no-reply@accounts.example.com", "Nouvelle connexion depuis Windows", {}, "security"],
    ["noreply@steampowered.com", "Merci pour votre achat", {}, "purchases"],
    ["noreply@steampowered.com", "Un jeu de votre liste est à -50 %", { list: true }, "games"],
    ["info@example.com", "Livraison offerte sur votre commande", { list: true }, "news"],
    ["info@example.com", "Votre facture mode de l'hiver", { ad: true }, "news"],
    ["lettre@example.com", "Cinq idées de lecture", { list: true }, "news"],
    ["accueil@example.com", "Rappel de rendez-vous", {}, null],
    ["accueil@example.com", "Le livre de cuisine", {}, null],
    ["x@notgmail.com", "Salut", {}, null],
  ];
  for (const [address, subject, more, expected] of cases) expect(obvious(mail(address, subject, more)), subject).toBe(expected);
});

it("suit d'abord le choix de la personne, puis les règles, puis l'IA", () => {
  const note = { category: "games" } as Note;
  const bill = mail("Compta@example.com", "Votre facture");
  expect(categoryOf(bill, {}, { [bill.id]: note })).toBe("purchases");
  expect(categoryOf(bill, { "compta@example.com": "other" }, {})).toBe("other");
  const unknown = mail("a@example.com", "Bonjour");
  expect(categoryOf(unknown, {}, { [unknown.id]: note })).toBe("games");
  expect(categoryOf(unknown, {}, {})).toBeNull();
  expect(categoryOf(mail("constructor", "Bonjour"), {}, {})).toBeNull();
});

it("met l'échéance la plus proche en premier", () => {
  const mails = [mail("", "sans", { date: 9 }), mail("", "loin", { date: 8 }), mail("", "proche")];
  const notes = { loin: { deadline: "2027-01-05" } as Note, proche: { deadline: "2026-12-28" } as Note };
  expect(byDeadline(mails, notes).map((m) => m.id)).toEqual(["proche", "loin", "sans"]);
});

it("dit les échéances simplement", () => {
  const now = new Date(2026, 11, 27, 23);
  expect(formatDeadline("2026-12-27", now)).toBe("Pour aujourd’hui");
  expect(formatDeadline("2026-12-28", now)).toBe("Pour demain");
  expect(formatDeadline("2026-12-31", now)).toBe("Pour jeudi");
  expect(formatDeadline("2027-01-05", now)).toBe("Avant le 5 janvier");
  expect(formatDeadline("2026-12-20", now)).toBe("Date passée");
  expect(formatDay("2026-12-29", now)).toMatchObject({ text: "mardi", soon: true, past: false });
});

it("retire un rendez-vous passé, pas une facture en retard", () => {
  const now = new Date(2026, 11, 28, 12);
  const received = mail("a@example.com", "Rappel", { date: new Date(2026, 11, 22).getTime() / 1000 });
  const over = (more: Partial<Note>) => isOver(received, { summary: "", action: "Venir", reason: null, deadline: null, amount: null, date: null, ...more } as Note, now);
  expect(over({ date: "2026-12-24" })).toBe(true);
  expect(over({ date: "2026-12-28" })).toBe(false);
  expect(over({ date: "2026-12-20", deadline: "2026-12-30" })).toBe(false);
  expect(over({ amount: "29,99 €", deadline: "2026-12-24" })).toBe(false);
  expect(over({ reason: "Rappel pour ton rendez-vous du 24 décembre à 13h00." })).toBe(true);
  expect(over({ summary: "Commandé le 24 décembre, rendez-vous le 4 janvier." })).toBe(false);
  expect(over({})).toBe(false);
  expect(writtenDay("le 1er janvier", new Date(2026, 11, 30))).toBe("2027-01-01");
});

it("retire ce qu'un autre mail dit payé ou livré", () => {
  const bill = mail("a@example.com", "Facture");
  const note = (more: Partial<Note>) => ({ summary: "", action: "Payer", reason: null, deadline: null, amount: "10 €", date: null, payment: "due", tasks: [], ...more }) as Note;
  const none = { arrived: new Set<string>(), paid: new Set<string>() };
  expect(isSettled(bill, note({}), { ...none, paid: new Set([bill.id]) }, new Date(0))).toBe(true);
  expect(isSettled(bill, note({ payment: null, delivery: "pickup" }), { ...none, arrived: new Set([bill.id]) }, new Date(0))).toBe(true);
  expect(isSettled(bill, note({}), none, new Date(0))).toBe(false);
});
