import { normalize } from "./format";
import type { Mail } from "./mails";

/** Les mêmes noms que dans `notes.rs`. */
export type Category = "purchases" | "deliveries" | "games" | "personal" | "security" | "news" | "other";

const GAME_SITES = [
  "steampowered.com", "xbox.com", "epicgames.com", "playstation.com", "nintendo.com", "nintendo.net", "gog.com", "ea.com", "ubisoft.com",
  "riotgames.com", "k4g.com", "eneba.com", "kinguin.net", "g2a.com", "gamivo.com", "driffle.com", "cdkeys.com", "loaded.com", "greenmangaming.com", "fanatical.com",
  "gamesplanet.com", "gamebillet.com", "gamersgate.com", "dlgamer.com", "2game.com", "hrkgame.com", "difmark.com", "indiegala.com", "nuuvem.com", "mojang.com", "minecraft.net", "roblox.com", "blizzard.com", "battle.net", "rockstargames.com", "instant-gaming.com", "humblebundle.com", "itch.io",
]; // prettier-ignore
const CARRIERS = [
  "colissimo.fr", "laposte.fr", "chronopost.fr", "chronopost.com", "dhl.com", "dhl.fr", "ups.com", "dpd.fr", "dpd.com", "gls-group.com", "gls-group.eu",
  "mondialrelay.fr", "mondialrelay.com", "fedex.com", "relaiscolis.com", "colisprive.com",
]; // prettier-ignore
/** Adresses de particuliers. */
const PEOPLE = [
  "gmail.com", "googlemail.com", "outlook.com", "outlook.fr", "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com", "yahoo.com", "yahoo.fr", "ymail.com",
  "icloud.com", "me.com", "orange.fr", "wanadoo.fr", "free.fr", "sfr.fr", "neuf.fr", "bbox.fr", "laposte.net", "proton.me", "protonmail.com", "gmx.fr", "gmx.com",
]; // prettier-ignore

const ROBOT = /no-?reply|ne-?pas-?repondre|do-?not-?reply|notification|newsletter/;
const AD =
  /\d ?%|\bsoldes?\b|\bpromos?\b|\bpromotions?\b|\boffres?\b|black friday|code promo|\bremises?\b|newsletter|livraison (gratuite|offerte)|\bsale\b|\bdeals?\b/;
