import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

type StartupSplashProps = {
  open: boolean;
  onDone: () => void;
};

/**
 * Animation d'ouverture Everdock : dessin lumineux du monogramme E-Dock,
 * apparition fluide du nom « EVERDOCK », puis fondu vers l'interface.
 * Cliquable ou interruptible (Échap / Espace) et respectueux du réglage d'animations.
 */
export function StartupSplash({ open, onDone }: StartupSplashProps) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(document.documentElement.classList.contains("still"));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const duration = reduced ? 420 : 1480;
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
          transition={{ duration: reduced ? 0.22 : 0.38, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-[120] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#060911]"
        >
          {/* Halo ambiant doux derrière l'emblème */}
          <motion.div
            aria-hidden
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduced ? 0.25 : 0.9, ease: [0.23, 1, 0.32, 1] }}
            className="pointer-events-none absolute size-[420px] rounded-full"
            style={{
              background:
                "radial-gradient(closest-side, rgb(124 196 255 / 0.2), rgb(92 224 184 / 0.08) 45%, transparent 72%)",
            }}
          />

          <div className="relative flex flex-col items-center gap-6">
            {/* Emblème vectoriel Everdock animé */}
            <motion.svg
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              viewBox="0 0 64 64"
              fill="none"
              className="size-24 drop-shadow-[0_12px_36px_rgb(96_184_255/0.35)]"
              initial={{ opacity: 0, scale: reduced ? 1 : 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reduced ? 0.2 : 0.45, ease: [0.23, 1, 0.32, 1] }}
            >
              <defs>
                <linearGradient id="splash-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#a5adff" />
                  <stop offset="48%" stopColor="#7cc4ff" />
                  <stop offset="100%" stopColor="#5ce0b8" />
                </linearGradient>
                <linearGradient id="splash-pill" x1="25" y1="26" x2="54" y2="38" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#8ab8ff" />
                  <stop offset="55%" stopColor="#6ed4e8" />
                  <stop offset="100%" stopColor="#5ce0b8" />
                </linearGradient>
                <filter id="splash-dot-glow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="1.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Courbe extérieure du E / Dock */}
              <motion.path
                d="M49 12.5H25.5C16.94 12.5 10 19.44 10 28V36C10 44.56 16.94 51.5 25.5 51.5H49"
                stroke="url(#splash-grad)"
                strokeWidth="10.5"
                strokeLinecap="round"
                initial={reduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: reduced ? 0.15 : 0.62, ease: [0.23, 1, 0.32, 1] }}
              />

              {/* Barre centrale flottante */}
              <motion.rect
                x="25.5"
                y="26.25"
                width="28.5"
                height="11.5"
                rx="5.75"
                fill="url(#splash-pill)"
                initial={reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: reduced ? 0.15 : 0.44, delay: reduced ? 0 : 0.24, ease: [0.23, 1, 0.32, 1] }}
              />

              {/* Étincelle IA lumineuse */}
              <motion.circle
                cx="48.25"
                cy="32"
                r="2.75"
                fill="#f5fffe"
                filter="url(#splash-dot-glow)"
                initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: reduced ? 0.15 : 0.34, delay: reduced ? 0 : 0.46, ease: [0.23, 1, 0.32, 1] }}
              />
            </motion.svg>

            {/* Nom de l'application */}
            <motion.div
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0.2 : 0.52, delay: reduced ? 0 : 0.32, ease: [0.23, 1, 0.32, 1] }}
              className="flex flex-col items-center gap-2"
            >
              <span className="text-[28px] font-medium tracking-[0.28em] text-white/95 uppercase pl-[0.28em]">
                Everdock
              </span>
              {/* Fine ligne lumineuse qui se déploie sous le nom */}
              <motion.span
                aria-hidden
                initial={reduced ? { opacity: 0.7, scaleX: 1 } : { opacity: 0, scaleX: 0.25 }}
                animate={{ opacity: 0.85, scaleX: 1 }}
                transition={{ duration: reduced ? 0.15 : 0.5, delay: reduced ? 0 : 0.52, ease: [0.23, 1, 0.32, 1] }}
                className="h-[2px] w-24 rounded-full bg-linear-to-r from-transparent via-[#7cc4ff] to-transparent shadow-[0_0_16px_rgb(124_196_255/0.75)]"
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
