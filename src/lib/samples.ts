import type { BigFile, Cleanup } from "@/components/cleanup";
import type { Suggestion } from "./finder";
import type { Moment } from "./agenda";
import type { Deal } from "./deals";
import type { Details, Library } from "./library";
import type { Mail, Note, Notes } from "./mails";
import type { Entry, Ledger } from "./purchases";
import type { NoteTask } from "./planning";
import type { Perf, Program, Sound, Switches } from "./pc";
import type { Answer, Source } from "./questions";
import type { InstalledApp, Shortcut } from "./shortcuts";
import type { Playlist, Track } from "./playlists";
import type { Stats } from "./stats";
import type { Release } from "./upcoming";
import type { City, Weather } from "./weather";
import type { Wish, Wishlist } from "./wishlist";

// Données fictives, utilisées seulement quand l'interface tourne hors de l'app (npm run dev).
const now = Math.floor(Date.now() / 1000);
const GO = 1024 ** 3;
const game = (name: string, store: "Steam" | "Xbox", go: number, hours: number, daysAgo: number) => ({
  id: `sample:${name}`,
  name,
  store,
  sizeBytes: go * GO,
  lastPlayed: now - daysAgo * 86400,
  playtimeMinutes: store === "Steam" ? hours * 60 : null,
  drive: "C:",
});

export const sampleLibrary: Library = {
  games: [
    game("Brume Haute", "Steam", 84, 46, 1),
    game("Orbite Neuf", "Xbox", 62, 21, 2),
    game("Rallye Mistral", "Steam", 41, 33, 3),
    game("Petit Potager", "Steam", 12, 58, 4),
    game("Les Neuf Royaumes", "Xbox", 118, 74, 7),
    game("Pixel Plongée", "Steam", 7, 9, 9),
    game("Ligne Zéro", "Xbox", 35, 17, 13),
    game("Nuit Polaire", "Steam", 23, 12, 18),
    game("Vieux Royaume", "Steam", 96, 3, 210),
    game("Tour de Piste", "Xbox", 54, 2, 95),
  ],
  drives: [{ name: "C:", total: 1000 * GO, free: 404 * GO }],
  steamFound: true,
};

const mail = (id: string, from: string, hoursAgo: number, unread: boolean, subject: string, body: string, more: Partial<Mail> = {}): Mail => ({
  id, from, subject, body, html: null, address: `contact${id}@example.com`, unread, list: false, ad: false, date: now - hoursAgo * 3600, link: "https://mail.google.com/mail/", ...more,
});

const line = (label: string, price: string) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e3e8ee">${label}</td><td align="right" style="border-bottom:1px solid #e3e8ee">${price}</td></tr>`;
/** Un mail mis en page comme ceux des marchands, avec ce que l'app doit neutraliser. */
const sampleInvoice = `<html><head><style>.titre{font-size:26px;font-weight:700}</style></head><body style="margin:0;background:#eef2f6">
<script>parent.document.title = "script exécuté"</script>
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 0">
<table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;font-family:Arial,sans-serif;color:#22303c">
<tr><td style="background:#1f4fd8;color:#fff;padding:22px 32px;font-size:20px;font-weight:700;border-radius:12px 12px 0 0">Fibre Exemple</td></tr>
<tr><td style="padding:28px 32px"><p class="titre" style="margin:0 0 12px">Ta facture est prête</p><p onclick="alert(1)">Bonjour, voici le détail de décembre.</p>
<img src="https://images.example.com/box.png" alt="Ta box" width="536" height="120">
<table width="100%" cellspacing="0">${line("Abonnement fibre", "24,99 €")}${line("Location de la box", "5,00 €")}<tr><td style="padding:14px 0;font-weight:700">Total à régler avant le 31 décembre</td><td align="right" style="font-weight:700">29,99 €</td></tr></table>
<p style="text-align:center"><a href="https://www.example.com/facture" style="display:inline-block;background:#1f4fd8;color:#fff;text-decoration:none;padding:13px 28px;border-radius:8px;font-weight:700">Voir ma facture</a></p></td></tr>
<tr><td style="padding:18px 32px;font-size:12px;color:#6b7985">Fibre Exemple, société inventée. <a href="mailto:aide@example.com">Aide</a></td></tr></table>
</td></tr></table><img src="https://suivi.example.com/ouvert.gif" width="1" height="1"></body></html>`;

