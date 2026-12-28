import { motion } from "motion/react";
import type * as React from "react";

import { cn } from "@/lib/utils";

/** Le fond de l'élément choisi : il glisse d'un élément à l'autre au lieu de sauter. */
export function Glider({
  group,
  radius,
  className,
  style,
}: {
  group: string;
  radius: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <motion.span
      aria-hidden
      layoutId={group}
      className={cn("absolute inset-0", className)}
      style={{ borderRadius: radius, ...style }}
      transition={{ type: "spring", bounce: 0, duration: 0.3 }}
    />
  );
}
