<div align="center">
  <img src="src/everdock-icon.png" alt="Everdock" width="96" height="96" />

  <h1>Everdock</h1>

  <p>
    <strong>Le tableau de bord tout-en-un pour Windows : jeux, PC, mails, planning, colis, budget, Spotify et assistant IA 100 % local.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11" />
    <img src="https://img.shields.io/badge/Tauri%202-Rust-F74C00?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React%2019-TypeScript-3178C6?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/IA%20Locale-Ollama%20%2B%20MCP-7cc4ff?style=flat-square" alt="Ollama + MCP" />
    <img src="https://img.shields.io/badge/Version-0.35.0-5ce0b8?style=flat-square" alt="Version 0.35.0" />
  </p>
</div>

---

## ✨ Ce que fait Everdock

Everdock remplace l’éparpillement de dizaines de fenêtres par un **centre de commande rapide, sobre et pensé pour la souris**, sans jamais sacrifier tes performances en jeu ni ta vie privée.

### 🎨 Deux interfaces au choix + Îlot dynamique
- **Mode Horizon (par défaut)** : navigation intégrée sans bordure en haut, fond plein écran tiré de ton jeu en cours, cartes vitrées bleu nuit, et **dock de raccourcis en bas** avec agrandissement fluide et réorganisation par glisser-déposer.
- **Mode Classique** : barre latérale repliable à gauche et barre de titre dédiée. Tu bascules entre les deux en 1 clic dans les **Paramètres**.
- **Îlot dynamique en haut de l’écran** : une petite capsule flottante au-dessus des autres fenêtres (musique, minuteur, rendez-vous, colis, téléchargements Steam, micro, fichiers gardés de côté et compteur **FPS DirectX** en jeu).

