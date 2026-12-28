import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";

import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRate, formatSize } from "@/lib/format";
import { curve, followBehind, followsBehind, perf, share, shortName, type Perf } from "@/lib/pc";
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
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="h-20 w-full overflow-visible border-b border-white/15">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.38" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      {main && <path d={main.area} fill={`url(#${id})`} />}
      {main && <path d={main.line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {other && (
        <path d={other.line} fill="none" stroke="var(--foreground)" strokeOpacity="0.7" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

function Metric({
  title,
  value,
  detail,
  about,
  alert,
  children,
}: {
  title: string;
  value: string;
  detail?: React.ReactNode;
  about?: string;
  alert?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col">
      <h3 className="text-lg leading-tight">{title}</h3>
      <p className="truncate text-sm text-muted-foreground" title={about}>
        {about || "\u00a0"}
      </p>
      <p className={cn("mt-3 font-heading text-[40px] leading-none font-semibold tracking-[-0.02em] tabular-nums", alert && "text-destructive")}>{value}</p>
      <p className="mt-1.5 mb-3 min-h-6 text-foreground/80 tabular-nums">{detail}</p>
      <div className="mt-auto">{children}</div>
    </section>
  );
}

export function PerfPanel() {
  const { value, failed } = perf.use();
  const [behind, setBehind] = useState(followsBehind);
  const now = value?.at(-1);
  return (
    <Card className="gap-6 rounded-2xl p-6 sm:p-7">
      <CardHeader>
        <CardTitle>Performances</CardTitle>
        <label className="flex cursor-pointer items-center gap-3 text-sm text-foreground/80">
          Continuer en arrière-plan
          <input
            type="checkbox"
            role="switch"
            checked={behind}
            onChange={(e) => {
              followBehind(e.target.checked);
              setBehind(e.target.checked);
            }}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="relative h-6 w-11 rounded-full field peer-checked:bg-primary/80 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-foreground after:transition-[translate] after:duration-200 after:ease-out peer-checked:after:translate-x-5"
          />
        </label>
      </CardHeader>
      {!now && !failed && <Skeleton className="h-56 bg-secondary" />}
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
  const busiest = Math.max(LEAST_RATE, ...all.flatMap((p) => [p.down, p.up]));
  return (
    <>
      <div className="grid gap-x-9 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title="Processeur" about={shortName(now.cpuName)} value={percent(now.cpu)} detail={`${now.threads} fils de calcul`}>
          <Curve values={all.map((p) => p.cpu)} top={100} />
        </Metric>
        <Metric
          title="Carte graphique"
          about={gpu?.name}
          value={gpu ? percent(gpu.load) : "Inconnue"}
          detail={
            gpu && (
              <>
                {gpu.temperature !== null && <span className={cn("mr-3", gpu.temperature >= HOT && "text-destructive")}>{Math.round(gpu.temperature)} °C</span>}
                {formatSize(gpu.memoryUsed)} sur {formatSize(gpu.memoryTotal)}
              </>
            )
          }
        >
          <Curve values={all.map((p) => p.gpu?.load ?? 0)} top={100} />
        </Metric>
        <Metric
          title="Mémoire"
          about={`${formatSize(now.memoryTotal)} au total`}
          value={percent(memory)}
          alert={memory >= FULL}
          detail={`${formatSize(now.memoryUsed)} utilisés`}
        >
          <Curve values={all.map((p) => share(p.memoryUsed, p.memoryTotal))} top={100} />
        </Metric>
        <Metric title="Réseau" about="Réception, et envoi en pointillé" value={formatRate(now.down)} detail={`${formatRate(now.up)} en envoi`}>
          <Curve values={all.map((p) => p.down)} second={all.map((p) => p.up)} top={busiest} />
        </Metric>
      </div>
      {now.drives.length > 0 && (
        <ul className="grid gap-x-9 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {now.drives.map((d) => {
            const used = share(d.total - d.free, d.total);
            return (
              <li key={d.name}>
                <p className="mb-1.5 flex justify-between gap-3">
                  <strong className="font-semibold">Disque {d.name}</strong>
                  <span className={cn("text-foreground/80", used >= FULL && "text-destructive")}>
                    {formatSize(d.free)} libres sur {formatSize(d.total)}
                  </span>
                </p>
                <Bar value={used} full={used >= FULL} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function Bar({ value, full }: { value: number; full?: boolean }) {
  return (
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-secondary">
      <span className={cn("block h-full rounded-full", full ? "bg-destructive" : "bg-primary")} style={{ width: `${Math.max(1, value)}%` }} />
    </span>
  );
}

/** Le résumé de Home. */
export function PerfSummary({ onOpen, className }: { onOpen: () => void; className?: string }) {
  const { value, failed } = perf.use();
  const now = value?.at(-1);
  const rows: [string, number, string | null][] = now
    ? [
        ["Processeur", now.cpu, null],
        ...(now.gpu ? [["Carte graphique", now.gpu.load, now.gpu.temperature === null ? null : `${Math.round(now.gpu.temperature)} °C`] as [string, number, string | null]] : []),
        ["Mémoire", share(now.memoryUsed, now.memoryTotal), null],
      ]
    : [];
  return (
    <Card className={cn("rounded-2xl p-0", className)}>
      <button
        type="button"
        onClick={onOpen}
        className="group flex h-full w-full cursor-pointer flex-col gap-4 rounded-[inherit] p-6 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <span className="flex min-h-11 items-center justify-between font-heading text-[26px] font-semibold">
          Ton PC
          <ChevronRight aria-hidden className="size-5 text-muted-foreground transition-[translate] duration-200 ease-out motion-safe:group-hover:translate-x-0.5" />
        </span>
        {!now && (failed ? <span className="text-muted-foreground">Mesures indisponibles pour l’instant.</span> : <Skeleton className="h-24 bg-secondary" />)}
        {rows.map(([name, load, extra]) => (
          <span key={name} className="block">
            <span className="mb-1.5 flex justify-between gap-3">
              <span>
                {name}
                {extra && <span className="ml-2 text-sm text-muted-foreground tabular-nums">{extra}</span>}
              </span>
              <strong className="font-semibold tabular-nums">{percent(load)}</strong>
            </span>
            <Bar value={load} />
          </span>
        ))}
      </button>
    </Card>
  );
}
