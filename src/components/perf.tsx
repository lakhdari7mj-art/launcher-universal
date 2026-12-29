import { Activity, ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { useId, useState } from "react";

import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { SwitchMark } from "@/components/ui/switch-mark";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRate, formatSize } from "@/lib/format";
import { curve, followBehind, followsBehind, perf, share, shortName, trend, type Perf } from "@/lib/pc";
import { SECTION_THEMES } from "@/lib/theme";
import { cn } from "@/lib/utils";

const HOT = 85;
const FULL = 90;
/** En dessous, une courbe de réseau au repos aurait l'air d'une tempête. */
const LEAST_RATE = 1024 ** 2;

const percent = (value: number) => `${Math.round(value)} %`;

function Curve({ values, top, second }: { values: number[]; top: number; second?: number[] }) {
  const id = useId();
  const main = curve(values, top);
  const other = second && curve(second, top);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="h-32 w-full overflow-visible border-b border-white/12">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent-color)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--accent-color)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {main && <path d={main.area} fill={`url(#${id})`} />}
      {main && <path d={main.line} fill="none" stroke="var(--accent-strong)" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {other && (
        <path d={other.line} fill="none" stroke="var(--foreground)" strokeOpacity="0.7" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

/** Un demi-cadran gradué. */
function Gauge({ value, alert, color: customColor, className }: { value: number; alert?: boolean; color?: string; className?: string }) {
  const id = useId();
  const color = alert ? "var(--destructive)" : (customColor ?? "var(--accent-color)");
  const arc = "M22 100A78 78 0 0 1 178 100";
  return (
    <svg viewBox="0 0 200 106" aria-hidden className={cn("mx-auto block h-32 max-w-full overflow-visible", className)}>
      <defs>
        <linearGradient id={id} x1="22" y1="0" x2="178" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="0.6" stopColor={color} />
          <stop offset="1" stopColor={alert ? "#ffc2ce" : "var(--accent-strong)"} />
        </linearGradient>
      </defs>
      <path d="M12 100A88 88 0 0 1 188 100" fill="none" stroke="#fff" strokeOpacity="0.32" strokeWidth="4" pathLength="100" strokeDasharray="0.35 1.898" />
      <path d={arc} fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="14" />
      <path
        d={arc}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="14"
        pathLength="100"
        strokeDasharray="100 200"
        style={{ strokeDashoffset: 100 - Math.min(100, Math.max(1, value)) }}
        className="transition-[stroke-dashoffset] duration-500 ease-out"
      />
    </svg>
  );
}

/** Le dessin en haut, le chiffre en bas à gauche, le détail à droite. */
function Metric({
  title,
  about,
  value,
  unit,
  direction,
  detail,
  alert,
  children,
}: {
  title: string;
  about?: string;
  value: string;
  unit?: string;
  direction?: ReturnType<typeof trend>;
  detail?: React.ReactNode;
  alert?: boolean;
  children: React.ReactNode;
}) {
  const Arrow = direction === "up" ? ArrowUp : ArrowDown;
  return (
    <section className="tile flex min-w-0 flex-col rounded-xl p-5">
      <h3>{title}</h3>
      <p className="mt-0.5 truncate text-sm text-muted-foreground" title={about}>
        {about || "\u00a0"}
      </p>
      <div className="my-5 flex flex-1 flex-col justify-end">{children}</div>
      <div className="flex items-end justify-between gap-3">
        <p className={cn("flex shrink-0 items-baseline gap-1.5", alert && "text-destructive")}>
          <span className="text-[44px] leading-none font-light tracking-[-0.03em] tabular-nums">{value}</span>
          <span className="text-foreground/75">{unit}</span>
          {direction && <Arrow role="img" aria-label={direction === "up" ? "En hausse" : "En baisse"} strokeWidth={1.75} className="size-4 self-center text-live" />}
        </p>
        <p className="min-w-0 pb-0.5 text-right text-sm leading-snug text-muted-foreground tabular-nums">{detail}</p>
      </div>
    </section>
  );
}

/** Une petite case : un nom, un chiffre, une précision. */
function Small({ title, value, unit, detail, alert, children }: { title: string; value: string; unit?: string; detail?: string; alert?: boolean; children?: React.ReactNode }) {
  return (
    <li className="tile flex min-w-0 flex-[1_1_210px] flex-col gap-2.5 rounded-xl px-5 py-4">
      <h3 className="text-sm">{title}</h3>
      <div className="flex items-end justify-between gap-3">
        <p className={cn("shrink-0", alert && "text-destructive")}>
          <span className="text-[28px] leading-none font-light tracking-[-0.02em] tabular-nums">{value}</span> <span className="text-sm text-foreground/75">{unit}</span>
        </p>
        <p className="text-right text-sm leading-tight text-muted-foreground tabular-nums">{detail}</p>
      </div>
      {children}
    </li>
  );
}

/** « 3,4 Mo/s » : le nombre et son unité, à part. */
const split = (text: string) => text.split(/\s(?=\S+$)/) as [string, string];

export function PerfPanel() {
  const { value, failed } = perf.use();
  const [behind, setBehind] = useState(followsBehind);
  const now = value?.at(-1);
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Activity} />
          Performances
        </CardTitle>
        <button
          type="button"
          role="switch"
          aria-checked={behind}
          onClick={() => {
            followBehind(!behind);
            setBehind(!behind);
          }}
          className="flex h-11 cursor-pointer items-center gap-3 rounded-md px-1 text-sm text-foreground/80 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          Continuer en arrière-plan
          <SwitchMark on={behind} />
        </button>
      </CardHeader>
      {!now && !failed && <Skeleton className="h-96 bg-secondary" />}
      {failed && (
        <p role="alert" className="text-destructive">
          Windows n’a pas donné les mesures. Nouvel essai dans quelques secondes.
        </p>
      )}
      {now && value && <Metrics now={now} all={value} />}
    </Card>
  );
}

function Metrics({ now, all }: { now: Perf; all: Perf[] }) {
  const memory = share(now.memoryUsed, now.memoryTotal);
  const gpu = now.gpu;
  const [rate, rateUnit] = split(formatRate(now.down));
  const [sent, sentUnit] = split(formatRate(now.up));
  const busiest = Math.max(LEAST_RATE, ...all.flatMap((p) => [p.down, p.up]));
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          title="Processeur"
          about={shortName(now.cpuName)}
          value={String(Math.round(now.cpu))}
          unit="%"
          direction={trend(all.map((p) => p.cpu), 3)}
          detail={`${now.threads} fils de calcul`}
        >
          <Curve values={all.map((p) => p.cpu)} top={100} />
        </Metric>
        <Metric
          title="Carte graphique"
          about={gpu?.name ?? "Aucune mesure disponible"}
          value={gpu ? String(Math.round(gpu.load)) : "?"}
          unit={gpu ? "%" : undefined}
          direction={trend(all.map((p) => p.gpu?.load ?? 0), 3)}
          detail={gpu && `${formatSize(gpu.memoryUsed)} sur ${formatSize(gpu.memoryTotal)}`}
        >
          <Gauge value={gpu?.load ?? 0} />
        </Metric>
        <Metric
          title="Mémoire"
          about={`${formatSize(now.memoryTotal)} au total`}
          value={String(Math.round(memory))}
          unit="%"
          direction={trend(all.map((p) => share(p.memoryUsed, p.memoryTotal)), 1)}
          alert={memory >= FULL}
          detail={`${formatSize(now.memoryUsed)} utilisés`}
        >
          <Gauge value={memory} alert={memory >= FULL} />
        </Metric>
        <Metric
          title="Réseau"
          about="Réception, et envoi en pointillé"
          value={rate}
          unit={rateUnit}
          direction={trend(all.map((p) => p.down), LEAST_RATE / 5)}
        >
          <Curve values={all.map((p) => p.down)} second={all.map((p) => p.up)} top={busiest} />
        </Metric>
      </div>
      <ul className="flex flex-wrap gap-4">
        {gpu && gpu.temperature !== null && (
          <Small
            title="Température graphique"
            value={String(Math.round(gpu.temperature))}
            unit="°C"
            alert={gpu.temperature >= HOT}
            detail={gpu.temperature >= HOT ? "Elle chauffe beaucoup" : "Normale"}
          >
            <Bar value={gpu.temperature} full={gpu.temperature >= HOT} />
          </Small>
        )}
        {now.drives.map((d) => {
          const used = share(d.total - d.free, d.total);
          return (
            <Small key={d.name} title={`Disque ${d.name}`} value={String(Math.round(used))} unit="%" alert={used >= FULL} detail={`${formatSize(d.free)} libres sur ${formatSize(d.total)}`}>
              <Bar value={used} full={used >= FULL} />
            </Small>
          );
        })}
        <Small title="Envoi" value={sent} unit={sentUnit}>
          <Bar value={share(now.up, busiest)} />
        </Small>
      </ul>
    </>
  );
}

