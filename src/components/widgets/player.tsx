import { ArrowLeft, Heart, ListMusic, ListPlus, ListVideo, LoaderCircle, Play, Search, Shuffle, XIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectSpotify } from "@/components/widgets/connect-spotify";
import { CoverBackground, TrackControls, Volume, type NowPlaying } from "@/components/widgets/now-playing";
import { Cover } from "@/components/widgets/playlists";
import brands from "@/lib/brands.json";
import { openLink } from "@/lib/deals";
import { trackLength, type Order, type Playlist, type Track } from "@/lib/playlists";
import { addToQueue, getQueue, getTracks, search, type SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const SPOTIFY = brands.spotify;
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
const SEARCH_AFTER_MS = 400;
/** Spotify met un instant à changer de titre et de file. */
const QUEUE_AFTER_MS = 900;

const VIEWS = [
  ["playlists", "Playlists", ListMusic],
  ["liked", "Titres likés", Heart],
  ["search", "Recherche", Search],
  ["queue", "File d’attente", ListVideo],
] as const;
type View = (typeof VIEWS)[number][0];

/** Place l'animation : le panneau part de la carte, même taille et même centre. */
function place(panel: HTMLElement | null, card: HTMLElement | null) {
  if (!panel || !card) return;
  const from = card.getBoundingClientRect();
  const [width, height] = [panel.offsetWidth, panel.offsetHeight];
  const inset = (whole: number, part: number) => `${Math.max(0, (whole - part) / 2)}px`;
  panel.style.setProperty("--x", `${from.left + from.width / 2 - window.innerWidth / 2}px`);
  panel.style.setProperty("--y", `${from.top + from.height / 2 - window.innerHeight / 2}px`);
  panel.style.setProperty("--clip", `inset(${inset(height, from.height)} ${inset(width, from.width)} round 28px)`);
}

/** Le widget de musique en grand : la lecture d'un côté, Spotify de l'autre. */
export function Player({ open, onOpenChange, from, now, spotify }: { open: boolean; onOpenChange: (open: boolean) => void; from: RefObject<HTMLElement | null>; now: NowPlaying; spotify: SpotifyState }) {
  const panel = useRef<HTMLDivElement | null>(null);
  const mount = useCallback(
    (node: HTMLDivElement | null) => {
      panel.current = node;
      place(node, from.current);
    },
    [from],
  );
  const change = (next: boolean) => {
    // La fenêtre a pu changer de taille entre-temps.
    place(panel.current, from.current);
    onOpenChange(next);
  };
  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 duration-300 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          ref={mount}
          aria-describedby={undefined}
          className="grow-from fixed inset-0 z-50 m-auto grid h-[min(44rem,calc(100%-2rem))] w-[min(72rem,calc(100%-2rem))] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-2xl bg-popover shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)] outline-none md:grid-cols-[20rem_minmax(0,1fr)] md:grid-rows-1"
        >
          <section aria-label="Lecture en cours" className="relative isolate flex min-w-0 flex-col justify-end gap-3 bg-secondary/40 p-5 text-shadow-[0_1px_10px_rgb(0_0_0/0.7)] md:p-6">
            {now.cover && <CoverBackground cover={now.cover} />}
            <Dialog.Title className="pr-12 text-lg md:mb-auto">Musique et son</Dialog.Title>
            {now.track ? <TrackControls now={now} /> : <p className="text-muted-foreground">Rien en lecture.</p>}
            <Volume now={now} />
          </section>
          <section aria-label="Spotify" className="flex min-h-0 min-w-0 flex-col gap-4 p-5 pb-0 md:p-6 md:pb-0">
            {spotify.playlists ? (
              <Browse spotify={spotify} list={spotify.playlists} playing={now.track?.title ?? null} />
            ) : (
              spotify.playlists === null && (
                <div className="scroll-area -mx-2 flex min-h-0 flex-col gap-5 px-2 pb-6">
                  <ConnectSpotify connect={spotify.connect} />
                </div>
              )
            )}
          </section>
          <Dialog.Close aria-label="Fermer" className={cn("press absolute top-3 right-3 z-10 grid size-11 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-secondary md:top-5 md:right-5 [&_svg]:size-5", FOCUS)}>
            <XIcon />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Browse({ spotify, list, playing }: { spotify: SpotifyState; list: Playlist[]; playing: string | null }) {
  const [view, setView] = useState<View>("playlists");
  const [opened, setOpened] = useState<Playlist | null>(null);
  const [words, setWords] = useState("");
  const go = (next: View) => {
    setOpened(null);
    setView(next);
  };
  return (
    <>
      <nav aria-label="Spotify" className="flex flex-wrap items-center justify-between gap-2 md:pr-14">
        <Segmented
          label="Partie de Spotify"
          value={view}
          onChange={go}
          options={VIEWS.map(([id, name, Icon]) => [
            id,
            <>
              <Icon aria-hidden className="size-4.5" />
              <span className={cn(id !== view && "max-lg:sr-only")}>{name}</span>
            </>,
          ])}
        />
        <Button variant="ghost" className="px-2.5" title="Ouvrir dans Spotify" onClick={() => openLink(`https://open.spotify.com/${opened ? `playlist/${opened.uri.split(":")[2]}` : ""}`)}>
          <svg aria-hidden viewBox="0 0 24 24" fill={SPOTIFY.color} className="size-6!">
            <path d={SPOTIFY.path} />
          </svg>
          Spotify
        </Button>
      </nav>
      {spotify.error && (
        <p role="alert" className="text-destructive">
          {spotify.error}
        </p>
      )}
      <div key={opened?.uri ?? view} className="rise flex min-h-0 flex-1 flex-col gap-4 [--from:10px]">
        {opened ? (
          <PlaylistPage playlist={opened} spotify={spotify} playing={playing} onBack={() => setOpened(null)} />
        ) : view === "playlists" ? (
          <>
            <Grid list={list} spotify={spotify} onOpen={setOpened} empty="Aucune playlist sur ce compte Spotify." />
            <div className="flex flex-wrap gap-2.5 pb-5">
              <Button variant="secondary" onClick={() => void spotify.refresh()}>
                Relire
              </Button>
              <Button variant="ghost" onClick={() => void spotify.disconnect()}>
                Déconnecter Spotify
              </Button>
            </div>
          </>
        ) : view === "liked" ? (
          <Pages playlist={null} spotify={spotify} playing={playing} />
        ) : view === "search" ? (
          <Finder words={words} setWords={setWords} spotify={spotify} playing={playing} onOpen={setOpened} />
        ) : (
          <Queue playing={playing} />
        )}
      </div>
    </>
  );
}

const count = (n: number) => `${n} titre${n > 1 ? "s" : ""}`;

function Grid({ list, spotify, onOpen, empty }: { list: Playlist[]; spotify: SpotifyState; onOpen: (playlist: Playlist) => void; empty: string }) {
  if (!list.length) return <p className="flex-1 text-muted-foreground">{empty}</p>;
  return (
    <ul className="scroll-area -mx-2 grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-1 pb-3">
      {list.map((p) => (
        <li key={p.uri} className="group relative rounded-xl p-2 hover:bg-secondary">
          <button type="button" onClick={() => onOpen(p)} className={cn("w-full cursor-pointer rounded-lg text-left", FOCUS)}>
            <span className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-secondary">
              <ListMusic aria-hidden strokeWidth={1.3} className="size-9 text-muted-foreground" />
              <Cover image={p.image} />
            </span>
            <span className="mt-2 block truncate leading-snug font-medium">{p.name}</span>
            <span className="block truncate text-sm text-muted-foreground">{[p.tracks > 0 && count(p.tracks), p.owner].filter(Boolean).join(", ")}</span>
          </button>
          <Button
            size="icon"
            aria-label={`Lancer ${p.name}`}
            disabled={spotify.starting !== null}
            onClick={() => void spotify.start({ playlist: p.uri })}
            className={cn("absolute top-[calc(100%-7.25rem)] right-4 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100", spotify.starting === p.uri && "opacity-100!")}
          >
            {spotify.starting === p.uri ? <LoaderCircle className="animate-spin" /> : <Play className="fill-current" />}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function PlaylistPage({ playlist, spotify, playing, onBack }: { playlist: Playlist; spotify: SpotifyState; playing: string | null; onBack: () => void }) {
  return (
    <>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="-ml-2" aria-label="Retour" onClick={onBack}>
          <ArrowLeft className="size-5!" />
        </Button>
        <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary max-sm:hidden">
          <ListMusic aria-hidden strokeWidth={1.4} className="size-6 text-muted-foreground" />
          <Cover image={playlist.image} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl leading-tight">{playlist.name}</h3>
          <p className="truncate text-sm text-muted-foreground">{[playlist.tracks > 0 && count(playlist.tracks), playlist.owner].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      <Pages playlist={playlist.uri} spotify={spotify} playing={playing} />
    </>
  );
}

/** Les titres d'une playlist, ou les titres likés sans `playlist`, page après page. */
function Pages({ playlist, spotify, playing }: { playlist: string | null; spotify: SpotifyState; playing: string | null }) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [page, setPage] = useState(0);
  const [state, setState] = useState<"loading" | "more" | "end">("loading");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    getTracks(playlist, page).then(
      (next) => {
        if (!current) return;
        setTracks((old) => [...old, ...next.tracks]);
        setState(next.more ? "more" : "end");
      },
      (e) => {
        if (!current) return;
        setError(String(e));
        setState("end");
      },
    );
    return () => {
      current = false;
    };
  }, [playlist, page]);

  // Les titres likés n'ont pas de playlist : on envoie les titres eux-mêmes.
  const all = (shuffle: boolean): Order => (playlist ? { playlist, shuffle } : { tracks: tracks.map((t) => t.uri), shuffle });
  const from = (index: number): Order => (playlist ? { playlist, tracks: [tracks[index].uri] } : { tracks: tracks.slice(index).map((t) => t.uri) });
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <Button disabled={spotify.starting !== null || (!playlist && !tracks.length)} onClick={() => void spotify.start(all(false))}>
          <Play className="fill-current" /> Lire
        </Button>
        <Button variant="secondary" disabled={spotify.starting !== null || (!playlist && !tracks.length)} onClick={() => void spotify.start(all(true))}>
          <Shuffle /> Aléatoire
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-muted-foreground">
          {error}
        </p>
      )}
      <TrackList tracks={tracks} playing={playing} starting={spotify.starting} onPlay={(i) => void spotify.start(from(i))}>
        {state === "loading" && <Loading />}
        {state === "more" && (
          <Button
            variant="secondary"
            className="mt-2 w-full"
            onClick={() => {
              setState("loading");
              setPage((p) => p + 1);
            }}
          >
            Afficher la suite
          </Button>
        )}
        {state === "end" && !error && !tracks.length && <p className="text-muted-foreground">Aucun titre ici pour l’instant.</p>}
      </TrackList>
    </>
  );
}

const Loading = () => (
  <div role="status" aria-label="Chargement" className="flex flex-col gap-2 pt-1">
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-12 bg-secondary" />
    ))}
  </div>
);

