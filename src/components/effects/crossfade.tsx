import { AnimatePresence, motion } from "motion/react";

import { cn } from "@/lib/utils";

/** Le nouveau contenu apparaît par-dessus l'ancien, qui reste dessous le temps du fondu. */
export function Crossfade({ id, children, className, zoom = false }: { id: string; children: React.ReactNode; className?: string; zoom?: boolean }) {
  return (
    <AnimatePresence>
      <motion.div
        key={id}
        className={cn("absolute inset-0", className)}
        initial={{ opacity: 0, scale: zoom ? 1.05 : 1 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0.99 }}
        transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
