import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  AppWindow, Bell, BellRing, CalendarDays, Check, CloudSun, ExternalLink, Gamepad2, House, ListMusic, LoaderCircle, Monitor, Music, Package, PackageOpen, Pause, Play, SkipBack, SkipForward, Sparkles, Square, Tag, Timer, type LucideIcon,
} from "lucide-react"; // prettier-ignore
import { useMemo, useState } from "react";

import type { NowPlaying } from "@/components/widgets/now-playing";
import { formatDealEnd, formatMinutes, formatPrice, formatToday } from "@/lib/format";
import { order, type Feed, type View } from "@/lib/island";
import { perf, share, type Perf } from "@/lib/pc";
import { formatDay } from "@/lib/sorting";
import type { SpotifyState } from "@/lib/spotify";
import { trackLength } from "@/lib/playlists";
import { formatLeft } from "@/lib/timer";
import { sky } from "@/lib/weather";
import { Beat, clock, Gauge, Ring, Roll, useNow } from "./bits";

export type Playing = { name: string | null; since: number };
export type Context = {
  feed: Feed;
  timer: { end: number; minutes: number } | null;
  event: Feed["events"][number] | null;
  game: Playing | null;
  music: NowPlaying;
  spotify: SpotifyState;
  remind: (event: Feed["events"][number]) => void;
  close: () => void;
};

export const VIEWS: Record<View, { name: string; Icon: LucideIcon }> = {
  game: { name: "Partie en cours", Icon: Gamepad2 },
  home: { name: "Heure et météo", Icon: House },
  music: { name: "Musique", Icon: Music },
  timer: { name: "Minuteur", Icon: Timer },
  event: { name: "Rendez-vous", Icon: CalendarDays },
  parcel: { name: "Colis", Icon: Package },
  deal: { name: "Promos de ta liste de souhaits", Icon: Tag },
  pc: { name: "Santé du PC", Icon: Monitor },
};

/** Une vue sans rien à montrer n'est pas proposée. */
export const available = ({ feed, game, music, spotify }: Context): View[] =>
  (Object.keys(VIEWS) as View[]).filter((v) => {
    if (v === "game") return game !== null;
    if (v === "music") return music.track !== null || !!spotify.playlists?.length;
    if (v === "event") return feed.events.length > 0;
    if (v === "parcel") return feed.parcels.length > 0;
    if (v === "deal") return !!feed.deals?.length;
    return true;
  });

export type Alert = { view: View | null; Icon: LucideIcon; image?: string | null; title: string; text: string; end?: string };

export const alerts = {
  timer: (minutes: number): Alert => ({ view: "timer", Icon: BellRing, title: "Minuteur terminé", text: `${formatMinutes(minutes)} écoulées` }),
  event: (e: Feed["events"][number], now = Date.now()): Alert => ({ view: "event", Icon: CalendarDays, title: e.title, text: e.place ?? `À ${clock(e.start)}`, end: waiting(e.start, now) }),
  parcel: (p: Feed["parcels"][number]): Alert => ({ view: "parcel", Icon: p.state === "pickup" ? PackageOpen : Package, title: p.state === "pickup" ? "Un colis à retirer" : "Un colis arrive", text: p.name, end: p.day ? formatDay(p.day).text : undefined }),
  deal: (d: NonNullable<Feed["deals"]>[number]): Alert => ({ view: "deal", Icon: Tag, image: d.image, title: `${d.name} est en promo`, text: prices(d), end: d.percent > 0 ? `−${d.percent} %` : undefined }),
  several: (count: number, game: boolean): Alert => ({ view: null, Icon: Bell, title: game ? "Pendant ta partie" : "Du nouveau", text: `${count} ${count > 1 ? "nouvelles" : "nouvelle"} : colis ou promos` }),
};

const prices = (d: NonNullable<Feed["deals"]>[number]) => {
  if (d.price === null) return "Prix inconnu";
  const price = formatPrice(d.price, d.currency);
  return d.oldPrice && d.oldPrice > d.price ? `${price} au lieu de ${formatPrice(d.oldPrice, d.currency)}` : price;
};

