import { invoke, isTauri } from "@tauri-apps/api/core";
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { sound, switches, type Sound } from "@/lib/pc";
import { sampleCover } from "@/lib/samples";
import { cn } from "@/lib/utils";

/** La pochette, relue dès que le titre change (sans flash noir ni attente fixe de 600 ms). */
function useCover(track: Sound["track"]) {
  const [cover, setCover] = useState<string | null>(isTauri() ? null : sampleCover);
  const lastSize = useRef<number>(-1);
  const activeUrl = useRef<string | null>(null);
  const key = track && `${track.artist}|${track.title}`;
  useEffect(() => {
    if (!key) {
      if (isTauri()) {
        if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
        activeUrl.current = null;
        lastSize.current = -1;
        setCover(null);
      }
      return;
    }
    if (!isTauri()) return;
    let current = true;
    const read = () =>
      invoke<ArrayBuffer>("get_cover").then(
        (bytes) => {
          if (!current || bytes.byteLength === 0) return;
          if (bytes.byteLength === lastSize.current && activeUrl.current) return;
          lastSize.current = bytes.byteLength;
          const nextUrl = URL.createObjectURL(new Blob([bytes]));
          if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
          activeUrl.current = nextUrl;
          setCover(nextUrl);
        },
        () => null,
      );
    // Lecture immédiate + 2 rattrapages rapides si Windows SMTC livre la pochette après le titre.
    void read();
    const t1 = window.setTimeout(() => void read(), 260);
    const t2 = window.setTimeout(() => void read(), 720);
    return () => {
      current = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [key]);
  return cover;
}

/** Ce que Windows joue, et le volume : partagé par le widget et sa version agrandie. */
export function useNowPlaying() {
  const { value } = sound.use();
  const cover = useCover(value?.track ?? null);
  const sending = useRef(0);
  const burst = useRef<number[]>([]);

  useEffect(
    () => () => {
      for (const id of burst.current) window.clearTimeout(id);
    },
    [],
  );

  const scheduleBurstRefresh = () => {
    for (const id of burst.current) window.clearTimeout(id);
    void sound.refresh();
    burst.current = [160, 450, 900].map((ms) => window.setTimeout(() => void sound.refresh(), ms));
  };

  const control = (action: "toggle" | "next" | "previous") => {
    if (action === "toggle") sound.set((s) => ({ ...s, track: s.track && { ...s.track, playing: !s.track.playing } }));
    if (isTauri()) {
      void invoke("control_media", { action }).then(scheduleBurstRefresh, scheduleBurstRefresh);
    }
  };
  const setVolume = (volume: number) => {
    sound.set((s) => ({ ...s, volume, muted: false }));
    // Le curseur bouge plus vite que Windows ne répond : seul le dernier réglage part.
    window.clearTimeout(sending.current);
    sending.current = window.setTimeout(() => isTauri() && void invoke("set_volume", { percent: volume }).catch(() => null), 60);
  };
  const mute = () => {
    const on = !value?.muted;
    sound.set((s) => ({ ...s, muted: on }));
    if (isTauri()) void invoke("set_switch", { name: "sound", on: !on }).then(() => switches.refresh(), () => null);
  };
  return { value, track: value?.track ?? null, cover: value?.track ? cover : null, control, setVolume, mute };
}

export type NowPlaying = ReturnType<typeof useNowPlaying>;

/** La pochette derrière le texte. Le voile le garde lisible, même sur une image blanche. */
export function CoverBackground({ cover }: { cover: string }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <img src={cover} alt="" draggable={false} className="rise size-full object-cover [--from:0px]" />
      <div className="absolute inset-0 rounded-[inherit] bg-[linear-gradient(to_top,rgb(7_9_11/0.94),rgb(7_9_11/0.76)_42%,rgb(7_9_11/0.2)_72%,rgb(7_9_11/0.55))] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]" />
    </div>
  );
}

export function TrackControls({ now: { track, control } }: { now: NowPlaying }) {
  if (!track) return null;
  return (
    <div className="min-w-0">
      <p className="truncate text-2xl leading-tight font-medium" title={track.title}>
        {track.title}
      </p>
      <p className="truncate text-foreground/80">{track.artist || "Artiste inconnu"}</p>
      <div className="mt-2.5 -ml-2 flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Morceau précédent" onClick={() => control("previous")}>
          <SkipBack className="size-5!" />
        </Button>
        <Button variant="secondary" size="icon" className="rounded-full" aria-label={track.playing ? "Mettre en pause" : "Lire"} onClick={() => control("toggle")}>
          {track.playing ? <Pause className="size-5! fill-current" /> : <Play className="size-5! fill-current" />}
        </Button>
        <Button variant="ghost" size="icon" aria-label="Morceau suivant" onClick={() => control("next")}>
          <SkipForward className="size-5!" />
        </Button>
      </div>
    </div>
  );
}

export function Volume({ now: { value, setVolume, mute }, small }: { now: NowPlaying; small?: boolean }) {
  if (!value || value.volume === null) return null;
  return (
    <div className={cn("flex items-center", small ? "gap-1" : "gap-2")}>
      <Button variant="ghost" size="icon" className={small ? "size-9" : "-ml-2"} aria-label={value.muted ? "Rétablir le son" : "Couper le son"} onClick={mute}>
        {value.muted ? <VolumeX className="size-5!" /> : <Volume2 className="size-5!" />}
      </Button>
      <input
        type="range"
        min={0}
        max={100}
        aria-label="Volume du PC"
        value={value.muted ? 0 : value.volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        className="h-11 min-w-0 flex-1 cursor-pointer rounded-md accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      />
      <span className={cn("text-right tabular-nums", small ? "hidden w-11 text-sm @min-[290px]/tile:block" : "w-13")}>{value.muted ? "Coupé" : `${value.volume} %`}</span>
    </div>
  );
}
