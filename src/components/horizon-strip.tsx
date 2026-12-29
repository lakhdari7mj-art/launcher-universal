import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  Activity,
  CalendarDays,
  ChevronRight,
  Music,
  Package,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgendaState } from "@/lib/agenda";
import { formatSize } from "@/lib/format";
import type { MailState } from "@/lib/mails";
import { perf, share, sound, switches, type Sound } from "@/lib/pc";
import { localDay, plan } from "@/lib/planning";
import { sampleCover } from "@/lib/samples";
import { formatDay } from "@/lib/sorting";
import { sky, type WeatherState } from "@/lib/weather";

function useMediaCover(track: Sound["track"]) {
  const [cover, setCover] = useState<string | null>(isTauri() ? null : sampleCover);
  const key = track && `${track.artist}|${track.title}`;
  useEffect(() => {
    if (!key || !isTauri()) return;
    let url: string | null = null;
    let current = true;
    const timer = window.setTimeout(() => {
      void invoke<ArrayBuffer>("get_cover").then(
        (bytes) => {
          if (!current || bytes.byteLength === 0) return;
          url = URL.createObjectURL(new Blob([bytes]));
          setCover(url);
        },
        () => null,
      );
    }, 600);
    return () => {
      current = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
      setCover(null);
    };
  }, [key]);
  return cover;
}

/** Bandeau supérieur Horizon : 4 cartes compactes (Météo illustrée, Musique, Ton PC, À venir). */
export function HorizonWidgetStrip({
  weather,
  mail,
  agenda,
  onOpenTab,
  onOpenMail,
}: {
  weather: WeatherState;
  mail: MailState;
  agenda: AgendaState;
  onOpenTab: (tab: "pc" | "planning" | "mails") => void;
  onOpenMail: (id: string) => void;
}) {
  return (
    <section aria-label="Aperçu rapide" className="grid shrink-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <HorizonWeatherCard state={weather} onOpen={() => onOpenTab("pc")} />
      <HorizonMusicCard onOpen={() => onOpenTab("pc")} />
      <HorizonPcCard onOpen={() => onOpenTab("pc")} />
      <HorizonUpcomingCard mail={mail} agenda={agenda} onOpenPlanning={() => onOpenTab("planning")} onOpenMail={onOpenMail} />
    </section>
  );
}

function HorizonWeatherCard({ state, onOpen }: { state: WeatherState; onOpen: () => void }) {
  const { city, weather } = state;
  const now = weather && sky(weather.code, weather.daylight);
  const today = weather?.days[0];
  const isNight = weather ? !weather.daylight : false;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="press group relative isolate flex h-[178px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-4.5 text-left shadow-[inset_0_1px_0_rgb(255_255_255/0.2),inset_0_0_0_1px_rgb(255_255_255/0.1),0_20px_40px_-24px_rgb(0_0_0/0.85)] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{
        background: isNight
          ? "linear-gradient(155deg, #101b36 0%, #172a4f 52%, #1d3a5c 100%)"
          : "linear-gradient(155deg, #1f5c99 0%, #3a89c9 48%, #5ca9d6 100%)",
      }}
    >
      {/* Paysage vectoriel doux en arrière-plan */}
      <svg aria-hidden viewBox="0 0 320 180" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
        <defs>
          <radialGradient id="hw-sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isNight ? "#dbeafe" : "#fff5cc"} stopOpacity="0.95" />
            <stop offset="55%" stopColor={isNight ? "#93c5fd" : "#ffd266"} stopOpacity="0.35" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="248" cy="46" r="46" fill="url(#hw-sun)" />
        <circle cx="248" cy="46" r="18" fill={isNight ? "#e2efff" : "#ffe28a"} opacity="0.92" />
        <path d="M0 132 Q80 104 168 128 T320 116 L320 180 L0 180 Z" fill={isNight ? "#0d2238" : "#2e6d57"} opacity="0.72" />
        <path d="M0 148 Q110 126 210 146 T320 138 L320 180 L0 180 Z" fill={isNight ? "#081626" : "#225343"} opacity="0.9" />
      </svg>

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[15px] font-medium text-white/95 drop-shadow-[0_1px_6px_rgb(0_0_0/0.45)]">
          {city?.name ?? "Météo"}
        </span>
        {now && <now.Icon aria-hidden strokeWidth={1.75} className="size-5 shrink-0 text-white/90 drop-shadow-[0_2px_8px_rgb(0_0_0/0.35)]" />}
      </div>

      {!weather ? (
        <div className="text-sm text-white/80">Chargement…</div>
      ) : (
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[44px] leading-none font-light tracking-[-0.03em] text-white tabular-nums drop-shadow-[0_2px_10px_rgb(0_0_0/0.4)]">
              {Math.round(weather.temperature)}°
            </p>
            <p className="mt-1 text-sm font-medium text-white/92 drop-shadow-[0_1px_6px_rgb(0_0_0/0.45)]">{now?.label}</p>
          </div>
          {today && (
            <span className="text-xs font-medium text-white/85 tabular-nums drop-shadow-[0_1px_6px_rgb(0_0_0/0.45)]">
              {Math.round(today.low)}° à {Math.round(today.high)}°
            </span>
          )}
        </div>
      )}
    </button>
  );
}

