import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Pin, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useNowPlaying } from "@/components/widgets/now-playing";
import { beside, EMPTY, EVENT_SOON_MS, news, priorities, snoozed, soon, useIslandSettings, useShared, useSnooze, type Feed, type Item, type Told, type View } from "@/lib/island";
import { downloads, mic, type Kept } from "@/lib/island-live";
import { IslandView, type IslandMetricsOverrides, type IslandPresentation } from "@/lib/islandcn";
import type { ShapeTarget } from "@/lib/islandcn/geometry";
import { useSpotify } from "@/lib/spotify";
import { load, store } from "@/lib/storage";
import { useNow } from "./bits";
import { Clock, AlertLine, alerts, available, Bubble, mini, Pane, volumeMini, VIEWS, type Alert, type Context, type Playing } from "./views";

type Cover = "free" | "under" | "full";
type Zone = { x: number; y: number; width: number; height: number; radius: number };
type TimerValue = Context["timer"];

const GAME_CHECK_MS = 15_000;
/** Un jeu met un moment à se déclarer après avoir pris l'écran. */
const GAME_STARTS_MS = 4000;
const ALERT_MS = 4000;
const OPEN_AFTER_MS = 110;
const CLOSE_AFTER_MS = 280;
const SNOOZE_MS = 3600_000;
const REMIND_MS = 5 * 60_000;

/** Hors de l'app, l'adresse choisit la situation : « ?game » ou « ?cover=under ». */
const TRY = isTauri() ? null : new URLSearchParams(location.search);

function useCover() {
  const [cover, setCover] = useState<Cover>((TRY?.get("cover") as Cover | null) ?? "free");
  useEffect(() => {
    if (!isTauri()) return;
    void invoke<Cover>("get_cover_state").then(setCover, () => null);
    const stop = listen<Cover>("island-cover", (e) => setCover(e.payload));
    return () => void stop.then((f) => f());
  }, []);
  return cover;
}

/** `undefined` tant qu'on ne sait pas. */
function useGame(cover: Cover) {
  const [game, setGame] = useState<Playing | null | undefined>(TRY ? (TRY.has("game") ? { name: "Brume Haute", since: Date.now() - 72 * 60_000 } : null) : undefined);
  useEffect(() => {
    if (!isTauri()) return;
    let current = true;
    const read = async () => {
      const now = await invoke<{ name: string | null; since: number | null } | null>("game_now").catch(() => null);
      if (current) setGame((old) => (now ? (old && old.name === now.name ? old : { name: now.name, since: now.since ? now.since * 1000 : Date.now() }) : null));
    };
    void read();
    const starts = window.setTimeout(() => void read(), GAME_STARTS_MS);
    const timer = window.setInterval(() => void read(), GAME_CHECK_MS);
    return () => {
      current = false;
      window.clearTimeout(starts);
      window.clearInterval(timer);
    };
  }, [cover]);
  return game;
}

const SYSTEM = window.matchMedia("(prefers-reduced-motion: reduce)");

