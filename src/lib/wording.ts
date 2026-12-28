import { normalize } from "./format";
import { minutesIn, type Action } from "./actions";

/**
 * La deuxième lecture d'un ordre : les mots dans n'importe quel ordre, avec leurs fautes.
 * Tous les mots doivent être connus, sinon rien n'est fait : « pourquoi le son est coupé » reste une question.
 */

/** Le verbe de chaque famille. La clé « -er » vaut pour toutes ses terminaisons. */
const VERBS = {
  on: ["activer", "reactiver", "allumer", "rallumer", "connecter", "reconnecter", "demuter", "unmute", "retablir", "retablis", "retablit", "rends", "rend", "rendre"],
  put: ["mets", "met", "mettre", "mettez", "mettes", "mettrais", "remets", "remet", "remettre", "remettez", "remettes"],
  off: ["desactiver", "couper", "eteins", "eteint", "eteindre", "eteignez", "enlever", "retirer", "virer", "deconnecter", "muter", "mute", "fermer", "arreter", "stopper", "stop"],
  up: ["monter", "remonter", "augmenter", "reaugmenter", "hausser"],
  down: ["baisser", "rebaisser", "abaisser", "diminuer", "reduire", "reduis", "reduit"],
  open: ["lancer", "relancer", "demarrer", "ouvre", "ouvres", "ouvrir", "ouvrez", "rouvre", "rouvrir", "jouer", "afficher", "montrer", "reprends", "reprend", "reprendre", "continuer"],
  restart: ["redemarrer", "reboot", "rebooter"],
  lock: ["verrouiller"],
  pause: ["pause", "pose"],
  skip: ["passer", "zapper", "changer", "sauter"],
  let: ["laisser", "autoriser", "garder"],
  block: ["empecher"],
  cancel: ["annuler", "defais", "defaire"],
} as const;
const THINGS = {
  sound: ["son", "volume", "audio", "enceinte", "enceintes"],
  mic: ["micro", "microphone"],
  wifi: ["wifi"],
  bluetooth: ["bluetooth"],
  dark: ["sombre", "noir", "nuit"],
  light: ["clair", "jour"],
  awake: ["veille"],
  music: ["musique", "musiques", "music", "zik", "chanson", "morceau", "piste", "titre", "lecture"],
  timer: ["minuteur", "timer", "minuterie"],
  pc: ["pc", "ordi", "ordinateur", "machine"],
} as const;
const HINTS = {
  next: ["suivant", "suivante", "prochain", "prochaine", "apres"],
  previous: ["precedent", "precedente", "avant"],
  more: ["plus", "davantage"],
  less: ["moins"],
  loud: ["fort"],
  quiet: ["bas", "doucement"],
  it: ["ca", "cela"],
} as const;
const FILLERS = "le la les l un une du de des d mon ma mes ton moi me m stp svp plait please s te il merci maintenant donc vite tout suite a au en sur dans mode theme windows peu encore et pour cent se mettre".split(" ");
/** Bien écrits, ces mots ressemblent trop à un mot connu pour être des fautes. */
const NOT_TYPOS = new Set("mais mots mois sont sons sans font fond bien rien tous tours cette mettons notes note passes monde montre titres jouet jours pose cause cours coupe couple comme autre chaud lances macro disque chansons".split(" "));

type Verb = keyof typeof VERBS;
type Thing = keyof typeof THINGS;
type Meaning = { verb?: Verb; thing?: Thing; hint?: keyof typeof HINTS };

const MEANING = new Map<string, Meaning>();
for (const word of FILLERS) MEANING.set(word, {});
for (const [thing, list] of Object.entries(THINGS)) for (const word of list) MEANING.set(word, { thing: thing as Thing });
for (const [hint, list] of Object.entries(HINTS)) for (const word of list) MEANING.set(word, { hint: hint as keyof typeof HINTS });
/** La forme que les règles de `actions.ts` connaissent, pour chaque forme du même verbe. */
const FORMS = new Map<string, string>([["met", "mets"], ["mettez", "mets"], ["mettes", "mets"], ["remet", "remets"], ["remettez", "remets"], ["remettes", "remets"], ["eteint", "eteins"], ["ouvres", "ouvre"], ["ouvrez", "ouvre"], ["rouvre", "ouvre"], ["reprend", "reprends"]]);
for (const [verb, list] of Object.entries(VERBS))
  for (const word of list) {
    const stem = word.endsWith("er") ? word.slice(0, -2) : null;
    for (const form of stem ? ["er", "e", "es", "ez", "erais"].map((end) => stem + end) : [word]) {
      MEANING.set(form, { verb: verb as Verb });
      if (stem) FORMS.set(form, `${stem}e`);
    }
  }
const KNOWN_WORDS = [...MEANING.keys()].filter((w) => w.length >= 4);

/** Vrai si une ou deux lettres seulement séparent les deux mots, deux lettres inversées comptant pour une. */
export function almost(a: string, b: string): boolean {
  if (a === b) return true;
  const allowed = Math.min(a.length, b.length) >= 8 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  if (Math.abs(a.length - b.length) > allowed || /\d/.test(a + b)) return false;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length] <= allowed;
}

