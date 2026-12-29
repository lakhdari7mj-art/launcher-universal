import { Activity, ArrowDown, ArrowDownUp, ArrowUp, ChevronRight, CircuitBoard, Cpu, HardDrive, MemoryStick, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";

import { Board, Cell } from "@/components/ui/board";
import { CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Tile } from "@/components/widgets/tile";
import { SwitchMark } from "@/components/ui/switch-mark";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRate, formatSize } from "@/lib/format";
import { curve, followBehind, followsBehind, perf, share, shortName, trend, type Perf } from "@/lib/pc";
import type { Size } from "@/lib/grid";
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
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="min-h-24 w-full flex-1 overflow-visible border-b border-white/12">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent-color)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--accent-color)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {main && <path d={main.area} fill={`url(#${id})`} />}
      {main && <path d={main.line} fill="none" stroke="var(--accent-strong)" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {other && <path d={other.line} fill="none" stroke="var(--foreground)" strokeOpacity="0.7" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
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

/** Tout ce qui concerne un composant, dans une seule case. */
function Group({ title, about, Icon, size, children }: { title: string; about?: string; Icon: LucideIcon; size: Size; children: React.ReactNode }) {
  return (
    <Cell size={size}>
      <section className="glass flex min-h-0 min-w-0 flex-col gap-5 rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <Icon aria-hidden strokeWidth={1.4} className="size-6 shrink-0 text-live" />
          <div className="min-w-0">
            <h3 className="leading-tight">{title}</h3>
            <p className="truncate text-sm text-muted-foreground" title={about}>
              {about}
            </p>
          </div>
        </div>
        {children}
      </section>
    </Cell>
  );
}

function Figure({ value, unit, direction, alert, small }: { value: string; unit?: string; direction?: ReturnType<typeof trend>; alert?: boolean; small?: boolean }) {
  const Arrow = direction === "up" ? ArrowUp : ArrowDown;
  return (
    <p className={cn("flex shrink-0 items-baseline gap-1.5", alert && "text-destructive")}>
      <span className={cn("leading-none font-light tracking-[-0.03em] tabular-nums", small ? "text-[28px]" : "text-[44px]")}>{value}</span>
      <span className={cn("text-foreground/75", small && "text-sm")}>{unit}</span>
      {direction && <Arrow role="img" aria-label={direction === "up" ? "En hausse" : "En baisse"} strokeWidth={1.75} className="size-4 self-center text-live" />}
    </p>
  );
}

/** Une ligne : un nom, une valeur, une barre. */
function Line({ title, value, percent, alert }: { title: string; value: string; percent: number | null; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-foreground/80">{title}</span>
        <span className={cn("tabular-nums", alert ? "text-destructive" : percent === null && "text-muted-foreground")}>{value}</span>
      </p>
      {percent !== null && <Bar value={percent} full={alert} />}
    </div>
  );
}

/** « 3,4 Mo/s » : le nombre et son unité, à part. */
const split = (text: string) => text.split(/\s(?=\S+$)/) as [string, string];

/** `last` : une carte de plus, à la fin. */
export function PerfPanel({ last }: { last: React.ReactNode }) {
  const { value, failed } = perf.use();
  const [behind, setBehind] = useState(followsBehind);
  const now = value?.at(-1);
  return (
    <section className="flex flex-col gap-3">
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
      {now && value && <Metrics now={now} all={value} last={last} />}
    </section>
  );
}

const UNKNOWN = "Non disponible";

function Metrics({ now, all, last }: { now: Perf; all: Perf[]; last: React.ReactNode }) {
  const memory = share(now.memoryUsed, now.memoryTotal);
  const { gpu } = now;
  const [rate, rateUnit] = split(formatRate(now.down));
  const [sent, sentUnit] = split(formatRate(now.up));
  const busiest = Math.max(LEAST_RATE, ...all.flatMap((p) => [p.down, p.up]));
  const loads = all.flatMap((p) => p.gpu?.load ?? []);
  return (
    <Board>
      <Group title="Processeur" about={`${shortName(now.cpuName)}, ${now.threads} fils de calcul`} Icon={Cpu} size="2x2">
        <Curve values={all.map((p) => p.cpu)} top={100} />
        <Figure
          value={String(Math.round(now.cpu))}
          unit="%"
          direction={trend(
            all.map((p) => p.cpu),
            3,
          )}
        />
      </Group>

      <Group title="Carte graphique" about={gpu?.name ?? "Aucune mesure disponible"} Icon={CircuitBoard} size="2x2">
        {gpu && (
          <>
            <div className="flex flex-1 items-center gap-6">
              {gpu.load === null ? <p className="text-muted-foreground">Charge non disponible</p> : <Figure value={String(Math.round(gpu.load))} unit="%" direction={trend(loads, 3)} />}
              {gpu.load !== null && <Gauge value={gpu.load} className="h-24 min-w-0 flex-1" />}
            </div>
            <Line
              title="Mémoire"
              value={gpu.memoryUsed === null ? UNKNOWN : `${formatSize(gpu.memoryUsed)} sur ${formatSize(gpu.memoryTotal)}`}
              percent={gpu.memoryUsed === null ? null : share(gpu.memoryUsed, gpu.memoryTotal)}
            />
            <Line
              title="Température"
              value={gpu.temperature === null ? UNKNOWN : `${Math.round(gpu.temperature)} °C${gpu.temperature >= HOT ? ", elle chauffe beaucoup" : ""}`}
              percent={gpu.temperature}
              alert={gpu.temperature !== null && gpu.temperature >= HOT}
            />
          </>
        )}
      </Group>

      <Group title="Mémoire" about={`${formatSize(now.memoryTotal)} au total`} Icon={MemoryStick} size="2x2">
        <Gauge value={memory} alert={memory >= FULL} className="my-auto" />
        <div className="flex items-end justify-between gap-3">
          <Figure
            value={String(Math.round(memory))}
            unit="%"
            direction={trend(
              all.map((p) => share(p.memoryUsed, p.memoryTotal)),
              1,
            )}
            alert={memory >= FULL}
          />
          <p className="pb-0.5 text-right text-sm text-muted-foreground tabular-nums">{formatSize(now.memoryUsed)} utilisés</p>
        </div>
      </Group>

      <Group title="Stockage" about={now.drives.length > 1 ? `${now.drives.length} disques` : "1 disque"} Icon={HardDrive} size="2x2">
        <ul className="scroll-area flex min-h-0 flex-1 flex-col justify-evenly gap-5">
          {now.drives.map((d) => {
            const used = share(d.total - d.free, d.total);
            return (
              <li key={d.name} className="flex flex-col gap-2.5">
                <div className="flex items-end justify-between gap-3">
                  <span>Disque {d.name}</span>
                  <Figure small value={String(Math.round(used))} unit="%" alert={used >= FULL} />
                </div>
                <Bar value={used} full={used >= FULL} />
                <p className="text-sm text-muted-foreground tabular-nums">
                  {formatSize(d.free)} libres sur {formatSize(d.total)}
                </p>
              </li>
            );
          })}
        </ul>
      </Group>

      <Group title="Réseau" about="Réception en plein, envoi en pointillé" Icon={ArrowDownUp} size="4x2">
        <Curve values={all.map((p) => p.down)} second={all.map((p) => p.up)} top={busiest} />
        <div className="grid grid-cols-2 gap-5">
          <div>
            <p className="mb-2 text-sm text-foreground/80">Réception</p>
            <Figure small value={rate} unit={rateUnit} />
          </div>
          <div>
            <p className="mb-2 text-sm text-foreground/80">Envoi</p>
            <Figure small value={sent} unit={sentUnit} />
          </div>
        </div>
      </Group>
      {last}
    </Board>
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

/** L'état du PC en trois petits cadrans, pour l'accueil. */
export function PcTile({ onOpen }: { onOpen: () => void }) {
  const { value, failed } = perf.use();
  const now = value?.at(-1);
  const tint = SECTION_THEMES.pc.accent;
  const main: [string, number | null][] = now
    ? [["Processeur", now.cpu], ...(now.gpu ? [["Graphique", now.gpu.load] as [string, number | null]] : []), ["Mémoire", share(now.memoryUsed, now.memoryTotal)]]
    : [];
  const heat = now?.gpu?.temperature;
  const below = now && [...(heat == null ? [] : [`Graphique à ${Math.round(heat)} °C`]), ...now.drives.map((d) => `${d.name} ${formatSize(d.free)} libres`)].join(", ");
  return (
    <button type="button" onClick={onOpen} className="press block h-full w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
      <Tile Icon={Activity} tint={tint} title="Ton PC" action={<ChevronRight aria-hidden className="size-4.5 text-muted-foreground" />}>
        {!now && (failed ? <span className="text-sm text-muted-foreground">Mesures indisponibles pour l’instant.</span> : <Skeleton className="w-full flex-1 bg-secondary" />)}
        {now && (
          <>
            <span className="flex w-full flex-1 flex-col justify-evenly @min-[230px]/tile:hidden">
              {main.map(([name, load]) => (
                <span key={name} className="block">
                  <span className="mb-1 flex justify-between gap-2 text-[13px] leading-tight">
                    <span className="truncate text-foreground/80">{name}</span>
                    <span className="tabular-nums">{load === null ? "?" : percent(load)}</span>
                  </span>
                  <Bar value={load ?? 0} />
                </span>
              ))}
            </span>
            <span className="grid w-full flex-1 auto-cols-fr grid-flow-col items-center gap-3 @max-[230px]/tile:hidden">
              {main.map(([name, load]) => (
                <span key={name} className="min-w-0 text-center">
                  <span className="relative block">
                    <Gauge value={load ?? 0} color={tint} className="h-13" />
                    <span className="absolute inset-x-0 bottom-0 text-lg leading-none tabular-nums">{load === null ? "?" : percent(load)}</span>
                  </span>
                  <span className="mt-1.5 block truncate text-xs text-foreground/80">{name}</span>
                </span>
              ))}
            </span>
            <span className="block truncate text-xs text-muted-foreground tabular-nums" title={below ?? undefined}>
              {below}
            </span>
          </>
        )}
      </Tile>
    </button>
  );
}
