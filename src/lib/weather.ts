import { invoke, isTauri } from "@tauri-apps/api/core";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { sampleCities, sampleWeather } from "./samples";
import { load, store } from "./storage";

export type City = { name: string; region: string | null; latitude: number; longitude: number };
export type Weather = {
  temperature: number;
  feels: number | null;
  humidity: number | null;
  wind: number | null;
  code: number;
  daylight: boolean;
  days: { date: string; code: number; low: number; high: number; rain: number | null; sunrise: string | null; sunset: string | null; uv: number | null }[];
};

const REFRESH_AFTER_MS = 30 * 60_000;

/** Codes de l'Organisation météorologique mondiale. */
export function sky(code: number, daylight = true): { label: string; Icon: LucideIcon } {
  if (code === 0) return { label: daylight ? "Grand soleil" : "Ciel dégagé", Icon: daylight ? Sun : Moon };
  if (code <= 2) return { label: "Éclaircies", Icon: daylight ? CloudSun : CloudMoon };
  if (code === 3) return { label: "Couvert", Icon: Cloud };
  if (code <= 48) return { label: "Brouillard", Icon: CloudFog };
  if (code <= 57) return { label: "Bruine", Icon: CloudDrizzle };
  if (code <= 67) return { label: "Pluie", Icon: CloudRain };
  if (code <= 77) return { label: "Neige", Icon: CloudSnow };
  if (code <= 82) return { label: "Averses", Icon: CloudRain };
  if (code <= 86) return { label: "Averses de neige", Icon: CloudSnow };
  return { label: "Orage", Icon: CloudLightning };
}

/** Le paysage qui va avec le temps qu'il fait. */
export type Scene = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";
export function scene(code: number): Scene {
  if (code === 0) return "clear";
  if (code <= 2) return "partly";
  if (code === 3) return "cloudy";
  if (code <= 48) return "fog";
  if (code <= 67) return "rain";
  if (code <= 77) return "snow";
  if (code <= 82) return "rain";
  if (code <= 86) return "snow";
  return "storm";
}

export const findCities = (name: string) => (isTauri() ? invoke<City[]>("find_cities", { name }) : Promise.resolve(sampleCities));

export type WeatherState = ReturnType<typeof useWeather>;

/** Lue à l'ouverture et au retour sur la fenêtre, une demi-heure après au plus tôt. Rien n'est demandé sans ville choisie. */
export function useWeather() {
  const [city, setCity] = useState<City | null>(() => load("city", isTauri() ? null : sampleCities[0]));
  const [weather, setWeather] = useState<Weather | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useRef(0);

  const refresh = useCallback(async () => {
    if (!city) return;
    read.current = Date.now();
    try {
      const { latitude, longitude } = city;
      setWeather(isTauri() ? await invoke<Weather>("get_weather", { latitude, longitude }) : sampleWeather);
      setFailed(false);
    } catch {
      read.current = 0;
      setFailed(true);
    }
  }, [city]);

  useEffect(() => {
    void refresh();
    const onFocus = () => Date.now() - read.current > REFRESH_AFTER_MS && void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const choose = (next: City | null) => {
    store("city", next);
    setWeather(null);
    setCity(next);
  };
  return { city, weather, failed, choose, refresh };
}
