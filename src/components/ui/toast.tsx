import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { dismissToast, useToasts, type ToastTone } from "@/lib/toast";
import { cn } from "@/lib/utils";

const ICONS: Record<ToastTone, { Icon: typeof Info; color: string }> = {
  accent: { Icon: Info, color: "text-(--accent-color)" },
  success: { Icon: CheckCircle2, color: "text-[#5ce0b8]" },
  warning: { Icon: AlertTriangle, color: "text-[#f8c96b]" },
  error: { Icon: XCircle, color: "text-destructive" },
};

export function ToastHost() {
  const items = useToasts();
  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-6 in-data-[section=home]:bottom-28 left-1/2 z-70 flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center gap-2.5"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {items.map((item) => {
          const { Icon, color } = ICONS[item.tone];
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-white/12 bg-[#141821]/95 px-4 py-3 shadow-[0_18px_40px_-14px_rgb(0_0_0/0.85),inset_0_1px_0_rgb(255_255_255/0.08)]"
            >
              <Icon aria-hidden strokeWidth={1.8} className={cn("mt-0.5 size-4.5 shrink-0", color)} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-foreground">{item.title}</p>
                {item.detail && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{item.detail}</p>}
              </div>
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.run();
                    dismissToast(item.id);
                  }}
                  className="press -my-1 h-8 shrink-0 cursor-pointer rounded-lg bg-white/10 px-3 text-sm font-medium outline-none hover:bg-white/16 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Fermer la notification"
                onClick={() => dismissToast(item.id)}
                className="press -mt-1 -mr-1.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-white/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
