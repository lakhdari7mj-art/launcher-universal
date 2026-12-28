import { cn } from "@/lib/utils";

/** Le dessin d'un interrupteur. Le bouton qui le contient porte le rôle et l'état. */
export function SwitchMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative block h-5 w-9 shrink-0 rounded-full p-0.5 transition-[background-color,box-shadow] duration-200 ease-out",
        on ? "bg-[rgb(var(--accent-rgb)/0.38)] shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.5)]" : "bg-white/10 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]",
        className,
      )}
    >
      <span
        className={cn(
          "block size-4 rounded-full shadow-[0_2px_6px_rgb(0_0_0/0.45)] transition-[translate,background-color] duration-200 ease-out",
          on ? "translate-x-4 bg-(--accent-color)" : "bg-foreground/65",
        )}
      />
    </span>
  );
}
