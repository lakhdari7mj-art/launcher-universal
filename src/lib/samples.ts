import type { Deal } from "./deals";
import type { Library } from "./library";
import type { Mail, Summaries } from "./mails";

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
  ],
  drives: [{ name: "C:", total: 1000 * GO, free: 404 * GO }],
  steamFound: true,
};

const mail = (id: string, from: string, hoursAgo: number, unread: boolean, subject: string, body: string): Mail => ({
  id, from, subject, body, unread, date: now - hoursAgo * 3600, link: "https://mail.google.com/mail/",
});

export const sampleMails: Mail[] = [
  mail("1", "Karim", 1, true, "Dîner samedi ?", "Salut,\n\nOn se fait un dîner samedi vers 20 h ? On serait quatre. Dis-moi si tu viens pour que je réserve la table.\n\nKarim"),
  mail("2", "Ton fournisseur internet", 2, true, "Ta facture de décembre", "Bonjour,\n\nTa facture de décembre est disponible. Son montant est de 29,99 €, à régler avant le 31 décembre.\n\nLe service client"),
  mail("3", "Suivi de colis", 3, false, "Livraison prévue demain", "Bonjour,\n\nTon colis contenant une manette sera livré demain, entre 9 h et 13 h. Une signature sera demandée."),
  mail("4", "Cabinet dentaire", 26, false, "Rappel de rendez-vous", "Bonjour,\n\nNous te rappelons ton rendez-vous du 5 janvier à 14 h 30. Pour l’annuler, préviens-nous 48 heures avant."),
  mail("5", "Lina", 30, false, "Photos du week-end", "Coucou,\n\nVoilà les 24 photos du week-end. Celle devant le lac est ma préférée.\n\nLina"),
];

export const sampleSummaries: Summaries = {
  1: { summary: "Karim propose un dîner samedi à 20 h et attend ta réponse.", action: "Répondre à Karim pour samedi" },
  2: { summary: "29,99 € à payer avant le 31 décembre.", action: "Payer la facture internet" },
  3: { summary: "Ta manette arrive demain entre 9 h et 13 h.", action: null },
  4: { summary: "Ton rendez-vous est le 5 janvier à 14 h 30.", action: null },
};

const deal = (name: string, percent: number, price: number, oldPrice: number, days: number, near: string | null): Deal => ({
  id: name, name, percent, price, oldPrice, near, store: percent === 100 ? "Epic" : "Steam", currency: "EUR", ends: now + days * 86400, url: "https://store.steampowered.com/",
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