export function Island() {
  const [{ off }] = useIslandSettings();
  const [snooze, setSnooze] = useSnooze();
  const [feed] = useShared<Feed>("island-feed", EMPTY);
  const [timer] = useShared<TimerValue>("timer", null);
  const [motion] = useShared<boolean | null>("motion", null);
  const cover = useCover();
  const game = useGame(cover);
  const now = useNow(15_000);
  const playing = !!game;
  const closed = snoozed(snooze, playing, now) || (playing && off.includes("game"));
  // Une vidéo ou une présentation en plein écran : rien par-dessus.
  const hidden = game === undefined || closed || (cover === "full" && !playing);

  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle("still", !(motion ?? !SYSTEM.matches));
    classList.toggle("light", playing);
  }, [motion, playing]);

  /* Les alertes, une à la fois. */
  const [queue, setQueue] = useState<Alert[]>([]);
  const say = useCallback((alert: Alert) => setQueue((q) => [...q, alert]), []);
  const missed = useRef<Item[]>([]);
  const state = useRef({ closed, off, playing });
  state.current = { closed, off, playing };

  useEffect(() => {
    const { fresh, told } = news(feed, load<Told>("island-told", {}));
    store("island-told", told);
    const wanted = fresh.filter((n) => !state.current.off.includes(n.info));
    if (state.current.closed) missed.current.push(...wanted);
    else if (wanted.length > 2) say(alerts.several(wanted.length, false));
    else for (const n of wanted) say(n.info === "parcel" ? alerts.parcel(n.item) : n.info === "mail" ? alerts.mail(n.item) : alerts.deal(n.item));
  }, [feed, say]);

  // La partie est finie : l'îlot revient, et résume ce qui est arrivé pendant qu'il était fermé.
  const was = useRef(playing);
  useEffect(() => {
    if (game === undefined) return;
    if (!playing && snooze && "game" in snooze) setSnooze(null);
    if (was.current && !playing && missed.current.length) say(alerts.several(missed.current.length, true));
    if (!closed) missed.current = [];
    was.current = playing;
  }, [game, playing, closed, snooze, setSnooze, say]);

  // Arrêté à la main, le minuteur disparaît avant sa fin : rien à annoncer.
  useEffect(() => {
    if (!timer) return;
    const id = window.setTimeout(() => !state.current.off.includes("timer") && !state.current.closed && say(alerts.timer(timer.minutes)), Math.max(0, timer.end - Date.now()));
    return () => window.clearTimeout(id);
  }, [timer, say]);

  const [announced] = useState(() => new Set<string>());
  useEffect(() => {
    const ids = feed.events.flatMap((event) => {
      const wait = event.start - EVENT_SOON_MS - Date.now();
      if (wait < 0 || announced.has(event.key)) return [];
      return window.setTimeout(() => {
        announced.add(event.key);
        if (!state.current.off.includes("event") && !state.current.closed) say(alerts.event(event));
      }, wait);
    });
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [feed.events, announced, say]);
  const remind = useCallback((event: Feed["events"][number]) => void window.setTimeout(() => !state.current.closed && say(alerts.event(event)), REMIND_MS), [say]);

  const close = useCallback(() => setSnooze(state.current.playing ? { game: true } : { until: Date.now() + SNOOZE_MS }), [setSnooze]);
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (hidden && isTauri()) void invoke("shape_island", { zones: [] });
  }, [hidden]);
  if (hidden) return null;
  const running = timer && timer.end > Date.now() ? timer : null;
  return <Live feed={feed} timer={running} event={soon(feed.events, now)} game={game ?? null} under={cover === "under" && !playing} still={!(motion ?? !SYSTEM.matches)} alert={queue[0] ?? null} onAlertEnd={next} remind={remind} close={close} />;
}

type Shape = "line" | "mini" | "alert" | "big";
type LiveProps = Pick<Context, "feed" | "timer" | "event" | "game" | "remind" | "close"> & { under: boolean; still: boolean; alert: Alert | null; onAlertEnd: () => void };

const PANE_HEIGHT = 176;
const GAME_HEIGHT = 196;
const PLAYLISTS_HEIGHT = 236;
/** Les mêmes que dans `island.css` et `island.rs`. */
const WINDOW_WIDTH = 500;
const WIDTH = 440;
const TOP = 8;
const HEIGHT = 38;
const LINE = { width: 130, height: 5 };

/** Les mesures d'islandcn sont celles d'un téléphone. Sur un PC, il n'y a pas de caméra au milieu, et le panneau est à nous. */
const METRICS: IslandMetricsOverrides = {
  screen: { width: WINDOW_WIDTH },
  top: TOP,
  idle: { width: 104, height: HEIGHT },
  compact: { height: HEIGHT, sensorWidth: 16, edgePadding: 14, innerPadding: { leading: 0, trailing: 0 }, maxSlotWidth: 236, maxWidth: 480, balance: 0 },
  minimal: { height: HEIGHT, detached: { minWidth: HEIGHT, padding: 7 }, gap: 8 },
  split: { attached: { outerPadding: 14, gap: 16, innerPadding: 0 }, detached: { outerPadding: 7, width: 0 }, maxSpan: 470 },
  expanded: {
    sideInset: (WINDOW_WIDTH - WIDTH) / 2,
    top: TOP,
    minHeight: 72,
    maxHeight: 310,
    radius: 38,
    padding: { top: 0, side: 0, trailing: 0, bottom: 0 },
    // Rien sous la caméra : le panneau commence tout en haut.
    centerTop: -HEIGHT,
    rowGap: 0,
    shadow: { opacity: 0 },
  },
  contentClip: { radius: 38 },
  press: { squish: 0.05 },
  sensor: { opacity: 0 },
};

