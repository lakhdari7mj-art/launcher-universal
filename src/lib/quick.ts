import { normalize } from "./format";
import { sky, type WeatherState } from "./weather";

const FILLERS = "(?:(?:dis|dis moi|stp|svp|ok|salut|hey|bonjour|tu peux me dire|est ce que tu sais) )*";
const END = "(?: (?:stp|svp|s il te plait|maintenant|la|actuellement|en ce moment))*";
const whole = (words: string) => new RegExp(`^${FILLERS}(?:${words})${END}$`);

const TIME = whole("(?:il est )?quelle heure(?: est il| il est| est ce qu il est)?|quelle heure il est|c est quoi l heure|l heure|(?:tu as|t as) l heure|donne(?: moi)? l heure");
const DAY = whole("(?:on est |nous sommes |c est )?quel(?:le)? (?:jour|date)(?: (?:on est|sommes nous|est on|est ce|est il|c est))?(?: aujourd hui)?|(?:on est|nous sommes) (?:le combien|quel jour)(?: aujourd hui)?|c est quoi la date(?: d aujourd hui| du jour)?|quelle est la date(?: d aujourd hui| du jour)?|la date(?: du jour)?");
const WEATHER = whole("(?:quel temps (?:fait il|il fait|fera t il|va t il faire)|(?:c est quoi |donne moi |quelle est )?la meteo|meteo|il fait quel temps|il fait combien(?: dehors)?)(?: (?:aujourd hui|(demain)))?");

/** Ce que l'app sait déjà dire toute seule, sans réveiller l'IA. `null` : ce n'est pas une de ces questions. */
export function quickAnswer(question: string, now: Date, { city, weather }: Pick<WeatherState, "city" | "weather">): string | null {
  const text = normalize(question).replace(/[^a-z0-9]+/g, " ").trim();
  if (TIME.test(text)) return `Il est ${now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ")}.`;
  if (DAY.test(text)) return `On est le ${now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`;
  const asked = WEATHER.exec(text);
  if (!asked || !weather || !city) return null;
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (asked[1] ? 1 : 0)).toLocaleDateString("sv-SE");
  const day = weather.days.find((d) => d.date === date);
  if (!day) return null;
  const range = `entre ${Math.round(day.low)} et ${Math.round(day.high)} °C`;
  return asked[1]
    ? `Demain à ${city.name} : ${sky(day.code).label.toLowerCase()}, ${range}.`
    : `À ${city.name}, il fait ${Math.round(weather.temperature)} °C : ${sky(weather.code).label.toLowerCase()}. Aujourd’hui, ${range}.`;
}
