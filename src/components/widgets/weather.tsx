import { CloudSun, Droplets, Info, Sun, Sunrise, Sunset, Umbrella, Undo2, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WeatherScene } from "@/components/widgets/weather-scene";
import { openLink } from "@/lib/deals";
import { findCities, scene, sky, type City, type Weather, type WeatherState } from "@/lib/weather";
import { cn } from "@/lib/utils";

const SOURCE = "https://open-meteo.com/";
const degrees = (value: number) => `${Math.round(value)}°`;
// Midi : une date seule est lue à l'heure de Londres et peut tomber la veille.
const weekday = (date: string) => new Date(`${date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");

const FLIP_BACK_AFTER_MS = 10_000;
const hour = (stamp: string | null) => stamp && stamp.slice(11, 16).replace(/^0/, "").replace(":", " h ");
const FACE = "col-start-1 row-start-1 relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl p-6 backface-hidden shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1),0_20px_40px_-26px_rgb(0_0_0/0.85)]";

/** Le temps qu'il fait en paysage. Un clic retourne la carte sur les détails, elle revient seule. */
export function WeatherWidget({ state }: { state: WeatherState }) {
  const { city, weather, failed, choose, refresh } = state;
  const [searching, setSearching] = useState(false);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    if (!flipped) return;
    const timer = window.setTimeout(() => setFlipped(false), FLIP_BACK_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [flipped]);

  if (!city || searching || !weather)
    return (
      <Card>
        <CardHeader>
          <CardTitle className="min-w-0">
            <TitleIcon icon={CloudSun} />
            <span className="truncate">{city && !searching ? city.name : "Météo"}</span>
          </CardTitle>
          {city && (
            <Button variant="ghost" onClick={() => setSearching(!searching)}>
              {searching ? "Annuler" : "Changer de ville"}
            </Button>
          )}
        </CardHeader>
        {!city || searching ? (
          <CitySearch
            choose={(next) => {
              choose(next);
              setSearching(false);
            }}
          />
        ) : failed ? (
          <p role="alert">
            La météo ne répond pas.{" "}
            <Button variant="secondary" className="ml-2" onClick={() => void refresh()}>
              Réessayer
            </Button>
          </p>
        ) : (
          <Skeleton className="flex-1 bg-secondary" />
        )}
      </Card>
    );

  const now = sky(weather.code, weather.daylight);
  const today = weather.days[0];
  return (
    <div className="grid perspective-[1400px]">
      <div
        onClick={(e) => !(e.target as Element).closest("button, a") && setFlipped(!flipped)}
        className={cn("grid cursor-pointer grid-cols-[minmax(0,1fr)] transition-transform duration-600 ease-in-out transform-3d motion-reduce:transition-none", flipped && "rotate-y-180")}
      >
        <section aria-label={`Météo à ${city.name}`} inert={flipped} className={cn(FACE, "text-white text-shadow-[0_1px_8px_rgb(6_18_40/0.55)]")}>
          <WeatherScene scene={scene(weather.code)} daylight={weather.daylight} />
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 truncate pt-1.5 text-xl">{city.name}</h2>
            <Turn Icon={Info} label="Voir les détails de la météo" onClick={() => setFlipped(true)} className="bg-[#0b1d38]/45 hover:bg-[#0b1d38]/65" />
          </div>
          <p className="mt-2 text-[76px] leading-none font-light tracking-[-0.04em]">{degrees(weather.temperature)}</p>
          {weather.feels !== null && (
            <p className="mt-3">
              Ressenti <strong className="font-semibold">{degrees(weather.feels)}</strong>
            </p>
          )}
          <p className="mt-1 text-xl font-medium">{now.label}</p>
          {today && (
            <p className="mt-auto pt-6 text-sm">
              Min. <strong className="font-semibold">{degrees(today.low)}</strong>
              <span className="ml-3">
                Max. <strong className="font-semibold">{degrees(today.high)}</strong>
              </span>
            </p>
          )}
        </section>
        <section aria-label="Détails de la météo" inert={!flipped} className={cn(FACE, "glass @container rotate-y-180 gap-4 p-5")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 truncate pl-1 text-lg">{city.name}</h2>
            <span className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => setSearching(true)}>
                Changer<span className="hidden @xs:inline"> de ville</span>
              </Button>
              <Turn Icon={Undo2} label="Revenir au paysage" onClick={() => setFlipped(false)} className="bg-white/8 hover:bg-white/15" />
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 @xs:grid-cols-3">
            <Detail Icon={Droplets} color="#7cc4ff" label="Humidité" value={weather.humidity === null ? null : `${Math.round(weather.humidity)} %`} />
            <Detail Icon={Wind} color="#8fe3d0" label="Vent" value={weather.wind === null ? null : `${Math.round(weather.wind)} km/h`} />
            <Detail Icon={Umbrella} color="#9da8ff" label="Pluie" value={today?.rain == null ? null : `${today.rain} %`} />
            <Detail Icon={Sunrise} color="#ffd98a" label="Lever" value={hour(today?.sunrise ?? null)} />
            <Detail Icon={Sunset} color="#f78ea6" label="Coucher" value={hour(today?.sunset ?? null)} />
            <Detail Icon={Sun} color="#ffe27a" label="Indice UV" value={today?.uv == null ? null : String(Math.round(today.uv))} />
          </dl>
          <Week days={weather.days} />
          <a
            href={SOURCE}
            className="mt-auto self-start rounded-sm pl-1 text-xs text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring"
            onClick={(e) => {
              e.preventDefault();
              openLink(SOURCE);
            }}
          >
            Données Open-Meteo
          </a>
        </section>
      </div>
    </div>
  );
}

const Turn = ({ Icon, label, onClick, className }: { Icon: LucideIcon; label: string; onClick: () => void; className?: string }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("press grid size-9 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring", className)}>
    <Icon aria-hidden className="size-4.5" />
  </button>
);

const Detail = ({ Icon, color, label, value }: { Icon: LucideIcon; color: string; label: string; value: string | null }) => (
  <div className="tile min-w-0 rounded-xl px-3 py-2">
    <dt className="flex items-center gap-1.5 text-xs text-foreground/75">
      <Icon aria-hidden strokeWidth={1.8} className="size-3.5 shrink-0" style={{ color }} />
      <span className="truncate">{label}</span>
    </dt>
    <dd className="mt-0.5 truncate text-[15px] font-medium tabular-nums">{value ?? "Inconnu"}</dd>
  </div>
);

/** Les cinq jours, reliés par la courbe des températures les plus hautes. */
function Week({ days }: { days: Weather["days"] }) {
  const highs = days.map((d) => d.high);
  const [low, top] = [Math.min(...highs), Math.max(...highs)];
  const points = highs.map((h, i) => ({ x: ((i + 0.5) / highs.length) * 100, y: top === low ? 50 : 88 - ((h - low) / (top - low)) * 76 }));
  // Une courbe souple, tangente horizontale à chaque jour.
  const line = points.map((p, i) => {
    if (i === 0) return `M${p.x} ${p.y}`;
    const before = points[i - 1];
    const middle = (before.x + p.x) / 2;
    return `C${middle} ${before.y} ${middle} ${p.y} ${p.x} ${p.y}`;
  });
  return (
    <div className="tile rounded-xl px-2 py-3">
      <div aria-hidden className="relative mb-2 h-8">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={line.join("")} fill="none" stroke="var(--accent-color)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((p) => (
          <span key={p.x} className="absolute -m-1 size-2 rounded-full bg-(--accent-strong)" style={{ left: `${p.x}%`, top: `${p.y}%` }} />
        ))}
      </div>
      <ul className="flex text-center">
        {days.map((d, i) => {
          const { Icon, label } = sky(d.code);
          return (
            <li key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="text-sm text-foreground/80">{i === 0 ? "auj." : weekday(d.date)}</span>
              <Icon role="img" aria-label={label} strokeWidth={1.4} className="size-6" />
              <span className="tabular-nums">
                {degrees(d.high)} <span className="text-sm text-muted-foreground max-@xs:block">{degrees(d.low)}</span>
              </span>
              <span className="flex h-5 items-center gap-1 text-xs whitespace-nowrap text-foreground/80 tabular-nums @xs:text-sm" title="Risque de pluie">
                {d.rain !== null && d.rain >= 20 && (
                  <>
                    <Umbrella aria-label="Risque de pluie" className="hidden size-3.5 @xs:block" />
                    {d.rain} %
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CitySearch({ choose }: { choose: (city: City) => void }) {
  const [name, setName] = useState("");
  const [found, setFound] = useState<City[] | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const search = async (event: React.FormEvent) => {
    event.preventDefault();
    setState("busy");
    try {
      setFound(await findCities(name));
      setState("idle");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">La ville reste sur ton PC. Seule sa position est envoyée au service météo.</p>
      <form className="flex gap-2.5" onSubmit={(e) => void search(e)}>
        <Input aria-label="Ta ville" placeholder="Ta ville" required minLength={2} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={state === "busy"}>
          Chercher
        </Button>
      </form>
      {state === "failed" && (
        <p role="alert" className="text-destructive">
          Le service météo ne répond pas. Vérifie ta connexion et réessaie.
        </p>
      )}
      {found?.length === 0 && <p className="text-muted-foreground">Aucune ville trouvée. Vérifie l’orthographe.</p>}
      <ul className="-mx-2">
        {found?.map((c) => (
          <li key={`${c.latitude},${c.longitude}`}>
            <button
              type="button"
              onClick={() => choose(c)}
              className="w-full cursor-pointer rounded-md px-2 py-2 text-left outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <strong className="font-semibold">{c.name}</strong>
              {c.region && <span className="ml-2 text-foreground/80">{c.region}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
