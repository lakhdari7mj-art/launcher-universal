import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useRef, useState } from "react";

import { load, store } from "./storage";
import { useFresh } from "./fresh";

export type OllamaStatus = {
  online: boolean;
  activeModel: string;
  installed: string[];
  loaded: string[];
};

const PREVIEW_MODELS = ["gemma4:12b", "qwen3:8b", "llama3.2:latest"];

/** Ollama peut être ouvert ou fermé à tout moment. */
const REFRESH_AFTER_MS = 2 * 60_000;

export function useOllama() {
  const [status, setStatus] = useState<OllamaStatus>(() => ({
    online: !isTauri(),
    activeModel: load("ollama-model", "gemma4:12b"),
    installed: isTauri() ? [] : PREVIEW_MODELS,
    loaded: isTauri() ? [] : [load("ollama-model", "gemma4:12b")],
  }));

  const lastRead = useRef(0);
  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    lastRead.current = Date.now();
    try {
      const next = await invoke<OllamaStatus>("get_ollama_status");
      setStatus(next);
      store("ollama-model", next.activeModel);
    } catch {
      setStatus((old) => ({ ...old, online: false }));
    }
  }, []);

  useFresh(refresh, REFRESH_AFTER_MS, lastRead, { onFocus: 0 });

  const selectModel = useCallback(async (model: string) => {
    store("ollama-model", model);
    if (!isTauri()) {
      setStatus((old) => ({ ...old, activeModel: model, loaded: [model] }));
      return model;
    }
    const saved = await invoke<string>("set_ollama_model", { model });
    setStatus((old) => ({ ...old, activeModel: saved }));
    void refresh();
    return saved;
  }, [refresh]);

  return { status, refresh, selectModel };
}

export type OllamaState = ReturnType<typeof useOllama>;