export const sampleMails: Mail[] = [
  mail("1", "Karim", 1, true, "Dîner samedi ?", "Salut,\n\nOn se fait un dîner samedi vers 20 h ? On serait quatre. Dis-moi si tu viens pour que je réserve la table.\n\nKarim"),
  mail("2", "Ton fournisseur internet", 2, true, "Ta facture de décembre", "Bonjour,\n\nTa facture de décembre est disponible. Son montant est de 29,99 €, à régler avant le 31 décembre.\n\nLe service client", { html: sampleInvoice }),
  mail("3", "Suivi de colis", 3, false, "Livraison prévue demain", "Bonjour,\n\nTon colis contenant une manette sera livré demain, entre 9 h et 13 h. Une signature sera demandée."),
  mail("4", "Cabinet dentaire", 26, false, "Rappel de rendez-vous", "Bonjour,\n\nNous te rappelons ton rendez-vous du 5 janvier à 14 h 30. Pour l’annuler, préviens-nous 48 heures avant."),
  mail("5", "Lina", 30, false, "Photos du week-end", "Coucou,\n\nVoilà les 24 photos du week-end. Celle devant le lac est ma préférée.\n\nLina"),
  mail("6", "Boutique Exemple", 31, false, "Confirmation de commande", "Merci pour ton achat.\n\nCommande EX-204187\nClavier mécanique : 89,90 €\nLivraison prévue le 30 décembre."),
  mail("7", "Studio Exemple", 34, true, "La mise à jour d’hiver est là", "Nouvelle zone, nouveaux défis et une refonte des sauvegardes."),
  mail("8", "Messagerie Exemple", 49, false, "Nouvelle connexion à ton compte", "Une connexion a eu lieu depuis un nouvel appareil. Si c’est toi, tu n’as rien à faire."),
  mail("12", "Assurance Exemple", 52, false, "Ton dossier est presque complet", "Bonjour,\n\nIl manque ton justificatif de domicile. Envoie-le depuis ton espace client.\n\nMerci aussi de régler les 12,50 € de frais, attendus hier."),
  mail("13", "Point relais Exemple", 6, true, "Ton colis t’attend", "Bonjour,\n\nTon colis est arrivé. Viens le chercher aujourd’hui avant 19 h."),
  mail("9", "Mode Exemple", 5, true, "Derniers jours : -50 % sur tout l’hiver", "Profite de nos offres.", { ad: true, list: true }),
  mail("10", "La Lettre du Matin", 9, true, "Cinq idées pour bien finir l’année", "Bonjour, voici la sélection du jour.", { list: true }),
  mail("11", "Voyages Exemple", 28, false, "Des vols à petit prix", "Nos offres de janvier.", { ad: true, list: true }),
].map((m) => (["1", "4", "5", "8", "10"].includes(m.id) ? { ...m, link: "https://outlook.live.com/mail/" } : m));

const buy = (id: string, from: string, site: string, daysAgo: number, amount: string, more: Partial<Entry> = {}): [string, Entry] => [
  id,
  { id, from, address: `info@${site}`, subject: `Ton reçu ${from}`, date: now - daysAgo * 86400, link: "https://mail.google.com/mail/", amount, payment: "paid", recurring: false, period: null, service: null, next: null, spending: "other", order: id, parcel: null, delivery: null, day: null, ...more },
];
const pays = (id: string, from: string, site: string, daysAgo: number, amount: string, period: Entry["period"], more: Partial<Entry> = {}) => buy(id, from, site, daysAgo, amount, { recurring: true, period, service: from, ...more });
export const sampleLedger = (): Ledger =>
  Object.fromEntries([
    buy("s1", "Deliveroo", "deliveroo.fr", 1, "24,80 €"),
    buy("s2", "Uber Eats", "ubereats.com", 6, "18,40 €"),
    buy("s3", "Amazon", "amazon.fr", 9, "46,99 €", { delivery: "shipped", parcel: "EX40018", date: now - 86400 }),
    buy("s4", "Steam", "steampowered.com", 12, "29,99 €"),
    buy("s5", "SNCF Connect", "sncf-connect.com", 15, "57,00 €"),
    buy("s6", "Pharmacie Exemple", "example.com", 18, "12,35 €", { spending: "insurance" }),
    buy("s7", "Fnac", "fnac.com", 20, "15,00 €", { payment: "refund" }),
    pays("a1", "Netflix", "netflix.com", 11, "13,49 €", "month"),
    pays("a2", "Netflix", "netflix.com", 41, "13,49 €", "month"),
    pays("a3", "Spotify", "spotify.com", 24, "11,12 €", "month", { next: inDays(6) }),
    pays("a4", "Proton", "proton.me", 300, "47,88 €", "year"),
    pays("a5", "Salle Exemple", "example.org", 17, "29,90 €", null),
    pays("a6", "Crunchyroll", "crunchyroll.com", 150, "6,99 €", "month"),
  ]);

