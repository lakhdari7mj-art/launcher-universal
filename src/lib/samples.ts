import type { Library } from "./library";

/** Jeux fictifs, utilisés seulement quand l'interface tourne hors de l'app (npm run dev). */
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

export type MailBox = "Gmail" | "Outlook";
export type Mail = { id: number; from: string; box: MailBox; time: string; subject: string; summary: string; body: string };

/** Exemples affichés tant que Gmail et Outlook ne sont pas connectés (étape 4). */
export const sampleMails: Mail[] = [
  { id: 1, from: "Karim", box: "Gmail", time: "10:12", subject: "Dîner samedi ?", summary: "Karim propose un dîner samedi à 20 h et attend ta réponse.", body: "Salut,\n\nOn se fait un dîner samedi vers 20 h ? On serait quatre. Dis-moi si tu viens pour que je réserve la table.\n\nKarim" },
  { id: 2, from: "Ton fournisseur internet", box: "Outlook", time: "9:05", subject: "Ta facture de décembre", summary: "29,99 € à payer avant le 31 décembre.", body: "Bonjour,\n\nTa facture de décembre est disponible. Son montant est de 29,99 €, à régler avant le 31 décembre.\n\nLe service client" },
  { id: 3, from: "Suivi de colis", box: "Gmail", time: "8:40", subject: "Livraison prévue demain", summary: "Ta manette arrive demain entre 9 h et 13 h.", body: "Bonjour,\n\nTon colis contenant une manette sera livré demain, entre 9 h et 13 h. Une signature sera demandée." },
  { id: 4, from: "Cabinet dentaire", box: "Outlook", time: "hier", subject: "Rappel de rendez-vous", summary: "Ton rendez-vous est le 5 janvier à 14 h 30.", body: "Bonjour,\n\nNous te rappelons ton rendez-vous du 5 janvier à 14 h 30. Pour l’annuler, préviens-nous 48 heures avant." },
  { id: 5, from: "Lina", box: "Gmail", time: "hier", subject: "Photos du week-end", summary: "Lina a partagé 24 photos. Aucune action à faire.", body: "Coucou,\n\nVoilà les 24 photos du week-end. Celle devant le lac est ma préférée.\n\nLina" },
];

export type Deal = { name: string; cut: string; note: string; now: string; was: string };

/** Exemples affichés tant que les promos ne sont pas branchées (étape 3). */
export const sampleDeals: Deal[] = [
  { name: "Cendres du Nord", cut: "-50 %", note: "Finit ce soir", now: "14,99 €", was: "29,99 €" },
  { name: "Pilote de Nuit", cut: "-75 %", note: "Encore 3 jours", now: "6,24 €", was: "24,99 €" },
  { name: "Station Lointaine", cut: "-60 %", note: "Encore 5 jours", now: "15,99 €", was: "39,99 €" },
  { name: "Bocal", cut: "Offert", note: "À récupérer avant jeudi", now: "0 €", was: "9,99 €" },
];
