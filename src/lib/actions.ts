import { normalize } from "./format";
import type { Game } from "./library";
import type { Switches } from "./pc";
import type { InstalledApp, OpenApp, Shortcut } from "./shortcuts";
import { almost, corrected, loosely, tidy } from "./wording";

/**
 * Ce que le chat sait faire. Les phrases simples sont lues ici, sans IA : elles marchent tout de suite, même pendant un jeu.
 * Pour les autres, l'IA choisit un outil de `tools.ts`, qui passe par les mêmes actions.
 */
export type Action =
  | { type: "game"; id: string; name: string }
  | { type: "shortcut"; id: number; name: string }
  /** Une app du menu Démarrer, par son nom. */
  | { type: "open"; id: string; name: string }
  /** Ferme les fenêtres d'une app, comme avec la croix. */
  | { type: "close"; id: string; name: string; game?: boolean }
  | { type: "tab"; tab: Tab }
  | { type: "volume"; to: number }
  | { type: "louder"; by: number }
  | { type: "switch"; name: keyof Switches; on: boolean }
  | { type: "media"; action: "play" | "pause" | "next" | "previous" }
  /** Une playlist ou un titre à trouver par son nom, sans IA : Spotify interdit de lui donner son contenu. */
  | { type: "spotify"; kind: "playlist" | "track" | "liked"; wanted: string }
  | { type: "timer"; minutes: number }
  | { type: "timerStop" }
  | { type: "note"; text: string }
  /** Retire la note que le chat vient d'ajouter. */
  | { type: "unnote"; text: string }
  /** Défait la dernière action du chat. */
  | { type: "undo" }
  | { type: "setting"; name: keyof typeof SETTINGS }
  | { type: "power"; action: "lock" | "sleep" | "restart" | "off" }
  /** Plusieurs jeux ou apps portent ce nom : rien n'est lancé. */
  | { type: "which"; names: string[] };

export type Tab = "home" | "pc" | "mails" | "planning" | "parcels" | "budget" | "games" | "shop";
export type Known = { games: Pick<Game, "id" | "name">[]; shortcuts: Pick<Shortcut, "id" | "name">[]; /** Le menu Démarrer. */ apps?: InstalledApp[]; /** Ce qui a une fenêtre en ce moment. */ open?: OpenApp[] };

const TABS: Record<Tab, RegExp> = {
  home: /^(home|accueil|widgets|raccourcis|notes)$/,
  pc: /^(onglet pc|performances?|commandes du pc)$/,
  mails: /^((e-?)?mails?|gmail|boite( mail| de reception)?|courrier)$/,
  planning: /^(planning|agenda|calendrier|taches)$/,
  parcels: /^(colis|livraisons?|commandes)$/,
  budget: /^(budget|achats?|depenses?|abonnements?)$/,
  shop: /^(boutique|promos?|promotions|souhaits|liste de souhaits|sorties)$/,
  games: /^(games|jeux|bibliotheque)$/,
};
export const SETTINGS = { sound: "du son", display: "de l’écran", bluetooth: "Bluetooth", update: "des mises à jour", tasks: "" };
const SWITCHES: [keyof Switches, RegExp][] = [
  ["sound", /^(son|volume|audio)$/],
  ["mic", /^(micro|microphone)$/],
  ["wifi", /^wi-?fi$/],
  ["bluetooth", /^bluetooth$/],
  ["dark", /^(mode|theme) (sombre|nuit)$/],
];
const PC = "(?:le |mon |l')?(?:pc|ordi|ordinateur|machine)";
export const MAX_MINUTES = 24 * 60;

