import { motion } from "motion/react";

import { cn } from "@/lib/utils";

/** Le fond de l'élément choisi : il glisse d'un élément à l'autre au lieu de sauter. */
export function Glider({ group, radius, className }: { group: string; radius: number; className?: string }) {
  return (
    <motion.span
      aria-hidden
      layoutId={group}
      className={cn("absolute inset-0", className)}
      style={{ borderRadius: radius }}
      transition={{ type: "spring", bounce: 0, duration: 0.35 }}
    />
  );
}