const SECURITY =
  /mot de passe|password|code (de |d')?(verification|securite|connexion|acces|validation)|(verification|security|login|sign-?in|access) code|code a usage unique|one-?time|nouvelle connexion|connexion (inhabituelle|suspecte|depuis|detectee)|new (sign-?in|login|device)|nouvel appareil|alerte de securite|security alert|(verifie|confirme)[rz]? (ton|votre) (adresse|compte|e-?mail|identite)|(verify|confirm) your (email|e-mail|account|identity)|double authentification|deux facteurs|two-factor|2fa/;
const DELIVERY =
  /\bcolis\b|\blivraison\b|\blivree?s?\b(?! de)|\bexpediee?s?\b|\bexpedition\b|point relais|\bdelivery\b|\bdelivered\b|\bshipped\b|\bshipment\b|\bparcel\b|out for delivery|\btracking\b/;
const PURCHASE =
  /\bfactures?\b|\brecus?\b (de|pour)|\b(ton|votre) recu\b|\binvoice\b|\breceipt\b|\bcommandes?\b|\border\b|\bpaiements?\b|\bpayment\b|\bremboursements?\b|\brefund\b|\bachats?\b|\bpurchase\b|\bprelevement\b|\babonnement\b/;

/** Un reçu ou une commande confirmée, même quand Gmail le range dans ses promotions. */
const RECEIPT =
  /\b(confirmation|recapitulatif) de (ta |votre |la )?commande\b|\bcommande\b.*\b(confirmee|validee|enregistree|terminee)\b|\border\b.*\b(completed?|confirmed|confirmation)\b|\b(recu|receipt)\b.*\b(paiement|payment|achat|purchase|commande|order)\b|\bmerci (de|pour) (ton|votre) (achat|commande)\b|\bfacture\b.*(\bdisponible\b|\d{4})/;

const from = (domain: string, list: string[]) => list.some((d) => domain === d || domain.endsWith(`.${d}`));

/** Les mêmes boutiques, nommées dans un reçu PayPal : « K4G LTD ». Un nom trop courant, comme « Loaded », n'y est pas. */
const GAME_NAMES =
  /\b(steam|steampowered|valve|xbox|epic ?games|playstation|nintendo|gog|ubisoft|electronic arts|riot ?games|blizzard|rockstar ?games|instant ?gaming|humble ?bundle|k4g|eneba|kinguin|g2a|gamivo|driffle|cdkeys|green ?man ?gaming|fanatical|gamesplanet|gamebillet|gamersgate|dlgamer|hrk ?game|difmark|indiegala|mojang|minecraft|roblox)\b/;

/** Vendu par une boutique de jeux, d'après l'adresse, l'expéditeur ou le marchand payé. */
export const isGameSeller = ({ address, from, shop }: { address: string; from: string; shop?: string | null }) => isGameShop(address) || GAME_NAMES.test(normalize(`${from} ${shop ?? ""}`));

export const isGameShop = (address: string) => from(address.toLowerCase().split("@").at(-1)!, GAME_SITES);

/** La catégorie quand elle est évidente, sinon `null` : l'IA tranchera. */
export function obvious(mail: Pick<Mail, "address" | "subject" | "list" | "ad">): Category | null {
  const address = mail.address.toLowerCase();
  const domain = address.slice(address.lastIndexOf("@") + 1);
  const subject = normalize(mail.subject);
  const person = from(domain, PEOPLE) && !mail.list && !mail.ad && !ROBOT.test(address);
  // Un proche peut parler de colis ou de commande : son mail reste personnel.
  if (person) return "personal";
  if (RECEIPT.test(subject)) return DELIVERY.test(subject) ? "deliveries" : "purchases";
  const selling = mail.ad || (mail.list && AD.test(subject));
  if (!selling) {
    if (SECURITY.test(subject)) return "security";
    if (from(domain, CARRIERS) || DELIVERY.test(subject)) return "deliveries";
    if (PURCHASE.test(subject)) return "purchases";
  }
  if (from(domain, GAME_SITES)) return "games";
  return selling || mail.list ? "news" : null;
}

/** Une échéance ou un jour, dits simplement. `day` : « AAAA-MM-JJ ». */
export function formatDay(day: string, now = new Date()): { text: string; soon: boolean; past: boolean } {
  const [year, month, date] = day.split("-").map(Number);
  const target = new Date(year, month - 1, date);
  const days = Math.round((target.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const full = target.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: year === now.getFullYear() || days < 200 ? undefined : "numeric",
  });
  const text =
    days === 0
      ? "aujourd’hui"
      : days === 1
        ? "demain"
        : days > 1 && days < 7
          ? target.toLocaleDateString("fr-FR", { weekday: "long" })
          : `le ${full}`;
  return { text, soon: days >= 0 && days <= 2, past: days < 0 };
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const WRITTEN = new RegExp(`(\\d{1,2})(?:er)?\\s+(${MONTHS.join("|")})(?:\\s+(\\d{4}))?`, "gi");

/** Le dernier jour écrit dans un texte, « 24 décembre » par exemple. Sans année, le plus proche de `near`. */
export function writtenDay(text: string, near: Date): string | null {
  const days = [...text.matchAll(WRITTEN)].map(([, date, name, year]) => {
    const month = MONTHS.indexOf(name.toLowerCase());
    const guess = [-1, 0, 1].map((shift) => new Date(near.getFullYear() + shift, month, Number(date)));
    const away = (d: Date) => Math.abs(d.getTime() - near.getTime());
    const day = year ? new Date(Number(year), month, Number(date)) : guess.reduce((best, d) => (away(d) < away(best) ? d : best));
    return day.toLocaleDateString("sv-SE");
  });
  return days.sort().at(-1) ?? null;
}

/** « Avant le 31 décembre », « Pour demain » ou « Date passée ». */
export function formatDeadline(day: string, now = new Date()): string {
  const { text, past } = formatDay(day, now);
  if (past) return "Date passée";
  return `${text.startsWith("le ") ? "Avant" : "Pour"} ${text}`;
}
