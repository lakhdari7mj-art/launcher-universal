export type SectionId = "home" | "pc" | "mails" | "planning" | "purchases" | "games" | "chat";

export type SectionTheme = {
  id: SectionId;
  label: string;
  shortcut: string;
  accent: string;
  rgb: string;
  glow: string;
  description: string;
};

/**
 * Palette sémantique sobre par univers : chaque onglet a sa signature colorée
 * tout en gardant des surfaces anthracite neutres et cohérentes.
 */
export const SECTION_THEMES: Record<SectionId, SectionTheme> = {
  home: {
    id: "home",
    label: "Accueil",
    shortcut: "1",
    accent: "#7cc4ff",
    rgb: "96 184 255",
    glow: "#3898e8",
    description: "Vue d’ensemble, météo, raccourcis et point du jour",
  },
  pc: {
    id: "pc",
    label: "PC",
    shortcut: "2",
    accent: "#5ce0b8",
    rgb: "76 214 174",
    glow: "#22a884",
    description: "Performances, commandes système et widgets",
  },
  mails: {
    id: "mails",
    label: "Mails",
    shortcut: "3",
    accent: "#7ab5ff",
    rgb: "106 168 255",
    glow: "#3b82f6",
    description: "Boîte triée et résumée localement par l’IA",
  },
  planning: {
    id: "planning",
    label: "Planning",
    shortcut: "4",
    accent: "#f8c96b",
    rgb: "245 190 88",
    glow: "#d99426",
    description: "Semaine, tâches issues des mails et Google Agenda",
  },
  purchases: {
    id: "purchases",
    label: "Achats",
    shortcut: "5",
    accent: "#f78ea6",
    rgb: "244 128 156",
    glow: "#d95b7a",
    description: "Suivi des colis, dépenses du mois et abonnements",
  },
  games: {
    id: "games",
    label: "Jeux",
    shortcut: "6",
    accent: "#b59dff",
    rgb: "168 142 255",
    glow: "#7c5ce6",
    description: "Bibliothèque Steam & Xbox, promos, souhaits et sorties",
  },
  chat: {
    id: "chat",
    label: "Chat IA",
    shortcut: "7",
    accent: "#9da8ff",
    rgb: "144 156 255",
    glow: "#6372f0",
    description: "Assistant local Ollama connecté à ton bureau",
  },
};
