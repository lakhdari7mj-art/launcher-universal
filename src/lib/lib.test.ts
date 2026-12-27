import { describe, expect, it } from "vitest";

import { formatDealEnd, formatLastPlayed, formatMailDate, formatPlaytime, formatSize, normalize } from "./format";
import { mergeGames, type Game } from "./library";
import { mailLink, splitLinks } from "./mail-html";
import { byImportance, type Mail } from "./mails";

const at = (text: string) => new Date(text).getTime() / 1000;

describe("format", () => {
  const now = new Date("2026-12-27T12:00:00");
  it("dit quand on a joué", () => {
    expect(formatLastPlayed(null, now)).toBe("Pas encore de partie connue");
    expect(formatLastPlayed(at("2026-12-27T00:10:00"), now)).toBe("Dernière partie aujourd’hui");
    expect(formatLastPlayed(at("2026-12-26T23:50:00"), now)).toBe("Dernière partie hier");
    expect(formatLastPlayed(at("2026-12-24T10:00:00"), now)).toBe("Dernière partie jeudi");
    expect(formatLastPlayed(at("2026-12-09T10:00:00"), now)).toBe("Dernière partie le 9 décembre");
    expect(formatLastPlayed(at("2025-12-09T10:00:00"), now)).toBe("Dernière partie le 9 décembre 2025");
  });
  it("écrit les tailles et les durées", () => {
    expect(formatSize(84 * 1024 ** 3)).toBe("84 Go");
    expect(formatSize(1.5 * 1024 ** 3)).toBe("1,5 Go");
    expect(formatSize(2 * 1024 ** 4)).toBe("2 To");
    expect(formatSize(300 * 1024 ** 2)).toBe("300 Mo");
    expect(formatPlaytime(45)).toBe("45 min");
    expect(formatPlaytime(125)).toBe("2 h");
  });
  it("date les mails et les promos", () => {
    expect(formatMailDate(at("2026-12-27T09:05:00"), now)).toBe("09:05");
    expect(formatMailDate(at("2026-12-26T09:05:00"), now)).toBe("hier");
    expect(formatMailDate(at("2026-12-09T09:05:00"), now)).toBe("9 décembre");
    expect(formatDealEnd(at("2026-12-27T19:00:00"), now)).toBe("Finit aujourd’hui");
    expect(formatDealEnd(at("2026-12-28T09:00:00"), now)).toBe("Finit demain");
    expect(formatDealEnd(at("2026-12-31T09:00:00"), now)).toBe("Encore 4 jours");
  });
  it("ignore les accents dans la recherche", () => expect(normalize(" Pixel Plongée")).toBe("pixel plongee"));
});

it("place en premier le jeu lancé depuis l'app", () => {
  const game = (id: string, lastPlayed: number | null): Game => ({ id, name: id, store: "Xbox", sizeBytes: null, lastPlayed, playtimeMinutes: null, drive: "C:" });
  const merged = mergeGames([game("a", 50), game("b", null), game("c", null)], { b: 90 }, { c: { bytes: 7, at: 0 } });
  expect(merged.map((g) => g.id)).toEqual(["b", "a", "c"]);
  expect(merged[2].sizeBytes).toBe(7);
});

it("montre d'abord les mails qui demandent une action", () => {
  const mail = (id: string, date: number, unread: boolean): Mail => ({ id, date, unread, from: "", subject: "", address: "", body: "", html: null, link: "" });
  const sorted = byImportance([mail("lu", 9, false), mail("non lu", 5, true), mail("action", 1, false)], { action: { summary: "", action: "Répondre" } });
  expect(sorted.map((m) => m.id)).toEqual(["action", "non lu", "lu"]);
});

it("rend cliquables les adresses des mails", () => {
  expect(splitLinks("Voir https://example.com/a?b=1. Merci")).toEqual([
    { text: "Voir ", link: false },
    { text: "https://example.com/a?b=1", link: true },
    { text: ". Merci", link: false },
  ]);
  expect(mailLink("https://example.com")).toBe("https://example.com");
  expect(mailLink("mailto:a@example.com?subject=x")).toBe("https://mail.google.com/mail/?view=cm&fs=1&to=a%40example.com");
  expect(mailLink("javascript:alert(1)")).toBeNull();
  expect(mailLink("file:///C:/a.exe")).toBeNull();
});
