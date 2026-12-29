<div align="center">
  <img src="src/everdock-icon.png" alt="Everdock" width="96" height="96" />

  <h1>Everdock</h1>

  <p>
    <strong>An all-in-one Windows desktop dashboard: games, PC telemetry, mail, planning, parcels, budget, Spotify, and a 100% local AI assistant.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11" />
    <img src="https://img.shields.io/badge/Tauri%202-Rust-F74C00?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React%2019-TypeScript-3178C6?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Local%20AI-Ollama%20%2B%20MCP-7cc4ff?style=flat-square&logoColor=white" alt="Ollama + MCP" />
    <img src="https://img.shields.io/badge/Version-0.37.0-5ce0b8?style=flat-square" alt="Version 0.36.0" />
  </p>
</div>

---

## ✨ What Everdock Does

Everdock brings your daily desktop tools into a **fast, mouse-first command center** designed to stay out of your way — zero cloud lock-in, zero GPU overhead while gaming.

### 🎨 Dual Interface Modes + Dynamic Island
- **Horizon Mode (default)**: borderless integrated top navigation, full-bleed atmospheric game artwork backdrop, frosted obsidian cards, and a **bottom shortcuts dock** with spring magnification and drag-and-drop reordering.
- **Classic Mode**: collapsible left sidebar and dedicated title bar. Switch between Horizon and Classic anytime in **Settings**.
- **Top-of-screen Dynamic Island**: a lightweight floating pill above your windows showing live music, timer, upcoming events, parcel deliveries, Steam downloads, microphone indicator, quick file shelf, and a native **DirectX FPS counter** while gaming.

