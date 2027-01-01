import { brandNamed, brandOf } from "@/lib/brands";
import { cn } from "@/lib/utils";

const COLORS = ["#ffa8b8", "#ffd98a", "#9fe0b4", "#8fd3f0", "#b9b6ff", "#f5a9d0"];

/** Un logo reste lisible sur sa couleur, claire ou foncée. */
function ink(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 165 ? "#0b0f12" : "#ffffff";
}

/**
 * Le logo de la marque si l'app le connaît, sinon l'initiale, toujours de la même couleur.
 * `address` : le mail de l'expéditeur. `trusted` : le nom vient de la personne, il suffit.
 */
export function Avatar({ name, address, trusted, className }: { name: string; address?: string; trusted?: boolean; className?: string }) {
  const brand = (address && brandOf(address)) || (trusted ? brandNamed(name) : null);
  if (brand)
    return (
      <span
        aria-hidden
        style={{ background: brand.color, color: ink(brand.color) }}
        className={cn("grid size-10 shrink-0 place-items-center rounded-[30%] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]", className)}
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-[58%]">
          <path d={brand.path} />
        </svg>
      </span>
    );
  const color = COLORS[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % COLORS.length];
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0].toUpperCase() ?? "?";
  return (
    <span aria-hidden style={{ background: color }} className={cn("grid size-10 shrink-0 place-items-center rounded-full text-lg font-medium text-[#12191d]", className)}>
      {letter}
    </span>
  );
}
