import { invoke, isTauri } from "@tauri-apps/api/core";
import { Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { Popover } from "radix-ui";
import { useContext, useEffect, useRef, useState } from "react";

import { Drift } from "@/components/effects/drift";
import { Button } from "@/components/ui/button";
import { sound, switches, type Sound } from "@/lib/pc";
import { isLight, Running } from "@/lib/motion";
import { trackLength } from "@/lib/playlists";
import { sampleCover } from "@/lib/samples";
import { animate } from "@/lib/ticker";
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
    // Lecture immédiate + 3 rattrapages si Windows SMTC livre la pochette après le titre.
    void read();
    const t1 = window.setTimeout(() => void read(), 260);
    const t2 = window.setTimeout(() => void read(), 720);
    const t3 = window.setTimeout(() => void read(), 2000);
    return () => {
      current = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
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
  const aiming = useRef(0);
  const seek = (seconds: number) => {
    sound.set((s) => ({ ...s, track: s.track && { ...s.track, position: seconds } }));
    window.clearTimeout(aiming.current);
    aiming.current = window.setTimeout(() => isTauri() && void invoke("seek_media", { seconds }).catch(() => null), 120);
  };
  const mute = () => {
    const on = !value?.muted;
    sound.set((s) => ({ ...s, muted: on }));
    if (isTauri()) void invoke("set_switch", { name: "sound", on: !on }).then(() => switches.refresh(), () => null);
  };
  return { value, track: value?.track ?? null, cover: value?.track ? cover : null, control, seek, setVolume, mute };
}

export type NowPlaying = ReturnType<typeof useNowPlaying>;

/** La pochette derrière le texte. Le voile le garde lisible, même sur une image blanche. */
export function CoverBackground({ cover, playing }: { cover: string; playing: boolean }) {
  const running = useContext(Running);
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      {/* L'image glisse tant que la musique joue, et s'arrête avec elle. */}
      <Running.Provider value={running && playing}>
        <Drift>
          <img src={cover} alt="" draggable={false} className="rise size-full object-cover [--from:0px]" />
        </Drift>
      </Running.Provider>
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

/** Où en est le morceau. Windows n'est relu que de temps en temps : entre deux lectures, l'horloge du PC avance. */
function usePlace({ position, length, playing }: { position: number; length: number; playing: boolean }) {
  const anchor = useRef({ read: position, playing, from: position, at: Date.now() });
  const [, tick] = useState(0);
  const here = () => Math.min(length, anchor.current.from + (anchor.current.playing ? (Date.now() - anchor.current.at) / 1000 : 0));
  // Une pause garde la place affichée : la dernière lecture a quelques secondes de retard.
  if (anchor.current.read !== position) anchor.current = { read: position, playing, from: position, at: Date.now() };
  else if (anchor.current.playing !== playing) anchor.current = { read: position, playing, from: here(), at: Date.now() };
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => document.hasFocus() && !isLight() && tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [playing]);
  return here();
}

/** La barre de lecture. Elle se déplace à la souris si le lecteur l'accepte. Rien si le lecteur ne dit pas où il en est. */
export function TrackProgress({ now: { track, seek } }: { now: NowPlaying }) {
  if (!track || track.position === null || !track.length) return null;
  return <PlaceBar key={`${track.artist}|${track.title}`} position={track.position} length={track.length} playing={track.playing} seek={track.seekable ? seek : undefined} />;
}

function PlaceBar({ seek, ...track }: { position: number; length: number; playing: boolean; seek?: (seconds: number) => void }) {
  const at = usePlace(track);
  const part = `${((at / track.length) * 100).toFixed(2)}%`;
  const text = `${trackLength(Math.floor(at))} sur ${trackLength(Math.round(track.length))}`;
  return (
    <div className="flex items-center gap-2.5 text-sm tabular-nums">
      <span aria-hidden className="text-foreground/85">{trackLength(Math.floor(at))}</span>
      <div className="group relative flex h-9 min-w-0 flex-1 items-center">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover:h-1.5">
          <div className="h-full rounded-full bg-white" style={{ width: part }} />
        </div>
        {seek ? (
          <>
            <span aria-hidden className="pointer-events-none absolute size-3 -translate-x-1/2 rounded-full bg-white opacity-0 shadow-[0_1px_6px_rgb(0_0_0/0.6)] transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100" style={{ left: part }} />
            <input
              type="range"
              min={0}
              max={Math.floor(track.length)}
              value={Math.floor(at)}
              aria-label="Avancement du morceau"
              aria-valuetext={text}
              onChange={(e) => seek(Number(e.target.value))}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </>
        ) : (
          <span role="progressbar" aria-label="Avancement du morceau" aria-valuemin={0} aria-valuemax={Math.floor(track.length)} aria-valuenow={Math.floor(at)} aria-valuetext={text} className="sr-only" />
        )}
      </div>
      <span aria-hidden className="text-foreground/65">{trackLength(Math.round(track.length))}</span>
    </div>
  );
}

/** Le volume du PC derrière une icône : le curseur s'ouvre au clic. */
export function VolumeButton({ now, className }: { now: NowPlaying; className?: string }) {
  const { value } = now;
  if (!value || value.volume === null) return null;
  const Icon = value.muted ? VolumeX : value.volume < 50 ? Volume1 : Volume2;
  const level = value.muted ? "coupé" : `${value.volume} %`;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label={`Volume du PC : ${level}`} title={`Volume : ${level}`}>
          <Icon />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={16}
          // Sinon, le clic remonte jusqu'au widget et l'agrandit.
          onClick={(e) => e.stopPropagation()}
          className="z-50 w-72 max-w-[calc(100vw-2rem)] origin-(--radix-popover-content-transform-origin) rounded-xl border bg-popover py-1.5 pr-4 pl-4 shadow-2xl outline-none duration-200 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95"
        >
          <Volume now={now} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const BARS = [0, 1.9, 3.7, 5.1];

/** De petites barres qui dansent tant que la musique joue. */
export function Equalizer({ playing }: { playing: boolean }) {
  const running = useContext(Running) && playing;
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[];
    const set = (i: number, height: number) => (bars[i].style.transform = `scaleY(${height.toFixed(3)})`);
    if (!running) return bars.forEach((_, i) => set(i, playing ? [0.5, 0.9, 0.65, 0.4][i] : 0.18));
    let time = 0;
    // Deux vagues de rythmes différents : le mouvement ne se répète pas à l'œil.
    return animate((elapsed) => {
      time += elapsed / 1000;
      bars.forEach((_, i) => set(i, 0.56 + 0.26 * Math.sin(time * (5 + i) + BARS[i]) + 0.18 * Math.sin(time * 11.3 + BARS[i] * 2)));
    });
  }, [running, playing]);
  return (
    <span ref={box} aria-hidden className="flex h-4 shrink-0 items-end gap-[3px]">
      {BARS.map((b) => (
        <i key={b} className="h-full w-[3px] origin-bottom rounded-full bg-white shadow-[0_0_6px_rgb(0_0_0/0.45)]" />
      ))}
    </span>
  );
}
