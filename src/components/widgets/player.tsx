import {
  ArrowLeft,
  Check,
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  ListPlus,
  ListVideo,
  LoaderCircle,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  XIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { Glider } from "@/components/effects/glider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectSpotify } from "@/components/widgets/connect-spotify";
import { Volume, type NowPlaying } from "@/components/widgets/now-playing";
import { Cover } from "@/components/widgets/playlists";
import brands from "@/lib/brands.json";
import { openLink } from "@/lib/deals";
import { trackLength, type Order, type Playlist, type Track } from "@/lib/playlists";
import { addToQueue, getQueue, getTracks, search, type SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const SPOTIFY = brands.spotify;
const FOCUS = "outline-none focus-visible:ring-[2px] focus-visible:ring-ring";
const SEARCH_AFTER_MS = 320;
const QUEUE_AFTER_MS = 550;
const EASE = [0.23, 1, 0.32, 1] as const;

const NAV_VIEWS = [
  ["playlists", "Playlists", ListMusic],
  ["liked", "Titres likés", Heart],
  ["albums", "Albums", Disc3],
  ["search", "Recherche", Search],
  ["queue", "File d’attente", ListVideo],
] as const;
type View = (typeof NAV_VIEWS)[number][0];

/** Place l'animation d'ouverture depuis la carte source. */
function place(panel: HTMLElement | null, card: HTMLElement | null) {
  if (!panel || !card) return;
  const from = card.getBoundingClientRect();
  const [width, height] = [panel.offsetWidth, panel.offsetHeight];
  const inset = (whole: number, part: number) => `${Math.max(0, (whole - part) / 2)}px`;
  panel.style.setProperty("--x", `${from.left + from.width / 2 - window.innerWidth / 2}px`);
  panel.style.setProperty("--y", `${from.top + from.height / 2 - window.innerHeight / 2}px`);
  panel.style.setProperty("--clip", `inset(${inset(height, from.height)} ${inset(width, from.width)} round 28px)`);
}

/** Lecteur Spotify plein écran — Modèle Horizon Immersif : bibliothèque latérale, scène animée et barre lecteur en bas. */
export function Player({
  open,
  onOpenChange,
  from,
  now,
  spotify,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from: RefObject<HTMLElement | null>;
  now: NowPlaying;
  spotify: SpotifyState;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<View>("liked");
  const [opened, setOpened] = useState<Playlist | null>(null);
  const [navDir, setNavDir] = useState<1 | -1>(1);
  const [trackDir, setTrackDir] = useState<1 | -1>(1);
  const [words, setWords] = useState("");

  const mount = useCallback(
    (node: HTMLDivElement | null) => {
      panel.current = node;
      place(node, from.current);
    },
    [from],
  );
  const change = (next: boolean) => {
    place(panel.current, from.current);
    onOpenChange(next);
  };

  const go = (next: View) => {
    const oldIdx = NAV_VIEWS.findIndex(([id]) => id === view);
    const nextIdx = NAV_VIEWS.findIndex(([id]) => id === next);
    setNavDir(nextIdx >= oldIdx ? 1 : -1);
    setOpened(null);
    setView(next);
  };

  const openPlaylist = (playlist: Playlist) => {
    setNavDir(1);
    setView("playlists");
    setOpened(playlist);
  };

  const closePlaylist = () => {
    setNavDir(-1);
    setOpened(null);
  };

  const playlists = spotify.playlists ?? [];

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md duration-250 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          ref={mount}
          aria-describedby={undefined}
          className="grow-from fixed inset-0 z-50 m-auto flex h-[min(56rem,calc(100%-2rem))] w-[min(92rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl bg-[#070b14]/96 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_0_0_1px_rgb(255_255_255/0.09),0_32px_90px_-20px_rgb(0_0_0/0.95)] outline-none"
        >
          <Dialog.Title className="sr-only">Spotify — Lecteur plein écran</Dialog.Title>

          {/* Halo ambiant dynamique extrait de la pochette en cours */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <AnimatePresence mode="sync">
              {now.cover && (
                <motion.img
                  key={now.cover}
                  src={now.cover}
                  alt=""
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.24 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: EASE }}
                  className="absolute -top-24 left-1/3 size-[680px] -translate-x-1/2 scale-125 rounded-full object-cover blur-[110px] saturate-150"
                />
              )}
            </AnimatePresence>
            <div className="absolute inset-0 bg-[radial-gradient(80%_70%_at_50%_0%,transparent,rgb(7_11_20/0.86)_75%,rgb(7_11_20/0.98)_100%)]" />
          </div>

          {/* Zone supérieure : barre latérale bibliothèque + scène principale */}
          <div className="flex min-h-0 flex-1">
            {/* Barre latérale vitrée */}
            <aside className="hidden w-60 shrink-0 flex-col border-r border-white/8 bg-[#0b1120]/65 p-4 backdrop-blur-xl md:flex lg:w-64">
              <div className="mb-5 flex items-center gap-2.5 px-2">
                <svg aria-hidden viewBox="0 0 24 24" fill={SPOTIFY.color} className="size-6 shrink-0">
                  <path d={SPOTIFY.path} />
                </svg>
                <span className="text-[17px] font-semibold tracking-tight text-white">Spotify</span>
              </div>

              <nav aria-label="Sections Spotify" className="flex flex-col gap-1">
                {NAV_VIEWS.map(([id, label, Icon]) => {
                  const active = !opened && view === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => go(id)}
                      className={cn(
                        "press relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors duration-150",
                        active ? "text-white" : "text-white/62 hover:bg-white/[0.05] hover:text-white/92",
                        FOCUS,
                      )}
                    >
                      {active && (
                        <Glider
                          group="spotify-nav"
                          radius={12}
                          className="absolute! inset-0! bg-white/[0.11] shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_0_0_1px_rgb(255_255_255/0.1)]"
                        />
                      )}
                      <Icon
                        aria-hidden
                        className={cn("relative size-4.5 shrink-0", active && id === "liked" ? "text-[#1ed760]" : active ? "text-white" : "text-white/60")}
                      />
                      <span className="relative truncate">{label}</span>
                    </button>
                  );
                })}
              </nav>

              {spotify.playlists && playlists.length > 0 && (
                <>
                  <div className="my-4 border-t border-white/8" />
                  <p className="mb-2 px-2 text-[11px] font-semibold tracking-[0.12em] text-white/45 uppercase">
                    Tes playlists
                  </p>
                  <ul className="scroll-area -mx-1.5 flex min-h-0 flex-1 flex-col gap-0.5 px-1.5">
                    {playlists.map((p) => {
                      const active = opened?.uri === p.uri;
                      return (
                        <li key={p.uri}>
                          <button
                            type="button"
                            onClick={() => openPlaylist(p)}
                            className={cn(
                              "press flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[13.5px] transition-colors duration-150",
                              active
                                ? "bg-white/12 font-medium text-white ring-1 ring-inset ring-white/12"
                                : "text-white/70 hover:bg-white/[0.06] hover:text-white",
                              FOCUS,
                            )}
                          >
                            <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/8">
                              <ListMusic aria-hidden strokeWidth={1.4} className="size-4 text-white/45" />
                              <Cover image={p.image} />
                            </span>
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              {spotify.playlists && (
                <div className="mt-3 flex items-center gap-1.5 border-t border-white/8 pt-3">
                  <Button variant="ghost" size="sm" className="h-8 flex-1 justify-start text-xs text-white/65 hover:text-white" onClick={() => void spotify.refresh()}>
                    <RefreshCw className="size-3.5" />
                    Actualiser
                  </Button>
                  <Button variant="ghost" size="sm" className="h-8 text-xs text-white/50 hover:text-destructive" onClick={() => void spotify.disconnect()}>
                    Déconnecter
                  </Button>
                </div>
              )}
            </aside>

            {/* Scène principale */}
            <section aria-label="Bibliothèque Spotify" className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Barre supérieure : recherche instantanée + actions */}
              <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/6 px-6 py-4">
                <div className="relative min-w-0 flex-1 max-w-md">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45" />
                  <Input
                    type="search"
                    aria-label="Chercher sur Spotify"
                    placeholder="Rechercher un titre, un artiste, une playlist…"
                    value={words}
                    onChange={(e) => {
                      const next = e.target.value;
                      setWords(next);
                      if (next.trim() && view !== "search") {
                        setOpened(null);
                        setView("search");
                      }
                    }}
                    className="h-10 rounded-full border-white/10 bg-white/[0.06] pl-10 text-sm text-white placeholder:text-white/45"
                  />
                </div>

                {/* Navigation compacte mobile/petite fenêtre */}
                <div className="flex items-center gap-1 md:hidden">
                  {NAV_VIEWS.map(([id, label, Icon]) => (
                    <Button
                      key={id}
                      variant={!opened && view === id ? "secondary" : "ghost"}
                      size="icon"
                      aria-label={label}
                      className="size-9 rounded-full"
                      onClick={() => go(id)}
                    >
                      <Icon className="size-4" />
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-9 rounded-full bg-white/[0.07] px-3.5 text-xs font-medium text-white/88 ring-1 ring-inset ring-white/10 hover:bg-white/[0.14]"
                    onClick={() => openLink(`https://open.spotify.com/${opened ? `playlist/${opened.uri.split(":")[2]}` : ""}`)}
                  >
                    <span>Ouvrir Spotify</span>
                    <ExternalLink className="size-3.5 opacity-75" />
                  </Button>
                  <Dialog.Close
                    aria-label="Fermer"
                    className={cn(
                      "press grid size-9 cursor-pointer place-items-center rounded-full bg-white/[0.07] text-white/75 ring-1 ring-inset ring-white/10 hover:bg-white/[0.14] hover:text-white [&_svg]:size-4.5",
                      FOCUS,
                    )}
                  >
                    <XIcon />
                  </Dialog.Close>
                </div>
              </header>

              {/* Contenu principal animé */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pt-5">
                {spotify.error && (
                  <p role="alert" className="mb-3 rounded-xl bg-destructive/12 px-3.5 py-2 text-sm text-destructive ring-1 ring-destructive/30">
                    {spotify.error}
                  </p>
                )}

                {spotify.playlists === null ? (
                  <div className="scroll-area -mx-2 flex min-h-0 flex-1 flex-col gap-5 px-2 pb-6">
                    <ConnectSpotify connect={spotify.connect} />
                  </div>
                ) : spotify.playlists === undefined ? (
                  <Loading />
                ) : (
                  <AnimatePresence mode="popLayout" initial={false} custom={navDir}>
                    <motion.div
                      key={opened?.uri ?? view}
                      custom={navDir}
                      initial={{ opacity: 0, x: navDir * 22 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: navDir * -16 }}
                      transition={{ duration: 0.24, ease: EASE }}
                      className="flex min-h-0 flex-1 flex-col gap-4"
                    >
                      {opened ? (
                        <PlaylistPage
                          playlist={opened}
                          spotify={spotify}
                          playing={now.track?.title ?? null}
                          isPlaying={Boolean(now.track?.playing)}
                          onBack={closePlaylist}
                        />
                      ) : view === "liked" ? (
                        <LikedPage
                          spotify={spotify}
                          playing={now.track?.title ?? null}
                          isPlaying={Boolean(now.track?.playing)}
                        />
                      ) : view === "playlists" ? (
                        <Grid list={playlists} spotify={spotify} onOpen={openPlaylist} empty="Aucune playlist sur ce compte Spotify." />
                      ) : view === "albums" ? (
                        <AlbumsPage
                          spotify={spotify}
                          playing={now.track?.title ?? null}
                          isPlaying={Boolean(now.track?.playing)}
                        />
                      ) : view === "search" ? (
                        <Finder
                          words={words}
                          spotify={spotify}
                          playing={now.track?.title ?? null}
                          isPlaying={Boolean(now.track?.playing)}
                          onOpen={openPlaylist}
                        />
                      ) : (
                        <Queue playing={now.track?.title ?? null} isPlaying={Boolean(now.track?.playing)} />
                      )}
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </section>
          </div>

          {/* Barre lecteur pleine largeur en bas avec barre de progression animée */}
          <footer className="relative flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-white/8 bg-[#0b1120]/90 px-5 py-3 backdrop-blur-2xl">
            {now.track && now.track.position !== null && now.track.length !== null && now.track.length > 0 && (
              <LiveTrackProgress
                key={now.track.title}
                position={now.track.position}
                length={now.track.length}
                playing={now.track.playing}
              />
            )}

            {/* Gauche : pochette + titre / artiste avec transition directionnelle */}
            <div className="flex min-w-0 flex-1 basis-52 items-center gap-3.5">
              <div className="relative size-12 shrink-0">
                {now.track?.playing && (
                  <motion.span
                    aria-hidden
                    animate={{ opacity: [0.35, 0.7, 0.35], scale: [0.96, 1.06, 0.96] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                    className="pointer-events-none absolute -inset-1 rounded-2xl bg-[#1ed760]/25 blur-md"
                  />
                )}
                <div className="relative size-full overflow-hidden rounded-xl bg-white/8 ring-1 ring-white/14">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {now.cover ? (
                      <motion.img
                        key={now.cover}
                        src={now.cover}
                        alt=""
                        draggable={false}
                        initial={{ opacity: 0, scale: 1.08 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.32, ease: EASE }}
                        className="size-full object-cover"
                      />
                    ) : (
                      <motion.span
                        key="empty-cover"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="grid size-full place-items-center text-white/45"
                      >
                        <Music className="size-5" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              <div className="min-w-0 flex-1 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false} custom={trackDir}>
                  <motion.div
                    key={now.track ? `${now.track.title}|${now.track.artist}` : "idle"}
                    custom={trackDir}
                    initial={{ opacity: 0, x: trackDir * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: trackDir * -16 }}
                    transition={{ duration: 0.22, ease: EASE }}
                    className="min-w-0"
                  >
                    <p className="truncate text-[14.5px] leading-tight font-medium text-white">
                      {now.track ? now.track.title : "Rien en lecture"}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-white/60">
                      {now.track ? now.track.artist || "Artiste inconnu" : "Choisis un titre ou une playlist"}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Centre : commandes de transport avec morphing Play/Pause */}
            <div className="flex shrink-0 items-center gap-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                disabled={!now.track}
                aria-label="Morceau précédent"
                onClick={() => {
                  setTrackDir(-1);
                  now.control("previous");
                }}
                className={cn(
                  "grid size-9 cursor-pointer place-items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-35",
                  FOCUS,
                )}
              >
                <SkipBack className="size-4.5" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                disabled={!now.track}
                aria-label={now.track?.playing ? "Mettre en pause" : "Lire"}
                onClick={() => now.control("toggle")}
                className={cn(
                  "relative grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full bg-white text-[#070b14] shadow-[0_8px_24px_-6px_rgb(255_255_255/0.65)] transition-colors hover:bg-white/92 disabled:opacity-40",
                  FOCUS,
                )}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={now.track?.playing ? "pause" : "play"}
                    initial={{ opacity: 0, scale: 0.65, rotate: -25 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.65, rotate: 25 }}
                    transition={{ duration: 0.16, ease: EASE }}
                    className="grid place-items-center"
                  >
                    {now.track?.playing ? (
                      <Pause className="size-5 fill-current" />
                    ) : (
                      <Play className="size-5 translate-x-[1px] fill-current" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.88 }}
                disabled={!now.track}
                aria-label="Morceau suivant"
                onClick={() => {
                  setTrackDir(1);
                  now.control("next");
                }}
                className={cn(
                  "grid size-9 cursor-pointer place-items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-35",
                  FOCUS,
                )}
              >
                <SkipForward className="size-4.5" />
              </motion.button>
            </div>

            {/* Droite : file d'attente + volume */}
            <div className="flex min-w-0 flex-1 basis-52 items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="File d’attente"
                aria-pressed={!opened && view === "queue"}
                title="File d’attente"
                onClick={() => go(view === "queue" && !opened ? "liked" : "queue")}
                className={cn("size-9 rounded-full", !opened && view === "queue" && "bg-white/14 text-[#1ed760]")}
              >
                <ListVideo className="size-4.5" />
              </Button>
              <div className="w-44 max-w-full">
                <Volume now={now} small />
              </div>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const count = (n: number) => `${n} titre${n > 1 ? "s" : ""}`;

/** Barre de progression fine en haut du lecteur, synchronisée en temps réel pendant la lecture. */
function LiveTrackProgress({ position, length, playing }: { position: number; length: number; playing: boolean }) {
  const anchor = useMemo(() => ({ position, at: Date.now() }), [position, playing]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [playing]);
  const current = Math.min(length, anchor.position + (playing ? Math.max(0, now - anchor.at) / 1000 : 0));
  const ratio = Math.min(1, Math.max(0, current / length));
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-white/8">
      <div
        className="h-full w-full origin-left bg-linear-to-r from-[#1ed760] via-[#5ce0b8] to-[#7cc4ff] transition-transform duration-500 ease-linear"
        style={{ transform: `scaleX(${ratio.toFixed(4)})` }}
      />
    </div>
  );
}

function LikedPage({ spotify, playing, isPlaying }: { spotify: SpotifyState; playing: string | null; isPlaying: boolean }) {
  return (
    <>
      <div className="flex flex-wrap items-end gap-5 pb-1">
        <span className="grid size-24 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-[#5b4bff] via-[#3898e8] to-[#5ce0b8] shadow-[0_18px_40px_-14px_rgb(91_75_255/0.65)] ring-1 ring-inset ring-white/20">
          <Heart aria-hidden className="size-10 fill-white text-white" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-[0.14em] text-white/55 uppercase">Bibliothèque</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight text-white">Titres likés</h2>
        </div>
      </div>
      <Pages playlist={null} spotify={spotify} playing={playing} isPlaying={isPlaying} />
    </>
  );
}

function AlbumsPage({ spotify, playing, isPlaying }: { spotify: SpotifyState; playing: string | null; isPlaying: boolean }) {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void getTracks(null, 0).then(
      (res) => current && setTracks(res.tracks),
      () => current && setTracks([]),
    );
    return () => {
      current = false;
    };
  }, []);

  // Regroupe les titres likés par pochette / artiste pour offrir une vraie galerie d'albums jouables.
  const albums = useMemo(() => {
    if (!tracks) return [];
    const map = new Map<string, { key: string; title: string; artist: string; image: string | null; tracks: Track[] }>();
    for (const t of tracks) {
      const key = t.image || `${t.artist}`;
      const found = map.get(key);
      if (found) {
        found.tracks.push(t);
      } else {
        map.set(key, { key, title: t.artist || t.name, artist: t.artist, image: t.image, tracks: [t] });
      }
    }
    return [...map.values()];
  }, [tracks]);

  const activeAlbum = albums.find((a) => a.key === selectedKey) ?? null;

  if (!tracks) return <Loading />;
  if (activeAlbum) {
    return (
      <>
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="-ml-2 rounded-full" aria-label="Retour aux albums" onClick={() => setSelectedKey(null)}>
            <ArrowLeft className="size-5!" />
          </Button>
          <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/8 ring-1 ring-white/12">
            <Disc3 aria-hidden className="size-7 text-white/45" />
            <Cover image={activeAlbum.image} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-2xl font-semibold text-white">{activeAlbum.title}</h3>
            <p className="text-sm text-white/60">{count(activeAlbum.tracks.length)}</p>
          </div>
          <Button
            className="h-10 rounded-full bg-white! bg-none! px-5 font-semibold text-[#070b14]! hover:bg-white/90!"
            disabled={spotify.starting !== null}
            onClick={() =>
              void spotify.start(
                { tracks: activeAlbum.tracks.map((t) => t.uri) },
                { title: activeAlbum.tracks[0].name, artist: activeAlbum.tracks[0].artist },
              )
            }
          >
            <Play className="size-4 fill-current" />
            Lire
          </Button>
        </div>
        <TrackList
          tracks={activeAlbum.tracks}
          playing={playing}
          isPlaying={isPlaying}
          starting={spotify.starting}
          onPlay={(i) =>
            void spotify.start(
              { tracks: activeAlbum.tracks.slice(i).map((t) => t.uri) },
              { title: activeAlbum.tracks[i].name, artist: activeAlbum.tracks[i].artist },
            )
          }
        />
      </>
    );
  }

  if (!albums.length) {
    return <p className="text-muted-foreground">Aime quelques titres sur Spotify pour voir tes albums apparaître ici.</p>;
  }

  return (
    <ul className="scroll-area -mx-2 grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 px-2 pb-5">
      {albums.map((album) => (
        <li key={album.key} className="group relative rounded-2xl bg-white/[0.03] p-2.5 ring-1 ring-inset ring-white/6 transition-colors hover:bg-white/[0.08]">
          <button type="button" onClick={() => setSelectedKey(album.key)} className={cn("w-full cursor-pointer rounded-xl text-left", FOCUS)}>
            <span className="relative grid aspect-square place-items-center overflow-hidden rounded-xl bg-white/8">
              <Disc3 aria-hidden strokeWidth={1.3} className="size-10 text-white/40" />
              <Cover image={album.image} />
            </span>
            <span className="mt-2.5 block truncate text-sm font-medium text-white">{album.title}</span>
            <span className="block truncate text-xs text-white/55">{count(album.tracks.length)}</span>
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            aria-label={`Lire ${album.title}`}
            disabled={spotify.starting !== null}
            onClick={() =>
              void spotify.start(
                { tracks: album.tracks.map((t) => t.uri) },
                { title: album.tracks[0].name, artist: album.tracks[0].artist },
              )
            }
            className="absolute right-4 bottom-15 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-[#070b14] opacity-0 shadow-lg transition-[opacity,transform] duration-150 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Play className="size-4.5 translate-x-[0.5px] fill-current" />
          </motion.button>
        </li>
      ))}
    </ul>
  );
}

function Grid({ list, spotify, onOpen, empty }: { list: Playlist[]; spotify: SpotifyState; onOpen: (playlist: Playlist) => void; empty: string }) {
  if (!list.length) return <p className="flex-1 text-muted-foreground">{empty}</p>;
  return (
    <ul className="scroll-area -mx-2 grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 px-2 pb-5">
      {list.map((p, i) => (
        <motion.li
          key={p.uri}
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.24, delay: Math.min(i, 9) * 0.028, ease: EASE }}
          className="group relative rounded-2xl bg-white/[0.03] p-2.5 ring-1 ring-inset ring-white/6 transition-[background-color,box-shadow] duration-200 hover:bg-white/[0.08] hover:ring-white/14"
        >
          <button type="button" onClick={() => onOpen(p)} className={cn("w-full cursor-pointer rounded-xl text-left", FOCUS)}>
            <span className="relative grid aspect-square place-items-center overflow-hidden rounded-xl bg-white/8 [&>img]:transition-transform [&>img]:duration-300 [&>img]:ease-out group-hover:[&>img]:scale-105">
              <ListMusic aria-hidden strokeWidth={1.3} className="size-10 text-white/40" />
              <Cover image={p.image} />
            </span>
            <span className="mt-2.5 block truncate text-sm font-medium text-white">{p.name}</span>
            <span className="block truncate text-xs text-white/55">{[p.tracks > 0 && count(p.tracks), p.owner].filter(Boolean).join(" · ")}</span>
          </button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            aria-label={`Lancer ${p.name}`}
            disabled={spotify.starting !== null}
            onClick={() => void spotify.start({ playlist: p.uri })}
            className={cn(
              "absolute right-4 bottom-15 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-[#070b14] opacity-0 shadow-lg transition-[opacity,transform] duration-200 ease-out translate-y-2 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100",
              spotify.starting === p.uri && "translate-y-0 opacity-100!",
            )}
          >
            {spotify.starting === p.uri ? (
              <LoaderCircle className="size-4.5 animate-spin" />
            ) : (
              <Play className="size-4.5 translate-x-[0.5px] fill-current" />
            )}
          </motion.button>
        </motion.li>
      ))}
    </ul>
  );
}

function PlaylistPage({
  playlist,
  spotify,
  playing,
  isPlaying,
  onBack,
}: {
  playlist: Playlist;
  spotify: SpotifyState;
  playing: string | null;
  isPlaying: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <div className="flex items-end gap-4 pb-1">
        <Button variant="ghost" size="icon" className="-ml-2 self-center rounded-full" aria-label="Retour" onClick={onBack}>
          <ArrowLeft className="size-5!" />
        </Button>
        <span className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/8 shadow-xl ring-1 ring-white/15 max-sm:hidden">
          <ListMusic aria-hidden strokeWidth={1.4} className="size-9 text-white/45" />
          <Cover image={playlist.image} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-[0.14em] text-white/55 uppercase">Playlist</p>
          <h3 className="mt-1 truncate text-3xl leading-tight font-semibold text-white">{playlist.name}</h3>
          <p className="mt-1 truncate text-sm text-white/60">
            {[playlist.tracks > 0 && count(playlist.tracks), playlist.owner].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <Pages playlist={playlist.uri} spotify={spotify} playing={playing} isPlaying={isPlaying} />
    </>
  );
}

/** Les titres d'une playlist, ou les titres likés sans `playlist`, page après page. */
function Pages({
  playlist,
  spotify,
  playing,
  isPlaying,
}: {
  playlist: string | null;
  spotify: SpotifyState;
  playing: string | null;
  isPlaying: boolean;
}) {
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

  const all = (shuffle: boolean): Order => (playlist ? { playlist, shuffle } : { tracks: tracks.map((t) => t.uri), shuffle });
  const from = (index: number): Order => (playlist ? { playlist, tracks: [tracks[index].uri] } : { tracks: tracks.slice(index).map((t) => t.uri) });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          disabled={spotify.starting !== null || (!playlist && !tracks.length)}
          onClick={() =>
            void spotify.start(
              all(false),
              tracks[0] ? { title: tracks[0].name, artist: tracks[0].artist } : undefined,
            )
          }
          className="h-10 rounded-full bg-white! bg-none! px-6 font-semibold text-[#070b14]! shadow-[0_8px_24px_-8px_rgb(255_255_255/0.55)] hover:bg-white/92!"
        >
          <Play className="size-4 fill-current" /> Lire
        </Button>
        <Button
          variant="secondary"
          disabled={spotify.starting !== null || (!playlist && !tracks.length)}
          onClick={() => void spotify.start(all(true))}
          className="h-10 rounded-full bg-white/10 px-5 font-medium text-white ring-1 ring-inset ring-white/14 hover:bg-white/16"
        >
          <Shuffle className="size-4" /> Aléatoire
        </Button>
        {tracks.length > 0 && <span className="ml-1 text-xs text-white/50 tabular-nums">{count(tracks.length)}</span>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <TrackList
        tracks={tracks}
        playing={playing}
        isPlaying={isPlaying}
        starting={spotify.starting}
        onPlay={(i) => void spotify.start(from(i), { title: tracks[i].name, artist: tracks[i].artist })}
      >
        {state === "loading" && <Loading />}
        {state === "more" && (
          <Button
            variant="secondary"
            className="mt-3 w-full rounded-xl"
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
    {[0, 1, 2, 3, 4].map((i) => (
      <Skeleton key={i} className="h-13 rounded-xl bg-white/[0.06]" />
    ))}
  </div>
);

function EqualizerBars() {
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-[2px]">
      <span className="eq-bar w-[2.5px] h-full origin-bottom rounded-full bg-[#1ed760]" style={{ animationDelay: "0ms" }} />
      <span className="eq-bar w-[2.5px] h-full origin-bottom rounded-full bg-[#1ed760]" style={{ animationDelay: "180ms" }} />
      <span className="eq-bar w-[2.5px] h-full origin-bottom rounded-full bg-[#1ed760]" style={{ animationDelay: "320ms" }} />
    </span>
  );
}

function TrackList({
  tracks,
  playing,
  isPlaying,
  starting = null,
  onPlay,
  children,
}: {
  tracks: Track[];
  playing: string | null;
  isPlaying: boolean;
  starting?: string | null;
  onPlay?: (index: number) => void;
  children?: React.ReactNode;
}) {
  const [note, setNote] = useState("");
  const [queuedUri, setQueuedUri] = useState<string | null>(null);
  const add = (track: Track) =>
    addToQueue(track.uri).then(
      () => {
        setQueuedUri(track.uri);
        setNote(`« ${track.name} » est dans la file d’attente.`);
        window.setTimeout(() => setQueuedUri((cur) => (cur === track.uri ? null : cur)), 1600);
      },
      (e) => setNote(String(e)),
    );
  return (
    <>
      <p role="status" className={cn("text-xs text-[#5ce0b8]", !note && "sr-only")}>
        {note}
      </p>
      <div className="scroll-area -mx-2 min-h-0 flex-1 px-2 pb-5">
        <ol className="flex flex-col gap-1">
          {tracks.map((track, i) => {
            const on = track.name === playing;
            const justQueued = queuedUri === track.uri;
            const text = (
              <>
                <span className="w-6 shrink-0 text-center text-xs text-white/45 tabular-nums">
                  {on && isPlaying ? <EqualizerBars /> : i + 1}
                </span>
                <span className="relative grid size-10.5 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/8">
                  <Cover image={track.image} />
                  {onPlay && (
                    <span className={cn("absolute inset-0 grid place-items-center bg-black/55 opacity-0 transition-opacity duration-150 group-hover:opacity-100", starting === track.uri && "opacity-100")}>
                      {starting === track.uri ? <LoaderCircle aria-hidden className="size-4.5 animate-spin" /> : <Play aria-hidden className="size-4 fill-current text-white" />}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[14.5px] leading-snug font-medium transition-colors duration-150", on ? "text-[#1ed760]" : "text-white/92")}>
                    {track.name}
                  </span>
                  <span className="block truncate text-xs text-white/58">{track.artist}</span>
                </span>
                <span className="text-xs text-white/50 tabular-nums">{trackLength(track.seconds)}</span>
              </>
            );
            return (
              <motion.li
                key={`${i}-${track.uri}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.022, ease: EASE }}
                className={cn(
                  "group relative flex items-center rounded-xl transition-colors duration-150",
                  !on && "hover:bg-white/[0.06]",
                )}
              >
                {on && (
                  <motion.span
                    layoutId="spotify-active-track"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-xl bg-white/[0.11] ring-1 ring-inset ring-white/14"
                  />
                )}
                {onPlay ? (
                  <button
                    type="button"
                    disabled={starting !== null}
                    onClick={() => onPlay(i)}
                    className={cn("relative flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left disabled:cursor-default", FOCUS)}
                  >
                    {text}
                  </button>
                ) : (
                  <div className="relative flex min-w-0 flex-1 items-center gap-3 px-2.5 py-2">{text}</div>
                )}
                {onPlay && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "relative mr-1.5 size-8 rounded-full transition-opacity focus-visible:opacity-100",
                      justQueued
                        ? "text-[#5ce0b8] opacity-100"
                        : "text-white/45 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white",
                    )}
                    title="Ajouter à la file d’attente"
                    aria-label={`Ajouter ${track.name} à la file d’attente`}
                    onClick={() => void add(track)}
                  >
                    {justQueued ? <Check className="size-4!" /> : <ListPlus className="size-4!" />}
                  </Button>
                )}
              </motion.li>
            );
          })}
        </ol>
        {children}
      </div>
    </>
  );
}

function Finder({
  words,
  spotify,
  playing,
  isPlaying,
  onOpen,
}: {
  words: string;
  spotify: SpotifyState;
  playing: string | null;
  isPlaying: boolean;
  onOpen: (playlist: Playlist) => void;
}) {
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

  if (!asked) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-white/55">
        <Search className="size-8 opacity-50" />
        <p className="text-sm">Tape un titre, un artiste ou une playlist dans la barre en haut.</p>
      </div>
    );
  }

  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!found && !error && <Loading />}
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
            <TrackList
              tracks={found.tracks}
              playing={playing}
              isPlaying={isPlaying}
              starting={spotify.starting}
              onPlay={(i) =>
                void spotify.start(
                  { tracks: [found.tracks[i].uri] },
                  { title: found.tracks[i].name, artist: found.tracks[i].artist },
                )
              }
            />
          ) : (
            <p className="text-muted-foreground">Aucun titre trouvé.</p>
          )}
        </>
      )}
    </>
  );
}

/** Le titre en cours, puis les suivants. Relue quand le titre change. */
function Queue({ playing, isPlaying }: { playing: string | null; isPlaying: boolean }) {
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
  return <TrackList tracks={tracks} playing={playing} isPlaying={isPlaying} />;
}