const inDays = (days: number) => new Date((now + days * 86400) * 1000).toLocaleDateString("sv-SE");
const note = (category: Note["category"], summary: string, more: Partial<Note> = {}): Note => ({
  category, summary, action: null, reason: null, deadline: null, amount: null, order: null, parcel: null, date: null, payment: null, recurring: false, delivery: null, ...more,
});
const task = (title: string, kind: NoteTask["kind"], days: number | null, time: string | null = null): NoteTask => ({ title, kind, day: days === null ? null : inDays(days), time });
export const sampleAgenda = (): Moment[] => [
  { key: "a1", title: "Salle de sport", place: null, day: inDays(0), time: "18:30", end: "19:30" },
  { key: "a2", title: "Appel avec Lina", place: null, day: inDays(1), time: "17:00", end: "17:30" },
  { key: "a3", title: "Réveillon", place: "Chez Sam, 12 rue des Lilas", day: inDays(3), time: "20:00", end: null },
  { key: "a4", title: "Jour férié", place: null, day: inDays(4), time: null, end: null },
  { key: "a5", title: "Train pour Lyon", place: "Gare de Lyon, Paris", day: inDays(12), time: "08:04", end: "10:02" },
];

const file = (name: string, folder: string, go: number, daysAgo: number): BigFile => ({ name, folder, path: `C:\\Users\\toi\\${folder}\\${name}`, bytes: go * GO, modified: now - daysAgo * 86400 });
export const sampleCleanup: Cleanup = {
  files: [file("Capture du 12 octobre.mp4", "Vidéos", 6.4, 77), file("windows-11.iso", "Téléchargements", 5.8, 240), file("sauvegarde-photos.zip", "Documents", 2.1, 400)],
  bin: 3.2 * GO,
  temporary: 1.7 * GO,
};

export const sampleNotes: Notes = {
  1: note("personal", "Karim propose un dîner samedi à 20 h et attend ta réponse.", { action: "Répondre à Karim pour samedi", reason: "Il doit réserver la table pour quatre.", deadline: inDays(5), date: inDays(6), tasks: [task("Répondre à Karim pour le dîner", "reply", 5), task("Dîner avec Karim", "appointment", 6, "20:00")] }),
  2: note("purchases", "Ta facture de décembre est disponible : 29,99 € à régler avant le 31 décembre.", { action: "Payer la facture internet", reason: "Le paiement est attendu avant la fin du mois.", deadline: inDays(4), amount: "29,99 €", payment: "due", recurring: true, tasks: [task("Payer la facture internet", "payment", 4)] }),
  3: note("deliveries", "Ta manette arrive demain entre 9 h et 13 h. Une signature sera demandée.", { parcel: "EX 6A 1187 2043", delivery: "shipped", date: inDays(1), tasks: [task("Recevoir la manette et signer", "parcel", 1, "09:00")] }),
  4: note("other", "Ton rendez-vous est le 5 janvier à 14 h 30.", { date: inDays(9), tasks: [task("Aller chez le dentiste", "appointment", 9, "14:30")] }),
  5: note("personal", "Lina t’envoie 24 photos du week-end."),
  6: note("purchases", "Ton clavier est commandé, livraison prévue le 30 décembre.", { amount: "89,90 €", order: "EX-204187", payment: "paid", spending: "shopping", delivery: "ordered", date: inDays(3), tasks: [task("Recevoir le clavier mécanique", "parcel", 3)] }),
  12: note("other", "Il manque ton justificatif de domicile, et 12,50 € de frais restent à régler.", { action: "Envoyer le justificatif de domicile", reason: "Ton dossier reste bloqué sans lui.", amount: "12,50 €", payment: "due", tasks: [task("Envoyer le justificatif de domicile", "paperwork", null), task("Payer les frais de dossier", "payment", -1)] }),
  13: note("deliveries", "Ton colis est à retirer aujourd’hui avant 19 h.", { delivery: "pickup", date: inDays(0), tasks: [task("Retirer le colis au point relais", "parcel", 0, "19:00")] }),
  7: note("games", "La mise à jour d’hiver ajoute une zone et refait les sauvegardes."),
  8: note("security", "Un nouvel appareil s’est connecté à ton compte. Rien à faire si c’est toi."),
};

