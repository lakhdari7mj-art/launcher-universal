import { ListMusic, LoaderCircle, Play } from "lucide-react";

import type { SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

/** Autant de pochettes que la largeur en permet, sur une seule ligne : un clic lance la playlist. */
export function QuickPlaylists({ spotify, small }: { spotify: SpotifyState; small?: boolean }) {
  if (!spotify.playlists?.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Accès rapide à tes playlists" className={cn("grid justify-between gap-2 overflow-hidden p-0.5 -m-0.5 box-content", small ? "h-10 grid-cols-[repeat(auto-fill,40px)]" : "h-14 grid-cols-[repeat(auto-fill,56px)]")}>
        {spotify.playlists.slice(0, 12).map((p) => (
          <li key={p.uri}>
            <button
              type="button"
              title={p.name}
              aria-label={`Lancer la playlist ${p.name}`}
              disabled={spotify.starting !== null}
              onClick={() => void spotify.start({ playlist: p.uri })}
              className={cn("press group relative grid cursor-pointer place-items-center overflow-hidden rounded-lg bg-secondary shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]", small ? "size-10" : "size-14", spotify.starting && spotify.starting !== p.uri && "opacity-50", FOCUS)}
            >
              <ListMusic aria-hidden strokeWidth={1.4} className="size-6 text-muted-foreground" />
              <Cover image={p.image} />
              <span className={cn("absolute inset-0 grid place-items-center bg-black/55 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100", spotify.starting === p.uri && "opacity-100")}>
                {spotify.starting === p.uri ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Play aria-hidden className="size-5 fill-current" />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {spotify.error && (
        <p role="alert" className="text-sm text-destructive">
          {spotify.error}
        </p>
      )}
    </div>
  );
}

/** Une image de Spotify, posée sur le dessin de remplacement. */
export const Cover = ({ image }: { image: string | null }) =>
  image && <img src={image} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />;
