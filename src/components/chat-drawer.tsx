import { useAuiState } from "@assistant-ui/react";
import { Blocks, Maximize2, Plus, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

import { ChatExperience, type ChatFactsInput, type ChatHands } from "@/components/chat-experience";
import { Button } from "@/components/ui/button";
import { useSkills } from "@/lib/skills";
import { toast } from "@/lib/toast";

type DrawerProps = ChatHands & {
  open: boolean;
  facts: ChatFactsInput;
  onClose: () => void;
  onExpand: () => void;
  onOpenSkills: () => void;
};

/**
 * Tiroir latéral rapide du Chat IA (Ctrl+J), accessible depuis n'importe quel onglet.
 * Courbe iOS/drawer (`--ease-drawer`), sortie plus vive que l'entrée.
 */
export function ChatDrawer({ open, chat, ollama, run, timer, onOpenGame, onOpenMail, onOpenTab, facts, onClose, onExpand, onOpenSkills }: DrawerProps) {
  const started = useAuiState((s) => s.thread.messages.length > 0);
  const { enabledCount, totalCount } = useSkills();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="chat-drawer-backdrop"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={onClose}
            className="fixed inset-x-0 top-12 bottom-0 z-40 bg-black/55 backdrop-blur-[2px]"
          />
          <motion.aside
            key="chat-drawer-panel"
            role="dialog"
            aria-label="Chat IA rapide"
            data-section="chat"
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            className="fixed top-14 right-4 bottom-5 z-50 flex w-[min(460px,calc(100vw-4rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0e18]/[0.98] shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_32px_90px_-18px_rgb(0_0_0/0.96)] backdrop-blur-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles aria-hidden strokeWidth={1.8} className="size-4 shrink-0 text-[#9da8ff]" />
                <h2 className="text-sm font-semibold tracking-tight text-white">Everdock IA</h2>
                <span aria-hidden className="text-xs text-white/30">·</span>
                <span className="truncate font-mono text-xs text-white/50">{ollama.status.activeModel}</span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 rounded-lg px-2 text-xs text-foreground/80 hover:text-foreground"
                  aria-label="Ouvrir le panneau Skills"
                  title="Gérer les skills PC"
                  onClick={onOpenSkills}
                >
                  <Blocks className="size-3.5! text-[#9da8ff]" />
                  <span className="tabular-nums">
                    {enabledCount}/{totalCount}
                  </span>
                </Button>
                {started && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 rounded-lg"
                    aria-label="Nouvelle conversation"
                    title="Nouvelle conversation"
                    onClick={() => {
                      chat.newSession();
                      toast("Nouvelle conversation prête", { tone: "accent" });
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-lg"
                  aria-label="Ouvrir le Chat IA en plein écran"
                  title="Ouvrir en plein écran"
                  onClick={onExpand}
                >
                  <Maximize2 className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-lg"
                  aria-label="Fermer le tiroir Chat IA"
                  title="Fermer (Échap)"
                  onClick={onClose}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </header>

            <ChatExperience
              mode="drawer"
              chat={chat}
              ollama={ollama}
              run={run}
              timer={timer}
              onOpenGame={onOpenGame}
              onOpenMail={onOpenMail}
              onOpenTab={onOpenTab}
              facts={facts}
            />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
