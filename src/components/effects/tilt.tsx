import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useContext } from "react";

import { Running } from "@/lib/motion";

const SPRING = { stiffness: 260, damping: 26, mass: 0.6 };

/** La carte s'incline vers la souris, puis revient à plat. */
export function Tilt({ children, className, degrees = 7 }: { children: React.ReactNode; className?: string; degrees?: number }) {
  const running = useContext(Running);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-degrees, degrees]), SPRING);
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [degrees, -degrees]), SPRING);
  return (
    <motion.div
      className={className}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (!running) return;
        const box = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - box.left) / box.width - 0.5);
        y.set((e.clientY - box.top) / box.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}
