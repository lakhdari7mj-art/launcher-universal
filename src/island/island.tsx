import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useNowPlaying } from "@/components/widgets/now-playing";
import { EMPTY, EVENT_SOON_MS, news, priorities, snoozed, soon, useIslandSettings, useShared, useSnooze, type Feed, type Item, type Told, type View } from "@/lib/island";
import { useSpotify } from "@/lib/spotify";
import { load, store } from "@/lib/storage";
import { useNow } from "./bits";
import { AlertLine, alerts, available, Bubble, Mini, Pane, VIEWS, type Alert, type Context, type Playing } from "./views";

type Cover = "free" | "under" | "full";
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
    else for (const n of wanted) say(n.info === "parcel" ? alerts.parcel(n.item) : alerts.deal(n.item));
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
  return <Live feed={feed} timer={running} event={soon(feed.events, now)} game={game ?? null} under={cover === "under" && !playing} alert={queue[0] ?? null} onAlertEnd={next} remind={remind} close={close} />;
}

type Shape = "line" | "mini" | "alert" | "big";
type Layer = { id: number; key: string; shape: Shape; view: View; alert: Alert | null; out: boolean };
type LiveProps = Pick<Context, "feed" | "timer" | "event" | "game" | "remind" | "close"> & { under: boolean; alert: Alert | null; onAlertEnd: () => void };

const PANE_HEIGHT = 176;
const PLAYLISTS_HEIGHT = 236;
const NAV_HEIGHT = 59;
/** Les mêmes que dans `island.css`. */
const WINDOW_WIDTH = 500;
const TOP = 8;
const BUBBLE = 38;
const BUBBLE_GAP = 8;

