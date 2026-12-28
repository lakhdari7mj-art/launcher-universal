import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceStatus = "idle" | "starting" | "listening" | "error" | "unsupported";

export const BAR_COUNT = 9;
const IDLE_LEVELS = Array.from({ length: BAR_COUNT }, () => 0.14);

type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; length: number; [index: number]: SpeechAlternative };
type SpeechResultEvent = { resultIndex: number; results: { length: number; [index: number]: SpeechResult } };
type SpeechErrorEvent = { error: string };

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export const isVoiceSupported = () => getSpeechCtor() !== null;

/** Assemble proprement le texte définitif et les mots en cours de dictée. */
export function joinTranscript(finalText: string, interimText: string): string {
  const a = finalText.trim();
  const b = interimText.trim();
  if (!a) return b;
  if (!b) return a;
  return `${a} ${b}`;
}

/** Traduit les codes d'erreur Web Speech en messages clairs en français. */
export function voiceErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Accès au micro refusé. Autorise le micro dans Windows ou le navigateur.";
    case "audio-capture":
      return "Aucun micro détecté sur ce PC.";
    case "no-speech":
      return "Aucune voix détectée. Parle plus près du micro ou réessaie.";
    case "network":
      return "La reconnaissance vocale nécessite une connexion réseau.";
    case "aborted":
      return "";
    default:
      return "La dictée vocale a rencontré un problème. Tu peux réessayer.";
  }
}

/**
 * Transforme un spectre fréquentiel brut (0..255) en 9 barres symétriques normalisées (0.14..1)
 * pour une onde vocale centrée et fluide.
 */
export function sampleBars(bins: Uint8Array, count = BAR_COUNT): { bars: number[]; volume: number } {
  if (bins.length === 0) return { bars: IDLE_LEVELS, volume: 0 };
  const center = (count - 1) / 2;
  const usable = Math.min(bins.length, 24);
  const bars: number[] = [];
  let sum = 0;

  for (let i = 0; i < count; i++) {
    const dist = Math.abs(i - center) / Math.max(1, center);
    // Fréquences vocales au centre, harmoniques douces sur les bords.
    const binIdx = Math.min(usable - 1, Math.floor(1 + (1 - dist) * (usable * 0.45) + (i % 3)));
    const raw = (bins[binIdx] ?? 0) / 255;
    const envelope = 1 - dist * 0.35;
    const level = Math.min(1, Math.max(0.14, 0.14 + raw * 1.15 * envelope));
    bars.push(level);
    sum += raw;
  }

  return { bars, volume: Math.min(1, (sum / count) * 1.6) };
}

type UseVoiceOptions = {
  lang?: string;
  onComplete?: (transcript: string) => void;
};

/**
 * Moteur de dictée vocale (Web Speech API) + analyseur audio en temps réel (Web Audio API)
 * pour alimenter les animations d'onde vocale. Nettoie systématiquement le micro à l'arrêt.
 */
export function useVoice({ lang = "fr-FR", onComplete }: UseVoiceOptions = {}) {
  const [status, setStatus] = useState<VoiceStatus>(() => (isVoiceSupported() ? "idle" : "unsupported"));
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(IDLE_LEVELS);
  const [volume, setVolume] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const cancelledRef = useRef(false);
  const transcriptRef = useRef("");
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const stopAudio = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevels(IDLE_LEVELS);
    setVolume(0);
  }, []);

  const startAudio = useCallback(async () => {
    stopAudio();
    let lastTick = 0;

    // Fallback visuel organique si getUserMedia est indisponible pendant la reconnaissance vocale.
    const startFallbackWave = () => {
      const startTime = performance.now();
      const loop = (now: number) => {
        if (now - lastTick >= 34) {
          lastTick = now;
          const t = (now - startTime) / 1000;
          const bars = Array.from({ length: BAR_COUNT }, (_, i) => {
            const center = (BAR_COUNT - 1) / 2;
            const env = 1 - (Math.abs(i - center) / center) * 0.42;
            const wave = 0.5 + 0.5 * Math.sin(t * 5.2 + i * 0.85) * Math.cos(t * 2.3 - i * 0.4);
            return Math.min(0.92, Math.max(0.16, 0.18 + wave * 0.62 * env));
          });
          setLevels(bars);
          setVolume(0.35 + 0.25 * Math.sin(t * 3.8));
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      startFallbackWave();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!recognitionRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);

      const loop = (now: number) => {
        if (now - lastTick >= 33) {
          lastTick = now;
          analyser.getByteFrequencyData(bins);
          const { bars, volume: vol } = sampleBars(bins);
          setLevels(bars);
          setVolume(vol);
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      startFallbackWave();
    }
  }, [stopAudio]);

  const stop = useCallback(() => {
    stopAudio();
    try {
      recognitionRef.current?.stop();
    } catch {
      // Déjà arrêté
    }
  }, [stopAudio]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stopAudio();
    try {
      recognitionRef.current?.abort();
    } catch {
      // Déjà annulé
    }
    recognitionRef.current = null;
    setStatus(isVoiceSupported() ? "idle" : "unsupported");
    setInterimText("");
  }, [stopAudio]);

  const reset = useCallback(() => {
    cancel();
    setFinalText("");
    setInterimText("");
    setError(null);
    transcriptRef.current = "";
  }, [cancel]);

  const start = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setStatus("unsupported");
      setError("La dictée vocale n’est pas disponible sur ce navigateur.");
      return;
    }

    cancel();
    cancelledRef.current = false;
    setError(null);
    setFinalText("");
    setInterimText("");
    transcriptRef.current = "";
    setStatus("starting");

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;

    let committed = "";

    rec.onstart = () => {
      setStatus("listening");
      void startAudio();
    };

    rec.onresult = (event) => {
      let nextInterim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? "";
        if (result.isFinal) {
          committed = joinTranscript(committed, piece);
        } else {
          nextInterim = joinTranscript(nextInterim, piece);
        }
      }
      setFinalText(committed);
      setInterimText(nextInterim);
      transcriptRef.current = joinTranscript(committed, nextInterim);
    };

    rec.onerror = (event) => {
      const msg = voiceErrorMessage(event.error);
      if (msg) {
        setError(msg);
        setStatus("error");
      }
      stopAudio();
    };

    rec.onend = () => {
      stopAudio();
      recognitionRef.current = null;
      const doneText = transcriptRef.current.trim();
      setInterimText("");
      if (doneText) setFinalText(doneText);
      setStatus((prev) => (prev === "error" ? "error" : "idle"));
      if (!cancelledRef.current && doneText) {
        onCompleteRef.current?.(doneText);
      }
    };

    try {
      rec.start();
    } catch {
      setStatus("error");
      setError("Impossible de démarrer l’écoute vocale.");
      recognitionRef.current = null;
      stopAudio();
    }
  }, [cancel, lang, startAudio, stopAudio]);

  useEffect(() => () => cancel(), [cancel]);

  return {
    supported: status !== "unsupported",
    status,
    listening: status === "listening" || status === "starting",
    finalText,
    interimText,
    transcript: joinTranscript(finalText, interimText),
    error,
    levels,
    volume,
    start,
    stop,
    cancel,
    reset,
  };
}