/** Le mot connu le plus proche, ou le mot lui-même. */
function known(word: string): string {
  if (MEANING.has(word) || NOT_TYPOS.has(word)) return word;
  const close = KNOWN_WORDS.filter((w) => almost(word, w));
  // Entre deux sens possibles, mieux vaut ne pas choisir.
  const senses = new Set(close.map((w) => JSON.stringify(MEANING.get(w))));
  return senses.size === 1 ? close[0] : word;
}

export const tidy = (text: string) =>
  normalize(text.replace(/[’`]/g, "'"))
    .replace(/\bwi[- ]?fi\b/g, "wifi")
    .replace(/\bblue tooth\b/g, "bluetooth")
    .replace(/-(?=(?:moi|le|la|les|ca)\b)/g, " ")
    .replace(/[\s.!?…]+$/, "")
    .replace(/\s+/g, " ");

/** Le même texte, fautes corrigées et verbes à la forme que les règles attendent. */
export const corrected = (text: string) => tidy(text).replace(/[a-z]+/g, (w) => FORMS.get(known(w)) ?? known(w));

const LEVELS: [RegExp, number][] = [
  [/\ba (?:fond|bloc)\b|\bau max(?:imum)?\b/, 100],
  [/\ba la moitie\b/, 50],
  [/\bau min(?:imum)?\b/, 5],
  [/\ba zero\b/, 0],
];
const TENS: Record<string, string> = { dix: "10", vingt: "20", trente: "30", quarante: "40", cinquante: "50", soixante: "60" };

/** `last` : ce que le chat vient de faire, pour comprendre « remets-le ». */
export function loosely(text: string, last: Action | null = null): Action | "undo" | null {
  let t = tidy(text).replace(/\b(?:dix|vingt|trente|quarante|cinquante|soixante)\b/g, (w) => TENS[w]);
  if (/^(?:chut|silence|muet)$/.test(t)) return { type: "switch", name: "sound", on: false };
  const tooMuch = /^(?:(?:c'est|le son est|le volume est) )?(trop|pas assez) (fort|bas)$/.exec(t);
  if (tooMuch) return { type: "louder", by: (tooMuch[1] === "trop") === (tooMuch[2] === "fort") ? -10 : 10 };
  if (/^(?:non )?(?:(?:re)?mets?|reviens|remettre) (?:(?:tout|le|la|les|ca) )?comme (?:avant|c'etait)$|^(?:reviens|retour) en arriere$/.test(t)) return "undo";

  let level: number | null = null;
  for (const [words, value] of LEVELS)
    if (words.test(t)) {
      level = value;
      t = t.replace(words, " ");
    }
  const numbers = t.match(/\d+/g) ?? [];
  if (numbers.length > 1) return null;
  const by = /\bde \d/.test(t);

  const verbs = new Set<Verb>();
  const things = new Set<Thing>();
  const hints = new Set<keyof typeof HINTS>();
  const words = t.split(/[^a-z0-9]+/).filter((w) => w && !/^\d+$/.test(w));
  for (const word of words) {
    const meaning = MEANING.get(known(word));
    if (!meaning) return null;
    if (meaning.verb) verbs.add(meaning.verb);
    if (meaning.thing) things.add(meaning.thing);
    if (meaning.hint) hints.add(meaning.hint);
  }
  const did = (...list: Verb[]) => list.some((v) => verbs.has(v));
  const set = (name: "sound" | "mic" | "wifi" | "bluetooth" | "dark" | "awake", on: boolean): Action => ({ type: "switch", name, on });

  // Le PC et sa veille, avant le reste : « mets le PC en veille » parle de deux choses.
  const pc = things.delete("pc");
  if (things.size > 1) return null;
  const [thing] = things;
  if (thing === "awake") {
    if (numbers.length || hints.size) return null;
    if (did("block")) return set("awake", true);
    if (did("let")) return set("awake", false);
    if (/\ben veille\b/.test(t)) return did("put") && !did("off") ? { type: "power", action: "sleep" } : null;
    return did("off") ? set("awake", true) : did("on", "put") ? set("awake", false) : null;
  }
  if (pc) {
    if (thing || numbers.length || hints.size) return null;
    if (did("let")) return did("on") ? set("awake", true) : null;
    if (verbs.size !== 1) return null;
    if (did("off")) return { type: "power", action: "off" };
    if (did("lock")) return { type: "power", action: "lock" };
    return did("restart") || /\brelance/.test(t) ? { type: "power", action: "restart" } : null;
  }
  if (did("let", "block", "restart", "lock")) return null;

  if (thing === "timer") {
    if (did("off", "cancel")) return numbers.length ? null : { type: "timerStop" };
    return null;
  }
  if (did("cancel")) return !thing && numbers.length === 0 && verbs.size === 1 ? "undo" : null;

  // « plus fort », « moins de son », « remonte un peu ».
  const louder = did("up") || (hints.has("more") && !hints.has("quiet")) || (hints.has("less") && hints.has("quiet"));
  const quieter = did("down") || (hints.has("less") && !hints.has("quiet")) || (hints.has("more") && hints.has("quiet"));
  const value = level ?? (numbers.length ? Number(numbers[0]) : null);
  if (!thing || thing === "sound" || thing === "music") {
    const measured = thing === "sound" || hints.has("loud") || hints.has("quiet") || did("up", "down");
    if (value !== null) {
      if (!measured && level === null) return null;
      if (value > 100 || did("off", "pause", "skip")) return null;
      return by && louder !== quieter ? { type: "louder", by: louder ? value : -value } : { type: "volume", to: value };
    }
    if (measured && louder !== quieter && !did("off", "pause", "skip")) return { type: "louder", by: louder ? 10 : -10 };
  }
  if (value !== null || louder || quieter || hints.has("loud") || hints.has("quiet")) return null;

  if (hints.has("next") || hints.has("previous")) {
    if ((thing && thing !== "music") || did("off", "pause")) return null;
    return thing || did("skip", "put") ? { type: "media", action: hints.has("next") ? "next" : "previous" } : null;
  }
  if (did("pause")) return thing && thing !== "music" ? null : { type: "media", action: "pause" };
  if (did("skip")) return thing === "music" ? { type: "media", action: "next" } : thing === "light" || thing === "dark" ? set("dark", thing === "dark") : null;
  const on = did("on", "put", "open");
  const off = did("off");
  if (on === off) return null;
  if (thing === "music") return { type: "media", action: on ? "play" : "pause" };
  if (thing === "light") return set("dark", off);
  if (thing && thing !== "pc") return set(thing, on);

  // Un verbe seul : « mute », ou « remets-le » juste après une action.
  if (words.length === 1 && /^(?:mute|muter?)$/.test(words[0])) return set("sound", false);
  if (words.length === 1 && /^(?:unmute|demuter?)$/.test(words[0])) return set("sound", true);
  const pronoun = hints.has("it") || /^[a-z]+ (?:le|la|les)$/.test(t) || words.length === 1;
  if (!last || !pronoun) return null;
  switch (last.type) {
    case "switch":
      return set(last.name, on);
    case "media":
      return { type: "media", action: on ? "play" : "pause" };
    case "volume":
    case "louder":
      return on ? "undo" : set("sound", false);
    case "timer":
      return off ? { type: "timerStop" } : null;
    default:
      return null;
  }
}

const QUESTION = /^(?:pourquoi|comment|combien|quand|quels?|quelles?|qui|que|qu'|quoi|ou|est-ce|c'est quoi|a quoi)(?:\b|$)/;

/** Vrai quand la phrase ressemble à un ordre que les règles n'ont pas su lire : l'IA la relit. */
export function soundsLikeOrder(text: string): boolean {
  const t = tidy(text);
  if (text.length > 400 || QUESTION.test(t)) return false;
  return /\b(?:note|previens|rappelle|reveille|plus fort|moins fort)\b/.test(t) || t.split(/[^a-z0-9]+/).some((w) => MEANING.get(known(w))?.verb);
}

const EXAMPLES: Partial<Record<Thing, string>> = {
  sound: "« coupe le son », « remets le son » ou « mets le son à 30 »",
  mic: "« coupe le micro » ou « remets le micro »",
  wifi: "« coupe le Wi-Fi » ou « remets le Wi-Fi »",
  bluetooth: "« coupe le Bluetooth » ou « remets le Bluetooth »",
  dark: "« mets le mode sombre » ou « mets le mode clair »",
  light: "« mets le mode sombre » ou « mets le mode clair »",
  music: "« mets la musique en pause », « remets la musique » ou « chanson suivante »",
  timer: "« minuteur 20 minutes » ou « arrête le minuteur »",
  awake: "« mets le PC en veille » ou « garde le PC allumé »",
  pc: "« verrouille le PC », « redémarre le PC » ou « éteins le PC »",
};

/** Quand un ordre court n'est toujours pas compris : une réponse sur ce qui était demandé. `null` : ce n'en était pas un. */
export function hint(text: string, mentions: (target: string) => boolean): string | null {
  const t = tidy(text);
  const words = t.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length === 0 || words.length > 8 || QUESTION.test(t)) return null;
  const meanings = words.map((w) => MEANING.get(known(w)) ?? {});
  const first = meanings[0];
  const thing = meanings.find((m) => m.thing)?.thing;
  if (thing === "timer" && first.verb !== "off" && !words.some((w) => /\d/.test(w)) && (first.verb || first.thing || minutesIn(t)))
    return "Pour combien de temps ? Écris par exemple « minuteur 20 minutes ».";
  if (!first.verb) return null;
  if (first.verb === "off" && !thing && mentions(words.slice(1).filter((w) => !FILLERS.includes(w) && !["jeu", "app", "application"].includes(w)).join(" ")))
    return "Je ne sais pas fermer un jeu ou une app : ferme-le depuis sa fenêtre, pour ne rien perdre.";
  return thing ? `Je n’ai pas compris ce que tu veux faire. Tu peux écrire ${EXAMPLES[thing]}.` : null;
}
