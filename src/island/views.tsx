import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  AppWindow, Bell, BellRing, CalendarDays, Check, Cpu, Download as DownloadIcon, ExternalLink, File, Folder, FolderDown, Gamepad2, House, ListMusic, LoaderCircle, Mail, Mic as MicOn, MicOff, Monitor, Music, Package, PackageOpen, Pause, Play, SkipBack, SkipForward, Sparkles, Square, Tag, Timer, Trash2, Volume2, type LucideIcon,
} from "lucide-react"; // prettier-ignore
import { useMemo, useState, type ReactNode } from "react";

import type { NowPlaying } from "@/components/widgets/now-playing";
import { formatDealEnd, formatMinutes, formatPrice, formatSize, formatToday } from "@/lib/format";
import { order, useIslandSettings, type Feed, type View } from "@/lib/island";
import { downloads, frames, mic, type Download, type Kept } from "@/lib/island-live";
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
  /** Les fichiers gardés de côté. */
  kept: Kept[];
  dropKept: (place: number | null) => void;
  dragKept: (place: number | null) => void;
  /** Un fichier est au-dessus de l'îlot. */
  dropping: boolean;
  /** Le volume change, ou vient de changer. */
  volume: boolean;
  /** L'heure accompagne chaque info. */
  hour: boolean;
  remind: (event: Feed["events"][number]) => void;
  close: () => void;
};

export const VIEWS: Record<View, { name: string; Icon: LucideIcon }> = {
  game: { name: "Partie en cours", Icon: Gamepad2 },
  home: { name: "Heure et météo", Icon: House },
  music: { name: "Musique", Icon: Music },
  timer: { name: "Minuteur", Icon: Timer },
  event: { name: "Rendez-vous", Icon: CalendarDays },
  shelf: { name: "Fichiers gardés de côté", Icon: FolderDown },
  download: { name: "Téléchargement Steam", Icon: DownloadIcon },
  parcel: { name: "Colis en livraison", Icon: Package },
  deal: { name: "Promos de ta liste de souhaits", Icon: Tag },
  mail: { name: "Mails importants", Icon: Mail },
  pc: { name: "Santé du PC", Icon: Monitor },
  mic: { name: "Micro", Icon: MicOn },
};

/** Une vue sans rien à montrer n'est pas proposée. */
export const available = ({ feed, game, music, spotify, kept, dropping }: Context, loading: boolean, hasMic: boolean): View[] =>
  (Object.keys(VIEWS) as View[]).filter((v) => {
    if (v === "game") return game !== null;
    if (v === "music") return music.track !== null || !!spotify.playlists?.length;
    if (v === "event") return feed.events.length > 0;
    if (v === "shelf") return kept.length > 0 || dropping;
    if (v === "download") return loading;
    if (v === "mic") return hasMic;
    if (v === "parcel") return feed.parcels.length > 0;
    if (v === "deal") return !!feed.deals?.length;
    if (v === "mail") return !!feed.mails?.length;
    return true;
  });

export type Alert = { view: View | null; Icon: LucideIcon; image?: string | null; title: string; text: string; end?: string };

