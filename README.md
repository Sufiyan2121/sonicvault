# SonicVault

**SonicVault** is a 100% free-to-build, free-to-maintain, ad-free Progressive Web App (PWA) music player and local offline audio vault. It pairs a **mobile-first Spotify-inspired UI & UX** (`#000000` / `#121212` / `#1ED760`) with an original geometric **SonicVault** logo and a zero-backend, privacy-first architecture.

> Full architecture, database schema, workflows, and 12 Mermaid diagrams live in [MUSIC_APP_BLUEPRINT.md](./MUSIC_APP_BLUEPRINT.md).

---

## Why SonicVault?

* **Zero Ads & Zero Paywalls:** No audio/banner ads, no forced shuffle, no hourly skip limits, and no subscription nags.
* **Local-First & Private:** All playlists, metadata, listening history, settings, and imported audio files stay inside your browser's **IndexedDB** (`SonicVaultDB`)—no login wall and no cloud database costs.
* **Mobile-First + Desktop Bento UI:** Native-feeling mobile bottom navigation, profile slide-over drawer, floating swipeable mini-player, and Spotify-style 3-panel rounded desktop layout.
* **PWA Installable:** Configured with `vite-plugin-pwa` (Workbox service worker, manifest, and maskable icons) for offline app-shell loading.

---

## Implemented Features (Phases 1–3)

### Phase 1 — Mobile-First Spotify UI/UX & Theme System
* **Original Branding:** Custom geometric vault-and-pulse emblem (`SonicVaultLogo`) + PNG PWA icons (`192×192`, `512×512`, and maskable `512×512`).
* **Mobile-First UX (`< 1024px`):**
  * 4-tab bottom navigation (`Home`, `Search`, `Your Library`, `Vault`)
  * Slide-over profile drawer (tapping top-left avatar) with quick links to Charts, Sound Capsule Stats, Offline Vault, Audio FX, and Settings
  * Floating mini-player with bottom progress bar and full-screen Now Playing sheet with embedded Lyrics card
* **Desktop Bento Layout (`>= 1024px`):** Global top search header (`"What do you want to play?"`), resizable/collapsible `Your Library` sidebar, main view stage, collapsible `Now Playing` / `Queue` / `Lyrics` / `Audio FX` drawer, and persistent bottom player bar.
* **Redesigned Core Views:** Dynamic-tint **Home**, instant-filter **Search** with 14 tilted genre tiles, List/Grid **Your Library** with circular Artist view, and Emerald Hero **Offline Vault**.
* **5 Accent Themes:** Spotify Green (default), Cyber Cyan, Solar Amber, Ultraviolet, and Crimson Rose.

