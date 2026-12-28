import { cn } from "@/lib/utils";

/** Le dessin d'un interrupteur. Le bouton qui le contient porte le rôle et l'état. */
export function SwitchMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("relative block h-3.5 w-8 shrink-0 rounded-full bg-black/55", className)}>
      <span
        className={cn(
          "absolute -top-0.5 left-0 size-4.5 rounded-full shadow-[0_2px_6px_rgb(0_0_0/0.5)] transition-[translate,background-color] duration-200 ease-out",
          on ? "translate-x-3.5 bg-live" : "bg-[#9fb0c6]",
        )}
      />
    </span>
  );
}