export const alerts = {
  timer: (minutes: number): Alert => ({ view: "timer", Icon: BellRing, title: "Minuteur terminé", text: `${formatMinutes(minutes)} écoulées` }),
  event: (e: Feed["events"][number], now = Date.now()): Alert => ({ view: "event", Icon: CalendarDays, title: e.title, text: e.place ?? `À ${clock(e.start)}`, end: waiting(e.start, now) }),
  parcel: (p: Feed["parcels"][number]): Alert => ({ view: "parcel", Icon: p.state === "pickup" ? PackageOpen : Package, title: p.state === "pickup" ? "Un colis à retirer" : "Un colis arrive", text: p.name, end: p.day ? formatDay(p.day).text : undefined }),
  deal: (d: NonNullable<Feed["deals"]>[number]): Alert => ({ view: "deal", Icon: Tag, image: d.image, title: `${d.name} est en promo`, text: prices(d), end: d.percent > 0 ? `−${d.percent} %` : undefined }),
  mail: (m: NonNullable<Feed["mails"]>[number]): Alert => ({ view: "mail", Icon: Mail, title: m.from, text: m.action, end: m.day ? formatDay(m.day).text : undefined }),
  several: (count: number, game: boolean): Alert => ({ view: null, Icon: Bell, title: game ? "Pendant ta partie" : "Du nouveau", text: `${count} ${count > 1 ? "nouvelles" : "nouvelle"} : mails, colis ou promos` }),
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
  <span className="cov" style={{ width: size, height: size, borderRadius: size > 40 ? 14 : 7 }}>
    <Music aria-hidden />
    {music.cover && <img src={music.cover} alt="" draggable={false} />}
  </span>
);

/** « 96 %, 68° », avec ce que Windows donne. */
const heat = (gpu: Perf["gpu"] | undefined) => gpu && [gpu.load !== null && `${Math.round(gpu.load)} %`, gpu.temperature !== null && `${Math.round(gpu.temperature)}°`].filter(Boolean).join(", ");

/* ---------- La pastille ---------- */

/** Ce qui est dans la pastille, à gauche et à droite de son milieu. */
export function mini(view: View, context: Context): { leading: ReactNode; trailing: ReactNode } {
  const { feed, music, timer, event, game, kept, hour } = context;
  const parcel = feed.parcels[0];
  const deal = feed.deals?.[0];
  const tell = (Icon: LucideIcon, text: ReactNode, end: ReactNode) => ({
    leading: (
      <Lead>
        <Icon aria-hidden className="i" />
        {text && <span className="name">{text}</span>}
      </Lead>
    ),
    trailing: end && <Trail>{end}</Trail>,
  });
  if (view === "game" && game) return { leading: <GameLead game={game} />, trailing: <GameTrail /> };
  if (view === "timer" && timer) return { leading: <Lead><TimerBubble timer={timer} /></Lead>, trailing: <Trail><TimerLeft timer={timer} /></Trail> };
  if (view === "event") {
    const next = event ?? feed.events[0];
    if (next) return tell(CalendarDays, next.title, <Wait start={next.start} />);
  }
  if (view === "music" && music.track)
    return {
      leading: (
        <Lead>
          <Art music={music} size={24} />
          <span className="name">{music.track.title}</span>
        </Lead>
      ),
      trailing: <Trail><Beat playing={music.track.playing} /></Trail>,
    };
  if (view === "parcel" && parcel) return tell(Package, parcel.name, parcel.day ? formatDay(parcel.day).text : "En livraison");
  if (view === "deal" && deal) return tell(Tag, deal.name, deal.percent > 0 ? `−${deal.percent} %` : "En promo");
  const mail = feed.mails?.[0];
  if (view === "mail" && mail) return tell(Mail, mail.from, mail.day ? formatDay(mail.day).text : "À traiter");
  if (view === "shelf" && kept.length) return tell(FolderDown, null, files(kept.length));
  if (view === "download") return { leading: <DownloadLead />, trailing: <DownloadTrail /> };
  if (view === "pc") return { leading: <PcLead />, trailing: <GameTrail /> };
  if (view === "mic") return { leading: <Lead><MicIcon /></Lead>, trailing: <Trail><MicText /></Trail> };
  // Sans l'heure, il reste la météo, ou le jour tant qu'aucune ville n'est choisie.
  if (!hour) return feed.weather ? { leading: <Lead><Weather {...feed.weather} /></Lead>, trailing: <Trail><Day /></Trail> } : { leading: <Lead><CalendarDays aria-hidden className="i" /></Lead>, trailing: <Trail><Day /></Trail> };
  return { leading: <Lead><Clock /></Lead>, trailing: feed.weather && <Trail hour={false}><Weather {...feed.weather} /></Trail> };
}

