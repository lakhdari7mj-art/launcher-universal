import { CloudSun, Umbrella } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { findCities, sky, type City, type Weather, type WeatherState } from "@/lib/weather";

const SOURCE = "https://open-meteo.com/";
const degrees = (value: number) => `${Math.round(value)}°`;
// Midi : une date seule est lue à l'heure de Londres et peut tomber la veille.
const weekday = (date: string) => new Date(`${date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");

export function WeatherWidget({ state }: { state: WeatherState }) {
  const { city, weather, failed, choose, refresh } = state;
  const [searching, setSearching] = useState(false);
  const now = weather && sky(weather.code, weather.daylight);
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
      ) : (
        <>
          {!weather && !failed && <Skeleton className="h-44 bg-secondary" />}
          {failed && (
            <p role="alert">
              La météo ne répond pas.{" "}
              <Button variant="secondary" className="ml-2" onClick={() => void refresh()}>
                Réessayer
              </Button>
            </p>
          )}
          {weather && now && (
            <>
              <p className="flex flex-1 items-center gap-4">
                <now.Icon aria-hidden strokeWidth={1.3} className="size-16 text-ring" />
                <span className="text-[56px] leading-none font-light tracking-[-0.03em]">{degrees(weather.temperature)}</span>
                <span className="text-lg leading-snug">{now.label}</span>
              </p>
              <Week days={weather.days} />
            </>
          )}
          <a
            href={SOURCE}
            className="self-start rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring"
            onClick={(e) => {
              e.preventDefault();
              openLink(SOURCE);
            }}
          >
            Données Open-Meteo
          </a>
        </>
      )}
    </Card>
  );
}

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
    <div className="tile rounded-xl px-2 py-4">
      <div aria-hidden className="relative mb-3 h-11">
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
                {degrees(d.high)} <span className="text-sm text-muted-foreground">{degrees(d.low)}</span>
              </span>
              <span className="flex h-5 items-center gap-1 text-sm text-foreground/80 tabular-nums" title="Risque de pluie">
                {d.rain !== null && d.rain >= 20 && (
                  <>
                    <Umbrella aria-label="Risque de pluie" className="size-3.5" />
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