const deal = (name: string, percent: number, price: number, oldPrice: number, days: number, near: string | null): Deal => ({
  id: name, name, percent, price, oldPrice, near, store: percent === 100 ? "Epic" : "Steam", currency: "EUR", ends: now + days * 86400, image: null, url: "https://store.steampowered.com/",
});

export const sampleDeals: Deal[] = [
  deal("Bocal", 100, 0, 9.99, 4, null),
  deal("Cendres du Nord", 50, 14.99, 29.99, 0, "Brume Haute"),
  deal("Pilote de Nuit", 75, 6.24, 24.99, 3, "Rallye Mistral"),
  deal("Station Lointaine", 60, 15.99, 39.99, 5, null),
  deal("Le Phare", 40, 11.99, 19.99, 5, null),
  deal("Tunnel 12", 33, 13.39, 19.99, 6, null),
  deal("Archipel", 25, 18.74, 24.99, 6, null),
];

const shot = (sky: string, hill: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="${sky}"/><circle cx="1150" cy="330" r="150" fill="#ffe9c9"/><path d="M0 620L420 330L800 640L1150 420L1600 660V900H0Z" fill="${hill}"/></svg>`)}`;

export const sampleDetails: Details = {
  description: "Traverse une vallée noyée dans la brume, apprivoise ses vents et retrouve les villages que tout le monde a oubliés.",
  developers: ["Studio Exemple"],
  released: "14 mars 2025",
  genres: ["Aventure", "Exploration"],
  modes: ["Solo", "Coopération"],
  controller: "complète",
  metacritic: 86,
  metacriticUrl: "https://www.metacritic.com/",
  reviews: [94, 18420],
  achievements: 42,
  screenshots: [["#27406b", "#142238"], ["#a6563f", "#40201f"], ["#3a7f78", "#163b3a"], ["#6a4a8a", "#2a1c40"], ["#c08a3e", "#4c3320"]].map(([a, b]): [string, string] => [shot(a, b), shot(a, b)]),
  url: "https://store.steampowered.com/",
};

const wish = (id: number, name: string, price: number | null, percent: number, target: number | null = null): Wish => ({
  id, name, price, percent, target, currency: "EUR", image: null, url: "https://store.steampowered.com/",
  oldPrice: price && percent ? Math.round((price * 10000) / (100 - percent)) / 100 : null,
  ends: percent ? now + 5 * 86400 : null,
  wantedPrice: price !== null && (target === null ? percent > 0 : price <= target),
});

export const sampleWishlist: Wishlist = {
  alerts: false,
  steamFound: true,
  wishes: [
    wish(1, "Marée Noire", 14.99, 50, 15),
    wish(2, "Le Dernier Refuge", 7.49, 70),
    wish(3, "Comète", 26.99, 10, 20),
    wish(4, "Vallée des Vents", 39.99, 0),
    wish(5, "Royaume Englouti", null, 0),
  ],
};

const source = (id: string, from: string, subject: string, daysAgo: number): Source => ({ id, from, subject, date: now - daysAgo * 86400, link: "https://mail.google.com/mail/" });

export const sampleTotal: Answer = {
  text: null,
  amounts: [
    { label: "Brume Haute", value: 29.99, repeated: false, source: source("a", "Boutique Exemple", "Ton reçu", 4) },
    { label: "Rallye Mistral, extension", value: 14.5, repeated: false, source: source("b", "Magasin Test", "Merci pour ton achat", 9) },
    { label: "Brume Haute", value: 29.99, repeated: true, source: source("c", "Boutique Exemple", "Commande confirmée", 4) },
  ],
  sources: [],
  words: ["steam", "xbox", "epic games", "instant gaming"],
  read: 6,
  found: 6,
};

export const sampleParcel: Answer = {
  text: "Ta manette est en route. Elle doit être livrée demain entre 9 h et 13 h, et une signature sera demandée.",
  amounts: [],
  sources: [source("3", "Suivi de colis", "Livraison prévue demain", 0)],
  words: ["colis", "livraison", "tracking"],
  read: 3,
  found: 3,
};

const today = Math.floor(now / 86400);

export const sampleStats: Stats = {
  since: now - 45 * 86400,
  days: Array.from({ length: 44 }, (_, i): [number, number, number] => [today - i, 1 + ((i * 7) % 3), (i * 37) % 5 === 0 ? 0 : 20 + ((i * 53) % 110)]).filter((d) => d[2] > 0),
  twoWeeks: [[1, 512], [3, 305], [2, 96]],
  achievements: [{ id: 1, unlocked: 38, total: 42 }, { id: 2, unlocked: 17, total: 30 }, { id: 3, unlocked: 9, total: 51 }, { id: 4, unlocked: 20, total: 20 }],
  others: { 1: { name: "Brume Haute", image: null }, 2: { name: "Petit Potager", image: null }, 3: { name: "Rallye Mistral", image: null }, 4: { name: "Nuit Polaire", image: null } },
};

const release = (id: number, name: string, days: number | null, precision: Release["precision"], near: string | null, wished = false): Release => ({
  id, name, precision, near, wished, image: shot(["#27406b", "#a6563f", "#3a7f78", "#6a4a8a"][id % 4], "#142238"), url: "https://store.steampowered.com/", date: days === null ? null : now + days * 86400,
});

export const sampleReleases: Release[] = [
  release(1, "Les Marches du Givre", 9, "day", "Brume Haute"),
  release(2, "Royaume Englouti", 18, "day", null, true),
  release(3, "Circuit Sauvage", 25, "day", "Rallye Mistral"),
  release(4, "Jardin des Astres", 44, "day", "Petit Potager"),
  release(5, "La Dernière Lanterne", 60, "month", "Brume Haute"),
  release(6, "Abysse", null, "unknown", null, true),
];

export const sampleTimes = {
  connected: true,
  error: null,
  times: Object.fromEntries(
    sampleLibrary.games.map((g, i) => [g.id, i === 5 ? null : { story: [1080, 640, 85, null, 1500, 0, 420, 900][i] ?? null, extras: 1700 + i * 700, complete: i === 2 ? null : 4200 + i * 900, players: 40 + i * 37, url: null }]),
  ),
};

let beat = 0;
const wave = (middle: number, height: number, speed: number) => middle + height * (Math.sin(beat / speed) * 0.6 + Math.sin(beat / (speed * 0.37)) * 0.4);
export const samplePerf = (): Perf => {
  beat++;
  return {
    cpu: wave(24, 14, 5), cpuName: "Processeur Exemple 8 cœurs", threads: 16, memoryUsed: wave(21, 1.5, 9) * GO, memoryTotal: 64 * GO,
    gpu: { name: "Carte Exemple 20 Go", load: wave(38, 26, 7), memoryUsed: 5.2 * GO, memoryTotal: 20 * GO, temperature: Math.round(wave(54, 5, 11)) },
    drives: [{ name: "C:", total: 1000 * GO, free: 404 * GO }, { name: "D:", total: 2000 * GO, free: 130 * GO }],
    down: Math.max(0, wave(5, 5, 4)) * 1024 ** 2, up: Math.max(0, wave(0.4, 0.4, 6)) * 1024 ** 2, uptime: 3 * 3600 + 20 * 60 + beat * 2,
  };
};

export const samplePrograms: Program[] = [
  { name: "navigateur", cpu: 4.2, memory: 3.4 * GO }, { name: "discussion", cpu: 0.8, memory: 0.9 * GO }, { name: "steamwebhelper", cpu: 0.4, memory: 0.6 * GO },
  { name: "explorer", cpu: 0.2, memory: 0.3 * GO }, { name: "musique", cpu: 1.1, memory: 0.28 * GO }, { name: "antivirus", cpu: 6.3, memory: 0.2 * GO },
];

export const sampleSound: Sound = { volume: 42, muted: false, track: { title: "Marée basse", artist: "Orchestre Exemple", playing: true, position: 84, length: 214, seekable: true } };

/** Une pochette claire : le cas le plus difficile pour lire le texte posé dessus. */
export const sampleCover = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><path fill="#f3ead8" d="M0 0h300v300H0z"/><circle cx="150" cy="130" r="66" fill="#e4727f"/><path fill="#2f6f8f" d="M0 170q75-34 150 0t150 0v130H0z"/><path fill="#8fc7cf" d="M0 214q75-34 150 0t150 0v86H0z"/></svg>')}`;

export const sampleShortcuts: Shortcut[] = ["Navigateur", "Discussion", "Musique", "Éditeur de code", "Vidéo"].map((name, i): Shortcut => ({ id: i + 1, name, kind: "app", target: name }))
  .concat([{ id: 6, name: "Téléchargements", kind: "folder", target: "a" }, { id: 7, name: "example.com", kind: "site", target: "https://example.com/" }]);

export const sampleApps: InstalledApp[] = ["Agenda", "Bloc-notes", "Calculatrice", "Discussion", "Dessin", "Éditeur de code", "Horloge", "Musique", "Navigateur", "Photos", "Terminal", "Vidéo"].map((name) => ({ id: name, name }));

export const sampleCities: City[] = [
  { name: "Lyon", region: "Auvergne-Rhône-Alpes, France", latitude: 45.75, longitude: 4.85 },
  { name: "Lyon", region: "Mississippi, États-Unis", latitude: 34.22, longitude: -90.54 },
];

export const sampleWeather: Weather = {
  temperature: 7.4, feels: 5.1, humidity: 71, wind: 14, code: 2, daylight: true,
  days: [[2, 3, 9, 10], [61, 4, 8, 85], [3, 2, 7, 25], [0, -1, 6, 0], [71, -2, 2, 60]].map(([code, low, high, rain], i) => ({ date: inDays(i), code, low, high, rain, sunrise: `${inDays(i)}T08:21`, sunset: `${inDays(i)}T17:02`, uv: 1.2 })),
};

export const sampleSwitches: Switches = { sound: true, mic: false, wifi: true, bluetooth: true, dark: true, awake: false };

export const sampleAnswer = `Deux mails attendent quelque chose de toi :

- **Ta facture internet** : 29,99 € à régler avant le 31 décembre.
- **Karim** propose un dîner samedi à 20 h et attend ta réponse pour réserver.

Ton colis arrive aussi demain entre 9 h et 13 h, et il faudra signer.`;

const idea = (id: number, name: string, price: number, percent: number, reviews: [number, number], reason: string): Suggestion => ({
  id, name, price, percent, reviews, reason, oldPrice: percent ? price * 2 : null, url: "https://store.steampowered.com/", image: shot(["#27406b", "#a6563f", "#3a7f78", "#6a4a8a"][id % 4], "#142238"),
});
export const sampleSuggestions: Suggestion[] = [
  idea(1, "Rives du Givre", 23.99, 20, [93, 504246], "Une île sauvage à apprivoiser à plusieurs, avec un village à bâtir entre deux expéditions."),
  idea(2, "Radeau", 19.99, 0, [91, 88210], "Vous dérivez en pleine mer et agrandissez votre abri planche par planche."),
  idea(3, "Sous la Canopée", 14.99, 50, [88, 41200], "Une jungle dense où chaque sortie se prépare en équipe."),
  idea(4, "Dernier Feu", 0, 0, [84, 9300], "Des parties courtes, faciles à lancer avec un ami."),
];

export const samplePlaylists: Playlist[] = ["Route de nuit", "Concentration", "Session jeu", "Dimanche matin", "Années 2000", "Sport", "Piano", "Découvertes", "Été", "Bandes originales"].map((name, i) => ({
  uri: `spotify:playlist:${i}`, name, owner: "Abder", tracks: 18 + i * 13, image: i === 6 ? null : shot(["#27406b", "#a6563f", "#3a7f78", "#6a4a8a"][i % 4], "#142238"),
}));
export const sampleTracks: Track[] = [["Marée basse", "Orchestre Exemple"], ["Grand large", "Lina Test"], ["Les lampadaires", "Karim et les autres"], ["Minuit moins une", "Trio Fictif"], ["Pluie d'été sur les toits de la vieille ville", "Lina Test"], ["Contre-jour", "Studio Démo"], ["Dernier métro", "Trio Fictif"], ["Retour", "Orchestre Exemple"], ["Neige", "Studio Démo"], ["Sans titre", "Karim et les autres"]].map(([name, artist], i) => ({
  uri: `spotify:track:${i}`, name, artist, seconds: 154 + i * 23, image: shot(["#27406b", "#a6563f", "#3a7f78", "#6a4a8a"][i % 4], "#142238"),
}));

/** Un seul des jeux d'exemple a un logo : les autres montrent leur nom écrit. */
export const sampleLogo = (id: string) =>
  id === sampleLibrary.games[0].id
    ? `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="420" viewBox="0 0 900 420"><g fill="#f4e3c0" font-family="Georgia, serif" text-anchor="middle"><text x="450" y="215" font-size="150" font-weight="700" letter-spacing="14">BRUME</text><text x="450" y="300" font-size="66" letter-spacing="40">HAUTE</text></g><path d="M170 250h110M620 250h110" stroke="#f4e3c0" stroke-width="5"/></svg>')}`
    : null;
