import { describe, expect, it } from "vitest";

import { formatLastPlayed, formatPlaytime, formatSize, normalize } from "./format";
import { mergeGames, type Game } from "./library";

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
  it("ignore les accents dans la recherche", () => expect(normalize(" Pixel Plongée")).toBe("pixel plongee"));
});

it("place en premier le jeu lancé depuis l'app", () => {
  const game = (id: string, lastPlayed: number | null): Game => ({ id, name: id, store: "Xbox", sizeBytes: null, lastPlayed, playtimeMinutes: null, drive: "C:" });
  const merged = mergeGames([game("a", 50), game("b", null), game("c", null)], { b: 90 }, { c: { bytes: 7, at: 0 } });
  expect(merged.map((g) => g.id)).toEqual(["b", "a", "c"]);
  expect(merged[2].sizeBytes).toBe(7);
});