### 🤖 100% Local AI Assistant (Ollama + Voice + MCP)
- **Quick AI Drawer (`Ctrl+J`) & Full-Page Chat**: powered locally by [Ollama](https://ollama.com) with live context from your games, mail, calendar, deals, weather, and PC metrics.
- **Animated Action Cards & Interactive Mail Previews**: every system command renders a dedicated animated card (music, volume, timer, routines, game launches), and mail questions show clickable preview cards that jump straight to the email.
- **Voice Prompt (`Alt+V` or `Ctrl+Shift+Space`)**: speak commands or questions directly into your microphone.
- **1-Click Modes / Routines**: *Focus*, *Gaming*, *Evening*, and *Meeting*.
- **Native Windows Skills & MCP Servers**: control windows, clipboard, brightness, audio, and power profiles, or plug in any external **stdio MCP server** (such as [Windows-MCP](https://github.com/cursortouch/windows-mcp), DesktopCommanderMCP, or Filesystem MCP).

### 🎮 Games, Deals & Storefront
- **Steam & Xbox Libraries**: automatic local scan with disk size, playtime, last played, achievements, stats, and 1-click launch.
- **Rich Game Sheets**: Steam reviews, Metacritic scores, and estimated completion times ([IGDB](https://www.igdb.com) / HowLongToBeat).
- **Deals & Upcoming Releases**: personalized Steam discounts tailored to your favorite genres, free Epic Games giveaways, Steam wishlist tracking, and upcoming releases.

### 🎵 Music & Full-Screen Spotify Player
- Instant Windows media playback and volume controls from the home view, top header, or Dynamic Island.
- **Full-Screen Spotify Player**: browse **Playlists**, **Liked Songs**, **Albums**, **Search**, and **Queue** with smooth transitions and instant optimistic updates on track switch.

### 📬 Mail, Planning, Parcels & Budget
- **Gmail (IMAP) & Outlook (Microsoft Graph)** in read-only mode: smart categorization, local Ollama summaries, and extracted action items.
- **Planning**: tasks extracted from emails + **Google Calendar** (read-only iCal feed) in list, daily, and monthly calendar views.
- **Parcels & Budget**: automatic parcel delivery tracking, monthly spending breakdown, and recurring subscription detection.

### 🖥️ PC Health & System Controls
- Real-time **CPU, GPU (load, VRAM, temperature), RAM, disk, and network** telemetry.
- Quick Windows toggles: Sound, Microphone, Wi-Fi, Bluetooth, Dark Mode, Keep Awake.
- **Cleanup Utility**: finds forgotten games, large files, recycle bin clutter, and temporary files (always with explicit confirmation).

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` or `Alt + Space` | Open the Command Palette (search games, mails, shortcuts, actions) |
| `Ctrl + J` | Toggle the **Quick AI Chat Drawer** |
| `Alt + V` or `Ctrl + Shift + Space` | Launch **Voice Prompt** |
| `Ctrl + 1` – `Ctrl + 7` | Switch directly between tabs |
| `Esc` | Close drawer, palette, modal, or skip startup animation |

---

## 🚀 Quick Start

### Prerequisites
- **Windows 10 / 11** (64-bit)
- **Optional (for local AI)**: [Ollama](https://ollama.com) with a local model (recommended: `ollama pull gemma4:12b`)
- **To build from source**: [Node.js](https://nodejs.org) 22.12+, [Rust](https://rustup.rs), and [Microsoft C++ Build Tools](https://v2.tauri.app/start/prerequisites/)

### Run from Source

```powershell
git clone https://github.com/lakhdari7mj-art/launcher-universal.git
cd launcher-universal
npm ci

# Run the full Windows desktop app (Tauri + React)
npm run tauri dev

# Or preview the UI in the browser with sample data
npm run dev
```

### Build a Release

```powershell
npm run tauri build    # Creates the Windows installer in src-tauri/target/release/bundle/nsis
npm run release        # Creates a portable executable in release/
```

---

## 🔌 Optional Integrations

Everdock works out of the box with no accounts required. Connect only what you want inside the app:

- **Ollama (Local AI)**: auto-detected on `http://127.0.0.1:11434`. Switch models directly from the chat bar.
- **MCP Servers (e.g. Windows-MCP)**: install [uv](https://github.com/astral-sh/uv), run `uv tool install windows-mcp`, then enable the **Windows-MCP** preset in **AI Chat → Skills → MCP Servers**.
- **Gmail / Outlook**: Gmail via IMAP app password (stored in Windows Credential Manager), Outlook via Microsoft Graph Client ID.
- **Google Calendar**: paste your secret iCal URL (read-only).
- **Spotify**: connect your own Spotify Client ID (Spotify Premium required for playback control).
- **Weather**: powered by [Open-Meteo](https://open-meteo.com), no API key needed.
- **Game Completion Times (IGDB)**: free Twitch API key stored locally in Windows Credential Manager.

---

## 🔒 Privacy & Performance

- **100% Local-First**: your shortcuts, notes, preferences, and chat history stay on your PC. Emails are never sent to third-party cloud AIs — only your local Ollama instance reads them.
- **Secure Secret Storage**: app passwords and tokens are stored in the **Windows Credential Manager**.
- **Sandboxed Email Rendering**: scripts are blocked and remote tracking images are hidden until you explicitly click to load them.
- **Zero Gaming Overhead**: as soon as a game is running (or framerate drops below 40 FPS), Everdock automatically pauses all UI animations, halts background AI tasks, and unloads Ollama from VRAM.

---

## 🛠️ Tech Stack & Testing

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Radix UI, Motion, `@assistant-ui/react`, `prompt-kit`, `shiki`.
- **Backend**: Tauri 2 (Rust) — Steam/Xbox discovery, Windows telemetry, SMTC/audio, IMAP/Graph, Ollama, stdio MCP client, DirectX Dynamic Island.

```powershell
npm test                                          # Frontend unit tests (Vitest)
npm run build                                     # TypeScript check + Vite production build
cargo test --manifest-path src-tauri/Cargo.toml   # Rust unit tests
```

---

## 📄 Credits & Open-Source Libraries

- Chat UI built on [assistant-ui](https://github.com/assistant-ui/assistant-ui) (MIT) and [prompt-kit](https://www.prompt-kit.com) (MIT).
- Visual effects adapted from [Magic UI](https://magicui.design) (MIT) and Dynamic Island geometry inspired by `islandcn` (MIT).
- Brand logos by [Simple Icons](https://simpleicons.org) (CC0) and UI icons by [Lucide](https://lucide.dev) (ISC).
