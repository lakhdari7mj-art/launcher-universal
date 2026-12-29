import { CloudSun, Droplets, Info, Pencil, Sun, Sunrise, Sunset, Umbrella, Undo2, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tile } from "@/components/widgets/tile";
import { WeatherScene } from "@/components/widgets/weather-scene";
import { findCities, scene, sky, type City, type WeatherState } from "@/lib/weather";
import { cn } from "@/lib/utils";

const degrees = (value: number) => `${Math.round(value)}°`;
// Midi : une date seule est lue à l'heure de Londres et peut tomber la veille.
const weekday = (date: string) => new Date(`${date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");

const FLIP_BACK_AFTER_MS = 10_000;
const hour = (stamp: string | null) => stamp && stamp.slice(11, 16).replace(/^0/, "").replace(":", " h ");
const FACE = "col-start-1 row-start-1 relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl p-4 backface-hidden shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1),0_20px_40px_-26px_rgb(0_0_0/0.85)]";

/** Le temps qu'il fait en paysage. Un clic retourne la carte sur les détails, elle revient seule. */
export function WeatherTile({ state }: { state: WeatherState }) {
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
      <Tile
        Icon={CloudSun}
        title={city && !searching ? city.name : "Météo"}
        action={
          city && (
            <Button variant="ghost" size="sm" onClick={() => setSearching(!searching)}>
              {searching ? "Annuler" : "Changer"}
            </Button>
          )
        }
      >
        {!city || searching ? (
          <CitySearch
            choose={(next) => {
              choose(next);
              setSearching(false);
              setFlipped(false);
            }}
          />
        ) : failed ? (
          <p role="alert" className="text-sm">
            La météo ne répond pas.
            <Button variant="secondary" size="sm" className="mt-2 flex" onClick={() => void refresh()}>
              Réessayer
            </Button>
          </p>
        ) : (
          <Skeleton className="flex-1 bg-secondary" />
        )}
      </Tile>
    );

  const now = sky(weather.code, weather.daylight);
  const today = weather.days[0];
  return (
    <div className="grid perspective-[1400px]">
      <div
        onClick={(e) => !(e.target as Element).closest("button, a") && setFlipped(!flipped)}
        className={cn("grid cursor-pointer grid-cols-[minmax(0,1fr)] transition-transform duration-600 ease-in-out transform-3d motion-reduce:transition-none", flipped && "rotate-y-180")}
      >
        <section aria-label={`Météo à ${city.name}`} inert={flipped} className={cn(FACE, "text-white text-shadow-[0_1px_8px_rgb(6_18_40/0.6)]")}>
          <WeatherScene scene={scene(weather.code)} daylight={weather.daylight} />
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 truncate text-base">{city.name}</h2>
            <Turn Icon={Info} label="Voir les détails de la météo" onClick={() => setFlipped(true)} className="-mt-1 -mr-1 bg-[#0b1d38]/45 hover:bg-[#0b1d38]/65" />
          </div>
          <p className="mt-auto text-[52px] leading-none font-light tracking-[-0.04em]">{degrees(weather.temperature)}</p>
          <p className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="text-base font-medium">{now.label}</span>
            {today && (
              <span className="tabular-nums">
                {degrees(today.low)} à {degrees(today.high)}
              </span>
            )}
          </p>
        </section>
        <section aria-label="Détails de la météo" inert={!flipped} className={cn(FACE, "glass rotate-y-180 justify-between gap-2")}>
          <div className="flex items-center justify-between gap-2">
            <button type="button" title="Changer de ville" onClick={() => setSearching(true)} className="press flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium outline-none hover:text-ring focus-visible:ring-[3px] focus-visible:ring-ring">
              <span className="truncate">{city.name}</span>
              <Pencil aria-label="Changer de ville" className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
            <Turn Icon={Undo2} label="Revenir au paysage" onClick={() => setFlipped(false)} className="-my-1 -mr-1 bg-white/8 hover:bg-white/15" />
          </div>
          <dl className="grid grid-cols-[auto_auto] justify-between gap-x-2 gap-y-1 @min-[230px]/tile:grid-cols-[auto_auto_auto] @max-[230px]/tile:*:nth-[n+5]:hidden">
            <Detail Icon={Droplets} color="#7cc4ff" label="Humidité" value={weather.humidity === null ? null : `${Math.round(weather.humidity)} %`} />
            <Detail Icon={Wind} color="#8fe3d0" label="Vent" value={weather.wind === null ? null : `${Math.round(weather.wind)} km/h`} />
            <Detail Icon={Umbrella} color="#9da8ff" label="Risque de pluie" value={today?.rain == null ? null : `${today.rain} %`} />
            <Detail Icon={Sunrise} color="#ffd98a" label="Lever du soleil" value={hour(today?.sunrise ?? null)} />
            <Detail Icon={Sunset} color="#f78ea6" label="Coucher du soleil" value={hour(today?.sunset ?? null)} />
            <Detail Icon={Sun} color="#ffe27a" label="Indice UV" value={today?.uv == null ? null : `UV ${Math.round(today.uv)}`} />
          </dl>
          <ul aria-label="Les prochains jours" className="flex border-t border-white/8 pt-1.5 text-center text-xs">
            {weather.days.map((d, i) => {
              const { Icon, label } = sky(d.code);
              return (
                <li key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                  <span className="text-foreground/75">{i === 0 ? "auj." : weekday(d.date)}</span>
                  <Icon role="img" aria-label={label} strokeWidth={1.5} className="size-4.5" />
                  <span className="tabular-nums">{degrees(d.high)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

const Turn = ({ Icon, label, onClick, className }: { Icon: LucideIcon; label: string; onClick: () => void; className?: string }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("press grid size-8 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring", className)}>
    <Icon aria-hidden className="size-4" />
  </button>
);

const Detail = ({ Icon, color, label, value }: { Icon: LucideIcon; color: string; label: string; value: string | null }) => (
  <div title={label} className="flex min-w-0 items-center gap-1 text-[13px]">
    <dt>
      <Icon aria-label={label} strokeWidth={1.8} className="size-4 shrink-0" style={{ color }} />
    </dt>
    <dd className="truncate tabular-nums">{value ?? "Inconnu"}</dd>
  </div>
);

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
    <div className="scroll-area flex min-h-0 flex-1 flex-col gap-2">
      <form className="flex gap-2 p-0.5" onSubmit={(e) => void search(e)}>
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
      {!found && state === "idle" && <p className="text-sm text-muted-foreground">Elle reste sur ton PC. Seule sa position part chez Open-Meteo.</p>}
      {found?.length === 0 && <p className="text-sm text-muted-foreground">Aucune ville trouvée. Vérifie l’orthographe.</p>}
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
