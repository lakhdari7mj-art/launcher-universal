const DAY = 24 * 3600_000;
const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Mêmes unités que Windows : 1 Go = 1024 Mo. */
export function formatSize(bytes: number): string {
  const go = bytes / 1024 ** 3;
  if (go >= 1000) return `${decimal.format(go / 1024)} To`;
  if (go >= 10) return `${number.format(go)} Go`;
  if (go >= 1) return `${decimal.format(go)} Go`;
  return `${number.format(bytes / 1024 ** 2)} Mo`;
}

/** Débit : « 3,4 Mo/s ». */
export function formatRate(bytes: number): string {
  if (bytes >= 1024 ** 2) return `${decimal.format(bytes / 1024 ** 2)} Mo/s`;
  return `${number.format(bytes / 1024)} Ko/s`;
}

export function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${number.format(Math.floor(minutes / 60))} h`;
}

/** Plus précis que formatPlaytime, pour une semaine : « 5 h 20 ». */
export function formatMinutes(minutes: number): string {
  const rest = minutes % 60;
  if (minutes < 60) return `${minutes} min`;
  return `${number.format(Math.floor(minutes / 60))} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatLastPlayed(seconds: number | null, now = new Date()): string {
  if (!seconds) return "Pas encore de partie connue";
  const date = new Date(seconds * 1000);
  const days = daysBetween(date, now);
  if (days <= 0) return "Dernière partie aujourd’hui";
  if (days === 1) return "Dernière partie hier";
  if (days < 7) return `Dernière partie ${date.toLocaleDateString("fr-FR", { weekday: "long" })}`;
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return `Dernière partie le ${date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year })}`;
}

const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to) - startOfDay(from)) / DAY);

/** Le magasin Steam écrit ses textes en HTML : « &amp; » devient « & ». Rien n'est affiché ni exécuté. */
export function plainText(html: string): string {
  return new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
}

/** « dimanche 27 décembre à 13:29 » */
export function formatFullDate(seconds: number): string {
  const date = new Date(seconds * 1000);
  const day = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return `${day} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

/** « dimanche 27 décembre 2026 (2026-12-27) », pour que l'IA comprenne « samedi » et sache écrire une date. */
export function formatReceived(seconds: number): string {
  const date = new Date(seconds * 1000);
  const day = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `${day} (${date.toLocaleDateString("sv-SE")})`;
}

export function formatMailDate(seconds: number, now = new Date()): string {
  const date = new Date(seconds * 1000);
  const days = daysBetween(date, now);
  if (days <= 0) return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return "hier";
  if (days < 7) return date.toLocaleDateString("fr-FR", { weekday: "long" });
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

export function formatDealEnd(seconds: number | null, now = new Date()): string | null {
  if (!seconds) return null;
  const days = daysBetween(now, new Date(seconds * 1000));
  if (days <= 0) return "Finit aujourd’hui";
  if (days === 1) return "Finit demain";
  return `Encore ${days} jours`;
}

export function formatPrice(value: number, currency: string): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(value);
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function formatToday(now = new Date()): string {
  const text = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return text[0].toUpperCase() + text.slice(1);
}
