import { motion, useMotionTemplate, useMotionValue, type HTMLMotionProps } from "motion/react";
import { useContext } from "react";

import { Running } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Adapté de Magic Card (Magic UI, licence MIT) : la lumière suit la souris, sur une surface de verre. */
export function MagicCard({
  className,
  children,
  size = 320,
  ...props
}: Omit<HTMLMotionProps<"section">, "children"> & { children?: React.ReactNode; size?: number }) {
  const running = useContext(Running);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const glow = useMotionTemplate`radial-gradient(${size}px circle at ${x}px ${y}px, rgb(var(--accent-rgb) / 0.085), transparent)`;
  const edge = useMotionTemplate`radial-gradient(${size}px circle at ${x}px ${y}px, rgb(var(--accent-rgb) / 0.42), transparent) border-box`;
  const light = "pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-250 [@media(hover:hover)_and_(pointer:fine)]:group-hover/card:opacity-100";
  return (
    <motion.section
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - box.left);
        y.set(e.clientY - box.top);
      }}
      className={cn("group/card relative", className)}
      {...props}
    >
      {running && (
        <>
          <motion.div aria-hidden className={light} style={{ background: glow }} />
          <motion.div
            aria-hidden
            className={cn(
              light,
              "border border-transparent mask-[linear-gradient(#000,#000),linear-gradient(#000,#000)] mask-exclude [mask-clip:padding-box,border-box]",
            )}
            style={{ background: edge }}
          />
        </>
      )}
      {children}
    </motion.section>
  );
}
