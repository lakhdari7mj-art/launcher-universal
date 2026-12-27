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

export function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${number.format(Math.floor(minutes / 60))} h`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatLastPlayed(seconds: number | null, now = new Date()): string {
  if (!seconds) return "Pas encore de partie connue";
  const date = new Date(seconds * 1000);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
  if (days <= 0) return "Dernière partie aujourd’hui";
  if (days === 1) return "Dernière partie hier";
  if (days < 7) return `Dernière partie ${date.toLocaleDateString("fr-FR", { weekday: "long" })}`;
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return `Dernière partie le ${date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year })}`;
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function formatToday(now = new Date()): string {
  const text = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return text[0].toUpperCase() + text.slice(1);
}
