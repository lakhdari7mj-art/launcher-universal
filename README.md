# launcher-universal

Everdock, un tableau de bord pour Windows : raccourcis, performances, widgets, jeux, mails et promos.

## État de la version 0.36.0

| Partie | Source |
| --- | --- |
| Raccourcis | Apps du menu Démarrer avec leur icône, fichiers et dossiers choisis dans la fenêtre de Windows, sites. Dix au plus, dans un dock en bas de l'accueil |
| Performances | Compteurs de Windows : processeur, carte graphique (charge, mémoire, température), mémoire, disques, réseau. La température du processeur manque : Windows ne la donne pas sans pilote ajouté |
| Commandes | Son, micro, Wi-Fi, Bluetooth, mode sombre et veille, par Windows. Ce que le PC n'a pas n'est pas affiché |
| Musique et son | Lecteur en cours et volume, par Windows. Les playlists viennent de Spotify, avec un Client ID créé par la personne (compte Premium) et une connexion sur son site ; l'app lit les playlists et les titres likés, cherche, lance la lecture et ajoute à la file d'attente, sans modifier la bibliothèque. Un clic sur le widget l'agrandit. Le chat lance une playlist ou un titre avec des règles fixes, sans IA, comme le veulent les règles de Spotify |
| Skills Windows | Fenêtres, presse-papiers, fichiers, luminosité, profil d'alimentation et sortie audio, demandés dans le chat (`src-tauri/src/skills.rs`). Fermer une app demande un oui. Rien ne part d'un mail |
| Météo | [Open-Meteo](https://open-meteo.com), sans clé, pour la ville choisie dans l'app |
| Jeux Steam : liste, taille, temps de jeu, dernière partie, images, lancement | Fichiers locaux de Steam |
| Jeux Xbox : liste, taille, lancement | Dossiers de l'app Xbox. La dernière partie n'est connue que si le jeu est lancé depuis Everdock |
| Jeux déjà achetés | Fichiers locaux de Steam pour ceux qui ne sont pas installés, et le bouton « Je l’ai déjà ». Ils ne sont plus proposés |
| Promos | Magasin Steam (France) et jeux offerts par Epic, sans compte. Les promos du même genre que tes jeux Steam passent en premier. Ces adresses ne sont pas des API officielles et peuvent changer |
| Fiches des jeux : Metacritic, avis, images | Magasin Steam, gardées 7 jours sur le PC. La fiche d'un jeu Xbox vient du même jeu sur Steam, s'il y est |
| Liste de souhaits | Steam, sans clé, si la liste est visible de tous. Prix du magasin français |
| Prochaines sorties | Magasin Steam, sans clé, d'après les étiquettes de tes jeux les plus joués. Lu à l'ouverture du calendrier, puis toutes les six heures au plus |
| Statistiques | Compteurs et succès Steam gardés sur le PC. L'app note leur progression à chaque ouverture : rien n'est connu par semaine avant la première. Xbox ne partage ni temps de jeu ni succès |
| Durée des jeux | [IGDB](https://www.igdb.com), avec une clé Twitch gratuite, créée par la personne et gardée dans le Gestionnaire d'identification. Les résultats restent 30 jours sur le PC. Un bouton ouvre aussi HowLongToBeat, qui n'a pas d'API ouverte |
| Mails | Gmail par IMAP avec un mot de passe d'application, et Outlook personnel par Microsoft Graph avec un numéro d'application créé par la personne. Lecture seule |
| Tri des mails | Des règles (`src/lib/sorting.ts`) pour ce qui est évident, Ollama pour le reste. Ollama écrit aussi le résumé, l'action, l'échéance et les infos utiles ; un montant ou un numéro absent du mail est refusé |
| « Trouver un nouveau jeu » | Le magasin Steam donne les jeux, les prix et les avis ; Ollama choisit parmi ceux que tu n’as pas |
| Ménage (onglet PC) | Jeux oubliés, gros fichiers, corbeille et fichiers temporaires, cherchés seulement à l'ouverture. Un fichier part à la corbeille après un oui, Steam ou Windows désinstalle les jeux |
| Planning | Ollama lit tes mails et en tire les rendez-vous, paiements, colis, réponses et démarches, avec leur jour. Cocher une tâche ne change rien dans Gmail. Un mail de plus de deux semaines garde ses tâches tant que leur date est à venir. Google Agenda s'y ajoute avec l'adresse secrète iCal de chaque agenda, en lecture seule. Trois vues : par type, par jour, et par mois avec les prélèvements des abonnements |
| Colis et Budget | Ollama repère dans tes mails les colis, les paiements et les abonnements. Les achats sont lus depuis le 1er du mois, les abonnements sur un an, par lots, puis gardés sur le PC. Les dates de prélèvement calculées sont marquées « estimées » |
| Îlot en haut de l’écran | Une petite fenêtre de l’app, au-dessus des autres : musique, minuteur, rendez-vous, colis en cours de livraison, promos, téléchargements Steam, micro, fichiers gardés de côté et, pendant un jeu, images par seconde et mesures du PC. La molette change de vue, ou le volume sur la pochette ; le clic du milieu met la musique en pause. Les images par seconde sont comptées par Windows (DirectX seulement), sans rien ajouter au jeu, après un accord donné une fois dans l’onglet PC. Son dessin vient d’islandcn (licence MIT). L’heure reste à côté de chaque info et se coupe dans l’onglet PC. Il ne prend jamais le clavier et laisse passer les clics autour de lui. Il se ferme avec la croix et se coupe dans l’onglet PC. Tant qu’il est activé, les mails, l’agenda et les souhaits sont relus toutes les 15 minutes, jamais pendant une partie |
| Logos des marques | [Simple Icons](https://simpleicons.org) (CC0), livrés avec l'app et choisis d'après l'adresse de l'expéditeur : aucun site n'est interrogé |
| Chat | Ollama, avec ce que l'app affiche déjà : jeux, derniers mails, promos, météo et état du PC. Il exécute aussi des ordres simples (lancer un jeu, régler le son, mettre un minuteur, éteindre le PC après un oui), lus seulement dans ce que tu écris, jamais dans un mail. Il n'a pas accès à Internet. La conversation n'est enregistrée nulle part. L'interface vient de [assistant-ui](https://github.com/assistant-ui/assistant-ui) (MIT), sans son service en ligne |
| Questions sur les mails | Ollama choisit les mots, Gmail cherche, Ollama lit les mails trouvés (7, ou 24 pour un total). L'app fait l'addition et refuse un montant absent du mail |
| Résumés et actions à faire | Ollama sur le PC, modèle `gemma4:12b` |

### L'app et les performances

- Pas de programme qui reste ouvert. Les performances, le son et les programmes ne sont lus que si leur panneau est affiché et la fenêtre au premier plan (`src/lib/poll.ts`) : toutes les deux à six secondes, plus lentement pendant un jeu, et la liste des programmes s'arrête. Un réglage permet de suivre les performances en arrière-plan, toutes les cinq secondes.
- Le reste n'a pas de minuterie. Tout est relu à l'ouverture ou au retour sur la fenêtre : les jeux après une minute, les mails après cinq, les promos après une heure.
- Les alertes de promo sont éteintes au départ. Si tu les actives, une tâche Windows ouvre l'app sans fenêtre toutes les deux heures. Elle lit les prix au plus toutes les six heures, jamais pendant une partie, puis se ferme. Désactiver les alertes retire la tâche.
- L'IA ne démarre pas si un jeu tourne ou si un programme est en plein écran. Si un jeu démarre pendant la lecture d'un mail, ce mail se termine et les suivants attendent. Les mails sont lus à la suite, puis le modèle quitte la mémoire. Les pubs ne sont pas lues par l'IA, et un mail en échec n'est essayé que deux fois.
- Le fond, presque noir et à peine teinté par l'image du jeu, est flouté une seule fois. Lueurs et particules sont dessinées en petit puis agrandies, 30 fois par seconde au plus quel que soit l'écran (`src/lib/ticker.ts`). Aucun flou n'est calculé en direct. Toutes les animations s'arrêtent quand la fenêtre est en arrière-plan, et un bouton de la barre latérale les coupe.
- Deux interfaces au choix dans les paramètres : Horizon (navigation en haut, image du jeu en fond, par défaut) et Classique (barre latérale). Même contenu dans les deux.
- Quand un jeu tourne, ou si l'app passe sous 40 images par seconde, elle devient fixe : ni particules, ni transitions (`src/lib/motion.ts`).
- Le modèle quitte la mémoire de la carte graphique dès que les résumés sont finis. Pour le chat, il y reste une minute après la dernière réponse, ou part tout de suite si tu lances un jeu depuis l'app. Un jeu qui démarre coupe la réponse en cours.

### Tes données

- Les raccourcis, les notes et la ville restent sur le PC. Seule la position de la ville est envoyée à Open-Meteo.
- L'interface n'envoie jamais de chemin à lancer, seulement le numéro d'un raccourci enregistré.
- Le mot de passe d'application est dans le Gestionnaire d'identification de Windows.
- Les mails ne sont pas enregistrés. Seuls les résumés et le tri des mails affichés, et les catégories choisies à la main, sont gardés dans les données locales de l'app. « C'est fait » ne change rien dans Gmail.
- Le texte des mails n'est envoyé qu'à Ollama, sur le même PC. Pour une question, seuls quelques mots de recherche vont à Gmail.
- Un mail s'affiche dans un cadre isolé : aucun script n'y tourne. Ses images distantes ne sont chargées que si tu cliques sur « Afficher les images », car elles peuvent prévenir l'expéditeur.

## Technique

Tauri 2 (Rust), React, Vite, Tailwind, shadcn/ui, Radix et Motion. Deux effets viennent de [Magic UI](https://magicui.design) (licence MIT), dans `src/components/effects`.

- `src/` : l'interface. Les composants shadcn sont dans `src/components/ui`, la couleur et les polices dans `src/index.css`.
- `src-tauri/src/` : la lecture des jeux (`steam.rs`, `xbox.rs`, `vdf.rs`), les promos (`deals.rs`), les fiches (`details.rs`), les souhaits (`wishlist.rs`, `alerts.rs`), les statistiques (`stats.rs`), les sorties (`upcoming.rs`), les durées (`times.rs`), les raccourcis (`shortcuts.rs`), les performances (`perf.rs`), le son (`media.rs`), les commandes (`switches.rs`), la météo (`weather.rs`), l'alimentation (`power.rs`), Gmail (`mail.rs`, `secrets.rs`), le chat (`chat.rs`), les questions (`questions.rs`), le tri et les infos des mails (`notes.rs`), l'IA (`ai.rs`) et les commandes (`lib.rs`).

## Développer

Il faut [Node.js](https://nodejs.org) 22.12 ou plus et les [prérequis de Tauri pour Windows](https://v2.tauri.app/start/prerequisites/) : Rust et les outils C++ de Microsoft.

```
npm ci
npm run release        # le .exe sans installation, dans release/
npm run tauri dev      # l'app, avec tes vrais jeux
npm run dev            # l'interface seule, avec des jeux fictifs
npm test               # tests de l'interface
npm run tauri build    # un installateur, dans src-tauri/target/release/bundle/nsis
```

Les tests du code Rust : `cargo test` dans `src-tauri`.

Pour fabriquer l'installateur depuis Linux (`mingw-w64` et `nsis` requis) :

```
rustup target add x86_64-pc-windows-gnu
npm run tauri build -- --target x86_64-pc-windows-gnu --no-bundle
makensis -DBIN=$PWD/src-tauri/target/x86_64-pc-windows-gnu/release -DOUT=$PWD/desktop-launcher-setup.exe installer/installer.nsi
```
