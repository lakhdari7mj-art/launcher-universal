import type { ComponentProps, CSSProperties } from "react";

import { spans, type Size } from "@/lib/grid";
import { cn } from "@/lib/utils";

/** La grille de l'app. `columns` : la place prise par ce groupe, quand il ne fait pas toute la largeur. */
export const Board = ({ columns, className, style, ...props }: ComponentProps<"div"> & { columns?: number }) => (
  <div className={cn("board", className)} style={{ ...(columns && { "--cols": columns }), ...style } as CSSProperties} {...props} />
);

/** Une case. Ce qu'elle contient la remplit et fait défiler ce qui dépasse. */
export function Cell({ size, className, style, ...props }: ComponentProps<"div"> & { size: Size }) {
  const { width, half } = spans(size);
  return <div data-size={size} className={cn("cell @container/tile", className)} style={{ "--w": width, "--h": half, ...style } as CSSProperties} {...props} />;
}

/** Une colonne de cartes, alignée sur la même grille. Un écran très large en met plusieurs côte à côte. */
export const Band = ({ columns, className, style, ...props }: ComponentProps<"div"> & { columns: number }) => (
  <div className={cn("flex min-h-0 min-w-0 flex-col gap-(--gap)", className)} style={{ "--cols": columns, gridColumn: `span ${columns}`, ...style } as CSSProperties} {...props} />
);