### 🤖 Assistant IA 100 % local (Ollama + Voix + MCP)
- **Chat IA rapide (`Ctrl+J`) & Plein écran** : propulsé par [Ollama](https://ollama.com) sur ton PC, connecté en temps réel à tes jeux, mails, agenda, promos, météo et performances PC.
- **Cartes d’action animées & aperçus de mails** : chaque ordre système affiche une carte dédiée (musique, volume, minuteur, modes, lancement de jeu, aperçu cliquable d’un mail avec ouverture directe…).
- **Prompt vocal (`Alt+V` ou `Ctrl+Maj+Espace`)** : dicte un ordre ou une question directement au micro.
- **Modes rapides en 1 clic** : *Focus*, *Gaming*, *Soir*, *Réunion*.
- **Skills Windows natifs & Serveurs MCP** : contrôle les fenêtres, le presse-papiers, la luminosité, le son, l’alimentation, ou branche n’importe quel serveur **MCP stdio** externe (ex. [Windows-MCP](https://github.com/cursortouch/windows-mcp), DesktopCommanderMCP, Filesystem MCP).

### 🎮 Jeux, Boutique & Promos
- **Steam & Xbox** : bibliothèque locale automatique (taille, temps de jeu, dernière partie, succès, statistiques et lancement direct).
- **Fiches enrichies** : avis, Metacritic, durée estimée ([IGDB](https://www.igdb.com) / HowLongToBeat).
- **Boutique & Promos** : meilleures réductions Steam personnalisées selon tes genres joués, jeux gratuits Epic, liste de souhaits et prochaines sorties.

### 🎵 Musique & Lecteur Spotify plein écran
- Contrôle instantané de la lecture Windows et du volume depuis l’accueil, l’en-tête ou l’îlot.
- **Lecteur Spotify plein écran** : parcours tes **Playlists**, **Titres likés**, **Albums**, **Recherche** et **File d’attente** avec transitions animées et mise à jour immédiate au changement de piste.

### 📬 Mails, Planning, Colis & Budget
- **Gmail (IMAP) & Outlook (Microsoft Graph)** en lecture seule : tri intelligent, résumés et actions à faire générés localement par Ollama.
- **Planning** : tâches extraites des mails + **Google Agenda** (iCal en lecture seule), en vues par type, par jour ou par mois.
- **Colis & Budget** : suivi automatique des livraisons, dépenses du mois et abonnements récurrents.

### 🖥️ Santé PC & Commandes système
- Jauges temps réel **CPU, GPU (charge, VRAM, température), RAM, disques et réseau**.
- Commandes rapides Windows : Son, Micro, Wi-Fi, Bluetooth, Mode sombre, Empêcher la veille.
- **Ménage** : détection des jeux oubliés, gros fichiers, corbeille et fichiers temporaires (toujours avec confirmation).

---

## ⌨️ Raccourcis clavier

| Raccourci | Action |
| --- | --- |
| `Ctrl + K` ou `Alt + Espace` | Ouvrir la palette de commandes (recherche globale, actions, jeux, mails) |
| `Ctrl + J` | Ouvrir / fermer le tiroir **Chat IA rapide** |
| `Alt + V` ou `Ctrl + Maj + Espace` | Lancer le **prompt vocal** |
| `Ctrl + 1` à `Ctrl + 7` | Changer directement d’onglet |
| `Échap` | Fermer le tiroir, la palette ou passer l’animation d’intro |

---

## 🚀 Installation & démarrage rapide

### Prérequis
- **Windows 10 / 11** (64 bits)
- **Optionnel (pour l’IA locale)** : [Ollama](https://ollama.com) installé avec un modèle local (recommandé : `ollama pull gemma4:12b`)
- **Pour compiler depuis les sources** : [Node.js](https://nodejs.org) 22.12+, [Rust](https://rustup.rs) et les [Build Tools C++ de Microsoft](https://v2.tauri.app/start/prerequisites/)

### Lancer depuis les sources

```powershell
git clone https://github.com/lakhdari7mj-art/launcher-universal.git
cd launcher-universal
npm ci

# Lancer l'application complète Windows (Tauri + React)
npm run tauri dev

# Ou lancer uniquement l'aperçu web dans le navigateur (avec données de démonstration)
npm run dev
```

### Compiler une version exécutable

```powershell
npm run tauri build    # Génère l'installateur Windows dans src-tauri/target/release/bundle/nsis
npm run release        # Génère le binaire portable dans release/
```

---

## 🔌 Connexions optionnelles

Everdock fonctionne immédiatement sans aucun compte. Tu peux activer chaque intégration au besoin depuis l’interface :

- **Ollama (IA locale)** : détecté automatiquement sur `http://127.0.0.1:11434`. Changement de modèle directement depuis le Chat IA.
- **Serveurs MCP (ex. Windows-MCP)** : installe [uv](https://github.com/astral-sh/uv) puis `uv tool install windows-mcp`, et active le preset **Windows-MCP** dans **Chat IA → Skills → Serveurs MCP**.
- **Gmail / Outlook** : Gmail via mot de passe d’application IMAP (stocké dans le Gestionnaire d’identification Windows), Outlook via Client ID Microsoft Graph.
- **Google Agenda** : colle l’adresse secrète au format iCal (lecture seule).
- **Spotify** : connecte ton propre Client ID Spotify (compte Premium requis pour contrôler la lecture).
- **Météo** : alimentée par [Open-Meteo](https://open-meteo.com), sans clé API.
- **Durée des jeux (IGDB)** : clé gratuite Twitch stockée localement dans le Gestionnaire d’identification Windows.

---

## 🔒 Vie privée & performances

- **100 % local** : tes raccourcis, notes, préférences et conversations restent sur ton PC. Tes mails ne sont jamais envoyés vers un cloud tiers — ils sont lus uniquement par ton instance locale d’Ollama.
- **Secrets sécurisés** : mots de passe d’application et jetons stockés dans le **Gestionnaire d’identification Windows**.
- **Affichage mail isolé** : aucun script exécuté, images distantes bloquées par défaut pour éviter le pistage.
- **Zéro impact en jeu** : dès qu’un jeu tourne (ou que les FPS passent sous 40), Everdock coupe automatiquement toutes ses animations, met en pause les analyses IA et libère la VRAM d’Ollama.

---

## 🛠️ Architecture & Tests

- **Frontend** : React 19, TypeScript, Vite 8, Tailwind CSS v4, Radix UI, Motion, `@assistant-ui/react`, `prompt-kit`, `shiki`.
- **Backend** : Tauri 2 (Rust) — Steam/Xbox, télémétrie Windows, SMTC/audio, IMAP/Graph, Ollama, MCP stdio, îlot dynamique DirectX.

```powershell
npm test                          # Tests unitaires frontend (Vitest)
npm run build                     # Vérification TypeScript + build production Vite
cargo test --manifest-path src-tauri/Cargo.toml   # Tests unitaires Rust
```

---

## 📄 Crédits & Licences

- Interface chat basée sur [assistant-ui](https://github.com/assistant-ui/assistant-ui) (MIT) et [prompt-kit](https://www.prompt-kit.com) (MIT).
- Effets visuels issus de [Magic UI](https://magicui.design) (MIT) et géométrie de l’îlot inspirée d’`islandcn` (MIT).
- Icônes de marques fournies par [Simple Icons](https://simpleicons.org) (CC0), icônes UI par [Lucide](https://lucide.dev) (ISC).
