import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import logo from "@/everdock-icon.png";

type StartupSplashProps = {
  open: boolean;
  onDone: () => void;
};

/**
 * Animation d'ouverture Everdock : lévitation fluide de l'icône haute définition,
 * reflet lumineux sur le verre, apparition du nom « EVERDOCK », puis fondu vers le bureau.
 */
export function StartupSplash({ open, onDone }: StartupSplashProps) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(document.documentElement.classList.contains("still"));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const duration = reduced ? 380 : 1550;
    const id = window.setTimeout(onDone, duration);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        onDone();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, reduced, onDone]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="presentation"
          onClick={onDone}
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: reduced ? 1 : 1.025 }}
          transition={{ duration: reduced ? 0.2 : 0.42, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-[120] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#050811]"
        >
          {/* Halo ambiant bi-ton (cyan / indigo) qui respire derrière l'icône */}
          <motion.div
            aria-hidden
            initial={{ opacity: 0, scale: 0.78 }}
            animate={{ opacity: 1, scale: 1.08 }}
            transition={{ duration: reduced ? 0.22 : 1.15, ease: [0.23, 1, 0.32, 1] }}
            className="pointer-events-none absolute size-[520px] rounded-full"
            style={{
              background:
                "radial-gradient(closest-side, rgb(76 168 255 / 0.26), rgb(138 124 255 / 0.14) 44%, transparent 72%)",
            }}
          />

          <div className="relative flex flex-col items-center gap-7">
            {/* Icône haute définition en lévitation avec balayage spéculaire */}
            <motion.div
              initial={reduced ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 18, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reduced ? 0.2 : 0.65, ease: [0.23, 1, 0.32, 1] }}
              className="relative size-28 overflow-hidden rounded-[26px] shadow-[0_28px_70px_-14px_rgb(56_152_255/0.55),0_0_0_1px_rgb(255_255_255/0.16)]"
            >
              <img
                src={logo}
                alt="Everdock"
                draggable={false}
                className="size-full object-cover"
              />
              {!reduced && (
                <motion.span
                  aria-hidden
                  initial={{ x: "-135%", opacity: 0 }}
                  animate={{ x: "145%", opacity: [0, 0.75, 0] }}
                  transition={{ duration: 0.85, delay: 0.32, ease: [0.23, 1, 0.32, 1] }}
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-24 bg-linear-to-r from-transparent via-white/45 to-transparent"
                />
              )}
            </motion.div>

            {/* Nom Everdock + fine ligne d'horizon lumineuse */}
            <motion.div
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0.2 : 0.56, delay: reduced ? 0 : 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="flex flex-col items-center gap-2.5"
            >
              <span className="pl-[0.32em] text-[26px] font-medium tracking-[0.32em] text-white/95 uppercase">
                Everdock
              </span>
              <motion.span
                aria-hidden
                initial={reduced ? { opacity: 0.85, scaleX: 1 } : { opacity: 0, scaleX: 0.2 }}
                animate={{ opacity: 0.9, scaleX: 1 }}
                transition={{ duration: reduced ? 0.18 : 0.55, delay: reduced ? 0 : 0.42, ease: [0.23, 1, 0.32, 1] }}
                className="h-[2px] w-28 rounded-full bg-linear-to-r from-transparent via-[#7cc4ff] to-transparent shadow-[0_0_18px_2px_rgb(124_196_255/0.8)]"
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
