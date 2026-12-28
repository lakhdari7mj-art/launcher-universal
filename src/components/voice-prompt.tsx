import { ArrowUp, Mic, MicOff, RotateCcw, Sparkles, Square, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { load, store } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { useVoice } from "@/lib/voice";

type VoicePromptProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
};

const AUTO_SEND_MS = 1000;

/**
 * Superposition flottante de dictée vocale (Alt+V ou Ctrl+Maj+Espace).
 * Orbe lumineux réactif à la voix + 9 barres audio animées sur le GPU + envoi auto annulable.
 */
export function VoicePrompt({ open, onClose, onSubmit }: VoicePromptProps) {
  const [autoSend, setAutoSend] = useState(() => load("voice-autosend", true));
  const [draft, setDraft] = useState("");
  const [countdown, setCountdown] = useState(false);
  const timerRef = useRef(0);
  const autoSendRef = useRef(autoSend);
  autoSendRef.current = autoSend;

  const clearCountdown = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
    setCountdown(false);
  }, []);

  const commit = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      clearCountdown();
      onClose();
      onSubmit(clean);
    },
    [clearCountdown, onClose, onSubmit],
  );

  const voice = useVoice({
    onComplete: (spoken) => {
      setDraft(spoken);
      if (autoSendRef.current && spoken.trim()) {
        setCountdown(true);
        timerRef.current = window.setTimeout(() => {
          commit(spoken);
        }, AUTO_SEND_MS);
      }
    },
  });

  // Démarre l'écoute dès l'ouverture et libère le micro à la fermeture.
  useEffect(() => {
    if (open) {
      setDraft("");
      clearCountdown();
      voice.start();
    } else {
      clearCountdown();
      voice.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Synchronise le champ modifiable avec le flux vocal en direct.
  useEffect(() => {
    if (voice.transcript) setDraft(voice.transcript);
  }, [voice.transcript]);

  // Raccourcis internes quand la fenêtre vocale est ouverte.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        clearCountdown();
        voice.cancel();
        onClose();
      } else if (e.key === "Enter" && !e.shiftKey) {
        const text = (voice.listening ? voice.transcript : draft).trim();
        if (text) {
          e.preventDefault();
          voice.cancel();
          commit(text);
        }
      } else if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        clearCountdown();
        if (voice.listening) voice.stop();
        else voice.start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, voice, draft, clearCountdown, commit, onClose]);

  const toggleAutoSend = () => {
    const next = !autoSend;
    setAutoSend(next);
    store("voice-autosend", next);
    if (!next) clearCountdown();
  };

  const shownText = voice.listening ? voice.transcript : draft;
  const haloScale = 1 + voice.volume * 0.42;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="voice-backdrop"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={() => {
              clearCountdown();
              voice.cancel();
              onClose();
            }}
            className="fixed inset-x-0 top-12 bottom-0 z-70 bg-black/55"
          />

          <motion.section
            key="voice-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Prompt vocal Everdock IA"
            data-section="chat"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="glass fixed bottom-7 left-1/2 z-80 flex w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-3xl border border-white/14 bg-[#101420]/98 shadow-[0_32px_90px_-18px_rgb(0_0_0/0.95),0_0_48px_-16px_rgb(144_156_255/0.35)]"
          >
            {/* Barre de compte à rebours d'envoi automatique */}
            <div aria-hidden className="h-1 w-full bg-white/[0.04]">
              {countdown && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_SEND_MS / 1000, ease: "linear" }}
                  style={{ transformOrigin: "left" }}
                  className="h-full w-full bg-linear-to-r from-[#9da8ff] via-[#7cc4ff] to-[#5ce0b8]"
                />
              )}
            </div>

            <div className="flex flex-col gap-5 px-6 pt-5 pb-4">
              {/* En-tête */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
                      voice.listening
                        ? "bg-[rgb(144_156_255/0.18)] text-[#d4d9ff] ring-[rgb(144_156_255/0.38)]"
                        : countdown
                          ? "bg-[rgb(76_214_174/0.16)] text-[#8ef0d2] ring-[rgb(76_214_174/0.35)]"
                          : "bg-white/[0.06] text-foreground/80 ring-white/10",
                    )}
                  >
                    <Sparkles aria-hidden className="size-3.5" />
                    {voice.listening
                      ? "À l’écoute…"
                      : countdown
                        ? "Envoi automatique…"
                        : voice.error
                          ? "Micro indisponible"
                          : "Prêt à envoyer"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSend}
                    onClick={toggleAutoSend}
                    className={cn(
                      "press flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium ring-1 ring-inset outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      autoSend
                        ? "bg-[rgb(76_214_174/0.14)] text-[#8ef0d2] ring-[rgb(76_214_174/0.3)]"
                        : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:text-foreground",
                    )}
                  >
                    <span className={cn("size-1.5 rounded-full", autoSend ? "bg-[#5ce0b8]" : "bg-white/30")} />
                    Envoi auto
                  </button>
                  <button
                    type="button"
                    aria-label="Fermer la dictée vocale"
                    onClick={() => {
                      clearCountdown();
                      voice.cancel();
                      onClose();
                    }}
                    className="press grid size-7.5 cursor-pointer place-items-center rounded-full text-muted-foreground outline-none hover:bg-white/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              {/* Orbe vocal + égaliseur 9 barres réactif à la voix */}
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => {
                    clearCountdown();
                    if (voice.listening) voice.stop();
                    else voice.start();
                  }}
                  aria-label={voice.listening ? "Arrêter l’écoute" : "Relancer l’écoute"}
                  className="press relative grid size-16 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* Halo réactif au volume */}
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute inset-0 rounded-full transition-[transform,opacity] duration-100 ease-out",
                      voice.listening ? "opacity-100" : "opacity-0",
                    )}
                    style={{
                      transform: `scale(${haloScale.toFixed(3)})`,
                      background:
                        "radial-gradient(circle, rgb(144 156 255 / 0.42) 0%, rgb(96 184 255 / 0.18) 52%, transparent 74%)",
                    }}
                  />
                  {/* Anneau respirant */}
                  {voice.listening && (
                    <span
                      aria-hidden
                      className="voice-ring pointer-events-none absolute -inset-1.5 rounded-full border border-[#9da8ff]/40"
                    />
                  )}
                  <span
                    className={cn(
                      "relative grid size-14 place-items-center rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_12px_28px_-10px_rgb(144_156_255/0.75)] transition-colors duration-200",
                      voice.listening
                        ? "bg-linear-to-br from-[#9da8ff] via-[#7cc4ff] to-[#5ce0b8] text-[#071019]"
                        : "bg-white/10 text-foreground shadow-none ring-1 ring-inset ring-white/15 hover:bg-white/14",
                    )}
                  >
                    {voice.listening ? (
                      <Mic strokeWidth={2.1} className="size-6" />
                    ) : voice.supported ? (
                      <Mic strokeWidth={1.8} className="size-6" />
                    ) : (
                      <MicOff strokeWidth={1.8} className="size-6 text-muted-foreground" />
                    )}
                  </span>
                </button>

                {/* Onde audio 9 barres */}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div aria-hidden className="flex h-10 items-center gap-1.5">
                    {voice.levels.map((level, i) => {
                      const ratio = i / (voice.levels.length - 1);
                      const color = ratio < 0.35 ? "#9da8ff" : ratio < 0.7 ? "#7cc4ff" : "#5ce0b8";
                      return (
                        <span
                          key={i}
                          className="h-full w-1.5 rounded-full transition-transform duration-75 ease-out"
                          style={{
                            transform: `scaleY(${voice.listening ? level.toFixed(3) : 0.16})`,
                            backgroundColor: color,
                            opacity: voice.listening ? 0.55 + level * 0.45 : 0.28,
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Transcription en direct ou saisie rapide */}
                  {voice.listening ? (
                    <p className="min-h-6 text-[15px] leading-snug text-foreground select-text">
                      {voice.finalText && <span>{voice.finalText}</span>}
                      {voice.finalText && voice.interimText && " "}
                      {voice.interimText && <span className="text-foreground/60 italic">{voice.interimText}</span>}
                      {!voice.finalText && !voice.interimText && (
                        <span className="text-muted-foreground">Parle maintenant… ex. « Mets un minuteur de 15 minutes »</span>
                      )}
                    </p>
                  ) : (
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => {
                        clearCountdown();
                        setDraft(e.target.value);
                      }}
                      placeholder="Clique sur le micro pour parler ou écris ici…"
                      aria-label="Texte dicté"
                      className="min-h-6 w-full bg-transparent text-[15px] leading-snug text-foreground outline-none select-text placeholder:text-muted-foreground"
                    />
                  )}
                </div>
              </div>

              {voice.error && (
                <p role="alert" className="rounded-xl bg-destructive/12 px-3.5 py-2 text-xs text-[#ffb4c2] ring-1 ring-inset ring-destructive/25">
                  {voice.error}
                </p>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {voice.listening ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        clearCountdown();
                        voice.stop();
                      }}
                    >
                      <Square className="size-3! fill-current" />
                      Arrêter
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        clearCountdown();
                        setDraft("");
                        voice.start();
                      }}
                    >
                      <RotateCcw className="size-3.5!" />
                      Réécouter
                    </Button>
                  )}
                  {countdown && (
                    <Button type="button" variant="ghost" size="sm" onClick={clearCountdown}>
                      Annuler l’envoi
                    </Button>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={!shownText.trim()}
                  onClick={() => {
                    voice.cancel();
                    commit(shownText);
                  }}
                >
                  <ArrowUp className="size-4!" />
                  Envoyer à l’IA
                </Button>
              </div>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-black/25 px-5 py-2 text-[11px] text-muted-foreground">
              <span className="w-full">La reconnaissance vocale est celle de Microsoft Edge : ta voix peut passer par ses serveurs.</span>
              <span className="flex items-center gap-2">
                <kbd className="kbd">Alt V</kbd>
                <span>ou</span>
                <kbd className="kbd">Ctrl Maj Espace</kbd>
              </span>
              <span className="flex items-center gap-3">
                <span>
                  <kbd className="kbd mr-1">Espace</kbd> pause
                </span>
                <span>
                  <kbd className="kbd mr-1">Entrée</kbd> envoyer
                </span>
                <span>
                  <kbd className="kbd mr-1">Échap</kbd> fermer
                </span>
              </span>
            </footer>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  );
}
