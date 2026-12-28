import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig, type HTMLMotionProps } from "motion/react";
import { useRef, type ReactNode } from "react";

import { Scene, SCENE_MS, type SceneKind } from "@/components/effects/scene";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const SLIDE = { duration: 0.3, ease: [0.23, 1, 0.32, 1] } as const;
/** La scène se joue, puis la carte glisse. */
const SETTLE = { duration: SCENE_MS / 1000 + 0.25, times: [0, SCENE_MS / (SCENE_MS + 250), 1], ease: "easeInOut" as const };

/** Une ligne qui se valide. `settling` : elle vient d'être cochée et s'en va, l'app a déjà tout noté. */
export function useSettle() {
  const present = useIsPresent();
  const ticked = useRef(false);
  return {
    settling: !present && ticked.current,
    /** À appeler quand la personne coche, `false` quand elle remet la ligne à faire. */
    mark: (isDone: boolean) => {
      ticked.current = isDone;
    },
  };
}

/** Une liste dont les lignes validées s'en vont en douceur. Chaque enfant a sa clé. */
export const SettleList = ({ children }: { children: ReactNode }) => (
  <AnimatePresence initial={false} propagate>
    {children}
  </AnimatePresence>
);

type RowProps = HTMLMotionProps<"li"> & { settling: boolean; scene: SceneKind; children: ReactNode };

/** Les autres lignes referment l'espace quand celle-ci est partie. */
export function SettleRow({ settling, scene, className, children, ...props }: RowProps) {
  const still = useReducedMotionConfig();
  const present = useIsPresent();
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={settling && !still ? { opacity: [1, 1, 0], x: [0, 0, 32], transition: SETTLE } : { opacity: 0, transition: { duration: 0.14 } }}
      transition={SLIDE}
      className={cn("relative", settling && "pointer-events-none", className)}
      {...props}
    >
      {children}
      {settling && !still && <Scene kind={scene} leaves={!present} />}
      {settling && <span aria-hidden className="settle-glow" />}
    </motion.li>
  );
}

/** Une section vide attend que sa dernière ligne soit partie. */
export const settled = (still: boolean | null) => ({ opacity: 0, transition: still ? { duration: 0.14 } : { delay: SETTLE.duration, duration: 0.18 } });

/** La coche. `drawn` : elle se trace, au lieu d'être déjà là. */
export const Tick = ({ drawn, className }: { drawn?: boolean; className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 12.5l4.6 4.6L19 7.5" pathLength="1" className={drawn ? "tick-draw" : undefined} />
  </svg>
);

/** Quelques secondes pour revenir en arrière. */
export const offerUndo = (title: string, detail: string, undo: () => void) =>
  toast(title, { detail, tone: "success", duration: 6000, action: { label: "Annuler", run: undo } });