/** La pochette et son bord, à gauche de la pastille. */
const COVER = 44;
const VOLUME_STEP = 4;
const VOLUME_STAYS_MS = 1100;
/** Après un tour de molette, le temps de lire avant que le panneau s'ouvre. */
const TURNED_OPEN_MS = 700;
/** Le clic du milieu ne doit rien ouvrir : il faut rester un moment dessus. */
const MIDDLE_OPEN_MS = 2500;
/** Une vue choisie à la molette reste un moment, puis l'îlot reprend l'info la plus urgente. */
const TURNED_STAYS_MS = 20_000;
/** Un pavé tactile envoie beaucoup de petits tours : un cran toutes les tant de millisecondes. */
const TURN_EVERY_MS = 130;

/** Les fichiers posés sur l'îlot, et ceux qu'on en ressort. */
function useShelf(allowed: boolean) {
  const [kept, setKept] = useState<Kept[]>(() => (TRY?.has("files") ? [{ name: "Devis cuisine.pdf", folder: false }, { name: "Photos", folder: true }, { name: "Notes de réunion.docx", folder: false }] : []));
  const [dropping, setDropping] = useState(false);
  const [dragging, setDragging] = useState(false);
  const mine = useRef(false);
  const read = useCallback(() => void (isTauri() && invoke<Kept[]>("get_shelf").then(setKept, () => null)), []);
  useEffect(() => {
    if (!isTauri()) return;
    read();
    if (!allowed) return;
    const stops = [
      // Un fichier qui sort de l'îlot ne s'y repose pas.
      listen("tauri://drag-enter", () => !mine.current && setDropping(true)),
      listen("tauri://drag-leave", () => setDropping(false)),
      listen<{ paths: string[] }>("tauri://drag-drop", (e) => {
        setDropping(false);
        if (!mine.current && e.payload.paths.length) void invoke<Kept[]>("add_to_shelf", { paths: e.payload.paths }).then(setKept, () => null);
      }),
    ];
    return () => stops.forEach((stop) => void stop.then((f) => f()));
  }, [allowed, read]);
  const dropKept = (place: number | null) => {
    if (!isTauri()) return setKept(place === null ? [] : kept.filter((_, i) => i !== place));
    void invoke("clear_shelf", { place }).then(read, () => null);
  };
  const dragKept = (place: number | null) => {
    if (!isTauri() || mine.current) return;
    mine.current = true;
    setDragging(true);
    const done = () => {
      mine.current = false;
      setDragging(false);
      read();
    };
    void invoke("drag_from_shelf", { place }).then(done, done);
  };
  return { kept, dropping, dragging, dropKept, dragKept };
}