export function Bar({ value, full }: { value: number; full?: boolean }) {
  return (
    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-white/10">
      <span
        className={cn("block h-full rounded-full transition-[width] duration-300 ease-out", full ? "bg-destructive" : "bg-linear-to-r from-[rgb(var(--accent-rgb)/0.65)] to-(--accent-color)")}
        style={{ width: `${Math.max(1, value)}%` }}
      />
    </span>
  );
}

/** Anneau circulaire complet pour le résumé PC en mode Horizon. */
function RingGauge({ value, label, color, alert }: { value: number; label: string; color: string; alert?: boolean }) {
  const clamped = Math.min(100, Math.max(1, value));
  const stroke = alert ? "var(--destructive)" : color;
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <span className="flex flex-col items-center">
      <span className="relative grid size-[96px] place-items-center">
        <svg viewBox="0 0 96 96" aria-hidden className="size-full -rotate-90">
          <circle cx="48" cy="48" r={r} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="7" />
          <circle
            cx="48"
            cy="48"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - clamped / 100)}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium tracking-wider text-white/55 uppercase">{label}</span>
          <span className="text-[19px] leading-tight font-medium text-white tabular-nums">{Math.round(value)}%</span>
        </span>
      </span>
    </span>
  );
}

/** Le résumé de Home. */
export function PerfSummary({
  onOpen,
  variant = "classic",
  className,
}: {
  onOpen: () => void;
  variant?: "classic" | "horizon";
  className?: string;
}) {
  const { value, failed } = perf.use();
  const now = value?.at(-1);
  const main: [string, string, number, string | undefined, string][] = now
    ? [
        ["Processeur", "CPU", now.cpu, undefined, "#6fb8ff"],
        ["Mémoire", "RAM", share(now.memoryUsed, now.memoryTotal), undefined, "#5ce0b8"],
      ]
    : [];
  if (now?.gpu) {
    main.splice(1, 0, [
      "Graphique",
      "GPU",
      now.gpu.load,
      now.gpu.temperature === null ? undefined : `${Math.round(now.gpu.temperature)}°C`,
      "#5cd0f5",
    ]);
  }
  const gpuTemp = now?.gpu?.temperature != null ? `${Math.round(now.gpu.temperature)}°C` : null;

  return (
    <Card className={cn("p-0", className)}>
      <button
        type="button"
        onClick={onOpen}
        className="group flex h-full w-full cursor-pointer flex-col gap-4 rounded-[inherit] p-6 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <span className="flex min-h-9 items-center justify-between text-lg font-medium">
          <span className="flex items-center gap-3">
            {variant === "classic" && <TitleIcon icon={Activity} tint={SECTION_THEMES.pc.accent} />}
            Ton PC
          </span>
          <span className="flex items-center gap-2">
            {variant === "horizon" && gpuTemp && (
              <span className="text-sm font-medium text-white/65 tabular-nums">{gpuTemp}</span>
            )}
            <ChevronRight aria-hidden className="size-5 text-muted-foreground transition-[translate] duration-200 ease-out motion-safe:group-hover:translate-x-0.5" />
          </span>
        </span>
        {!now && (failed ? <span className="text-muted-foreground">Mesures indisponibles pour l’instant.</span> : <Skeleton className="h-24 w-full bg-secondary" />)}
        {variant === "horizon" ? (
          <span className="grid w-full flex-1 auto-cols-fr grid-flow-col items-center justify-items-center gap-3 py-1 empty:hidden">
            {main.map(([name, shortLabel, load, , ringColor]) => (
              <RingGauge key={name} label={shortLabel} value={load} color={ringColor} alert={load >= FULL} />
            ))}
          </span>
        ) : (
          <span className="grid w-full flex-1 auto-cols-fr grid-flow-col items-center gap-5 empty:hidden">
            {main.map(([name, , load, extra]) => (
              <span key={name} className="min-w-0 text-center">
                <span className="relative block">
                  <Gauge value={load} color={SECTION_THEMES.pc.accent} className="h-auto w-full max-w-40" />
                  <span className="absolute inset-x-0 bottom-0 text-[26px] leading-none font-light tabular-nums">{percent(load)}</span>
                </span>
                <span className="mt-2.5 block truncate text-sm text-foreground/80">{name}</span>
                <span className="block text-sm text-muted-foreground tabular-nums">{extra ?? "\u00a0"}</span>
              </span>
            ))}
          </span>
        )}
      </button>
    </Card>
  );
}
