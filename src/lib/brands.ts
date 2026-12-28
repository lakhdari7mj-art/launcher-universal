import icons from "./brands.json";

/** Un logo livré avec l'app : aucun site n'est interrogé, donc personne n'apprend où la personne achète. */
export type Brand = { name: string; color: string; path: string };

const BY_SITE = new Map(Object.values(icons).flatMap((brand) => brand.sites.map((site): [string, Brand] => [site, brand])));
const ENDINGS = /^(com|fr|eu|me|app|uk|net|tv|gg|io|de|be|es|it|ch|lu|ai|so|co\.uk|gouv\.fr|connect\.com)$/;

/**
 * Le logo d'un expéditeur, d'après le domaine de son adresse. Son nom ne compte pas :
 * n'importe qui peut se faire appeler « Netflix ».
 */
export function brandOf(address: string): Brand | null {
  const parts = address.toLowerCase().split("@").at(-1)!.split(".");
  // « mail.netflix.com » : le nom est juste avant la fin du domaine.
  for (let i = 0; i < parts.length - 1; i++) {
    if (ENDINGS.test(parts.slice(i + 1).join("."))) return BY_SITE.get(parts[i]) ?? null;
  }
  return null;
}

/** Le logo d'un nom choisi par la personne elle-même. */
export const brandNamed = (name: string) => BY_SITE.get(name.toLowerCase().replace(/[^a-z0-9-]/g, "")) ?? null;
