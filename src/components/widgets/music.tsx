import { Maximize2, Music } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverBackground, TrackControls, useNowPlaying, Volume } from "@/components/widgets/now-playing";
import { Player } from "@/components/widgets/player";
import { QuickPlaylists } from "@/components/widgets/playlists";
import type { SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

/** Un clic en dehors des commandes agrandit le widget. */
export function MusicWidget({ spotify }: { spotify: SpotifyState }) {
  const now = useNowPlaying();
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const { value, track, cover } = now;
  return (
    <>
      <Card
        ref={card}
        onClick={(e) => !(e.target as Element).closest("button, input") && setOpen(true)}
        className={cn("isolate cursor-pointer", cover && "overflow-hidden text-shadow-[0_1px_10px_rgb(0_0_0/0.7)]")}
      >
        {cover && <CoverBackground cover={cover} />}
        <CardHeader>
          <CardTitle>
            <TitleIcon icon={Music} />
            Musique et son
          </CardTitle>
          <Button variant="secondary" size={spotify.playlists === null ? "default" : "icon"} aria-haspopup="dialog" aria-label={spotify.playlists === null ? undefined : "Agrandir la musique"} onClick={() => setOpen(true)}>
            {spotify.playlists === null ? "Connecter Spotify" : <Maximize2 />}
          </Button>
        </CardHeader>
        {!value && <Skeleton className="h-28 bg-secondary" />}
        {value && !track && <p className="max-w-[40ch] flex-1 text-muted-foreground">Rien en lecture. Lance une playlist, un morceau ou une vidéo.</p>}
        {track && (
          <div className="flex min-w-0 flex-1 flex-col justify-end">
            <TrackControls now={now} />
          </div>
        )}
        <QuickPlaylists spotify={spotify} />
        <Volume now={now} />
      </Card>
      <Player open={open} onOpenChange={setOpen} from={card} now={now} spotify={spotify} />
    </>
  );
}
