import { invoke, isTauri } from "@tauri-apps/api/core";
import { Music, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Playlists } from "@/components/widgets/playlists";
import { sound, switches, type Sound } from "@/lib/pc";
import { sampleCover } from "@/lib/samples";
import { cn } from "@/lib/utils";

/** La pochette, relue seulement quand le titre change. */
function useCover(track: Sound["track"]) {
  const [cover, setCover] = useState<string | null>(isTauri() ? null : sampleCover);
  const key = track && `${track.artist}|${track.title}`;
  useEffect(() => {
    if (!key || !isTauri()) return;
    let url: string | null = null;
    let current = true;
    const read = () =>
      invoke<ArrayBuffer>("get_cover").then(
        (bytes) => {
          if (!current || bytes.byteLength === 0) return;
          url = URL.createObjectURL(new Blob([bytes]));
          setCover(url);
        },
        () => null,
      );
    // Le lecteur annonce souvent le titre un peu avant la pochette.
    const timer = window.setTimeout(() => void read(), 600);
    return () => {
      current = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
      setCover(null);
    };
  }, [key]);
  return cover;
}

export function MusicWidget() {
  const { value } = sound.use();
  const cover = useCover(value?.track ?? null);
  const sending = useRef(0);
  const track = value?.track;

  const control = (action: "toggle" | "next" | "previous") => {
    if (action === "toggle") sound.set((s) => ({ ...s, track: s.track && { ...s.track, playing: !s.track.playing } }));
    if (isTauri()) void invoke("control_media", { action }).then(() => sound.refresh(), () => sound.refresh());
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

  return (
    <Card className={cn("isolate", cover && track && "overflow-hidden text-shadow-[0_1px_10px_rgb(0_0_0/0.7)]")}>
      {/* La pochette remplit la carte. Le voile garde le texte lisible, même sur une image blanche. */}
      {cover && track && (
        <div aria-hidden className="absolute inset-0 -z-10">
          <img src={cover} alt="" draggable={false} className="rise size-full object-cover [--from:0px]" />
          <div className="absolute inset-0 rounded-[inherit] bg-[linear-gradient(to_top,rgb(7_9_11/0.94),rgb(7_9_11/0.76)_42%,rgb(7_9_11/0.2)_72%,rgb(7_9_11/0.55))] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]" />
        </div>
      )}
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Music} />
          Musique et son
        </CardTitle>
        <Playlists />
      </CardHeader>
      {!value && <Skeleton className="h-28 bg-secondary" />}
      {value && !track && <p className="max-w-[40ch] flex-1 text-muted-foreground">Rien en lecture. Lance une playlist, un morceau ou une vidéo.</p>}
      {track && (
        <div className="flex min-w-0 flex-1 flex-col justify-end">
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
      )}
      {value && value.volume !== null && (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="-ml-2" aria-label={value.muted ? "Rétablir le son" : "Couper le son"} onClick={mute}>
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
          <span className="w-13 text-right tabular-nums">{value.muted ? "Coupé" : `${value.volume} %`}</span>
        </div>
      )}
    </Card>
  );
}