/** Le volume, le temps du geste. */
export const volumeMini = ({ music }: Context) => ({
  leading: (
    <Lead>
      <Volume2 aria-hidden className="i" />
      <span className="level">
        <i style={{ transform: `scaleX(${(music.value?.volume ?? 0) / 100})` }} />
      </span>
    </Lead>
  ),
  trailing: (
    <Trail>
      <Roll text={`${music.value?.volume ?? 0} %`} />
    </Trail>
  ),
});

const Lead = ({ children }: { children: ReactNode }) => <span className="lead">{children}</span>;
/** À droite : l'info, l'heure si elle est voulue, et un point quand une app écoute le micro. */
function Trail({ children, hour = true }: { children: ReactNode; hour?: boolean }) {
  const [{ off, clock: wanted = true }] = useIslandSettings();
  const { value } = mic.use();
  const heard = !off.includes("mic") && value?.on && value.user;
  return (
    <span className="trail">
      {children}
      {hour && wanted && (
        <span className="hour">
          <Clock />
        </span>
      )}
      {heard && <i className="heard" role="img" aria-label={`${value.user} écoute ton micro`} />}
    </span>
  );
}
const files = (count: number) => (count > 1 ? `${count} fichiers` : "1 fichier");

export const Clock = () => <Roll text={clock(useNow(60_000))} />;
const Day = () => new Date(useNow(60_000)).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
function Weather({ temperature, code, daylight }: NonNullable<Feed["weather"]>) {
  const { Icon } = sky(code, daylight);
  return (
    <>
      <Icon aria-hidden className="i" />
      {Math.round(temperature)}°
    </>
  );
}
const TimerLeft = ({ timer }: { timer: NonNullable<Context["timer"]> }) => <Roll text={formatLeft(remaining(timer, useNow(1000)))} />;
const Wait = ({ start }: { start: number }) => <Roll text={waiting(start, useNow(15_000))} />;

function GameLead({ game }: { game: Playing }) {
  const now = useNow(30_000);
  const { value } = frames.use();
  return (
    <Lead>
      <Gamepad2 aria-hidden className="i" />
      {value?.state === "on" ? (
        <span className="fps">
          <Roll text={String(value.fps)} />
          <small>FPS</small>
        </span>
      ) : (
        <Roll text={played(game.since, now)} />
      )}
    </Lead>
  );
}
function GameTrail() {
  const gpu = heat(perf.use().value?.at(-1)?.gpu);
  return (
    <Trail>
      <Roll text={gpu || "PC"} />
    </Trail>
  );
}
function PcLead() {
  const cpu = perf.use().value?.at(-1)?.cpu;
  return (
    <Lead>
      <Cpu aria-hidden className="i" />
      {cpu !== undefined && <Roll text={`${Math.round(cpu)} %`} />}
    </Lead>
  );
}
const part = (d: Download) => `${Math.floor((d.done / d.total) * 100)} %`;
function DownloadLead() {
  const first = downloads.use().value?.[0];
  return (
    <Lead>
      <DownloadIcon aria-hidden className="i" />
      <span className="name">{first?.name ?? "Steam"}</span>
    </Lead>
  );
}
function DownloadTrail() {
  const first = downloads.use().value?.[0];
  return <Trail>{first ? <Roll text={part(first)} /> : "Terminé"}</Trail>;
}
function MicIcon() {
  const { value } = mic.use();
  return value?.on ? <MicOn aria-hidden className="i" /> : <MicOff aria-hidden className="i" />;
}
const MicText = () => (mic.use().value?.on ? "Micro ouvert" : "Micro coupé");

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
      <span className="badge">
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
  if (view === "mail") return <MailPane mails={context.feed.mails ?? []} />;
  if (view === "pc") return <PcPane />;
  if (view === "shelf") return <ShelfPane {...context} />;
  if (view === "download") return <DownloadPane />;
  if (view === "mic") return <MicPane />;
  return <HomePane weather={context.feed.weather} hour={context.hour} />;
}

