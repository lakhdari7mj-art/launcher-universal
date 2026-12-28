import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";

import { sampleApps, sampleShortcuts } from "./samples";

export type Shortcut = { id: number; name: string; kind: "app" | "file" | "folder" | "site"; target: string };
export type InstalledApp = { id: string; name: string };

/** Une app qui a une fenêtre. Son titre n'est pas lu : celui de Spotify donne le morceau en cours. */
export type OpenApp = { id: string; name: string; game?: boolean };

export type Shortcuts = ReturnType<typeof useShortcuts>;

export function useShortcuts() {
  const [list, setList] = useState<Shortcut[] | null>(null);
  useEffect(() => {
    if (!isTauri()) return setList(sampleShortcuts);
    invoke<Shortcut[]>("get_shortcuts").then(setList, () => setList([]));
  }, []);

  /** Chaque ajout rend la liste à jour, telle qu'elle est enregistrée. */
  const change = useCallback(async (command: string, args: Record<string, unknown>, sample: (old: Shortcut[]) => Shortcut[]) => {
    if (isTauri()) setList(await invoke<Shortcut[]>(command, args));
    else setList((old) => sample(old ?? []));
  }, []);
  const added = (name: string, kind: Shortcut["kind"], target: string) => (old: Shortcut[]) => [
    ...old,
    { id: Math.max(0, ...old.map((s) => s.id)) + 1, name, kind, target },
  ];

  return {
    list,
    open: (shortcut: Shortcut) => (isTauri() ? invoke<void>("open_shortcut", { id: shortcut.id }) : Promise.resolve()),
    addApp: (app: InstalledApp) => change("add_app", { id: app.id }, added(app.name, "app", app.id)),
    addSite: (address: string, name: string) => change("add_site", { address, name }, added(name || address, "site", address)),
    addPath: (folder: boolean) => change("add_path", { folder }, (old) => old),
    arrange: (ids: number[]) => change("arrange_shortcuts", { ids }, (old) => ids.flatMap((id) => old.find((s) => s.id === id) ?? [])),
  };
}

/** Le menu Démarrer, relu à chaque ouverture du choix. */
export const getApps = () => (isTauri() ? invoke<InstalledApp[]>("get_apps") : Promise.resolve(sampleApps));

let known: Promise<InstalledApp[]> | null = null;
let readAt = 0;
/** Le même menu, gardé cinq minutes : le chat le consulte à chaque ordre. */
export function knownApps(): Promise<InstalledApp[]> {
  if (!known || Date.now() - readAt > 5 * 60_000) {
    readAt = Date.now();
    known = getApps().catch(() => {
      known = null;
      return [];
    });
  }
  return known;
}

export const openApps = () => (isTauri() ? invoke<OpenApp[]>("get_open_apps").catch(() => []) : Promise.resolve<OpenApp[]>([{ id: "musique", name: "Musique" }, { id: "navigateur", name: "Navigateur" }]));

/** Largeur sur quatre octets, puis les pixels : dessinés une fois, gardés en image. */
async function draw(bytes: ArrayBuffer): Promise<string | null> {
  const width = new DataView(bytes).getUint32(0, true);
  const pixels = new Uint8ClampedArray(bytes, 4);
  if (!width || !pixels.length) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = pixels.length / 4 / width;
  canvas.getContext("2d")!.putImageData(new ImageData(pixels, width), 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  return blob && URL.createObjectURL(blob);
}

const icons = new Map<string, Promise<string | null>>();

function icon(key: string, command: string, args: Record<string, unknown>) {
  if (!isTauri()) return Promise.resolve(null);
  let found = icons.get(key);
  if (!found) {
    found = invoke<ArrayBuffer>(command, args).then(draw).catch(() => null);
    icons.set(key, found);
  }
  return found;
}

// Une app et son raccourci partagent la même icône, déjà lue.
export const appIcon = (app: InstalledApp) => icon(`app:${app.id}`, "get_app_icon", { id: app.id });
export const shortcutIcon = (s: Shortcut) => (s.kind === "site" ? Promise.resolve(null) : icon(`${s.kind}:${s.target}`, "get_shortcut_icon", { id: s.id }));
/** Un programme en cours, montré dans « Ce qui tourne ». */
export const programIcon = (name: string) => icon(`program:${name}`, "get_program_icon", { name });
