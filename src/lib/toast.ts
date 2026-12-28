import { useSyncExternalStore } from "react";

export type ToastTone = "accent" | "success" | "warning" | "error";

export type ToastItem = {
  id: number;
  title: string;
  detail?: string;
  tone: ToastTone;
};

let seq = 0;
let items: ToastItem[] = [];
const listeners = new Set<() => void>();
const timers = new Map<number, number>();

const emit = () => {
  for (const listener of listeners) listener();
};

export function dismissToast(id: number) {
  const timer = timers.get(id);
  if (timer) {
    window.clearTimeout(timer);
    timers.delete(id);
  }
  if (!items.some((t) => t.id === id)) return;
  items = items.filter((t) => t.id !== id);
  emit();
}

export function toast(title: string, options?: { detail?: string; tone?: ToastTone; duration?: number }) {
  const id = ++seq;
  const next: ToastItem = { id, title, detail: options?.detail, tone: options?.tone ?? "accent" };
  items = [...items.slice(-2), next];
  emit();
  const duration = options?.duration ?? 3200;
  const timer = window.setTimeout(() => dismissToast(id), duration);
  timers.set(id, timer);
  return id;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useToasts() {
  return useSyncExternalStore(subscribe, () => items, () => items);
}
