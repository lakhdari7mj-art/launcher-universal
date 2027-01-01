import { HoverCard } from "radix-ui";
import { useRef, useState } from "react";

import { MusicCard } from "@/components/widgets/music";
import { useNowPlaying } from "@/components/widgets/now-playing";
import { Player } from "@/components/widgets/player";
import brands from "@/lib/brands.json";
import type { SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const SpotifyLogo = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" fill={brands.spotify.color} className={className}>
    <path d={brands.spotify.path} />
  </svg>
);

/** Spotify en bas de la barre, ou en disque dans l'en-tête Horizon : le widget de musique au survol, le grand lecteur au clic. */
export function SidebarMusic({ spotify, expanded, orb }: { spotify: SpotifyState; expanded: boolean; orb?: boolean }) {
  const now = useNowPlaying();
  const [peek, setPeek] = useState(false);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const { track, cover } = now;
  const expand = () => {
    setPeek(false);
    setOpen(true);
  };
  return (
    <>
      <HoverCard.Root open={peek && !open} onOpenChange={setPeek} openDelay={120} closeDelay={220}>
        <HoverCard.Trigger asChild>
          <button
            ref={button}
            type="button"
            aria-haspopup="dialog"
            aria-label={track ? `Ouvrir Spotify. En lecture : ${track.title}${track.artist ? `, ${track.artist}` : ""}` : "Ouvrir Spotify"}
            onClick={expand}
            className={cn(
              "press flex shrink-0 cursor-pointer items-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
              orb ? "mr-1 rounded-full" : "mb-1 rounded-xl hover:bg-secondary",
              expanded ? "w-full gap-3 p-1.5 text-left" : orb ? "size-9 justify-center" : "size-12 justify-center",
            )}
          >
            <span className={cn("relative grid shrink-0 place-items-center", orb ? "size-8" : "size-10")}>
              {cover ? (
                <>
                  <img src={cover} alt="" draggable={false} className={cn("size-full object-cover shadow-[0_0_0_1px_rgb(255_255_255/0.16)]", orb ? "rounded-full" : "rounded-lg", orb && track?.playing && "vinyl-spin")} />
                  <span className="absolute -right-1 -bottom-1 grid size-4.5 place-items-center rounded-full bg-[#10131a]">
                    <SpotifyLogo className="size-3.5" />
                  </span>
                </>
              ) : (
                <SpotifyLogo className="size-6" />
              )}
            </span>
            {expanded && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{track?.title ?? "Spotify"}</span>
                <span className="block truncate text-xs text-muted-foreground">{track ? track.artist || "Artiste inconnu" : "Rien en lecture"}</span>
              </span>
            )}
          </button>
        </HoverCard.Trigger>
        <HoverCard.Portal>
          <HoverCard.Content
            side={orb ? "bottom" : "right"}
            align="end"
            sideOffset={orb ? 10 : 18}
            collisionPadding={{ top: 48, bottom: 20, left: 12, right: 12 }}
            className="z-40 w-[min(24rem,calc(100vw-7rem))] origin-(--radix-hover-card-content-transform-origin) ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=open]:zoom-in-95 motion-safe:data-[state=open]:slide-in-from-top-1"
          >
            <MusicCard now={now} spotify={spotify} onExpand={expand} className="min-h-72 shadow-[0_28px_70px_-20px_rgb(0_0_0/0.95),inset_0_0_0_1px_rgb(255_255_255/0.12)]" />
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
      <Player open={open} onOpenChange={setOpen} from={button} now={now} spotify={spotify} />
    </>
  );
}