### Phase 2 — 10-Store IndexedDB Layer & Atomic State
* **Dexie.js Schema (`SonicVaultDB`):** `tracks`, `audio_blobs`, `artwork_blobs`, `playlists`, `lyrics_cache`, `listening_history`, `eq_presets`, `app_settings`, `playback_session`, and `chart_cache`.
* **Idempotent Seeding:** 8 built-in 5-band EQ presets (`Flat`, `Bass Boost`, `Vocal Clarity`, `Electronic / EDM`, `Pop`, `Rock`, `Acoustic`, `Late Night`) and 4 smart playlists (`Liked Songs`, `Offline Vault`, `Recently Played`, `On Repeat`).
* **Atomic Zustand Stores:** Isolated `usePlaybackTimeStore` (so progress ticks don't re-render large track tables), `usePlayerStore`, `useLibraryStore`, `useAudioFxStore`, `useSettingsStore`, and `useUiStore`.
* **Storage Maintenance:** Live browser quota breakdown, 1-click Persistent Storage request (`navigator.storage.persist()`), chart cache clearing, and orphan blob cleanup.

### Phase 3 — Local Offline Vault & Metadata Web Worker
* **Background Web Worker (`metadataWorker.ts`):** Extracts ID3v1/v2, MP4, and Vorbis tags via `music-metadata` without freezing the UI, with `Artist - Title` filename fallback.
* **Smart Deduplication:** Fast SHA-256 head/tail content fingerprinting (with FNV-1a fallback over non-HTTPS local Wi-Fi) skips duplicate tracks on folder re-import.
* **Artwork Pipeline:** Downscales embedded cover art (`<= 512px` WebP/JPEG) and extracts dominant colors.
* **60 FPS Virtualized Vault:** Handles large audio libraries (`@tanstack/react-virtual`) with global drag-and-drop (`DropzoneOverlay`), file/folder pickers (`webkitdirectory`), filters (`All`, `Local Imports`, `Downloaded`, `Lossless`), bulk playlist/delete actions, and an inline `MetadataEditorModal`.

---

## Roadmap (Phases 4–8)

* [ ] **Phase 4:** Dual-Engine Audio Playback (`Engine A` Web Audio DSP with 5-band EQ, equal-power crossfade, Slowed + Reverb / Nightcore, A–B Loop, Sleep Timer + `Engine B` YouTube IFrame bridge + OS Media Session API).
* [ ] **Phase 5:** Multi-Source Discovery (Audius free full-length streaming & offline download, Apple iTunes Global Charts + 30s previews + Full Track bridge, YouTube URL/playlist parser + optional API v3 key search).
* [ ] **Phase 6:** Synced Karaoke Lyrics (LRCLIB), Custom Playlist Drag-and-Drop & 2×2 Mosaic Covers, Smart Shuffle, and 60 FPS Canvas Audio Visualizer.
* [ ] **Phase 7:** Listening Stats ("Mini Wrapped"), Portable JSON Backup/Restore with smart local folder relinking, and WCAG 2.1 AA accessibility polish.
* [ ] **Phase 8:** Offline PWA hardening, Playwright E2E suite, and free static deployment (Cloudflare Pages / GitHub Pages / Netlify / Vercel).

---

## Tech Stack

* **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons
* **State & Storage:** Zustand 5, Dexie.js 4 (IndexedDB), `music-metadata` (Web Worker)
* **UI Performance & PWA:** `@tanstack/react-virtual`, `@dnd-kit/core`, `@dnd-kit/sortable`, `vite-plugin-pwa`
* **Testing:** Vitest 3, Testing Library, `jsdom`, `fake-indexeddb`

---

## Getting Started

### Prerequisites
* Node.js `>= 20` (developed on Node `v24.18.0`)
* npm `>= 10`

### Installation & Local Development

```bash
git clone https://github.com/Sufiyan2121/sonicvault.git
cd sonicvault
npm install
npm run dev
```

### Preview on Your Phone (Same Wi-Fi)

```bash
npm run dev -- --host
```

Open `http://<YOUR_MAC_OR_PC_LAN_IP>:5173` on your phone browser (for example, find your Mac Wi-Fi IP with `ipconfig getifaddr en0`).

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server |
| `npm run dev -- --host` | Expose dev server on your local Wi-Fi network for phone testing |
| `npm run typecheck` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npm run build` | Typecheck and build production static bundle + PWA service worker into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |
| `npm run test` | Run Vitest unit & IndexedDB integration test suite |
| `npm run test:watch` | Run Vitest in watch mode |

---

## Project Structure

```text
├── MUSIC_APP_BLUEPRINT.md       # Complete 1,087-line architecture & product spec
├── public/
│   ├── favicon.svg              # Original SonicVault SVG emblem
│   └── icons/                   # 192x192, 512x512 & maskable PWA PNG icons
└── src/
    ├── __tests__/               # Vitest unit & fake-indexeddb integration tests
    ├── components/
    │   ├── common/              # SonicVaultLogo, SonicArtwork
    │   ├── layout/              # AppShell, TopBar, Sidebar, RightDrawer, PlayerBars, MobileDrawer
    │   ├── library/             # DropzoneOverlay, VirtualizedTrackTable, MetadataEditorModal
    │   └── views/               # HomeView, SearchView, MobileLibraryView, VaultView, Charts, Stats, Settings
    ├── db/                      # Dexie database, seeders, repositories, storageQuota, hydrateApp
    ├── services/                # importService, parseAudioMetadata
    ├── stores/                  # Zustand stores (Player, PlaybackTime, Library, AudioFx, Settings, Import, UI)
    ├── styles/                  # Spotify-aligned dark color palette & theme overrides
    ├── types/                   # Domain interfaces (music, audio, settings, shell)
    ├── utils/                   # fileHash, artworkColor, artworkCache, formatTime
    └── workers/                 # metadataWorker (off-thread tag & cover parsing)
```

---

## License

Personal / Open-Source project. Built to stay 100% free to run and self-host with zero backend dependencies.