const Act = ({ main, Icon, children, ...props }: React.ComponentProps<"button"> & { main?: boolean; Icon?: LucideIcon }) => (
  <button type="button" className={main ? "btn p" : "btn"} {...props}>
    {Icon && <Icon aria-hidden className="i" />}
    {children}
  </button>
);
const goTo = (tab: string) => () => order({ do: "open", tab });

function HomePane({ weather, hour }: { weather: Feed["weather"]; hour: boolean }) {
  const now = useNow(60_000);
  return (
    <>
      <div className="row">
        {(hour || weather) && <span className="huge">{hour ? <Roll text={clock(now)} /> : `${Math.round(weather!.temperature)}°`}</span>}
        <div>
          <b>{formatToday(new Date(now))}</b>
          <span className="sub">{weather ? `${hour ? `${Math.round(weather.temperature)}°, ${sky(weather.code, weather.daylight).label.toLowerCase()}` : sky(weather.code, weather.daylight).label} à ${weather.city}` : "Choisis ta ville dans Everdock pour la météo"}</span>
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

function MusicPane({ music, spotify, volume }: Context) {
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
            <span data-volume title="Molette : le volume">
              <Art music={music} size={68} />
            </span>
            <div>
              <b className="cut">{track.title}</b>
              <span className="sub pair">
                {volume ? (
                  <Roll text={`Volume ${music.value?.volume ?? 0} %`} />
                ) : (
                  <>
                    <span className="cut">{track.artist || "Artiste inconnu"}</span>
                    <Beat playing={track.playing} />
                  </>
                )}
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
          <span className="badge">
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
          <span className="badge">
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
        <span className="huge">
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
        <span className="badge">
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
        <span className="badge">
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
        <span className="badge wide">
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

function MailPane({ mails }: { mails: NonNullable<Feed["mails"]> }) {
  const mail = mails[0];
  if (!mail) return null;
  return (
    <>
      <div className="row">
        <span className="badge">
          <Mail aria-hidden className="i" />
        </span>
        <div>
          <b className="cut">{mail.action}</b>
          <span className="sub cut">{[mail.from, mail.reason].filter(Boolean).join(" : ")}</span>
        </div>
        {mail.day && <span className="end">{formatDay(mail.day).text}</span>}
      </div>
      <div className="acts">
        <Act main Icon={AppWindow} onClick={() => order({ do: "mail", id: mail.id })}>
          Ouvrir le mail
        </Act>
        <Act onClick={goTo("mails")}>{mails.length > 1 ? `Voir les ${mails.length} mails` : "Tous les mails"}</Act>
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

const Fact = ({ name, value }: { name: string; value: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

function GamePane({ game, close }: { game: Playing; close: () => void }) {
  const now = useNow(30_000);
  const last = perf.use().value?.at(-1);
  const reading = frames.use().value;
  const gpu = last?.gpu;
  const memory = gpu && gpu.memoryUsed !== null && gpu.memoryTotal > 0 ? `${Math.round(share(gpu.memoryUsed, gpu.memoryTotal))} %` : null;
  return (
    <>
      <div className="row">
        {reading?.state === "on" && (
          <span className="huge small fps">
            <Roll text={String(reading.fps)} />
            <small>FPS</small>
          </span>
        )}
        <div>
          <b className="cut">{game.name ?? "Partie en cours"}</b>
          <span className="sub cut">
            {played(game.since, now)} de jeu
            {reading?.state === "on" && reading.low !== null && `, ${reading.low} FPS au plus bas`}
            {reading?.state === "denied" && ", FPS à activer dans l’onglet PC"}
          </span>
        </div>
      </div>
      <dl className="facts">
        {gpu && gpu.load !== null && <Fact name="Graphique" value={<Roll text={`${Math.round(gpu.load)} %`} />} />}
        {gpu && gpu.temperature !== null && <Fact name="Température" value={<Roll text={`${Math.round(gpu.temperature)}°`} />} />}
        {memory && <Fact name="Vidéo" value={<Roll text={memory} />} />}
        {last && <Fact name="Processeur" value={<Roll text={`${Math.round(last.cpu)} %`} />} />}
        {last && <Fact name="Mémoire" value={<Roll text={`${Math.round(share(last.memoryUsed, last.memoryTotal))} %`} />} />}
      </dl>
      <div className="acts">
        <Act main Icon={Timer} onClick={() => order({ do: "start", minutes: 30 })}>
          Pause dans 30 min
        </Act>
        <Act onClick={close}>Masquer l’îlot</Act>
      </div>
    </>
  );
}

function ShelfPane({ kept, dropping, dragKept, dropKept }: Context) {
  if (dropping || kept.length === 0)
    return (
      <div className="drop">
        <FolderDown aria-hidden className="i" />
        <b>Lâche-le ici</b>
        <span className="sub">Il reste à sa place sur le disque, l’îlot retient juste où il est.</span>
      </div>
    );
  return (
    <>
      <ul className="files">
        {kept.map(({ name, folder }, i) => (
          <li key={`${i} ${name}`}>
            <button
              type="button"
              draggable
              title={`${name} : fais-le glisser où tu veux`}
              onDragStart={(e) => {
                e.preventDefault();
                dragKept(i);
              }}
            >
              {folder ? <Folder aria-hidden /> : <File aria-hidden />}
              <span>{name}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="acts">
        {kept.length > 1 && (
          <button
            type="button"
            draggable
            className="btn p grab"
            onDragStart={(e) => {
              e.preventDefault();
              dragKept(null);
            }}
          >
            Glisser les {kept.length} ensemble
          </button>
        )}
        <Act Icon={Trash2} onClick={() => dropKept(null)}>
          Vider la liste
        </Act>
      </div>
    </>
  );
}

function DownloadPane() {
  const list = downloads.use().value ?? [];
  const first = list[0];
  if (!first) return <p className="sub">Plus aucun téléchargement.</p>;
  return (
    <>
      <div className="row">
        <span className="badge">
          <DownloadIcon aria-hidden className="i" />
        </span>
        <div>
          <b className="cut">{first.name}</b>
          <span className="sub cut">
            {formatSize(first.done)} sur {formatSize(first.total)}
            {list.length > 1 && `, ${list.length - 1} autre${list.length > 2 ? "s" : ""} ensuite`}
          </span>
        </div>
        <span className="side">
          <Roll text={part(first)} />
        </span>
      </div>
      <div>
        <div className="trk">
          <i style={{ transform: `scaleX(${(first.done / first.total).toFixed(4)})` }} />
        </div>
        <p className="sub note">Steam ne note son avancée que par moments.</p>
      </div>
    </>
  );
}

function MicPane() {
  const { value } = mic.use();
  if (!value || value.on === null) return <p className="sub">Aucun micro branché.</p>;
  const { on, user } = value;
  const flip = () => {
    mic.set((m) => ({ ...m, on: !on }));
    if (isTauri()) void invoke("set_switch", { name: "mic", on: !on }).then(() => mic.refresh(), () => mic.refresh());
  };
  return (
    <>
      <div className="row">
        <span className={on && user ? "badge live" : "badge"}>{on ? <MicOn aria-hidden className="i" /> : <MicOff aria-hidden className="i" />}</span>
        <div>
          <b>{on ? "Micro ouvert" : "Micro coupé"}</b>
          <span className="sub cut">{user ? (on ? `${user} t’écoute en ce moment` : `${user} l’utilise, mais n’entend rien`) : "Aucune app ne l’utilise"}</span>
        </div>
      </div>
      <div className="acts">
        <Act main Icon={on ? MicOff : MicOn} onClick={flip}>
          {on ? "Couper le micro" : "Rouvrir le micro"}
        </Act>
      </div>
    </>
  );
}