function TrackList({ tracks, playing, starting = null, onPlay, children }: { tracks: Track[]; playing: string | null; starting?: string | null; onPlay?: (index: number) => void; children?: React.ReactNode }) {
  /** Le titre ajouté à la file, ou le refus de Spotify. */
  const [note, setNote] = useState("");
  const add = (track: Track) =>
    addToQueue(track.uri).then(
      () => setNote(`« ${track.name} » est dans la file d’attente.`),
      (e) => setNote(String(e)),
    );
  return (
    <>
      <p role="status" className={cn("text-sm text-muted-foreground", !note && "sr-only")}>
        {note}
      </p>
      <div className="scroll-area -mx-2 min-h-0 flex-1 px-2 pb-5">
        <ol>
          {tracks.map((track, i) => {
            const on = track.name === playing;
            const text = (
              <>
                <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-secondary">
                  <Cover image={track.image} />
                  {onPlay && (
                    <span className={cn("absolute inset-0 grid place-items-center bg-black/55 opacity-0 group-hover:opacity-100", starting === track.uri && "opacity-100")}>
                      {starting === track.uri ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Play aria-hidden className="size-4.5 fill-current" />}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate leading-snug font-medium", on && "text-primary")}>{track.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{track.artist}</span>
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">{trackLength(track.seconds)}</span>
              </>
            );
            return (
              // Un titre peut être deux fois dans une liste.
              <li key={`${i}-${track.uri}`} className="group -mx-2 flex items-center rounded-lg hover:bg-secondary">
                {onPlay ? (
                  <button type="button" disabled={starting !== null} onClick={() => onPlay(i)} className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-2 text-left disabled:cursor-default", FOCUS)}>
                    {text}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3 p-2">{text}</div>
                )}
                {onPlay && (
                  <Button variant="ghost" size="icon" title="Ajouter à la file d’attente" aria-label={`Ajouter ${track.name} à la file d’attente`} onClick={() => void add(track)}>
                    <ListPlus className="size-4.5!" />
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        {children}
      </div>
    </>
  );
}

function Finder({ words, setWords, spotify, playing, onOpen }: { words: string; setWords: (words: string) => void; spotify: SpotifyState; playing: string | null; onOpen: (playlist: Playlist) => void }) {
  const [found, setFound] = useState<Awaited<ReturnType<typeof search>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<"tracks" | "playlists">("tracks");
  const asked = words.trim();
  useEffect(() => {
    setError(null);
    if (!asked) return setFound(null);
    let current = true;
    const timer = window.setTimeout(
      () =>
        void search(asked).then(
          (next) => current && setFound(next),
          (e) => current && setError(String(e)),
        ),
      SEARCH_AFTER_MS,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [asked]);
  return (
    <>
      <Input autoFocus aria-label="Chercher sur Spotify" placeholder="Un titre, un artiste, une playlist" value={words} onChange={(e) => setWords(e.target.value)} />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {asked && !found && !error && <Loading />}
      {found && (
        <>
          <Segmented
            label="Résultats"
            value={kind}
            onChange={setKind}
            options={[
              ["tracks", "Titres"],
              ["playlists", "Playlists"],
            ]}
          />
          {kind === "playlists" ? (
            <Grid list={found.playlists} spotify={spotify} onOpen={onOpen} empty="Aucune playlist trouvée." />
          ) : found.tracks.length ? (
            <TrackList tracks={found.tracks} playing={playing} starting={spotify.starting} onPlay={(i) => void spotify.start({ tracks: [found.tracks[i].uri] })} />
          ) : (
            <p className="text-muted-foreground">Aucun titre trouvé.</p>
          )}
        </>
      )}
    </>
  );
}

/** Le titre en cours, puis les suivants. Relue quand le titre change. */
function Queue({ playing }: { playing: string | null }) {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = useRef(false);
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(
      () => {
        read.current = true;
        getQueue().then(
          (next) => {
            if (!current) return;
            setTracks(next);
            setError(null);
          },
          (e) => current && setError(String(e)),
        );
      },
      read.current ? QUEUE_AFTER_MS : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [playing]);
  if (error) return <p role="alert" className="text-destructive">{error}</p>;
  if (!tracks) return <Loading />;
  if (!tracks.length) return <p className="text-muted-foreground">La file d’attente est vide. Lance une playlist sur Spotify pour la remplir.</p>;
  return <TrackList tracks={tracks} playing={playing} />;
}