/** Ce qui est à l'écran. Démonté quand l'îlot est fermé : plus rien n'est lu. */
function Live({ under, alert, onAlertEnd, ...rest }: LiveProps) {
  const { feed, timer, event, game, close } = rest;
  const [{ off }] = useIslandSettings();
  const music = useNowPlaying();
  const spotify = useSpotify();
  const context: Context = { ...rest, music, spotify };

  // Spotify vient d'être connecté ou déconnecté dans Everdock.
  const { refresh } = spotify;
  const linked = useRef(feed.spotify);
  useEffect(() => {
    if (linked.current === feed.spotify) return;
    linked.current = feed.spotify;
    void refresh();
  }, [feed.spotify, refresh]);

  const [main, second] = priorities({ game: game !== null, event: event !== null, timer: timer !== null, music: !!music.track?.playing }, off);
  const views = available(context);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const [chosen, setChosen] = useState<View>("home");
  const view = views.includes(chosen) ? chosen : "home";

  const shape: Shape = open ? "big" : alert ? "alert" : under ? "line" : "mini";
  const key = shape === "big" || shape === "line" ? shape : shape === "alert" ? `alert ${alert!.title}` : `mini ${main}`;

  /* Le dessin d'avant s'efface pendant que le nouveau arrive. */
  const [layers, setLayers] = useState<Layer[]>([{ id: 0, key, shape, view: main, alert, out: false }]);
  const top = layers[layers.length - 1];
  if (top.key !== key) setLayers([...layers.map((l) => ({ ...l, out: true })), { id: top.id + 1, key, shape, view: main, alert, out: false }]);
  useEffect(() => {
    const id = window.setTimeout(() => setLayers((all) => (all.length > 1 ? all.filter((l) => !l.out) : all)), 170);
    return () => window.clearTimeout(id);
  }, [key]);

  const isle = useRef<HTMLDivElement>(null);
  const size = useRef({ width: 0, height: 0 });
  const bubble = shape === "mini" && second !== null;
  // Le panneau peut grandir, mais ne rétrécit pas tant qu'il est ouvert : la rangée d'icônes glisserait sous la souris.
  const [tall, setTall] = useState(false);
  const needsTall = open && (tall || (view === "music" && !!spotify.playlists?.length));
  if (tall !== needsTall) setTall(needsTall);
  const paneHeight = needsTall ? PLAYLISTS_HEIGHT : PANE_HEIGHT;

  const report = useRef(0);
  const fit = useCallback(() => {
    const box = isle.current!;
    const layer = box.querySelector<HTMLElement>(":scope > .lay:not(.out)");
    if (!layer) return;
    const [width, height] = [layer.offsetWidth, shape === "big" ? paneHeight + NAV_HEIGHT : layer.offsetHeight];
    const before = size.current;
    if (before.width !== width || before.height !== height) {
      box.dataset.grow = String(width > before.width || height > before.height);
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
      size.current = { width, height };
    }
    if (!isTauri()) return;
    // La souris n'est prise que sur le dessin. Pendant le mouvement, la zone couvre l'ancienne et la nouvelle taille.
    const zones = (w: number, h: number, margin: number) => {
      const shift = bubble ? -(BUBBLE + BUBBLE_GAP) / 2 : 0;
      const left = (WINDOW_WIDTH - w) / 2 + shift;
      const y = shape === "line" ? 0 : TOP;
      const main = { x: left - margin, y: y - margin, width: w + margin * 2, height: h + margin * 2, radius: shape === "line" ? 0 : Math.min(h / 2, 30) + margin };
      return bubble ? [main, { x: left + w + BUBBLE_GAP - 3, y: y - 3, width: BUBBLE + 6, height: BUBBLE + 6, radius: BUBBLE / 2 + 3 }] : [main];
    };
    const send = (list: object[]) => void invoke("shape_island", { zones: list }).catch(() => null);
    send([...zones(Math.max(width, before.width), Math.max(height, before.height), 26), ...zones(width, height, 6)]);
    window.clearTimeout(report.current);
    report.current = window.setTimeout(() => send(zones(width, height, shape === "big" ? 26 : shape === "line" ? 0 : 6)), 750);
  }, [shape, paneHeight, bubble]);

  // L'élément commun aux deux tailles, pochette, heure ou icône, voyage de l'une à l'autre.
  const heroes = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const box = isle.current!;
    const layer = box.querySelector<HTMLElement>(":scope > .lay:not(.out)")!;
    const old = box.querySelector<HTMLElement>(":scope > .lay.out:nth-last-child(2)");
    const still = document.documentElement.classList.contains("still");
    old?.querySelectorAll<HTMLElement>("[data-hero]").forEach((e) => heroes.current.set(e.dataset.hero!, e.getBoundingClientRect()));
    fit();
    if (old && !still)
      layer.querySelectorAll<HTMLElement>("[data-hero]").forEach((e) => {
        const twin = old.querySelector<HTMLElement>(`[data-hero="${e.dataset.hero}"]`);
        const [from, to] = [heroes.current.get(e.dataset.hero!), e.getBoundingClientRect()];
        if (!twin || !from || !to.width) return;
        twin.style.visibility = "hidden";
        e.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transform: "none" }], {
          duration: shape === "big" ? 560 : 400,
          easing: "cubic-bezier(.23,1,.32,1)",
          fill: "backwards",
        });
      });
    const observer = new ResizeObserver(fit);
    observer.observe(layer);
    return () => observer.disconnect();
  }, [key, fit, shape]);
  useEffect(() => () => window.clearTimeout(report.current), []);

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
  useEffect(() => () => window.clearTimeout(wait.current), []);

  // Lue en ouvrant, ou après quatre secondes.
  const ended = useRef(onAlertEnd);
  ended.current = onAlertEnd;
  useEffect(() => {
    if (!alert) return;
    const id = window.setTimeout(() => ended.current(), open ? 0 : ALERT_MS);
    return () => window.clearTimeout(id);
  }, [alert, open]);

  const content = (l: Layer) => {
    if (l.shape === "line") return null;
    if (l.shape === "alert") return <AlertLine alert={l.alert!} />;
    if (l.shape === "mini") return <Mini view={l.view} context={context} />;
    return <Big view={view} views={views} height={paneHeight} context={context} onPick={setChosen} onClose={close} />;
  };
  return (
    <div id="dock" className={[under && !open && !alert && "line", bubble && "duo", near && !open && "pre"].filter(Boolean).join(" ")} onPointerEnter={enter} onPointerLeave={leave}>
      <div id="isle" ref={isle} className={`is-${shape}`}>
        {layers.map((l) =>
          l.shape === "big" ? (
            <div key={l.id} className={l.out ? "lay bigl out" : "lay bigl"} inert={l.out}>
              {content(l)}
            </div>
          ) : (
            <button key={l.id} type="button" inert={l.out} aria-label={l.shape === "line" ? "Ouvrir l’îlot" : undefined} className={`lay ${l.shape === "line" ? "lineb" : l.shape === "mini" ? "mini" : "al"}${l.out ? " out" : ""}`} onClick={() => show()}>
              {content(l)}
            </button>
          ),
        )}
      </div>
      {shape === "alert" && <i id="halo" key={key} />}
      {second && (
        <button id="side" type="button" className={bubble ? "" : "no"} aria-label={VIEWS[second].name} title={VIEWS[second].name} onClick={() => show(second)}>
          <Bubble view={second} context={context} />
        </button>
      )}
    </div>
  );
}

type BigProps = { view: View; views: View[]; height: number; context: Context; onPick: (view: View) => void; onClose: () => void };

/** La rangée d'icônes reste en place, seul le contenu glisse. */
function Big({ view, views, height, context, onPick, onClose }: BigProps) {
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
      <div className="nav" style={{ "--count": views.length + 1, "--place": place } as React.CSSProperties}>
        <i className="ind" />
        {views.map((v, i) => {
          const { name, Icon } = VIEWS[v];
          return (
            <button key={v} type="button" style={{ "--n": i } as React.CSSProperties} aria-label={name} title={name} aria-current={v === view} onClick={() => onPick(v)}>
              <Icon aria-hidden className="i" />
            </button>
          );
        })}
        <button type="button" className="shut" style={{ "--n": views.length } as React.CSSProperties} aria-label="Fermer l’îlot" title={context.game ? "Fermer jusqu’à la fin de la partie" : "Fermer pendant 1 h"} onClick={onClose}>
          <X aria-hidden className="i" />
        </button>
      </div>
    </>
  );
}
