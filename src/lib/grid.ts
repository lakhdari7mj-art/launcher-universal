import { useSyncExternalStore } from "react";

/** Les largeurs de fenêtre où le nombre de colonnes change. Les mêmes que `--cols` dans `index.css`. */
const STEPS: [from: number, columns: number][] = [
  [4400, 24],
  [3100, 16],
  [2200, 12],
  [1060, 6],
  [680, 4],
  [0, 2],
];
export const columnsFor = (width: number) => STEPS.find(([from]) => width >= from)![1];

const onChange = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};
/** Le nombre de colonnes de la page. À réserver à ce que le style seul ne sait pas faire. */
export const useColumns = () => useSyncExternalStore(onChange, () => columnsFor(window.innerWidth));

/** Les formats permis, en colonnes × cases. Une carte prend l'un d'eux, jamais une taille à elle. */
export type Size = "1x1" | "2x1" | "4x1" | "2x2" | "4x2" | "6x2" | "4x4" | "2x½";

export const spans = (size: Size) => {
  const [width, height] = size.split("x");
  return { width: Number(width), half: height === "½" ? 1 : Number(height) * 2 };
};

/** Pour chaque carte, ses largeurs possibles, de la plus petite à la plus grande : choisit celles qui remplissent la ligne sans trou.
    `edge` : une colonne où une carte doit si possible finir, pour s'aligner sur les cartes du dessous. */
export function fill(options: number[][], columns: number, edge?: number): number[] {
  let best: { widths: number[]; hole: number; total: number; widest: number; off: number } | null = null;
  const walk = (i: number, widths: number[]) => {
    if (i === options.length) {
      const total = widths.reduce((sum, w) => sum + w, 0);
      const hole = (columns - (total % columns)) % columns;
      const next = { widths, hole, total, widest: Math.max(...widths), off: edge && !widths.some((_, n) => widths.slice(0, n + 1).reduce((sum, w) => sum + w, 0) === edge) ? 1 : 0 };
      // Pas de trou d'abord, puis le moins de place, puis des tailles proches.
      const better = best && (hole - best.hole || next.off - best.off || total - best.total || next.widest - best.widest);
      if (better === null || better < 0) best = next;
      return;
    }
    for (const w of options[i]) if (w <= columns || w === options[i][0]) walk(i + 1, [...widths, w]);
  };
  walk(0, []);
  return best!.widths;
}
