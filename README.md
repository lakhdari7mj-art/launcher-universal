# launcher-universal

Desktop Launcher, un tableau de bord pour Windows : jeux installés, derniers jeux joués, mails et promos.

## État de la version 0.1.0

| Partie | État |
| --- | --- |
| Jeux Steam : liste, taille, temps de jeu, dernière partie, images, lancement | Réel, lu dans les fichiers locaux de Steam |
| Jeux Xbox : liste, taille, lancement | Réel, lu dans les dossiers de l'app Xbox. La dernière partie n'est connue que si le jeu est lancé depuis Desktop Launcher |
| Espace disque | Réel |
| Promos | Exemples (étape 3) |
| Mails et point du jour par Ollama | Exemples (étape 4) |

L'app n'a ni tâche de fond ni minuterie. Elle relit les jeux à l'ouverture, puis au retour sur la fenêtre après une minute, et ne se connecte à aucun service.

## Technique

Tauri 2 (Rust), React, Vite, Tailwind, shadcn/ui et Radix.

- `src/` : l'interface. Les composants shadcn sont dans `src/components/ui`, la couleur et les polices dans `src/index.css`.
- `src-tauri/src/` : la lecture des jeux (`steam.rs`, `xbox.rs`, `vdf.rs`) et les commandes (`lib.rs`).

## Développer

Il faut [Node.js](https://nodejs.org) 22.12 ou plus et les [prérequis de Tauri pour Windows](https://v2.tauri.app/start/prerequisites/) : Rust et les outils C++ de Microsoft.

```
npm install
npm run release        # le .exe sans installation, dans release/
npm run tauri dev      # l'app, avec tes vrais jeux
npm run dev            # l'interface seule, avec des jeux fictifs
npm test               # tests de l'interface
npm run tauri build    # un installateur, dans src-tauri/target/release/bundle/nsis
```

Les tests de la lecture des jeux : `cargo test` dans `src-tauri`.

Pour fabriquer l'installateur depuis Linux (`mingw-w64` et `nsis` requis) :

```
rustup target add x86_64-pc-windows-gnu
npm run tauri build -- --target x86_64-pc-windows-gnu --no-bundle
makensis -DBIN=$PWD/src-tauri/target/x86_64-pc-windows-gnu/release -DOUT=$PWD/desktop-launcher-setup.exe installer/installer.nsi
```
