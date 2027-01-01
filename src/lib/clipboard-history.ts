import { isTauri } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type ClipboardEntry = {
  id: number;
  text: string;
  at: number;
};

const MAX_ITEMS = 10;
let seq = 10;
let entries: ClipboardEntry[] = isTauri()
  ? []
  : [
      { id: 1, text: "https://github.com/lakhdari7mj-art/launcher-universal", at: Date.now() - 120_000 },
      { id: 2, text: "Liste de courses : café, riz, tomates", at: Date.now() - 900_000 },
      { id: 3, text: "ollama pull gemma4:12b", at: Date.now() - 3_600_000 },
    ];

const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

export function recordClipboard(text: string) {
  const clean = text.trim();
  if (!clean) return;
  if (entries[0]?.text === clean) return;
  entries = [{ id: ++seq, text: clean, at: Date.now() }, ...entries.filter((e) => e.text !== clean)].slice(0, MAX_ITEMS);
  emit();
}

export function clearClipboardHistory() {
  entries = [];
  emit();
}

export function getClipboardHistory(): ClipboardEntry[] {
  return entries;
}

export function useClipboardHistory() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => entries,
    () => entries,
  );
}