const POLITE =
  /^(?:(?:ok|allez|bon|hey|salut|dis|et|puis|everdock|stp|s'il te plait|(?:est[- ]ce que )?(?:tu peux|peux[- ]tu|tu pourrais|pourrais[- ]tu)|(?:je veux|je voudrais|j'aimerais) que tu|je veux|je voudrais|j'aimerais|il faut)[ ,]+)+/;
const AFTER = /[ ,]*(?:stp|svp|s'il te plait|please|merci|maintenant|tout de suite)$/;
const ARTICLE = /^(?:(?:moi|le jeu|la partie de|l'app(?:li(?:cation)?)?|le logiciel|le site|le dossier|l'onglet|le|la|les|mon|ma|mes|un|une|du|de la)\s+|l'|d')+/;

const LAUNCH = /^(?:lancer?|relancer?|demarrer?|ouvre|ouvrir|jouer? a|affiche|afficher|montre|montrer|va (?:sur|dans)|aller (?:sur|dans))\s+/;
const CLOSE = /^(?:fermer?|quitter?)\s+/;
const ON = /^(?:activer?|reactiver?|allumer?|rallumer?|mets|met|mettre|remets|remettre|retablis)\s+/;
const OFF = /^(?:desactiver?|couper?|eteins|eteindre|enleve|enlever|arreter?|mute|muter)\s+/;
/** « 1 h 30 », « une demi-heure », « 20 min ». */
export function minutesIn(text: string): number | null {
  const t = text.replace(/\bune?\b(?= (?:heure|minute|quart|demi))/g, "1");
  if (/^(?:1 )?demi-?\s?heure$/.test(t)) return 30;
  if (/^(?:1 )?quart d'heure$/.test(t)) return 15;
  const found = /^(?:(\d+(?:[.,]\d+)?)\s*(?:h|heures?))?\s*(?:et )?(?:(\d+)\s*(?:min|mn|minutes?|m)?|(demie?)|(quart))?$/.exec(t);
  if (!found || (!found[1] && !found[2])) return null;
  // « 20 » seul reste en minutes.
  const minutes = Math.round(Number((found[1] ?? "0").replace(",", ".")) * 60) + Number(found[2] ?? 0) + (found[3] ? 30 : found[4] ? 15 : 0);
  return minutes >= 1 && minutes <= MAX_MINUTES ? minutes : null;
}

const words = (text: string) => normalize(text).split(/[^a-z0-9]+/).filter(Boolean);

/** Ceux qui portent ce nom, même écrit en partie ou avec une faute. */
export function matching<T extends { name: string }>(target: string, all: T[]): T[] {
  const wanted = words(target);
  // Un mot d'une ou deux lettres ne suffit pas à lancer quelque chose, sauf si c'est le nom entier.
  const same = all.filter(({ name }) => words(name).join(" ") === wanted.join(" "));
  if (same.length || wanted.join("").length < 3) return wanted.length ? same.slice(0, 1) : [];
  const having = (same: (a: string, b: string) => boolean) => all.filter(({ name }) => wanted.every((w) => words(name).some((part) => same(w, part))));
  const exact = having((a, b) => a === b);
  // Un nom mal écrit, seulement quand aucun ne correspond vraiment.
  return exact.length > 0 ? exact : having(almost);
}

const chosen = <T extends { name: string }>(found: T[], action: (one: T) => Action): Action | null =>
  found.length === 0 ? null : found.length === 1 ? action(found[0]) : { type: "which", names: found.map((f) => f.name) };

/** Le jeu, le raccourci ou l'app à ouvrir. Ce que la personne a choisi dans Everdock passe avant le menu Démarrer. */
export function toOpen(target: string, { games, shortcuts, apps = [] }: Known): Action | null {
  const own: { name: string; action: Action }[] = [
    ...games.map(({ id, name }) => ({ name, action: { type: "game", id, name } as const })),
    ...shortcuts.map(({ id, name }) => ({ name, action: { type: "shortcut", id, name } as const })),
  ];
  return chosen(matching(target, own), (o) => o.action) ?? chosen(matching(target, apps), ({ id, name }) => ({ type: "open", id, name }));
}

/** L'app à fermer, parmi celles qui ont une fenêtre. */
export function toClose(target: string, { games, open = [] }: Known): Action | null {
  return chosen(matching(target, open), ({ id, name, game }) => ({ type: "close", id, name, game: game || games.some((g) => words(g.name).join(" ") === words(name).join(" ")) }));
}

const PLAY = "(?:mets|met|mettre|remets|remet|lancer?|lances|jouer?|joues|ecouter?|demarrer?)(?: moi)?";
const LIKED = new RegExp(`^${PLAY} (?:mes |les )?(?:titres?|chansons?|musiques?|morceaux) (?:likee?s?|aimee?s|preferee?s|favoris|favorites)$`);
const PLAYLIST = new RegExp(`^${PLAY} (?:ma |la |une |mes |les )?playlist(?: (.+))?$`);
const MOOD = new RegExp(`^${PLAY} (?:un peu )?(?:de la |de |une |la )?musique (.+)$`);
const ON_SPOTIFY = new RegExp(`^(?:${PLAY}|cherche|trouve) (.+) (?:sur|dans|avec) spotify$`);

/** Une demande de musique qui nomme ce qu'il faut jouer. */
function music(raw: string): Action | null {
  const t = tidy(raw).replace(POLITE, "").replace(AFTER, "").replace(/[a-z]+/g, (w) => (w.length > 5 && almost(w, "playlist") ? "playlist" : w));
  const onSpotify = ON_SPOTIFY.exec(t);
  const said = t.replace(/ (?:sur|dans|avec) spotify$/, "");
  if (LIKED.test(said)) return { type: "spotify", kind: "liked", wanted: "" };
  const playlist = PLAYLIST.exec(said);
  if (playlist) return { type: "spotify", kind: "playlist", wanted: (playlist[1] ?? "").replace(/^(?:de |du |d')/, "") };
  const mood = MOOD.exec(said);
  if (mood) return { type: "spotify", kind: "playlist", wanted: mood[1].replace(/^(?:de |du |d')/, "") };
  return onSpotify ? { type: "spotify", kind: "track", wanted: onSpotify[1].replace(/^(?:du |de la |la chanson |le titre |le morceau )/, "") } : null;
}

/** D'abord la phrase telle quelle, puis sans ses fautes, puis mot par mot. */
function one(raw: string, known: Known, last: Action | null): Action | null {
  const exact = strict(raw, tidy(raw), known);
  if (exact) return exact;
  const fixed = corrected(raw);
  const close = strict(raw, fixed, known);
  if (close) return close;
  const asked = tidy(raw).replace(POLITE, "");
  // « Le son coupé ? » est une question, « tu peux couper le son ? » un ordre.
  if (raw.includes("?") && asked === tidy(raw)) return null;
  const found = loosely(asked.replace(AFTER, ""), last);
  return found === "undo" ? { type: "undo" } : (found ?? music(raw));
}

function strict(raw: string, text: string, known: Known): Action | null {
  const t = text
    .replace(POLITE, "")
    .replace(AFTER, "");
  let found: RegExpExecArray | null;

  if (/^(?:arreter?|annuler?|stopper?|enleve|coupe) (?:le |mon )?(?:minuteur|timer)$/.test(t)) return { type: "timerStop" };
  found = /^(?:(?:mets|met|mettre|lancer?|demarrer?|fais|programmer?|regle|cree)(?:[- ]moi)? )?(?:un |le )?(?:minuteur|timer)(?: de| sur| pour| dans| a)? (.+)$/.exec(t) ?? /^(?:previens|reveille|alerte|rappelle)[- ]moi dans (.+)$/.exec(t);
  if (found) {
    const minutes = minutesIn(found[1]);
    return minutes ? { type: "timer", minutes } : null;
  }

  found = /^(?:(?:mets|met|mettre|regle|monter?|baisser?|passer?) )?(?:le )?(?:son|volume) a (\d{1,3})(?: ?%| pour ?cent)?$/.exec(t);
  if (found) return Number(found[1]) <= 100 ? { type: "volume", to: Number(found[1]) } : null;
  found = /^(monter?|augmenter?|baisser?|diminuer?)(?: un peu| encore)? (?:le )?(?:son|volume)(?: un peu| encore)?(?: de (\d{1,2})(?: ?%)?)?$/.exec(t);
  if (found) return { type: "louder", by: (/^[bd]/.test(found[1]) ? -1 : 1) * Number(found[2] ?? 10) };

  if (/^(?:(?:mets|met|mettre)(?: (?:la musique|la chanson|le morceau))? )?(?:en )?pause(?: (?:a )?(?:la musique|la chanson|le morceau))?$/.test(t) || /^(?:arreter?|stopper?|couper?) (?:la musique|la chanson)$/.test(t))
    return { type: "media", action: "pause" };
  if (/^(?:relancer?|reprends|reprendre|remets|remettre|play|lance|mets|met) (?:la |de la )?(?:musique|chanson|lecture)$/.test(t)) return { type: "media", action: "play" };
  if (/^(?:(?:mets|passe a|passer a) )?(?:la |le )?(?:musique|chanson|morceau|piste|titre) suivante?$/.test(t) || /^passer? (?:la |cette |a la )?(?:musique|chanson|morceau)$/.test(t)) return { type: "media", action: "next" };
  if (/^(?:(?:mets|remets|reviens a) )?(?:la |le )?(?:musique|chanson|morceau|piste|titre) precedente?$/.test(t)) return { type: "media", action: "previous" };

  if (new RegExp(`^(?:eteins|eteindre|arreter?) ${PC}$`).test(t)) return { type: "power", action: "off" };
  if (new RegExp(`^redemarrer? ${PC}$`).test(t)) return { type: "power", action: "restart" };
  if (new RegExp(`^verrouiller?(?: (?:${PC}|la session|l'ecran))?$`).test(t)) return { type: "power", action: "lock" };
  if (new RegExp(`^(?:mets|met|mettre|passer?) ${PC} en veille$`).test(t)) return { type: "power", action: "sleep" };
  if (new RegExp(`^(?:garder?|laisser?) ${PC} allumee?$`).test(t) || /^empecher? la (?:mise en )?veille$/.test(t)) return { type: "switch", name: "awake", on: true };

  // Le texte d'une note reste comme il a été écrit.
  found = /^\s*(?:(?:note|notes)(?:[- ]moi)?(?: que | ?: ?)|(?:ajoute|écris|mets) (?:à|a|dans) (?:mes|les) notes(?: que | ?: ?| ))\s*(.+)$/is.exec(raw);
  if (found) return { type: "note", text: found[1].trim() };

  if (/^(?:ouvre|ouvrir|lance|affiche) le gestionnaire des? taches$/.test(t)) return { type: "setting", name: "tasks" };
  found = /^(?:ouvre|ouvrir|affiche|va dans) (?:les )?(?:reglages|parametres) (?:du |de l'|de |des )?(son|audio|ecran|affichage|bluetooth|mises? a jour)$/.exec(t);
  if (found) return { type: "setting", name: /^(son|audio)/.test(found[1]) ? "sound" : /^blue/.test(found[1]) ? "bluetooth" : /^mise/.test(found[1]) ? "update" : "display" };

  if (/^(?:mets|passe|active)(?: windows)?(?: en| le)? (?:mode|theme) clair$/.test(t)) return { type: "switch", name: "dark", on: false };
  for (const [verb, on] of [[ON, true], [OFF, false]] as const) {
    if (!verb.test(t)) continue;
    const target = t.replace(verb, "").replace(/^en /, "").replace(ARTICLE, "");
    const name = SWITCHES.find(([, names]) => names.test(target))?.[0];
    // « mets le son » peut vouloir dire plus fort ou rétablir : le rétablir convient aux deux.
    if (name) return { type: "switch", name, on };
  }
  if (CLOSE.test(t)) {
    const target = t.replace(CLOSE, "");
    const found = toClose(target, known) ?? toClose(target.replace(ARTICLE, ""), known);
    if (found) return found;
  }
  if (LAUNCH.test(t)) {
    const target = t.replace(LAUNCH, "");
    const bare = target.replace(ARTICLE, "");
    // « The Last of Us » ou « Le Phare » : l'article peut faire partie du nom.
    const direct = toOpen(target, known) ?? toOpen(bare, known);
    if (direct) return direct;
    const tab = (Object.keys(TABS) as Tab[]).find((name) => TABS[name].test(bare));
    if (tab) return { type: "tab", tab };
  }
  return null;
}

/** Les ordres reconnus sans IA, donc aussi pendant un jeu. `null` : ce n'en est pas un, ou pas entièrement. */
export function understand(text: string, known: Known, last: Action | null = null): Action[] | null {
  if (text.length > 400) return null;
  const whole = one(text, known, last);
  if (whole) return [whole];
  const parts = text.split(/\s*(?:,\s*(?:et |puis )?| et (?:puis |ensuite )?| puis )\s*/i).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return null;
  const actions: Action[] = [];
  for (const part of parts) {
    const action = one(part, known, actions.at(-1) ?? last);
    if (!action) return null;
    actions.push(action);
  }
  return actions;
}

/** L'action qui en défait une autre. Le volume d'avant n'est connu qu'au moment d'agir. */
export function opposite(action: Action, volumeBefore?: number): Action | null {
  switch (action.type) {
    case "switch":
      return { ...action, on: !action.on };
    case "volume":
    case "louder":
      return volumeBefore === undefined ? null : { type: "volume", to: volumeBefore };
    case "media":
      return { type: "media", action: ({ play: "pause", pause: "play", next: "previous", previous: "next" } as const)[action.action] };
    case "spotify":
      return { type: "media", action: "pause" };
    case "timer":
      return { type: "timerStop" };
    case "note":
      return { type: "unnote", text: action.text };
    default:
      return null;
  }
}

const SWITCH_NAMES: Record<keyof Switches, [on: string, off: string, ask: string]> = {
  sound: ["Le son est rétabli.", "Le son est coupé.", "couper le son"],
  mic: ["Le micro est activé.", "Le micro est coupé.", "couper le micro"],
  wifi: ["Le Wi-Fi est activé.", "Le Wi-Fi est coupé.", "couper le Wi-Fi"],
  bluetooth: ["Le Bluetooth est activé.", "Le Bluetooth est coupé.", "couper le Bluetooth"],
  dark: ["Windows est en mode sombre.", "Windows est en mode clair.", "passer en clair"],
  awake: ["Le PC restera allumé tant qu’Everdock est ouvert.", "Le PC peut de nouveau se mettre en veille.", "autoriser la veille"],
};
export const TAB_NAMES: Record<Tab, string> = { home: "Accueil", pc: "PC", mails: "Mails", planning: "Planning", parcels: "Colis", budget: "Budget", games: "Jeux", shop: "Boutique" };

export const quote = (name: string) => `**${name.replace(/[*_`[\]<>\\]/g, "")}**`;
const length = (minutes: number) => {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h === 0 ? `${m} minute${m > 1 ? "s" : ""}` : m === 0 ? `${h} heure${h > 1 ? "s" : ""}` : `${h} h ${String(m).padStart(2, "0")}`;
};

/** Ce que le chat répond une fois l'action faite. */
export function said(action: Action): string {
  switch (action.type) {
    case "game":
      return `Je lance ${quote(action.name)}. Bon jeu !`;
    case "shortcut":
      return `J’ouvre ${quote(action.name)}.`;
    case "open":
      return `J’ouvre ${quote(action.name)}.`;
    case "close":
      return `J’ai fermé ${quote(action.name)}.`;
    case "tab":
      return `Voilà l’onglet ${TAB_NAMES[action.tab]}.`;
    case "volume":
      return `Le volume est à ${action.to} %.`;
    case "louder":
      return action.by > 0 ? "J’ai monté le son." : "J’ai baissé le son.";
    case "switch":
      return SWITCH_NAMES[action.name][action.on ? 0 : 1];
    case "media":
      return { play: "La musique reprend.", pause: "La musique est en pause.", next: "Morceau suivant.", previous: "Morceau précédent." }[action.action];
    case "spotify":
      return "Je lance la musique sur Spotify.";
    case "timer":
      return `Minuteur lancé pour ${length(action.minutes)}.`;
    case "timerStop":
      return "Le minuteur est arrêté.";
    case "note":
      return "C’est ajouté à tes notes, sur l’accueil.";
    case "unnote":
      return "J’ai retiré cette note.";
    case "undo":
      return "C’est annulé.";
    case "setting":
      return action.name === "tasks" ? "J’ouvre le gestionnaire des tâches." : `J’ouvre les réglages ${SETTINGS[action.name]}.`;
    case "power":
      return { lock: "Je verrouille le PC.", sleep: "Je mets le PC en veille.", restart: "Je redémarre le PC.", off: "J’éteins le PC." }[action.action];
    case "which":
      return `J’en ai trouvé plusieurs : ${action.names.slice(0, 5).map(quote).join(", ")}. Dis-moi lequel avec son nom complet.`;
  }
}

/** Ce qui peut faire perdre un travail ou laisser sans souris demande un oui. */
export function confirmation(action: Action): { question: string; button: string } | null {
  if (action.type === "switch" && action.name === "bluetooth" && !action.on)
    return { question: "Couper le Bluetooth ? Une souris, un clavier ou un casque sans fil ne marchera plus.", button: "Couper" };
  if (action.type === "close" && action.game) return { question: `Fermer ${quote(action.name)} ? Enregistre ta partie avant.`, button: "Fermer" };
  if (action.type !== "power" || action.action === "lock") return null;
  if (action.action === "sleep") return { question: "Mettre le PC en veille ?", button: "Mettre en veille" };
  return action.action === "off"
    ? { question: "Éteindre le PC ? Enregistre ton travail avant : toutes les apps vont se fermer.", button: "Éteindre" }
    : { question: "Redémarrer le PC ? Enregistre ton travail avant : toutes les apps vont se fermer.", button: "Redémarrer" };
}