/** Ce qui est à l'écran. Démonté quand l'îlot est fermé : plus rien n'est lu. */
function Live({ under, still, alert, onAlertEnd, ...rest }: LiveProps) {
  const { feed, timer, event, game, close } = rest;
  const [settings, save] = useIslandSettings();
  const { off, pin = null, clock: hour = true } = settings;
  const music = useNowPlaying();
  const spotify = useSpotify();
  const { dragging, ...shelf } = useShelf(!off.includes("shelf"));
  const loads = downloads.use().value ?? [];
  const heard = mic.use().value;
  const [volume, setVolume] = useState(false);
  const context: Context = { ...rest, ...shelf, music, spotify, volume, hour };

  // Spotify vient d'être connecté ou déconnecté dans Everdock.
  const { refresh } = spotify;
  const linked = useRef(feed.spotify);
  useEffect(() => {
    if (linked.current === feed.spotify) return;
    linked.current = feed.spotify;
    void refresh();
  }, [feed.spotify, refresh]);

  const views = available(context, loads.length > 0, heard !== null && heard.on !== null);
  const [turned, setTurned] = useState<View | null>(null);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const [chosen, setChosen] = useState<View>("home");
  const wanted = [turned, pin].find((v) => v && views.includes(v)) ?? null;
  const today = new Date().toLocaleDateString("sv-SE");
  const now = {
    game: game !== null,
    event: event !== null,
    timer: timer !== null,
    shelf: shelf.kept.length > 0,
    music: !!music.track?.playing,
    download: loads.length > 0,
    parcel: feed.parcels.some((p) => p.day === null || p.day <= today),
  };
  const [main, second] = priorities(now, off, wanted);
  const showsDrop = shelf.dropping;
  const big = open || showsDrop || dragging;
  const view = showsDrop ? "shelf" : views.includes(chosen) ? chosen : "home";
  // Épinglé, l'îlot reste entier même quand une fenêtre passe dessous.
  const shape: Shape = big ? "big" : alert ? "alert" : under && !pin ? "line" : "mini";

  // Le panneau peut grandir, mais ne rétrécit pas tant qu'il est ouvert : la rangée d'icônes glisserait sous la souris.
  const [tall, setTall] = useState(false);
  const needsTall = big && (tall || (view === "music" && !!spotify.playlists?.length));
  if (tall !== needsTall) setTall(needsTall);
  const paneHeight = needsTall ? PLAYLISTS_HEIGHT : view === "game" ? GAME_HEIGHT : PANE_HEIGHT;

  /* Où l'îlot se pose. Ses deux côtés n'ont pas la même largeur : l'ensemble est recentré. */
  const [target, setTarget] = useState<ShapeTarget | null>(null);
  const bubble = shape === "mini" && !volume && second !== null && !!target && target.bubbleHeight > 0;
  const shift = target && shape === "mini" ? -(target.left + (bubble ? target.bubbleRight : target.right)) / 2 : 0;
  const zones = useMemo<Zone[]>(() => {
    if (shape === "line") return [{ x: (WINDOW_WIDTH - LINE.width) / 2, y: 0, ...LINE, radius: 0 }];
    if (!target) return [];
    const x = WINDOW_WIDTH / 2 + shift;
    const all = [{ x: x + target.left, y: target.top, width: target.right - target.left, height: target.height, radius: target.radius }];
    // Ouvert depuis le trait, la souris est encore tout en haut de l'écran : elle ne doit pas « sortir » du panneau.
    if (shape === "big") all[0] = { ...all[0], y: 0, height: target.top + target.height };
    if (bubble) all.push({ x: x + target.bubbleLeft, y: target.top, width: target.bubbleRight - target.bubbleLeft, height: target.bubbleHeight, radius: target.bubbleHeight / 2 });
    return all;
  }, [shape, target, shift, bubble]);
  const before = useRef<Zone[]>([]);
  useEffect(() => {
    if (!isTauri()) return;
    const send = (list: Zone[]) => void invoke("shape_island", { zones: list }).catch(() => null);
    const wide = (list: Zone[], margin: number) => list.map((z) => ({ x: z.x - margin, y: z.y - margin, width: z.width + margin * 2, height: z.height + margin * 2, radius: z.radius && z.radius + margin }));
    // La souris n'est prise que sur le dessin. Pendant le mouvement, la zone couvre l'ancienne et la nouvelle place.
    send([...wide(before.current, 20), ...wide(zones, 20)]);
    before.current = zones;
    const id = window.setTimeout(() => send(wide(zones, shape === "line" ? 0 : 5)), 800);
    return () => window.clearTimeout(id);
  }, [zones, shape]);

  /* Survol : un léger gonflement, puis l'ouverture. */
  const wait = useRef(0);
  const latest = useRef(main);
  latest.current = alert?.view ?? main;
  const show = useCallback((next?: View) => {
    window.clearTimeout(wait.current);
    setChosen(next ?? latest.current);
    setOpen(true);
  }, []);
  const enter = () => {
    window.clearTimeout(wait.current);
    setNear(true);
    if (!open) wait.current = window.setTimeout(show, OPEN_AFTER_MS);
  };
  const leave = () => {
    window.clearTimeout(wait.current);
    setNear(false);
    wait.current = window.setTimeout(() => setOpen(false), CLOSE_AFTER_MS);
  };
  // La souris qui sort de la fenêtre, même au milieu d'un changement de forme.
  const out = useRef(leave);
  out.current = leave;
  useEffect(() => {
    const root = document.documentElement;
    const gone = () => out.current();
    root.addEventListener("pointerleave", gone);
    return () => {
      root.removeEventListener("pointerleave", gone);
      window.clearTimeout(wait.current);
    };
  }, []);

  /* La molette : le volume sur la pochette, la vue suivante ailleurs. */
  const lastTurn = useRef({ at: 0, volume: false });
  const quiet = useRef(0);
  const onCover = (e: React.WheelEvent) => {
    if (big) return (e.target as Element).closest("[data-volume]") !== null;
    const over = (z: Zone | undefined, width = z?.width ?? 0) => !!z && e.clientX >= z.x && e.clientX < z.x + width;
    return shape === "mini" && ((main === "music" && over(zones[0], COVER)) || (bubble && second === "music" && over(zones[1])));
  };
  const live = useRef({ views, main, view, open, music, onCover });
  live.current = { views, main, view, open, music, onCover };
  const wheel = useCallback((e: React.WheelEvent) => {
    if (e.deltaY === 0 || e.ctrlKey) return;
    const { views, main, view, open, music, onCover } = live.current;
    const step = e.deltaY > 0 ? 1 : -1;
    const now = Date.now();
    // Le geste garde son sens même si la pochette bouge sous la souris.
    const same = now - lastTurn.current.at < VOLUME_STAYS_MS;
    const onVolume = same ? lastTurn.current.volume : onCover(e) && music.value?.volume != null;
    if (same && !onVolume && now - lastTurn.current.at < TURN_EVERY_MS) return;
    lastTurn.current = { at: now, volume: onVolume };
    if (onVolume) {
      music.setVolume(Math.max(0, Math.min(100, (music.value?.volume ?? 0) - step * VOLUME_STEP)));
      setVolume(true);
      window.clearTimeout(quiet.current);
      quiet.current = window.setTimeout(() => setVolume(false), VOLUME_STAYS_MS);
    } else if (open) setChosen(beside(views, view, step));
    else setTurned(beside(views, main, step));
    if (!open) {
      window.clearTimeout(wait.current);
      wait.current = window.setTimeout(show, onVolume ? VOLUME_STAYS_MS : TURNED_OPEN_MS);
    }
  }, [show]);
  useEffect(() => () => window.clearTimeout(quiet.current), []);
  useEffect(() => {
    if (!turned || near) return;
    const id = window.setTimeout(() => setTurned(null), TURNED_STAYS_MS);
    return () => window.clearTimeout(id);
  }, [turned, near]);
  /** Le clic du milieu met en pause ou relance, sans rien ouvrir. */
  const middle = (e: React.MouseEvent) => {
    if (e.button !== 1) return;
    // Sinon, Windows passe en défilement automatique.
    e.preventDefault();
    if (e.type !== "mousedown" || !music.track) return;
    music.control("toggle");
    if (open) return;
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(show, MIDDLE_OPEN_MS);
  };

  // Lue en ouvrant, ou après quatre secondes.
  const ended = useRef(onAlertEnd);
  ended.current = onAlertEnd;
  useEffect(() => {
    if (!alert) return;
    const id = window.setTimeout(() => ended.current(), open ? 0 : ALERT_MS);
    return () => window.clearTimeout(id);
  }, [alert, open]);

  const pinned = (v: View) => save({ ...settings, pin: pin === v ? null : v });
  const sides = volume ? volumeMini(context) : mini(main, context);
  const presentation: IslandPresentation =
    shape === "line"
      ? { kind: "idle" }
      : shape === "big"
        ? { kind: "expanded", bottom: <Big view={view} views={views} height={paneHeight} context={context} pin={pin} onPin={pinned} onPick={setChosen} onClose={close} /> }
        : shape === "alert"
          ? { kind: "expanded", bottom: <div className="al"><AlertLine alert={alert!} /></div> }
          : second && !volume
            ? { kind: "minimal", attached: sides.leading, detached: <Bubble view={second} context={context} />, split: { attached: sides, detached: { leading: <Bubble view={second} context={context} /> } } }
            : { kind: "compact", ...sides };
  const key = shape === "mini" ? (volume ? "volume" : `mini ${main} ${second ?? ""}`) : shape === "alert" ? `alert ${alert!.title}` : shape;
  const place = (z: Zone | undefined) => (z ? { left: z.x, top: z.y, width: z.width, height: z.height, borderRadius: z.radius } : { display: "none" });
  const pressing = near && !big;
  return (
    <div id="dock" className={[shape === "line" && "line", pressing && "pre"].filter(Boolean).join(" ")} onPointerEnter={enter} onPointerLeave={leave} onWheel={wheel} onMouseDown={middle} onAuxClick={middle}>
      {/* Le même élément dans tous les états : retiré sous la souris, il ne dirait plus qu'elle s'en va. */}
      <button
        type="button"
        className={big ? "hit flat" : "hit"}
        style={place(zones[0])}
        tabIndex={big ? -1 : undefined}
        aria-hidden={big || undefined}
        aria-label={shape === "line" ? "Ouvrir l’îlot" : `Ouvrir l’îlot : ${VIEWS[main].name}`}
        onClick={() => !big && show()}
      />
      {bubble && zones[1] && <button type="button" className="hit" style={place(zones[1])} aria-label={VIEWS[second!].name} title={VIEWS[second!].name} onClick={() => show(second!)} />}
      <div id="isle" style={{ transform: shape === "line" ? "translateY(-60px)" : `translateX(${shift.toFixed(2)}px)` }}>
        <IslandView
          label="Îlot Everdock"
          presentation={presentation}
          contentKey={key}
          pressed={pressing && shape !== "line"}
          metrics={METRICS}
          keyline="on"
          reducedMotion={still || game !== null ? "always" : "never"}
          onTarget={setTarget}
        />
      </div>
      <i id="line" aria-hidden />
      {shape === "alert" && zones[0] && <i id="halo" key={key} style={place(zones[0])} />}
    </div>
  );
}