function waiting(start: number, now: number) {
  const minutes = Math.ceil((start - now) / 60_000);
  return minutes > 0 ? `dans ${formatMinutes(minutes)}` : "maintenant";
}
/** L'horloge de l'îlot a jusqu'à une seconde de retard : un minuteur neuf n'affiche jamais plus que sa durée. */
const remaining = (timer: NonNullable<Context["timer"]>, now: number) => Math.min(timer.minutes * 60_000, Math.max(0, timer.end - now));
/** « 1 h 05 », ou « 12 min ». */
const played = (since: number, now: number) => formatMinutes(Math.max(0, Math.floor((now - since) / 60_000)));

const Art = ({ music, size }: { music: NowPlaying; size: number }) => (
  <span className="cov" data-hero="cov" style={{ width: size, height: size, borderRadius: size > 40 ? 14 : 7 }}>
    <Music aria-hidden />
    {music.cover && <img src={music.cover} alt="" draggable={false} />}
  </span>
);

/** « 96 %, 68° », avec ce que Windows donne. */
const heat = (gpu: Perf["gpu"] | undefined) => gpu && [gpu.load !== null && `${Math.round(gpu.load)} %`, gpu.temperature !== null && `${Math.round(gpu.temperature)}°`].filter(Boolean).join(", ");

/* ---------- La pastille ---------- */

export function Mini({ view, context }: { view: View; context: Context }) {
  const { feed, music, timer, event } = context;
  if (view === "game" && context.game) return <GameMini game={context.game} />;
  if (view === "timer" && timer) return <TimerMini timer={timer} />;
  if (view === "event" && event) return <EventMini event={event} />;
  if (view === "music" && music.track)
    return (
      <>
        <Art music={music} size={24} />
        <span className="name">{music.track.title}</span>
        <Beat playing={music.track.playing} />
      </>
    );
  return <HomeMini weather={feed.weather} />;
}

function HomeMini({ weather }: { weather: Feed["weather"] }) {
  const now = useNow(60_000);
  const { Icon } = weather ? sky(weather.code, weather.daylight) : { Icon: CloudSun };
  return (
    <>
      <span data-hero="time">
        <Roll text={clock(now)} />
      </span>
      {weather && (
        <span className="dim pair">
          <Icon aria-hidden className="i" />
          {Math.round(weather.temperature)}°
        </span>
      )}
    </>
  );
}

function TimerMini({ timer }: { timer: NonNullable<Context["timer"]> }) {
  const left = remaining(timer, useNow(1000));
  return (
    <>
      <Ring left={left / (timer.minutes * 60_000)} />
      <span data-hero="time">
        <Roll text={formatLeft(left)} />
      </span>
    </>
  );
}

function EventMini({ event }: { event: NonNullable<Context["event"]> }) {
  const now = useNow(15_000);
  return (
    <>
      <CalendarDays aria-hidden className="i" />
      <span className="name">{event.title}</span>
      <span className="dim">
        <Roll text={waiting(event.start, now)} />
      </span>
    </>
  );
}

function GameMini({ game }: { game: Playing }) {
  const now = useNow(30_000);
  const gpu = heat(perf.use().value?.at(-1)?.gpu);
  return (
    <>
      <Gamepad2 aria-hidden className="i" />
      <Roll text={played(game.since, now)} />
      {gpu && (
        <span className="dim">
          <Roll text={gpu} />
        </span>
      )}
    </>
  );
}

export function Bubble({ view, context }: { view: View; context: Context }) {
  const { timer, music } = context;
  if (view === "timer" && timer) return <TimerBubble timer={timer} />;
  if (view === "music") return <Art music={music} size={24} />;
  const { Icon } = VIEWS[view];
  return <Icon aria-hidden className="i" />;
}

