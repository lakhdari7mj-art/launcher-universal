import { cn } from "@/lib/utils";

const COLORS = ["#ffa8b8", "#ffd98a", "#9fe0b4", "#8fd3f0", "#b9b6ff", "#f5a9d0"];

/** L'initiale de l'expéditeur, toujours de la même couleur. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const color = COLORS[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % COLORS.length];
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0].toUpperCase() ?? "?";
  return (
    <span
      aria-hidden
      style={{ background: color }}
      className={cn("grid size-10 shrink-0 place-items-center rounded-full font-heading text-lg font-semibold text-[#12191d]", className)}
    >
      {letter}
    </span>
  );
}