type BigProps = { view: View; views: View[]; height: number; context: Context; pin: View | null; onPin: (view: View) => void; onPick: (view: View) => void; onClose: () => void };

/** La rangée d'icônes reste en place, seul le contenu glisse. */
function Big({ view, views, height, context, pin, onPin, onPick, onClose }: BigProps) {
  const [panes, setPanes] = useState<{ id: number; view: View; from: number; out: boolean }[]>([{ id: 0, view, from: 0, out: false }]);
  const top = panes[panes.length - 1];
  if (top.view !== view) {
    const from = views.indexOf(view) > views.indexOf(top.view) ? 1 : -1;
    setPanes([...panes.map((p) => ({ ...p, from, out: true })), { id: top.id + 1, view, from, out: false }]);
  }
  useEffect(() => {
    const id = window.setTimeout(() => setPanes((all) => (all.length > 1 ? all.filter((p) => !p.out) : all)), 190);
    return () => window.clearTimeout(id);
  }, [view]);
  const place = useMemo(() => views.indexOf(view), [views, view]);
  return (
    <>
      <div className="panes" style={{ height }}>
        {panes.map((p) => (
          <div key={p.id} inert={p.out} className={`pane ${p.out ? "bye" : p.from ? "swap" : ""}`} style={{ "--d": p.from } as React.CSSProperties}>
            <Pane view={p.view} context={context} />
          </div>
        ))}
      </div>
      <div className="nav" style={{ "--count": views.length + 2, "--place": place } as React.CSSProperties}>
        <i className="ind" />
        {views.map((v, i) => {
          const { name, Icon } = VIEWS[v];
          return (
            <button key={v} type="button" style={{ "--n": i } as React.CSSProperties} aria-label={name} title={name} aria-current={v === view} onClick={() => onPick(v)}>
              {v === "home" && context.hour ? <Clock /> : <Icon aria-hidden className="i" />}
            </button>
          );
        })}
        <button
          type="button"
          className="pin"
          style={{ "--n": views.length } as React.CSSProperties}
          aria-pressed={pin === view}
          aria-label="Garder l’îlot affiché"
          title={pin === view ? "Ne plus garder l’îlot affiché" : "Garder l’îlot affiché, sur cette vue"}
          onClick={() => onPin(view)}
        >
          <Pin aria-hidden className="i" />
        </button>
        <button type="button" className="shut" style={{ "--n": views.length + 1 } as React.CSSProperties} aria-label="Fermer l’îlot" title={context.game ? "Fermer jusqu’à la fin de la partie" : "Fermer pendant 1 h"} onClick={onClose}>
          <X aria-hidden className="i" />
        </button>
      </div>
    </>
  );
}