const TimerBubble = ({ timer }: { timer: NonNullable<Context["timer"]> }) => <Ring left={remaining(timer, useNow(1000)) / (timer.minutes * 60_000)} />;

export function AlertLine({ alert: { Icon, image, title, text, end } }: { alert: Alert }) {
  return (
    <>
      <span className="badge" data-hero="badge">
        <Icon aria-hidden className={Icon === Package || Icon === PackageOpen ? "i fall" : "i swing"} />
        {image && <img src={image} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
      </span>
      <span className="words">
        <b>{title}</b>
        <small>{text}</small>
      </span>
      {end && <span className="end">{end}</span>}
    </>
  );
}

/* ---------- Le panneau ---------- */

export function Pane({ view, context }: { view: View; context: Context }) {
  if (view === "game" && context.game) return <GamePane game={context.game} close={context.close} />;
  if (view === "music") return <MusicPane {...context} />;
  if (view === "timer") return <TimerPane timer={context.timer} />;
  if (view === "event") return <EventPane {...context} />;
  if (view === "parcel") return <ParcelPane parcels={context.feed.parcels} />;
  if (view === "deal") return <DealPane deals={context.feed.deals ?? []} />;
  if (view === "pc") return <PcPane />;
  return <HomePane weather={context.feed.weather} />;
}

const Act = ({ main, Icon, children, ...props }: React.ComponentProps<"button"> & { main?: boolean; Icon?: LucideIcon }) => (
  <button type="button" className={main ? "btn p" : "btn"} {...props}>
    {Icon && <Icon aria-hidden className="i" />}
    {children}
  </button>
);
const goTo = (tab: string) => () => order({ do: "open", tab });

function HomePane({ weather }: { weather: Feed["weather"] }) {
  const now = useNow(60_000);
  return (
    <>
      <div className="row">
        <span className="huge" data-hero="time">
          <Roll text={clock(now)} />
        </span>
        <div>
          <b>{formatToday(new Date(now))}</b>
          <span className="sub">{weather ? `${Math.round(weather.temperature)}°, ${sky(weather.code, weather.daylight).label.toLowerCase()} à ${weather.city}` : "Choisis ta ville dans Everdock pour la météo"}</span>
        </div>
      </div>
      <div className="acts">
        <Act main Icon={AppWindow} onClick={goTo("home")}>
          Ouvrir Everdock
        </Act>
        <Act Icon={Sparkles} onClick={() => order({ do: "ask" })}>
          Demander à l’IA
        </Act>
      </div>
    </>
  );
}

function MusicPane({ music, spotify }: Context) {
  const { track, control } = music;
  // Quatre playlists, sans changer d'ordre sous la souris quand l'une démarre.
  const [first] = useState(() => new Map(spotify.playlists?.slice(0, 4).map((p, i) => [p.uri, i])));
  const list = useMemo(() => {
    const all = spotify.playlists ?? [];
    const kept = all.filter((p) => first.has(p.uri)).sort((a, b) => first.get(a.uri)! - first.get(b.uri)!);
    return kept.length ? kept : all.slice(0, 4);
  }, [spotify.playlists, first]);
  return (
    <>
      {track ? (
        <>
          <div className="row">
            <Art music={music} size={68} />
            <div>
              <b className="cut">{track.title}</b>
              <span className="sub pair">
                <span className="cut">{track.artist || "Artiste inconnu"}</span>
                <Beat playing={track.playing} />
              </span>
            </div>
            <div className="ctl">
              <button type="button" aria-label="Morceau précédent" onClick={() => control("previous")}>
                <SkipBack aria-hidden className="i" />
              </button>
              <button type="button" aria-label={track.playing ? "Pause" : "Lecture"} onClick={() => control("toggle")}>
                {track.playing ? <Pause aria-hidden className="i" /> : <Play aria-hidden className="i" />}
              </button>
              <button type="button" aria-label="Morceau suivant" onClick={() => control("next")}>
                <SkipForward aria-hidden className="i" />
              </button>
            </div>
          </div>
          {track.position !== null && track.length !== null && <Progress key={track.title} position={track.position} length={track.length} playing={track.playing} />}
        </>
      ) : (
        <div className="row">
          <span className="badge" data-hero="badge">
            <Music aria-hidden className="i" />
          </span>
          <div>
            <b>Rien ne joue</b>
            <span className="sub">Lance une de tes playlists.</span>
          </div>
        </div>
      )}
      {list.length > 0 && (
        <div className="pls" role="group" aria-label="Playlists Spotify">
          {list.map((p, i) => (
            <button type="button" key={p.uri} title={p.name} aria-label={`Lancer la playlist ${p.name}`} disabled={spotify.starting !== null} onClick={() => void spotify.start({ playlist: p.uri })} style={{ "--n": i } as React.CSSProperties}>
              <span>
                <ListMusic aria-hidden />
                {p.image && <img src={p.image} alt="" referrerPolicy="no-referrer" draggable={false} onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
                {spotify.starting === p.uri && <LoaderCircle aria-hidden className="load" />}
              </span>
              <em>{p.name}</em>
            </button>
          ))}
        </div>
      )}
      {spotify.error && (
        <p role="alert" className="sub">
          {spotify.error}
        </p>
      )}
    </>
  );
}

/** Windows n'est relu que de temps en temps : entre deux lectures, l'horloge du PC avance la barre. */
function Progress({ position, length, playing }: { position: number; length: number; playing: boolean }) {
  const read = useMemo(() => ({ position, at: Date.now() }), [position, playing]);
  const now = useNow(1000);
  const at = Math.min(length, read.position + (playing ? Math.max(0, now - read.at) / 1000 : 0));
  return (
    <div>
      <div className="trk">
        <i style={{ transform: `scaleX(${(at / length).toFixed(4)})` }} />
      </div>
      <div className="times">
        <Roll text={trackLength(Math.floor(at))} />
        <span className="num">{trackLength(Math.round(length))}</span>
      </div>
    </div>
  );
}

function TimerPane({ timer }: { timer: Context["timer"] }) {
  const now = useNow(1000);
  if (!timer)
    return (
      <>
        <div className="row">
          <span className="badge" data-hero="badge">
            <Timer aria-hidden className="i" />
          </span>
          <div>
            <b>Aucun minuteur</b>
            <span className="sub">Choisis une durée pour le lancer.</span>
          </div>
        </div>
        <div className="acts even">
          {[5, 15, 30, 60].map((minutes) => (
            <Act key={minutes} onClick={() => order({ do: "start", minutes })}>
              {formatMinutes(minutes)}
            </Act>
          ))}
        </div>
      </>
    );
  return (
    <>
      <div className="row">
        <span className="huge" data-hero="time">
          <Roll text={formatLeft(remaining(timer, now))} />
        </span>
        <div>
          <b>Minuteur</b>
          <span className="sub">Jusqu’à {clock(timer.end)}</span>
        </div>
      </div>
      <div className="acts">
        <Act main onClick={() => order({ do: "extend", minutes: 1 })}>
          +1 minute
        </Act>
        <Act Icon={Square} onClick={() => order({ do: "stop" })}>
          Arrêter
        </Act>
      </div>
    </>
  );
}

function EventPane({ feed, event: near, remind }: Context) {
  const now = useNow(15_000);
  const [asked, setAsked] = useState<string | null>(null);
  const event = near ?? feed.events.find((e) => e.start > now) ?? feed.events[0];
  if (!event) return null;
  return (
    <>
      <div className="row">
        <span className="badge" data-hero="badge">
          <CalendarDays aria-hidden className="i" />
        </span>
        <div>
          <b className="cut">{event.title}</b>
          <span className="sub cut">{[event.end ? `${clock(event.start)} à ${clock(event.end)}` : clock(event.start), event.place].filter(Boolean).join(", ")}</span>
        </div>
        <span className="side">
          <Roll text={waiting(event.start, now)} />
        </span>
      </div>
      <div className="acts">
        <Act
          Icon={asked === event.key ? Check : undefined}
          disabled={asked === event.key}
          onClick={() => {
            remind(event);
            setAsked(event.key);
          }}
        >
          {asked === event.key ? "Rappel dans 5 min" : "Me le redire dans 5 min"}
        </Act>
        <Act onClick={goTo("planning")}>Planning</Act>
      </div>
    </>
  );
}

function ParcelPane({ parcels }: { parcels: Feed["parcels"] }) {
  const parcel = parcels[0];
  if (!parcel) return null;
  const state = parcel.state === "pickup" ? "À retirer" : "En livraison";
  return (
    <>
      <div className="row">
        <span className="badge" data-hero="badge">
          <Package aria-hidden className="i" />
        </span>
        <div>
          <b className="cut">{parcel.name}</b>
          <span className="sub cut">{parcel.subject}</span>
        </div>
        <span className="end">{parcel.day ? formatDay(parcel.day).text : state}</span>
      </div>
      <div className="acts">
        <Act main Icon={Check} onClick={() => order({ do: "received", ids: parcel.ids })}>
          Je l’ai reçu
        </Act>
        <Act onClick={goTo("parcels")}>{parcels.length > 1 ? `Voir les ${parcels.length} colis` : "Voir le colis"}</Act>
      </div>
    </>
  );
}

function DealPane({ deals }: { deals: NonNullable<Feed["deals"]> }) {
  const deal = deals[0];
  if (!deal) return null;
  return (
    <>
      <div className="row">
        <span className="badge wide" data-hero="badge">
          <Tag aria-hidden className="i" />
          {deal.image && <img src={deal.image} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
        </span>
        <div>
          <b className="cut">{deal.name}</b>
          <span className="sub">{[deal.percent > 0 && `−${deal.percent} %`, formatDealEnd(deal.ends)?.toLowerCase()].filter(Boolean).join(", ") || "Au prix que tu voulais"}</span>
        </div>
        {deal.price !== null && <span className="side num">{formatPrice(deal.price, deal.currency)}</span>}
      </div>
      <div className="acts">
        <Act main Icon={ExternalLink} onClick={() => (isTauri() ? void invoke("open_link", { url: deal.url }).catch(() => null) : null)}>
          Voir sur Steam
        </Act>
        <Act onClick={goTo("shop")}>{deals.length > 1 ? `Les ${deals.length} promos` : "Boutique"}</Act>
      </div>
    </>
  );
}

function PcPane() {
  const { value, failed } = perf.use();
  const last = value?.at(-1);
  if (!last) return <p className="sub">{failed ? "Windows n’a pas donné ses mesures." : "Mesure en cours…"}</p>;
  return (
    <div className="gs">
      <Gauge name="Processeur" percent={last.cpu} />
      {last.gpu && last.gpu.load !== null && <Gauge name={last.gpu.temperature === null ? "Graphique" : `Graphique, ${Math.round(last.gpu.temperature)}°`} percent={last.gpu.load} />}
      <Gauge name="Mémoire" percent={share(last.memoryUsed, last.memoryTotal)} />
    </div>
  );
}

function GamePane({ game, close }: { game: Playing; close: () => void }) {
  const now = useNow(30_000);
  const gpu = heat(perf.use().value?.at(-1)?.gpu);
  return (
    <>
      <div className="row">
        <span className="huge small">
          <Roll text={played(game.since, now)} />
        </span>
        <div>
          <b className="cut">{game.name ?? "Partie en cours"}</b>
          {gpu && (
            <span className="sub">
              Graphique <Roll text={gpu} />
            </span>
          )}
        </div>
      </div>
      <div className="acts">
        <Act main Icon={Timer} onClick={() => order({ do: "start", minutes: 30 })}>
          Pause dans 30 min
        </Act>
        <Act onClick={close}>Masquer l’îlot</Act>
      </div>
    </>
  );
}