function HorizonMusicCard({ onOpen }: { onOpen: () => void }) {
  const { value } = sound.use();
  const cover = useMediaCover(value?.track ?? null);
  const sending = useRef(0);
  const track = value?.track;

  const control = (action: "toggle" | "next" | "previous") => {
    if (action === "toggle") sound.set((s) => ({ ...s, track: s.track && { ...s.track, playing: !s.track.playing } }));
    if (isTauri()) void invoke("control_media", { action }).then(() => sound.refresh(), () => sound.refresh());
  };

  const setVolume = (volume: number) => {
    sound.set((s) => ({ ...s, volume, muted: false }));
    window.clearTimeout(sending.current);
    sending.current = window.setTimeout(() => isTauri() && void invoke("set_volume", { percent: volume }).catch(() => null), 60);
  };

  const mute = () => {
    const on = !value?.muted;
    sound.set((s) => ({ ...s, muted: on }));
    if (isTauri()) void invoke("set_switch", { name: "sound", on: !on }).then(() => switches.refresh(), () => null);
  };

  return (
    <Card className="relative isolate flex h-[178px] flex-col justify-between overflow-hidden rounded-2xl p-4.5">
      {cover && track && (
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <img src={cover} alt="" draggable={false} className="size-full object-cover opacity-65" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(8_12_22/0.55)_0%,rgb(8_12_22/0.78)_55%,rgb(8_12_22/0.94)_100%)]" />
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[16px] leading-tight font-medium text-white">
            {track ? track.title : "Musique et son"}
          </p>
          <p className="mt-0.5 truncate text-xs text-white/70">
            {track ? track.artist || "Artiste inconnu" : "Rien en lecture"}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          aria-label="Ouvrir le lecteur dans PC"
          className="press grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-white/8 text-white/75 hover:bg-white/16 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Music className="size-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!track}
              aria-label="Morceau précédent"
              onClick={() => control("previous")}
              className="press grid size-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/12 hover:text-white disabled:opacity-40"
            >
              <SkipBack className="size-4" />
            </button>
            <button
              type="button"
              disabled={!track}
              aria-label={track?.playing ? "Mettre en pause" : "Lire"}
              onClick={() => control("toggle")}
              className="press grid size-8.5 cursor-pointer place-items-center rounded-full bg-white text-[#070b14] shadow-[0_6px_16px_-6px_rgb(255_255_255/0.6)] hover:bg-white/92 disabled:opacity-40"
            >
              {track?.playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-[0.5px] fill-current" />}
            </button>
            <button
              type="button"
              disabled={!track}
              aria-label="Morceau suivant"
              onClick={() => control("next")}
              className="press grid size-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/12 hover:text-white disabled:opacity-40"
            >
              <SkipForward className="size-4" />
            </button>
          </div>

          {value && value.volume !== null && (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1">
              <button
                type="button"
                aria-label={value.muted ? "Rétablir le son" : "Couper le son"}
                onClick={mute}
                className="press grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
              >
                {value.muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="Volume du PC"
                value={value.muted ? 0 : value.volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-5 min-w-0 flex-1 cursor-pointer accent-[#7cc4ff] outline-none"
              />
              <span className="w-8 shrink-0 text-right text-xs text-white/80 tabular-nums">
                {value.muted ? "0%" : `${value.volume}%`}
              </span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function MiniRing({ value, label, color }: { value: number; label: string; color: string }) {
  const clamped = Math.min(100, Math.max(1, value));
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <span className="flex flex-col items-center gap-1">
      <span className="relative grid size-[60px] place-items-center">
        <svg viewBox="0 0 60 60" aria-hidden className="size-full -rotate-90">
          <circle cx="30" cy="30" r={r} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="5" />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={clamped >= 90 ? "var(--destructive)" : color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - clamped / 100)}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <span className="absolute text-[13px] font-medium text-white tabular-nums">{Math.round(value)}%</span>
      </span>
      <span className="text-[11px] text-white/60">{label}</span>
    </span>
  );
}

function HorizonPcCard({ onOpen }: { onOpen: () => void }) {
  const { value, failed } = perf.use();
  const now = value?.at(-1);
  const ram = now ? share(now.memoryUsed, now.memoryTotal) : 0;

  const details: string[] = [];
  if (now?.gpu?.temperature != null) details.push(`GPU ${Math.round(now.gpu.temperature)}°C`);
  if (now?.drives?.length) {
    for (const d of now.drives.slice(0, 2)) {
      details.push(`${d.name} ${formatSize(d.free)} libres`);
    }
  }

  return (
    <Card className="h-[178px] p-0">
      <button
        type="button"
        onClick={onOpen}
        className="group flex size-full cursor-pointer flex-col justify-between rounded-[inherit] p-4.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-[15px] font-medium text-white">
            <Activity aria-hidden className="size-4 text-[#5ce0b8]" />
            Ton PC
          </span>
          <ChevronRight aria-hidden className="size-4 text-white/50 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>

        {!now ? (
          failed ? (
            <span className="text-xs text-muted-foreground">Mesures indisponibles.</span>
          ) : (
            <Skeleton className="h-16 w-full bg-secondary" />
          )
        ) : (
          <>
            <span className="grid grid-cols-3 items-center justify-items-center gap-1">
              <MiniRing value={now.cpu} label="CPU" color="#6fb8ff" />
              {now.gpu && <MiniRing value={now.gpu.load} label="GPU" color="#5cd0f5" />}
              <MiniRing value={ram} label="RAM" color="#5ce0b8" />
            </span>
            <span className="truncate text-[11px] text-white/55 tabular-nums">
              {details.join(" · ") || "Performances en direct"}
            </span>
          </>
        )}
      </button>
    </Card>
  );
}

type UpcomingEntry = {
  id: string;
  title: string;
  when: string;
  sortKey: string;
  kind: "parcel" | "event";
  mailId?: string;
};

function formatUpcomingTime(day: string, time: string | null, now: Date) {
  const { text } = formatDay(day, now);
  return time ? `${text}, ${time.replace(":00", " h").replace(":", " h ")}` : text;
}

function HorizonUpcomingCard({
  mail,
  agenda,
  onOpenPlanning,
  onOpenMail,
}: {
  mail: MailState;
  agenda: AgendaState;
  onOpenPlanning: () => void;
  onOpenMail: (id: string) => void;
}) {
  const items = useMemo(() => {
    const now = new Date();
    const today = localDay(now);
    const list: UpcomingEntry[] = [];

    for (const m of agenda.moments) {
      if (m.day < today) continue;
      list.push({
        id: `ag:${m.day}:${m.time ?? ""}:${m.title}`,
        title: m.title,
        when: formatUpcomingTime(m.day, m.time, now),
        sortKey: `${m.day} ${m.time ?? "23:59"}`,
        kind: "event",
      });
    }

    const mails = mail.inbox?.mails ?? [];
    const tasks = plan(mails, mail.notes, {}, {}, now).filter((t) => !t.done && t.day && t.day >= today);
    for (const t of tasks) {
      if (t.kind !== "parcel" && t.kind !== "appointment") continue;
      list.push({
        id: `tk:${t.keys[0]}`,
        title: t.title,
        when: formatUpcomingTime(t.day!, t.time, now),
        sortKey: `${t.day!} ${t.time ?? "23:59"}`,
        kind: t.kind === "parcel" ? "parcel" : "event",
        mailId: t.mail.id,
      });
    }

    return list.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 4);
  }, [agenda.moments, mail.inbox, mail.notes]);

  return (
    <Card className="flex h-[178px] flex-col justify-between gap-2 rounded-2xl p-4.5">
      <button
        type="button"
        onClick={onOpenPlanning}
        className="group flex w-full cursor-pointer items-center justify-between gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center gap-2 text-[15px] font-medium text-white">
          <CalendarDays aria-hidden className="size-4 text-[#f8c96b]" />
          À venir
        </span>
        <ChevronRight aria-hidden className="size-4 text-white/50 transition-transform duration-150 group-hover:translate-x-0.5" />
      </button>

      {items.length === 0 ? (
        <p className="my-auto text-xs text-white/55">Aucun rendez-vous ni colis prévu prochainement.</p>
      ) : (
        <ul className="-mx-1.5 flex flex-col gap-0.5">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => (item.mailId ? onOpenMail(item.mailId) : onOpenPlanning())}
                className="press flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[12.5px] outline-none hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.kind === "parcel" ? (
                  <Package aria-hidden className="size-3.5 shrink-0 text-[#f8c96b]" />
                ) : (
                  <CalendarDays aria-hidden className="size-3.5 shrink-0 text-[#b59dff]" />
                )}
                <span className="min-w-0 flex-1 truncate text-white/88">{item.title}</span>
                <span className="shrink-0 text-[11px] text-white/55">{item.when}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
