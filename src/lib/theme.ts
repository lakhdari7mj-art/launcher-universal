import { CalendarDays, Gamepad2, House, Mail, MessageCircle, Monitor, Package, ShoppingBag, Wallet, type LucideIcon } from "lucide-react";

export type SectionId = "home" | "planning" | "mails" | "parcels" | "budget" | "games" | "shop" | "pc" | "chat";

export type SectionTheme = {
  id: SectionId;
  label: string;
  Icon: LucideIcon;
  /** Avec Ctrl : la place dans la barre. */
  shortcut: string;
  accent: string;
  rgb: string;
  glow: string;
  description: string;
};

/**
 * Palette sémantique sobre par univers : chaque onglet a sa signature colorée
 * tout en gardant des surfaces anthracite neutres et cohérentes.
 * Les couleurs sont aussi dans `index.css`, sous `data-section`.
 */
export const SECTION_THEMES: Record<SectionId, SectionTheme> = {
  home: {
    id: "home",
    label: "Accueil",
    Icon: House,
    shortcut: "1",
    accent: "#7cc4ff",
    rgb: "96 184 255",
    glow: "#3898e8",
    description: "Widgets, point du jour, raccourcis et derniers jeux",
  },
  planning: {
    id: "planning",
    label: "Planning",
    Icon: CalendarDays,
    shortcut: "2",
    accent: "#f8c96b",
    rgb: "245 190 88",
    glow: "#d99426",
    description: "Tâches de tes mails et Google Agenda, par type, par jour ou par mois",
  },
  mails: {
    id: "mails",
    label: "Mails",
    Icon: Mail,
    shortcut: "3",
    accent: "#7ab5ff",
    rgb: "106 168 255",
    glow: "#3b82f6",
    description: "Boîtes triées et résumées par l’IA de ton PC",
  },
  parcels: {
    id: "parcels",
    label: "Colis",
    Icon: Package,
    shortcut: "4",
    accent: "#6fd6e8",
    rgb: "92 208 228",
    glow: "#2596ad",
    description: "Livraisons en cours, par étape",
  },
  budget: {
    id: "budget",
    label: "Budget",
    Icon: Wallet,
    shortcut: "5",
    accent: "#f78ea6",
    rgb: "244 128 156",
    glow: "#d95b7a",
    description: "Dépenses du mois et abonnements",
  },
  games: {
    id: "games",
    label: "Jeux",
    Icon: Gamepad2,
    shortcut: "6",
    accent: "#b59dff",
    rgb: "168 142 255",
    glow: "#7c5ce6",
    description: "Ta bibliothèque Steam et Xbox, temps de jeu et espace disque",
  },
  shop: {
    id: "shop",
    label: "Boutique",
    Icon: ShoppingBag,
    shortcut: "7",
    accent: "#ee94dc",
    rgb: "232 130 214",
    glow: "#b04a9c",
    description: "Trouver un jeu, promos, souhaits et sorties",
  },
  pc: {
    id: "pc",
    label: "PC",
    Icon: Monitor,
    shortcut: "8",
    accent: "#5ce0b8",
    rgb: "76 214 174",
    glow: "#22a884",
    description: "Commandes, performances, ce qui tourne et ménage",
  },
  chat: {
    id: "chat",
    label: "Chat IA",
    Icon: MessageCircle,
    shortcut: "9",
    accent: "#9da8ff",
    rgb: "144 156 255",
    glow: "#6372f0",
    description: "Assistant local Ollama connecté à ton bureau",
  },
};

/** La barre, de haut en bas : la journée, les jeux, puis la machine. Un trait sépare les groupes. */
export const GROUPS: readonly SectionId[][] = [["home"], ["planning", "mails", "parcels", "budget"], ["games", "shop"], ["pc", "chat"]];
export const SECTIONS: readonly SectionId[] = GROUPS.flat();
