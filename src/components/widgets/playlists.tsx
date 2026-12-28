import { invoke, isTauri } from "@tauri-apps/api/core";
import { ListMusic, Play } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openLink } from "@/lib/deals";
import { normalize } from "@/lib/format";
import { sound } from "@/lib/pc";
import { play, useSpotify, type Playlist, type SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const DASHBOARD = "https://developer.spotify.com/dashboard";
/** À recopier tel quel chez Spotify, qui accepte ensuite n'importe quel port. */
const REDIRECT = "http://127.0.0.1:8321/callback";
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

/** Le bouton du widget, et la fenêtre où choisir une playlist ou connecter Spotify. */
export function Playlists() {
  const spotify = useSpotify();
  const [open, setOpen] = useState(false);
  if (spotify.playlists === undefined) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <ListMusic /> {spotify.playlists ? "Mes playlists" : "Connecter Spotify"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={cn(spotify.playlists && "max-w-[min(46rem,calc(100%-2rem))] overflow-hidden")}>
          {spotify.playlists ? <Choice spotify={spotify} list={spotify.playlists} onDone={() => setOpen(false)} /> : <Connect connect={spotify.connect} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Choice({ spotify, list, onDone }: { spotify: SpotifyState; list: Playlist[]; onDone: () => void }) {
  const [filter, setFilter] = useState("");
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = list.filter((p) => normalize(p.name).includes(normalize(filter)));
  const start = async (playlist: Playlist) => {
    setStarting(playlist.uri);
    setError(null);
    try {
      await play(playlist.uri);
      // Windows annonce le nouveau morceau avec un peu de retard.
      window.setTimeout(() => sound.refresh(), 1200);
      onDone();
    } catch (e) {
      setError(String(e));
    }
    setStarting(null);
  };
  return (
    <>
      <DialogTitle>Mes playlists</DialogTitle>
      <DialogDescription className="sr-only">Clique sur une playlist pour la lancer sur Spotify.</DialogDescription>
      {list.length > 8 && <Input aria-label="Chercher une playlist" placeholder="Chercher" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      {(error ?? spotify.error) && (
        <p role="alert" className="text-destructive">
          {error ?? spotify.error}
        </p>
      )}
      {shown.length > 0 ? (
        <ul className="scroll-area -mx-2 grid min-h-0 grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-1">
          {shown.map((p) => (
            <li key={p.uri}>
              <button type="button" disabled={starting !== null} onClick={() => void start(p)} className={cn("group w-full cursor-pointer rounded-xl p-2 text-left hover:bg-secondary disabled:cursor-default", starting && starting !== p.uri && "opacity-50", FOCUS)}>
                <span className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-secondary">
                  <ListMusic aria-hidden strokeWidth={1.3} className="size-9 text-muted-foreground" />
                  {p.image && <img src={p.image} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
                  <span className="absolute right-2 bottom-2 grid size-10 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Play aria-hidden className="size-5 fill-current" />
                  </span>
                </span>
                <span className="mt-2 block truncate leading-snug font-medium">{p.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{starting === p.uri ? "Je la lance…" : [p.tracks > 0 && `${p.tracks} titre${p.tracks > 1 ? "s" : ""}`, p.owner].filter(Boolean).join(", ")}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !spotify.error && <p className="text-muted-foreground">{list.length ? "Aucune playlist ne porte ce nom." : "Aucune playlist sur ce compte Spotify."}</p>
      )}
      <div className="flex flex-wrap gap-2.5">
        <Button variant="secondary" onClick={() => void spotify.refresh()}>
          Relire
        </Button>
        <Button variant="ghost" onClick={() => void spotify.disconnect().catch((e) => setError(String(e)))}>
          Déconnecter Spotify
        </Button>
      </div>
    </>
  );
}

function Connect({ connect }: { connect: SpotifyState["connect"] }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fermer la fenêtre arrête l'attente.
  useEffect(() => () => void (isTauri() && invoke("cancel_spotify")), []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await connect(id);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  return (
    <>
      <DialogTitle>Connecter Spotify</DialogTitle>
      <DialogDescription>Spotify demande que l’app soit inscrite à ton nom. C’est gratuit avec ton compte Premium.</DialogDescription>
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>
          Ouvre{" "}
          <a
            href={DASHBOARD}
            className={cn("rounded-sm text-ring underline underline-offset-4", FOCUS)}
            onClick={(e) => {
              e.preventDefault();
              openLink(DASHBOARD);
            }}
          >
            le tableau de bord de Spotify
          </a>
          , connecte-toi et clique sur « Create app ».
        </li>
        <li>Mets « Everdock » comme nom et comme description.</li>
        <li>
          Dans « Redirect URIs », colle <code className="rounded bg-secondary px-1.5 py-0.5 select-text">{REDIRECT}</code>, puis « Add ».
        </li>
        <li>Coche « Web API », accepte les conditions et enregistre.</li>
        <li>Dans « Settings », copie le « Client ID » et colle-le ici.</li>
      </ol>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="spotify-id">Client ID</Label>
          <Input id="spotify-id" required autoComplete="off" spellCheck={false} value={id} onChange={(e) => setId(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "J’attends ta réponse sur le site de Spotify…" : "Se connecter"}
        </Button>
        <p className="text-sm text-muted-foreground">Everdock pourra voir tes playlists et lancer la lecture, sans rien modifier. Il ne voit jamais ton mot de passe.</p>
      </form>
    </>
  );
}
