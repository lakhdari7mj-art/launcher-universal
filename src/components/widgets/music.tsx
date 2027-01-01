import { Maximize2, Music, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverBackground, Equalizer, TrackControls, TrackProgress, useNowPlaying, Volume, VolumeButton, type NowPlaying } from "@/components/widgets/now-playing";
import { Player } from "@/components/widgets/player";
import { QuickPlaylists } from "@/components/widgets/playlists";
import type { SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

/** La carte flottante à côté de la barre. Un clic en dehors des commandes l'agrandit. */
export function MusicCard({ now, spotify, onExpand, className, ...props }: { now: NowPlaying; spotify: SpotifyState; onExpand: () => void } & Omit<ComponentProps<typeof Card>, "onClick" | "children">) {
  const { value, track, cover } = now;
  return (
    <Card
      {...props}
      onClick={(e) => !(e.target as Element).closest("button, input") && onExpand()}
      className={cn("isolate cursor-pointer", cover && "overflow-hidden text-shadow-[0_1px_10px_rgb(0_0_0/0.7)]", className)}
    >
      {cover && <CoverBackground cover={cover} playing={!!track?.playing} />}
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Music} />
          Musique et son
        </CardTitle>
        <Button variant="secondary" size={spotify.playlists === null ? "default" : "icon"} aria-haspopup="dialog" aria-label={spotify.playlists === null ? undefined : "Agrandir la musique"} onClick={onExpand}>
          {spotify.playlists === null ? "Connecter Spotify" : <Maximize2 />}
        </Button>
      </CardHeader>
      {!value && <Skeleton className="h-28 bg-secondary" />}
      {value && !track && <p className="max-w-[40ch] flex-1 text-muted-foreground">Rien en lecture. Lance une playlist, un morceau ou une vidéo.</p>}
      {track && (
        <div className="flex min-w-0 flex-1 flex-col justify-end">
          <TrackControls now={now} />
          <TrackProgress now={now} />
        </div>
      )}
      <QuickPlaylists spotify={spotify} />
      <Volume now={now} />
    </Card>
  );
}

/** Le petit widget de l'accueil : le morceau, ses commandes, son avancement et une ligne de playlists. */
export function MusicTile({ spotify }: { spotify: SpotifyState }) {
  const now = useNowPlaying();
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const { value, track, cover, control } = now;
  return (
    <>
      <Card
        ref={card}
        onClick={(e) => !(e.target as Element).closest("button, input") && setOpen(true)}
        className={cn("isolate h-full cursor-pointer justify-between gap-1 p-4", cover && "overflow-hidden text-shadow-[0_1px_10px_rgb(0_0_0/0.75)]")}
      >
        {cover && <CoverBackground cover={cover} playing={!!track?.playing} />}
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <h2 className="truncate text-lg" title={track?.title}>
                {track?.title ?? "Musique et son"}
              </h2>
              {track && <Equalizer playing={track.playing} />}
            </div>
            <p className="truncate text-sm text-foreground/80">{track ? track.artist || "Artiste inconnu" : value ? "Rien en lecture" : "\u00a0"}</p>
          </div>
          <VolumeButton now={now} className="-mt-1 -mr-2 size-8" />
          {spotify.playlists === null ? (
            <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              Connecter Spotify
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="-mt-1 -mr-1 size-8" aria-haspopup="dialog" aria-label="Agrandir la musique" onClick={() => setOpen(true)}>
              <Maximize2 />
            </Button>
          )}
        </div>
        {track && (
          <div className="-ml-2 flex items-center">
              <Button variant="ghost" size="icon" className="size-9" aria-label="Morceau précédent" onClick={() => control("previous")}>
                <SkipBack />
              </Button>
              <Button variant="secondary" size="icon" className="size-10 rounded-full" aria-label={track.playing ? "Mettre en pause" : "Lire"} onClick={() => control("toggle")}>
                {track.playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
              </Button>
              <Button variant="ghost" size="icon" className="mr-1 size-9" aria-label="Morceau suivant" onClick={() => control("next")}>
                <SkipForward />
              </Button>
            <div className="ml-1 min-w-0 flex-1">
              <TrackProgress now={now} />
            </div>
          </div>
        )}
        <QuickPlaylists spotify={spotify} small />
      </Card>
      <Player open={open} onOpenChange={setOpen} from={card} now={now} spotify={spotify} />
    </>
  );
}
