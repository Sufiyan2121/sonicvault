# SonicVault — Complete Ad-Free Music Streaming & Offline PWA Blueprint

> **Document Purpose:** End-to-end, implementation-ready product, architecture, database, UI/UX, and workflow specification for an AI IDE or engineering team to build a 100% free-to-build, free-to-maintain, ad-free Progressive Web App (PWA) music player inspired by Spotify's UI/UX with signature custom enhancements.
>
> **Scope Rule:** This document intentionally contains **zero programming code**. Every requirement, schema, state transition, visual layout, DSP audio pipeline, API contract, and delivery milestone is specified conceptually and structurally so any tech stack implementation remains clean, modular, and unambiguous.

---

## Table of Contents

1. [Executive Summary & Product Vision](#1-executive-summary--product-vision)
2. [Zero-Cost & Sustainability Principles](#2-zero-cost--sustainability-principles)
3. [Complete Feature Matrix (Spotify Free + Premium + Bonus)](#3-complete-feature-matrix-spotify-free--premium--bonus)
4. [Spotify-Inspired UI/UX & Custom App Tweaks](#4-spotify-inspired-uiux--custom-app-tweaks)
5. [High-Level System Architecture & Diagrams](#5-high-level-system-architecture--diagrams)
6. [Local-First Database & Storage Design](#6-local-first-database--storage-design)
7. [Multi-Source Music & Metadata Integrations](#7-multi-source-music--metadata-integrations)
8. [Dual-Engine Audio Playback, DSP & Lyrics Workflows](#8-dual-engine-audio-playback-dsp--lyrics-workflows)
9. [Screen-by-Screen & Component Specification](#9-screen-by-screen--component-specification)
10. [PWA Offline Strategy, Constraints & Edge Cases](#10-pwa-offline-strategy-constraints--edge-cases)
11. [DSP Equalizer Tuning & Audio Engineering Spec](#11-dsp-equalizer-tuning--audio-engineering-spec)
12. [Keyboard Shortcuts, Context Menus & Touch Gestures](#12-keyboard-shortcuts-context-menus--touch-gestures)
13. [UI States, Empty Views, Error Recovery & Backup Relinking](#13-ui-states-empty-views-error-recovery--backup-relinking)
14. [Accessibility (WCAG 2.1 AA), Security & Privacy Model](#14-accessibility-wcag-21-aa-security--privacy-model)
15. [Recommended Zero-Cost Stack & Project Structure](#15-recommended-zero-cost-stack--project-structure)
16. [End-to-End Build Roadmap (Phases 1–8)](#16-end-to-end-build-roadmap-phases-18)
17. [Zero-Cost Static Deployment & Hosting Playbook](#17-zero-cost-static-deployment--hosting-playbook)
18. [Acceptance Criteria & Verification Checklist](#18-acceptance-criteria--verification-checklist)

---

## 1. Executive Summary & Product Vision

### 1.1 Problem Statement
Mainstream commercial music platforms lock basic listening controls behind recurring subscriptions. Free-tier listeners experience disruptive audio and banner advertisements, forced shuffle playback, hourly skip limits, restricted track selection on mobile, blocked lyrics, degraded bitrates, and zero offline playback for music.

### 1.2 Product Goal
Build **SonicVault** (working title; customizable in branding settings), a personal, privacy-first, installable **Progressive Web App (PWA)** that delivers the familiar, fluid **Spotify-style desktop and mobile experience** while remaining **100% free to build, host, and maintain** with **zero backend servers, zero subscription fees, and zero ads injected by the app**.

### 1.3 Core Value Pillars
- **Unrestricted On-Demand Playback:** Click any track, seek to any second, replay endlessly, skip infinitely, and reorder the queue freely.
- **Unified Multi-Source Music Engine:** Combine three complementary music sources inside a single library and playback queue:
  1. **Open & Free Full-Length Streaming Catalogs:** Audius (trending, search, electronic, hip-hop, remixes, indie) and Internet Archive / Jamendo for 100% ad-free, full-length streaming and offline caching.
  2. **Personal Offline Vault:** Local audio files (`MP3`, `FLAC`, `WAV`, `M4A`, `OGG`, `AAC`, `OPUS`) imported from the user's device and stored persistently inside browser storage for true offline playback anywhere.
  3. **Live Mainstream Charts & Optional YouTube Embed Mode:** Up-to-date global charts and 30-second previews via iTunes Search/RSS and MusicBrainz, paired with an optional official YouTube IFrame Player mode so users can play full mainstream music videos/tracks inside their custom playlists via direct links or a user-supplied free Google API key.
- **Audiophile & Power-User Bonus Features:** Built-in 5-band graphic equalizer, real-time frequency visualizer, smooth crossfade, playback speed and vibe presets (Slowed + Reverb / Nightcore), A–B section looping, synced karaoke-style lyrics, sleep timer, listening statistics ("Mini Wrapped"), and one-click JSON backup/restore.

---

## 2. Zero-Cost & Sustainability Principles

To guarantee that the software costs **$0/month to run forever** and requires **near-zero ongoing maintenance**, the architecture obeys five strict rules:

1. **Zero Custom Backend Database or Auth Server:** All user data—playlists, favorites, playback history, EQ presets, local audio binaries, cached lyrics, and settings—lives locally on the user's device via IndexedDB, Origin Private File System (OPFS), and Service Worker caches. No login wall, no cloud database bills, no user tracking.
2. **Static Hosting Only:** The compiled web application consists solely of static HTML, CSS, JS, and PWA manifest assets. It deploys for free on GitHub Pages, Cloudflare Pages, Netlify, or Vercel Hobby tier, or runs locally via a static server.
3. **Resilient Public & Decentralized APIs Only:** Avoid fragile HTML web scrapers or unauthorized stream rippers that break whenever third-party platforms rotate signatures or block IPs. Rely on official public endpoints (Audius Discovery Nodes, Apple iTunes Search/RSS, LRCLIB, MusicBrainz/Cover Art Archive, Internet Archive) and the official YouTube IFrame API.
4. **Bring-Your-Own-Optional-Key for Quotaed APIs:** Features that require an API key with daily quotas (such as optional in-app YouTube keyword search via YouTube Data API v3 or Jamendo) remain optional and accept a free personal key entered by the user inside Settings, stored only in local device storage. Direct YouTube URL/playlist pasting works without any API key.
5. **Graceful Offline Degradation:** If the user goes offline or a third-party discovery endpoint experiences downtime, the Offline Vault (local files + cached Audius tracks + cached lyrics + cached playlists) continues operating smoothly without crashing.

---

## 3. Complete Feature Matrix (Spotify Free + Premium + Bonus)

Every capability below must be included in the final application and verified against the acceptance criteria in Section 13.

### 3.1 Core Playback Controls (Replacing All Spotify Free Restrictions)
- **Play Any Song On Demand:** Clicking any track in Home, Search, Charts, Library, Playlist, or Queue starts playback immediately—never forced into shuffle mode.
- **Unlimited Skips & Rewinds:** Next Track and Previous Track buttons work without hourly or daily caps. Pressing Previous within the first 3 seconds jumps to the previous track; pressing Previous after 3 seconds restarts the current track from `0:00`.
- **Precision Scrubbing & Instant Replay:** Interactive timeline progress bar with hover timestamp preview, drag scrubbing, keyboard arrow seeking (`±5s` and `±10s`), and an explicit Replay / Restart Track action.
- **Repeat Modes (3-State Cycle):**
  - `Off`: Stops after the final track in the queue.
  - `Repeat All`: Loops seamlessly back to the start of the queue after the final track.
  - `Repeat One`: Loops the current track indefinitely until changed.
- **Standard Shuffle & Smart Shuffle:**
  - `Standard Shuffle`: Uses Fisher–Yates randomization while keeping the currently playing track pinned at index `0` of the shuffled order, and preserves the original unshuffled order so toggling Shuffle Off restores sequence cleanly.
  - `Smart Shuffle` (Custom Enhancement): Interleaves fresh recommended tracks from Audius/Charts matching the current playlist's genre or energy every 3–4 tracks, clearly badged as Smart Recommendations in the queue.
- **Full Queue Management ("Up Next"):**
  - View `Now Playing`, `Next in Queue` (manually prioritized tracks), and `Next From: [Playlist/Album]` (context queue).
  - Actions: `Play Next` (prepend to priority queue), `Add to Queue` (append to priority queue), drag-and-drop reordering, individual removal, `Clear Queue`, and `Save Queue as Playlist`.

### 3.2 Library, Playlists & Organization
- **Custom Playlists:** Create, rename, add description, set custom cover image (or auto-generated 2×2 track artwork mosaic), add/remove tracks, reorder tracks via drag-and-drop, duplicate playlist, and sort playlist contents (Custom Order, Title, Artist, Duration, Date Added).
- **Pinned Sidebar Items:** Pin up to 8 favorite playlists, folders, or smart collections to the top of the left sidebar for instant one-click access.
- **Liked Songs Collection:** Dedicated instant heart/like toggle (`♡` / `♥`) visible in track rows, Now Playing bar, Right Drawer, and Full-Screen player, feeding an auto-maintained `Liked Songs` smart playlist.
- **Smart Auto-Playlists:**
  - `Liked Songs` (all favorited tracks).
  - `Offline Ready` (all local files + downloaded Audius tracks guaranteed playable offline).
  - `Recently Played` (deduplicated chronological history).
  - `Most Played / Heavy Rotation` (dynamically ranked by user play count).
- **Playlist Search & In-Playlist Filter:** Instant client-side filter bar inside every playlist and library view.

### 3.3 Multi-Source Discovery & Offline Vault
- **Real-Time Global & Genre Charts:** Daily/live trending tracks across Pop, Hip-Hop, Electronic, Rock, R&B, Lo-Fi, Indie, and Global Top 50.
- **Cross-Source Unified Search:** Single search bar with instant debounced queries and filter pills (`All`, `Offline Vault`, `Audius`, `Charts`, `YouTube`).
- **One-Click "Resolve Full Track":** When viewing a 30-second Chart preview track, offer a one-click `Find Full Version` action that searches Audius (for remixes/originals) or pre-fills a YouTube lookup so the user can swap to a full-length playable source effortlessly.
- **Offline Vault Import:**
  - Drag-and-drop files anywhere onto the Library or Dropzone overlay.
  - Multi-file picker and Folder/Directory picker (`webkitdirectory` / File System Access API where supported).
  - Automatic metadata parsing (Title, Artist, Album, Track #, Year, Genre, Duration, Embedded Cover Art) with fallback filename parsing (`Artist - Title.mp3`).
  - Duplicate detection via file content hash or `filename + size + duration` fingerprint so importing the same folder twice does not create duplicate entries.
  - Manual metadata editor allowing users to fix missing titles, artists, genres, or upload custom cover art for local tracks.
- **Offline Caching for Open Tracks:** Every Audius or Internet Archive track includes a `Download for Offline` button that fetches the audio stream and artwork into persistent local storage, displaying a clear green/teal downloaded badge and storage footprint.

### 3.4 Premium & Bonus Audio Features
- **5-Band Graphic Equalizer + Preamp:**
  - Real-time Web Audio API BiquadFilter chain (`60 Hz` Low Shelf, `230 Hz` Peaking, `910 Hz` Peaking, `3.6 kHz` Peaking, `14 kHz` High Shelf) plus Master Preamp gain (`-12 dB` to `+12 dB`).
  - Built-in presets: `Flat`, `Bass Boost`, `Vocal Clarity`, `Electronic / EDM`, `Pop`, `Rock`, `Acoustic`, `Late Night (Dynamic Soft)`, and unlimited user-saved `Custom` presets.
  - Master Bypass toggle so users can A/B compare processed vs. flat sound instantly.
- **Audio Crossfade & Gapless Engine:**
  - Smooth configurable crossfade (`0s` = off, up to `12s` in `1s` increments) using dual Web Audio gain decks with equal-power fade curves.
  - Smart auto-skip of crossfade when tracks are shorter than `2.5 × crossfadeDuration` or when transitioning to/from a YouTube embed track.
- **Playback Speed & Vibe FX (Bonus):**
  - Continuous playback rate slider (`0.50x` to `2.00x`) with quick presets (`0.75x`, `1.0x`, `1.25x`, `1.5x`).
  - **Vibe Modes:**
    - `Normal` (`1.0x`, no reverb)
    - `Slowed + Reverb` (`0.84x` playback rate + synthetic Web Audio Convolver impulse response reverb + gentle warm low-pass filter)
    - `Nightcore` (`1.22x` playback rate, crisp treble boost)
- **A–B Section Loop (Bonus):**
  - Set `Point A` and `Point B` markers directly on the timeline scrubber to repeat a guitar solo, chorus, language clip, or dance practice segment seamlessly. One-click clear or reset.
- **Real-Time Audio Visualizer (Bonus):**
  - Canvas-powered 60 FPS frequency spectrum analyzer (`AnalyserNode`) rendered cleanly in two places: subtle animated bars inside the Now Playing mini-widget and full-screen immersive visualizer mode (switchable between `Frequency Bars`, `Mirrored Wave`, and `Radial Pulse`).
- **Synced Karaoke Lyrics + Plain Lyrics:**
  - Automatic lookup via free **LRCLIB** API using track title, artist, album, and duration.
  - Time-synced LRC line highlighting with smooth auto-scroll, dimmed past/upcoming lines, and **click-any-lyric-line to seek** playback to that exact timestamp.
  - Fallback to unsynced plain lyrics if timestamps are unavailable, plus local lyric caching so offline tracks display previously fetched lyrics without internet.
- **Sleep Timer:**
  - Presets: `5 min`, `10 min`, `15 min`, `30 min`, `45 min`, `60 min`, `End of Current Track`, and `Custom Minutes`.
  - Live countdown badge in the player bar and gradual volume fade-out during the final 15 seconds before pausing.
- **Listening Stats ("Your Mini Wrapped"):**
  - Track total listening minutes, total tracks played, listening streaks, top 10 most-played songs, top 5 artists, source breakdown (% Local vs. Audius vs. YouTube), and peak listening hours.
  - Filterable by `All Time`, `Last 30 Days`, and `This Week`.
- **Full JSON Backup & Restore:**
  - Export a portable JSON archive containing playlists, liked track references, play history stats, custom EQ presets, and app settings.
  - Import/Restore with merge or replace options, plus smart relinking when the user re-imports their local MP3 folder on a new device/browser.
- **OS & Keyboard Power Integration:**
  - Hardware media keys, lockscreen artwork, and notification tray playback controls via the browser **Media Session API**.
  - Global keyboard shortcuts (`Space` Play/Pause, `←/→` Seek, `Shift+←/→` Prev/Next, `↑/↓` Volume, `M` Mute, `L` Like, `S` Shuffle, `R` Repeat, `Q` Queue, `/` Focus Search, `?` Shortcuts Modal).
  - Compact Mini-Player view (Document Picture-in-Picture API where supported on desktop Chromium, with an in-app floating corner mini-player fallback).

---

## 4. Spotify-Inspired UI/UX & Custom App Tweaks

### 4.1 Design Philosophy: Familiar Muscle Memory, Elevated Control
Users coming from Spotify already know where every control lives. SonicVault mirrors Spotify's proven **4-zone spatial layout** so adoption is effortless, while fixing Spotify's cluttered upsells and adding signature power-user tweaks.

### 4.2 Desktop 4-Zone Spatial Layout (≥ 1024px)

| Zone | Position & Dimensions | Purpose & Contents |
| :--- | :--- | :--- |
| **Zone 1: Left Navigation & Library Sidebar** | Fixed/resizable left column (`240px–340px`, collapsible to `72px` icon-only rail) | Brand logo + quick navigation (`Home`, `Search`, `Charts`, `Offline Vault`, `Stats`), `+ Create Playlist` & `Import Files` buttons, filter chips (`Playlists`, `Offline`, `YouTube`), and scrollable pinned/user playlist list with artwork thumbnails. |
| **Zone 2: Center Main Stage** | Fluid center column (`flex: 1`, independently scrollable) | Sticky top bar with Back/Forward history arrows, integrated pill search bar (when on Search or always accessible), Storage Quota pill, Theme Switcher icon, and Settings gear. Below: dynamic adaptive hero gradient header + dense track tables or card grids. |
| **Zone 3: Right Contextual Drawer** | Toggleable right column (`300px–380px`, collapsible completely) | Tabbed power drawer with 4 instant tabs: **Now Playing** (large cover, track credits, audio format/bitrate badge, quick actions), **Queue** (drag-reorderable Up Next), **Lyrics** (synced LRC view), and **Audio FX** (5-Band EQ, Speed, Vibe presets, A–B Loop, Sleep Timer). |
| **Zone 4: Bottom Persistent Player Bar** | Fixed bottom dock (`88px` height, full viewport width) | **Left:** Album art (click to expand Full-Screen), Title, Artist, Source Badge, Heart toggle. **Center:** Shuffle, Prev, Play/Pause (prominent circular accent button), Next, Repeat, plus full-width interactive Scrub Bar with `elapsed / total` timestamps and A–B loop pins. **Right:** Lyrics toggle, Queue toggle, Audio FX/EQ toggle, Sleep Timer indicator, Volume slider + mute, Full-Screen / Mini-Player trigger. |

### 4.3 Tablet & Mobile Responsive Layout (< 1024px)
- **Bottom Navigation Bar:** Replaces the Left Sidebar with 4 clean tabs (`Home`, `Search`, `Library`, `FX & Stats`).
- **Floating Compact Mini-Player:** Sits cleanly right above the Bottom Navigation Bar (`60px` height) displaying artwork, scrolling title/artist, Play/Pause button, Heart button, and a 2px progress bar along its top edge. Horizontal swipe left/right skips tracks; tapping opens the Full-Screen Player.
- **Full-Screen Mobile Player Sheet:** Slides up smoothly with a dynamic color gradient extracted from the current album art, large square artwork (or swipeable Lyrics/Visualizer card), full scrub bar, transport controls, and bottom action pills (`Queue`, `Audio FX`, `Sleep Timer`, `Offline Save`).

### 4.4 Color System, Typography & Visual Polish
- **Surface Hierarchy (Dark Mode First):**
  - Canvas Background: Pure deep obsidian (`#09090B`)
  - Elevated Panels (Sidebar / Cards / Right Drawer): Charcoal slate (`#121216`)
  - Interactive Card Hover / Table Row Hover: Elevated graphite (`#1C1C24`)
  - Floating Modals & Context Menus: Frosted dark glass (`#24242E` with subtle `1px` border at `8%` white opacity)
  - Primary Text: Crisp off-white (`#F4F4F6`)
  - Secondary Text: Muted cool gray (`#A1A1AA`)
- **Typography:** Clean geometric sans-serif (`Plus Jakarta Sans` or `Inter`) for UI/headings paired with tabular monospace (`JetBrains Mono`) for track durations, EQ frequencies, bitrates, and playback timers so numbers never jitter during playback.
- **Dynamic Ambient Hero Gradients:** Whenever a user opens a playlist, album, or the Now Playing view, extract the dominant vibrant color from the artwork via an offscreen tiny Canvas sampler (`16×16px` color quantization) to tint the top header gradient smoothly over `400ms`.

### 4.5 Signature "Our App Tweaks" (Differentiators from Spotify)
1. **Theme & Accent Studio (No Monotone Lock-In):** Users can pick from 5 curated accent palettes anytime:
   - *Pulse Emerald* (classic familiar vibe)
   - *Cyber Cyan* (default signature SonicVault look)
   - *Solar Amber*
   - *Ultraviolet*
   - *True AMOLED Black* (zero-backlight pure `#000000` surfaces for OLED screens)
2. **Transparent Source & Quality Badges:** Every track subtly displays a crisp micro-pill (`LOCAL FLAC`, `OFFLINE`, `AUDIUS`, `PREVIEW 30s`, `YOUTUBE`) so the user always knows where audio comes from and whether it works offline.
3. **Zero Upsell Banners:** Where Spotify places "Upgrade to Premium" buttons, podcast clutter, and promo banners, SonicVault places **Storage Health**, **Offline Ready toggle**, and **Audio FX quick indicators**.
4. **Right-Click Context Menus Everywhere:** Desktop right-click (and mobile `⋮` button) on any track opens an immediate menu: `Play Next`, `Add to Queue`, `Add to Playlist ▸`, `Save for Offline`, `Find Full Version`, `Edit Metadata` (for local), `View Lyrics`, `Remove`.
5. **In-Drawer Pro Audio Studio:** Unlike Spotify burying EQ deep in settings, SonicVault puts the 5-band EQ, Vibe FX, Speed, and A–B Loop one click away in the Right Drawer so users can tweak sound live while watching the visualizer.

---

## 5. High-Level System Architecture & Diagrams

### 5.1 Layered Architectural Overview
The application follows a strict **5-layer client-side architecture** separating UI rendering, state orchestration, dual audio engines, external/local data adapters, and persistent browser storage.

```mermaid
flowchart TB
    subgraph UI["Layer 1: Presentation & Responsive UI"]
        Shell["App Shell (4-Zone Desktop / Mobile Sheet)"]
        Views["Views: Home, Search, Charts, Vault, Playlist, Stats, Settings"]
        Drawers["Right Contextual Drawer (Now Playing, Queue, Lyrics, Audio FX)"]
        Visualizer["60 FPS Canvas Audio Visualizer"]
    end

    subgraph State["Layer 2: Application State & Orchestration"]
        PlayerStore["Player Controller & Queue State Machine"]
        LibraryStore["Library, Playlist & Vault State"]
        AudioFXStore["EQ, Crossfade, Speed & Sleep Timer State"]
        SettingsStore["Theme, API Keys & Preferences"]
    end

    subgraph Audio["Layer 3: Dual-Engine Audio Abstraction"]
        Router["Unified Playback Router"]
        EngineA["Engine A: Dual-Deck HTML5 + Web Audio DSP Graph"]
        EngineB["Engine B: Official YouTube IFrame Player Bridge"]
        MediaSess["OS Media Session API & Keyboard Handler"]
    end

    subgraph Adapters["Layer 4: Data Source & Metadata Adapters"]
        AudiusAdp["Audius Discovery Node Adapter"]
        ChartsAdp["iTunes Search & Charts Adapter"]
        LyricsAdp["LRCLIB Synced Lyrics Adapter"]
        LocalAdp["Local File & ID3 Metadata Parser"]
        YTAdp["YouTube URL / Optional API v3 Adapter"]
    end

    subgraph Storage["Layer 5: Local-First Persistence & PWA"]
        IDB["IndexedDB (Metadata, Playlists, Blobs, History, Settings)"]
        CacheSW["Service Worker & Cache Storage (App Shell + Offline Assets)"]
        FileExport["JSON Backup Exporter / Importer"]
    end

    UI --> State
    State --> Audio
    State --> Adapters
    Audio --> Storage
    Adapters --> Storage
    EngineA --> Visualizer
    EngineA --> MediaSess
    EngineB --> MediaSess
```

### 5.2 Dual-Engine Playback & Web Audio DSP Pipeline
Because browser security isolates cross-origin `<iframe src="youtube.com">` audio from Web Audio API nodes, SonicVault implements a **Dual-Engine Router**:
- **Engine A (Full DSP Control):** Handles all **Local Files**, **Cached Offline Tracks**, **Audius Streams**, **Internet Archive Tracks**, and **30s Chart Previews**. Routes audio through two alternating HTMLAudioElement / MediaElementAudioSourceNode decks (`Deck 1` and `Deck 2`) to support seamless crossfades, feeding a shared Web Audio processing chain (`Preamp -> 5-Band EQ -> Vibe Convolver/Filter -> Master Gain -> AnalyserNode -> AudioContext Destination`).
- **Engine B (YouTube IFrame Bridge):** Handles **YouTube tracks**. Synchronizes play, pause, seek, volume, duration, and `onEnded` events with the unified player bar and queue. Automatically disables Web Audio EQ/Crossfade controls with a subtle non-intrusive badge (`Audio FX disabled for YouTube embeds due to browser rules`) when active, and restores Engine A seamlessly on the next non-YouTube track.

```mermaid
flowchart LR
    subgraph EngineA["Engine A: Local, Offline, Audius & Previews"]
        Deck1["Audio Deck 1"] --> Gain1["Deck 1 Crossfade Gain"]
        Deck2["Audio Deck 2"] --> Gain2["Deck 2 Crossfade Gain"]
        Gain1 --> Preamp["Master Preamp Gain"]
        Gain2 --> Preamp
        Preamp --> EQ1["60Hz LowShelf"]
        EQ1 --> EQ2["230Hz Peaking"]
        EQ2 --> EQ3["910Hz Peaking"]
        EQ3 --> EQ4["3.6kHz Peaking"]
        EQ4 --> EQ5["14kHz HighShelf"]
        EQ5 --> Vibe["Vibe FX: Reverb Convolver & Filter"]
        Vibe --> Master["Master Volume & Sleep Fade"]
        Master --> Analyser["AnalyserNode (Visualizer)"]
        Analyser --> OutA["System Audio Output"]
    end

    subgraph EngineB["Engine B: YouTube Embed Tracks"]
        YT["YouTube IFrame Player API"] --> OutB["System Audio Output"]
    end
```

### 5.3 Track Resolution & Fallback Waterfall
When a user clicks Play on any track, the Playback Router executes a deterministic waterfall to guarantee playback or explain gracefully why a track cannot play offline.

```mermaid
flowchart TD
    Start["User Clicks Play on Track"] --> CheckLocal{"Is Binary Audio in Local IndexedDB?"}
    CheckLocal -- "Yes" --> CreateBlobURL["Create Object URL from Audio Blob"]
    CreateBlobURL --> PlayA["Load & Play via Engine A (Offline Safe)"]

    CheckLocal -- "No" --> CheckNet{"Is Device Online?"}
    CheckNet -- "No" --> OfflineErr["Show Offline Toast & Auto-Skip if in Queue"]

    CheckNet -- "Yes" --> CheckSource{"Track Source Type?"}
    CheckSource -- "Audius / Archive" --> FetchStream["Resolve Healthy Discovery Node Stream URL"]
    FetchStream --> PlayA

    CheckSource -- "Chart Preview" --> PlayPreview["Play 30s Preview URL via Engine A"]
    CheckSource -- "YouTube" --> PauseA["Fade/Pause Engine A Decks"]
    PauseA --> LoadYT["Load Video ID into Engine B (YouTube IFrame)"]
    LoadYT --> PlayB["Play via Engine B & Sync UI Progress"]
```

### 5.4 Player State Machine
The Player Controller behaves as a predictable finite state machine so UI icons, buffering spinners, crossfades, and media keys never go out of sync.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Loading: Select Track / Restore Session
    Loading --> Playing: CanPlay / Stream Ready
    Loading --> Error: Network Failure / Corrupt File
    Error --> Loading: Auto-Skip to Next Valid Track
    Error --> Idle: Queue Exhausted
    Playing --> Paused: User Pause / Sleep Timer Complete
    Paused --> Playing: User Resume / Media Key Play
    Playing --> Buffering: Network Stall
    Buffering --> Playing: Buffer Replenished
    Playing --> Crossfading: Remaining Time <= CrossfadeSetting (Engine A)
    Crossfading --> Playing: Next Track Active & Old Deck Unloaded
    Playing --> Ended: Track Complete (No Crossfade)
    Ended --> Loading: Next Track / Repeat One / Repeat All
    Ended --> Idle: End of Queue (Repeat Off)
```

---

## 6. Local-First Database & Storage Design

### 6.1 Storage Technology Choice
SonicVault uses **IndexedDB** as its primary structured and binary database because it is built into every modern browser, works offline, survives browser restarts, supports large binary `Blob` storage, and costs $0.
- **Metadata & Small Payloads** (tracks metadata, playlists, history, settings, lyrics) live in lightweight IndexedDB object stores for instant filtering and startup under `100ms`.
- **Heavy Binary Payloads** (`audio_blobs`, `artwork_blobs`) live in **separate object stores** referenced by key, ensuring that listing 5,000 songs never loads gigabytes of audio files into memory.
- **PWA App Shell** (HTML/JS/CSS/icons/fonts) lives in **Cache Storage** managed by the Service Worker.

### 6.2 Entity-Relationship Diagram

```mermaid
erDiagram
    TRACKS ||--o| AUDIO_BLOBS : "optional offline binary"
    TRACKS ||--o| ARTWORK_BLOBS : "optional cached cover"
    TRACKS ||--o| LYRICS_CACHE : "cached by track signature"
    TRACKS ||--o{ LISTENING_HISTORY : "logs play events"
    PLAYLISTS }o--o{ TRACKS : "references ordered trackIds"
    EQ_PRESETS ||--o| APP_SETTINGS : "selected active preset"
    PLAYBACK_SESSION }o--o{ TRACKS : "stores active queue trackIds"

    TRACKS {
        string id PK
        string sourceType
        string sourceId
        string title
        string artist
        string album
        string genre
        number durationSec
        string streamUrl
        string artworkUrl
        string contentHash
        boolean isOfflineReady
        boolean isLiked
        number playCount
        number dateAdded
        number lastPlayedAt
    }

    AUDIO_BLOBS {
        string trackId PK
        blob audioData
        string mimeType
        number byteSize
        number savedAt
    }

    ARTWORK_BLOBS {
        string trackId PK
        blob imageData
        string dominantColor
        number byteSize
    }

    PLAYLISTS {
        string id PK
        string name
        string description
        string coverMode
        string customCoverKey
        array trackIds
        boolean isPinned
        boolean isSmart
        number createdAt
        number updatedAt
    }

    LYRICS_CACHE {
        string signatureKey PK
        string trackId
        string syncedLrc
        string plainLyrics
        boolean instrumental
        number fetchedAt
    }

    LISTENING_HISTORY {
        number eventId PK
        string trackId FK
        number startedAt
        number listenedSec
        boolean completed
        string sourceType
    }

    EQ_PRESETS {
        string id PK
        string name
        boolean isBuiltIn
        number preampDb
        array bandGainsDb
        string vibeMode
    }

    APP_SETTINGS {
        string key PK
        string themeAccent
        number crossfadeSec
        number defaultVolume
        number playbackRate
        string youtubeApiKey
        string activeEqPresetId
        boolean smartShuffleEnabled
        boolean autoCacheLyrics
    }

    PLAYBACK_SESSION {
        string key PK
        array originalQueueIds
        array activeQueueIds
        array priorityQueueIds
        number currentIndex
        number currentPositionSec
        string repeatMode
        boolean shuffleEnabled
        number updatedAt
    }

    CHART_CACHE {
        string cacheKey PK
        string source
        array payloadItems
        number fetchedAt
        number expiresAt
    }
```

### 6.3 Detailed Object Store Specifications

#### 1. Store: `tracks`
- **Primary Key:** `id` (deterministic composite ID for remote tracks like `audius:12345` or `yt:dQw4w9WgXcQ`, and content-hash UUID for local files like `local:sha256prefix`).
- **Secondary Indexes:**
  - `by_sourceType` (`sourceType`: `local` | `audius` | `itunes_preview` | `youtube` | `archive`)
  - `by_isOfflineReady` (`isOfflineReady`: boolean)
  - `by_isLiked` (`isLiked`: boolean)
  - `by_dateAdded` (`dateAdded`: epoch ms)
  - `by_playCount` (`playCount`: integer)
  - `by_contentHash` (`contentHash`: deduplication fingerprint for local files)
- **Key Fields:** `id`, `sourceType`, `sourceId`, `title`, `artist`, `album`, `genre`, `year`, `durationSec`, `streamUrl` (nullable for local), `artworkUrl` (nullable), `dominantColor` (cached hex string), `bitrateKbps` (optional display badge), `fileFormat` (`MP3`, `FLAC`, etc.), `isOfflineReady`, `isLiked`, `playCount`, `dateAdded`, `lastPlayedAt`.

#### 2. Store: `audio_blobs`
- **Primary Key:** `trackId` (1-to-1 with `tracks.id` when offline binary exists).
- **Key Fields:** `trackId`, `audioData` (raw `Blob` / `File`), `mimeType`, `byteSize`, `savedAt`.
- **Lifecycle Rule:** Never queried in bulk. Only read by single key `trackId` right before playback or export. When a user removes an offline download or deletes a local track, both `audio_blobs` and `artwork_blobs` entries are purged immediately and `ObjectURL` handles are revoked to prevent memory leaks.

#### 3. Store: `artwork_blobs`
- **Primary Key:** `trackId`
- **Key Fields:** `trackId`, `imageData` (downscaled `WebP` or `JPEG` blob, max `512×512px` to keep storage lean even for FLACs with 10MB raw PNG covers), `dominantColor` (hex string), `byteSize`.
- **Optimization:** Downscaling embedded album covers during import prevents 1,000 imported MP3s from wasting hundreds of megabytes on oversized cover images.

#### 4. Store: `playlists`
- **Primary Key:** `id` (UUID or fixed slug for smart views like `liked-songs`).
- **Secondary Indexes:** `by_isPinned`, `by_updatedAt`.
- **Key Fields:** `id`, `name`, `description`, `trackIds` (ordered array of `tracks.id`—allows duplicate tracks if user confirms, or enforces unique option), `isPinned`, `isSmart`, `coverMode` (`mosaic` | `custom` | `gradient`), `customCoverBlobKey`, `createdAt`, `updatedAt`.

#### 5. Store: `lyrics_cache`
- **Primary Key:** `signatureKey` (normalized lowercase `artist::title` stripped of `(Official Video)`, `[Lyrics]`, `(feat. ...)` suffixes).
- **Secondary Indexes:** `by_fetchedAt`.
- **Key Fields:** `signatureKey`, `trackId`, `syncedLrc` (raw LRC timestamped text), `plainLyrics`, `instrumental` (boolean), `fetchedAt`.
- **Eviction Policy:** Cache up to 1,000 lyric records; prune oldest unused entries beyond limit.

#### 6. Store: `listening_history`
- **Primary Key:** `eventId` (auto-increment integer).
- **Secondary Indexes:** `by_startedAt`, `by_trackId`.
- **Key Fields:** `eventId`, `trackId`, `startedAt`, `listenedSec`, `completed` (boolean—true if user listened to ≥ 30 seconds or ≥ 50% of track), `sourceType`.
- **Privacy & Accuracy Rule:** A track's `playCount` increments only once per play session after listening for at least `20 seconds` (or `50%` for short clips), preventing accidental skips from skewing "Most Played" stats.

#### 7. Store: `eq_presets`
- **Primary Key:** `id`
- **Key Fields:** `id`, `name`, `isBuiltIn` (boolean—built-in presets cannot be deleted, only duplicated), `preampDb` (`-12` to `+12`), `bandGainsDb` (5-element numeric array for `60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz`), `vibeMode` (`normal` | `slowed_reverb` | `nightcore`).

#### 8. Store: `app_settings`
- **Primary Key:** `key` (`"user_preferences"`).
- **Key Fields:** `themeAccent`, `amoledMode` (boolean), `crossfadeSec` (`0`–`12`), `defaultVolume` (`0.0`–`1.0`), `playbackRate` (`0.5`–`2.0`), `youtubeApiKey` (optional string, encrypted/obfuscated or plain local-only with warning), `activeEqPresetId`, `eqBypassed` (boolean), `smartShuffleEnabled`, `autoCacheLyrics`, `sidebarWidthPx`, `rightDrawerOpen`, `activeRightTab`.

#### 9. Store: `playback_session`
- **Primary Key:** `key` (`"current_session"`).
- **Key Fields:** `originalQueueIds`, `activeQueueIds`, `priorityQueueIds`, `currentIndex`, `currentPositionSec`, `repeatMode`, `shuffleEnabled`, `updatedAt`.
- **UX Benefit:** Closing and reopening the app restores the user's exact queue, active song, and timestamp position without losing their place.

#### 10. Store: `chart_cache`
- **Primary Key:** `cacheKey` (e.g., `audius:trending:electronic` or `itunes:top:us`).
- **Key Fields:** `cacheKey`, `source`, `payloadItems`, `fetchedAt`, `expiresAt`.
- **TTL Policy:** Charts cache for `30 minutes` so switching tabs feels instantaneous and avoids hammering public APIs.

### 6.4 Storage Quota & Housekeeping Manager
- Use the browser `navigator.storage.estimate()` API to display a clear Storage Meter in Settings and the Vault header (e.g., `420 MB used of 4.2 GB available`).
- Request `navigator.storage.persist()` when the user imports their first local file or caches their first offline track so the browser treats the music vault as persistent rather than evictable cache.
- Include a **Clean Orphan Blobs & Clear Chart Cache** maintenance button in Settings.

---

## 7. Multi-Source Music & Metadata Integrations

All remote integrations are client-side, free, and designed with automatic fallbacks.

### 7.1 Source 1: Audius Decentralized Music API (Primary Free Full-Length Streaming)
- **Cost & Auth:** $0, zero API key required (passes an `app_name` query parameter for polite attribution).
- **Capabilities Used:**
  - **Discovery Node Selection:** Query the Audius discovery gateway endpoint at startup to pick a healthy, low-latency discovery node, caching it for the session and rotating automatically if a node times out (`4000ms` timeout).
  - **Trending Tracks:** Fetch trending tracks globally or filtered by genre (`Electronic`, `Hip-Hop/Rap`, `Pop`, `Rock`, `Lo-Fi`, `R&B/Soul`, `Ambient`) and time window (`week`, `month`, `allTime`).
  - **Search:** Search tracks and playlists by keyword.
  - **Stream & Offline Download:** Resolve direct MP3 stream URLs for full-length playback via Engine A and optional blob download into `audio_blobs`.
- **Error Handling:** If a specific discovery host returns `5xx` or times out, transparently retry on the next healthy discovery node before surfacing an error.

### 7.2 Source 2: Apple iTunes Search & Marketing RSS Charts (Live Mainstream Discovery)
- **Cost & Auth:** $0, zero API key required.
- **Capabilities Used:**
  - **Live Global & Country Charts:** Retrieve up-to-date Top Songs across countries (US, UK, IN, Global, etc.) and genres.
  - **Mainstream Catalog Search:** Instant lookup of official album art (upscaling `100x100bb` thumbnail URLs to `600x600bb` high-res art), exact artist/album names, release dates, and `30-second` AAC/M4A previews playable immediately in Engine A.
- **Smart Bridge ("Find Full Version"):**
  - Because iTunes only supplies 30-second previews for mainstream copyrighted tracks, every Chart/iTunes result includes a `Full Track` action button.
  - Clicking `Full Track` runs a fast dual lookup: checks if a matching track exists in the user's **Local Vault** or **Audius**, and otherwise offers a one-click **Play Full Track via YouTube Mode** option.

### 7.3 Source 3: LRCLIB Free Lyrics API (Synced & Plain Lyrics)
- **Cost & Auth:** $0, open community database, zero API key required.
- **Lookup Strategy:**
  1. Check `lyrics_cache` in IndexedDB first using normalized `artist::title`.
  2. If not cached and online, query LRCLIB's exact-match endpoint with `track_name`, `artist_name`, `album_name`, and `duration`.
  3. If exact match misses, clean the title (strip `(Official Audio)`, `(Remix)`, `[HD]`, etc.) and run LRCLIB's search endpoint, picking the closest duration match within `±4 seconds`.
  4. Parse standard `[mm:ss.xx]` LRC timestamps into sorted `{ timeSec, text }` cue lines and save to `lyrics_cache`.
  5. If the track is instrumental or unavailable, cache that result too so we don't repeat failed lookups.

### 7.4 Source 4: Local File & Folder Ingestion (Zero-Network Core)
- **Supported Audio Formats:** `MP3`, `M4A / AAC`, `FLAC`, `WAV`, `OGG`, `OPUS`, `WEBM` (filtered via browser `audio.canPlayType()` checks so unsupported codecs are flagged clearly during import).
- **Metadata Extraction Pipeline:**
  - Parse ID3v1, ID3v2, MP4/iTunes atoms, Vorbis Comments (FLAC/OGG) client-side in a background **Web Worker** so importing 500 songs never freezes the UI thread.
  - Extract embedded artwork, downscale to `≤512×512px` WebP/JPEG, compute dominant palette color, compute content fingerprint hash, and batch-write to IndexedDB in chunks of 25 tracks with a live progress bar (`Imported 142 / 500 tracks...`).

### 7.5 Source 5: Official YouTube IFrame Mode (Optional Mainstream Full-Track Player)
- **Zero-Key Direct Link Mode (Always Available):**
  - Users can paste any `youtube.com/watch?v=...`, `youtu.be/...`, or `youtube.com/playlist?list=...` URL into an **"Add from YouTube"** modal or directly into the unified Search bar.
  - Single video URLs resolve title and thumbnail automatically via YouTube's free public oEmbed endpoint (no API key required!) and extract exact duration once loaded in the hidden/docked IFrame player.
- **Optional Keyed In-App Search Mode:**
  - In `Settings > Integrations`, users can optionally paste their own free Google Cloud **YouTube Data API v3** key (10,000 free daily quota units = ~100 searches/day) to search YouTube directly from the SonicVault search bar.
- **Compliance & UX Transparency:**
  - Uses the official YouTube IFrame Player API visibly (either in a small `200×112px` corner video preview card inside the Right Drawer / Now Playing view, per YouTube's player visibility guidelines).
  - Clearly communicates to the user that YouTube tracks require an internet connection, cannot be saved to the Offline Vault, and cannot pass through the Web Audio EQ.

### 7.6 Source 6: Internet Archive Live & Public Domain Audio (Optional Discovery Tab)
- **Cost & Auth:** $0, zero API key required.
- **Use Case:** Great for live concerts (Live Music Archive), classical recordings, lo-fi netlabels, and podcasts/audiobooks—all streamable and downloadable natively via Engine A.

---

## 8. Dual-Engine Audio Playback, DSP & Lyrics Workflows

### 8.1 Sequence Diagram: Playing a Track & Auto-Loading Synced Lyrics

```mermaid
sequenceDiagram
    actor User
    participant UI as Player UI
    participant Router as Playback Router
    participant IDB as IndexedDB
    participant EngineA as Web Audio Engine A
    participant Lyrics as LRCLIB / Lyrics Cache

    User->>UI: Clicks Track Row
    UI->>Router: playTrack(track, contextQueue)
    Router->>IDB: Check audio_blobs for track.id
    alt Offline Blob Exists
        IDB-->>Router: Return local Blob
        Router->>EngineA: Load ObjectURL on Inactive Deck
    else Remote Open Stream
        Router->>EngineA: Load Stream URL on Inactive Deck
    end
    EngineA-->>Router: Audio Metadata Ready (Duration)
    Router->>EngineA: Start Playback (Apply EQ, Speed, Vibe)
    Router->>UI: Update Now Playing, Dominant Color & MediaSession
    Router->>Lyrics: Request Lyrics (track.artist, track.title, duration)
    Lyrics->>IDB: Check lyrics_cache
    alt Cache Miss & Online
        Lyrics->>Lyrics: Fetch from LRCLIB API & Parse LRC
        Lyrics->>IDB: Save Parsed Lyrics to Cache
    end
    Lyrics-->>UI: Emit Synced Cue Lines to Lyrics Drawer
```

### 8.2 Sequence Diagram: Dual-Deck Crossfade Workflow (Engine A)

```mermaid
sequenceDiagram
    participant Timer as Playback Ticker
    participant Deck1 as Active Deck 1
    participant Deck2 as Preload Deck 2
    participant Router as Playback Router

    Timer->>Deck1: Check remainingSec <= crossfadeSec
    Deck1-->>Router: Trigger Preload of Next Track
    Router->>Deck2: Load Next Track (Local Blob or Stream)
    Router->>Deck2: Start Deck 2 at Gain 0.0
    loop Over crossfadeSec (Equal-Power Curve)
        Router->>Deck1: Ramp Gain 1.0 -> 0.0
        Router->>Deck2: Ramp Gain 0.0 -> 1.0
    end
    Router->>Deck1: Pause & Reset Deck 1
    Router->>Router: Promote Deck 2 as Active Deck
```

### 8.3 Sequence Diagram: Local File & Folder Import Workflow

```mermaid
sequenceDiagram
    actor User
    participant Drop as Dropzone / File Picker
    participant Worker as Metadata Web Worker
    participant Canvas as Offscreen Artwork Resizer
    participant IDB as IndexedDB

    User->>Drop: Drops 150 Audio Files / Selects Folder
    Drop->>Worker: Stream File List in Batches of 25
    loop For Each File
        Worker->>Worker: Check Audio MIME & Compute Hash
        Worker->>IDB: Check Duplicate by contentHash
        alt New Track
            Worker->>Worker: Parse ID3/Vorbis Tags & Duration
            opt Embedded Cover Art Present
                Worker->>Canvas: Downscale Cover <= 512px & Sample Dominant Color
                Canvas-->>Worker: Compressed WebP Blob + Hex Color
            end
            Worker->>IDB: Store Metadata + audio_blobs + artwork_blobs
        end
    end
    Worker-->>Drop: Emit Progress & Final Import Summary Toast
```

### 8.4 Sequence Diagram: A–B Loop & Sleep Timer Behavior

```mermaid
sequenceDiagram
    actor User
    participant UI as Timeline & Controls
    participant Engine as Active Audio Engine

    User->>UI: Clicks "Set A" at 01:12
    UI->>Engine: Store loopStart = 72s
    User->>UI: Clicks "Set B" at 01:38
    UI->>Engine: Store loopEnd = 98s (Loop Active)
    loop While Playing
        Engine->>Engine: Monitor currentTime >= 98s
        Engine->>Engine: Seek cleanly back to 72s
    end
    User->>UI: Activates 15m Sleep Timer
    loop Last 15 Seconds of Timer
        UI->>Engine: Gradually Ramp Master Volume 100% -> 0%
    end
    UI->>Engine: Pause Playback & Restore Original Volume Setting
```

### 8.5 Cross-Engine Handoff Workflow (Engine A ↔ Engine B)
When transitioning from a Local/Audius track (Engine A) to a YouTube track (Engine B), or vice versa:
1. If crossfade is enabled, **bypass dual-deck crossfade** and perform a smooth `300ms` fade-out on the outgoing engine before pausing it completely.
2. Synchronize volume (`0–100`) between Engine A's master gain and Engine B's `setVolume()`.
3. Update the unified bottom progress bar using a single `250ms` interval ticker reading from whichever engine is active.
4. Keep the **Media Session API** updated for OS lockscreen controls where permitted by the browser.
5. Display an informative non-blocking pill in the Audio FX tab when Engine B is active: *"YouTube playback uses YouTube's built-in audio stream—Equalizer & Crossfade automatically resume on your next Audius or Local track."*

---

## 9. Screen-by-Screen & Component Specification

### 9.1 Home View (`/`)
- **Top Greeting Banner:** Time-aware greeting (`Good morning`, `Good afternoon`, `Good evening`) with dynamic ambient tint based on the user's most recent or hovered shortcut card.
- **Quick-Access Grid (2×3 on desktop, 2×2 on mobile):** Top 6 pinned playlists, `Liked Songs`, `Offline Vault`, and `Recently Played` shown as compact horizontal cards with instant hover Play button.
- **Horizontal Carousels:**
  1. `Jump Back In` (last 10 played tracks/playlists).
  2. `Trending Free & Ad-Free (Audius)` (live full-length tracks with direct Play + Save Offline icons).
  3. `Global Charts Snapshot` (top 10 mainstream trending tracks with quick preview & Full Version bridge).
  4. `Your Heavy Rotation` (top local/personal tracks).
- **Empty State (First Launch):** Before the user imports files or plays anything, show a clean onboarding hero card: *"Welcome to SonicVault — Zero Ads, Zero Paywalls"* with 3 one-click starter cards (`Browse Free Trending Music`, `Import Your MP3/FLAC Folder`, `Paste a YouTube Link`).

### 9.2 Search & Explore View (`/search`)
- **Persistent Auto-Focused Search Input:** Clear button, search history chips (last 8 searches stored locally), and keyboard shortcut `/` focus trigger.
- **Source Filter Tabs:** `All Results` | `Offline Vault` | `Audius (Full Free)` | `Global Charts` | `YouTube`.
- **Default Browse Grid (When Query is Empty):** Vibrant Spotify-style colored genre tiles (`Pop`, `Hip-Hop`, `Electronic`, `Lo-Fi & Study`, `Rock`, `R&B`, `Chill`, `Workout`, `Live Archive`, `Podcasts/Longform`). Clicking any genre tile loads curated Audius + Chart results for that genre.
- **Search Results Layout:**
  - **Top Result Card** (large prominent card with instant Play button) + **Top 4 Songs** side-by-side on desktop.
  - **Categorized Rows** below for `Your Local Matches`, `Audius Full Tracks`, `Playlists`, and `Mainstream Charts`.

### 9.3 Live Global Charts View (`/charts`)
- **Filters:** Country selector (`Global`, `United States`, `India`, `United Kingdom`, `Japan`, `Brazil`, `Germany`) and Genre selector (`All Genres`, `Pop`, `Hip-Hop`, `Electronic`, `Rock`, `R&B`).
- **Ranked Track Table:** Rank `#1`–`#50`, Cover Art, Title, Artist, Album, `30s Preview` Play button, and `Play Full (Audius / YouTube)` action button.
- **Auto-Play Chart Mode:** Playing `#1` queues all `#1–#50` previews sequentially if the user wants to radio-sample the latest releases.

### 9.4 Offline Vault & Your Library View (`/library`)
- **Top Action Bar:**
  - `Import Audio Files` button, `Import Folder` button, `Add YouTube URL` button, and a live `Offline Ready` storage pill (`248 Tracks • 1.8 GB Cached`).
- **Filter & Sort Controls:** Filter by `All`, `Local Imports`, `Downloaded Open Tracks`, `FLAC / Lossless Only`; sort by `Recently Added`, `Title A–Z`, `Artist`, `Most Played`, `File Size`.
- **Track Management:** Bulk selection checkboxes (`Select Multiple -> Add to Playlist / Delete from Vault`), inline `Edit Metadata` modal for fixing tags or artwork, and one-click `Remove Offline Copy` (keeps track metadata if it's an Audius track, or removes completely if local).

### 9.5 Playlist & Smart Collection View (`/playlist/:id`)
- **Spotify-Style Hero Header:**
  - `232×232px` artwork (custom cover or auto-generated 2×2 grid from first 4 tracks) with subtle drop shadow over an adaptive color gradient.
  - Playlist badge (`PUBLIC-STYLE` replaced with `OFFLINE READY` / `SMART PLAYLIST` / `MIXED SOURCES`), large bold title (click to rename inline), description, track count, and total duration (`e.g. 42 songs, 2 hr 38 min`).
- **Action Row:** Large circular Accent Play/Pause button, Shuffle toggle, `Download All Audius Tracks` button (caches all eligible open tracks in the playlist for offline travel!), In-Playlist Filter search box, and `⋮` Playlist Menu (`Rename`, `Duplicate`, `Export Playlist JSON`, `Delete`).
- **Virtualized Track Table:** Columns for `#` (turns into Play icon on hover / animated equalizer bars when playing), `Title & Artist` (with micro Source Badge), `Album`, `Date Added`, `Heart`, `Duration`, and `⋮` Row Menu. Supports smooth drag-and-drop row reordering in custom playlists.

### 9.6 Right Contextual Drawer (4 Integrated Tabs)
1. **Now Playing Tab:** Large square artwork (or docked YouTube IFrame when playing YouTube), clickable title/artist, Source & Audio Quality pill (`44.1 kHz • FLAC` or `Audius 320k MP3`), quick `Save Offline` button, and "Next in Queue" preview card.
2. **Queue Tab:** Shows `Now Playing`, draggable `Next in Queue` list, and `Next From Context` list, plus `Clear Queue` and `Save as Playlist` buttons.
3. **Lyrics Tab:** Synced LRC display with glowing active line, smooth auto-scroll, click-line-to-seek, `Auto-Scroll` toggle (pauses briefly if user scrolls manually, offers `Resync` button), and manual `Search/Retry Lyrics` button.
4. **Audio FX Tab:**
   - **Master EQ Toggle** + Preset Dropdown + `Save Custom Preset` button.
   - **5 Vertical Sliders** (`60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz`) + Preamp slider (`-12 dB` to `+12 dB`).
   - **Crossfade Slider** (`0s` to `12s`).
   - **Playback Speed Slider** (`0.5x`–`2.0x`) + Vibe Segmented Control (`Normal` | `Slowed + Reverb` | `Nightcore`).
   - **A–B Loop Controls** (`Set A`, `Set B`, `Clear`).
   - **Sleep Timer Controls** (preset chips + live countdown).

### 9.7 Full-Screen Immersive Player & Visualizer (`/now-playing` Overlay)
- Triggered from the expand icon in the bottom-right player bar or tapping the mobile mini-player.
- Features a full-bleed blurred/animated album art backdrop, toggleable **60 FPS Audio Visualizer** (`Bars` / `Wave` / `Radial`), large synchronized **Lyrics Stage View**, oversized transport controls, and `Esc` to exit cleanly.

### 9.8 Listening Stats ("Your Mini Wrapped") (`/stats`)
- **Summary KPI Cards:** Total Listening Time, Total Plays, Offline Vault Size, Favorite Source.
- **Time Range Toggle:** `7 Days` | `30 Days` | `All Time`.
- **Charts & Leaderboards:** Top 10 Tracks (clickable to play), Top 5 Artists, Listening Activity by Hour of Day (bar chart), and Source Mix breakdown.

### 9.9 Settings, Theme Studio & Backup (`/settings`)
- **Appearance & Tweaks:** Theme Accent Picker (5 presets), True AMOLED Black toggle, Compact Table Density toggle, Show Source Badges toggle.
- **Audio & Playback:** Default Crossfade duration, Smart Shuffle toggle, Auto-Cache Lyrics toggle, Normalize/Preamp safety cap.
- **YouTube Integration:** Optional free YouTube Data API v3 Key input with a 4-step collapsible guide explaining how to create a free Google Cloud API key if the user wants in-app YouTube keyword search, plus a test-key button.
- **Storage & Maintenance:** Visual storage usage breakdown (`Local Audio`, `Cached Streams`, `Artwork`, `Lyrics & Metadata`), `Request Persistent Storage` status badge, `Clear Chart Cache`, `Clean Orphan Blobs`, `Factory Reset`.
- **Backup & Restore:** `Export Full Backup (.json)` and `Restore from Backup (.json)` with conflict resolution (`Merge` vs `Replace`).

---

## 10. PWA Offline Strategy, Constraints & Edge Cases

### 10.1 Service Worker Caching Strategy
- **App Shell (HTML, JS, CSS, Fonts, App Icons):** `Cache-First` / `Stale-While-Revalidate` precache manifest generated at build time. The entire app boots instantly with zero internet connection.
- **Remote API Calls (Audius, iTunes, LRCLIB):** `Network-First` with short timeout, falling back to `chart_cache` / `lyrics_cache` in IndexedDB.
- **Remote Audio Streams:** `Network-Only` during casual streaming so random browsing doesn't silently bloat disk space; **explicitly downloaded** tracks are saved directly into `audio_blobs` in IndexedDB for deterministic offline playback.
- **Update Banner:** When a new version of the PWA deploys, show a subtle non-intrusive toast: *"App update ready — Click to refresh"* without interrupting an active song.

### 10.2 Real-World Browser Constraints & Solutions
1. **Browser Autoplay Policy:** Browsers block `AudioContext` creation/resume until a user gesture occurs. Solution: Initialize/resume the `AudioContext` lazily on the first user click/keypress (`Play`, `Scrub`, or `Import`) and handle `context.state === "suspended"` gracefully.
2. **Memory Leaks from Blob URLs:** Creating `URL.createObjectURL(blob)` without revoking exhausts RAM on long listening sessions. Solution: Maintain a strict `ActiveObjectUrlRegistry`—revoke Deck 1's previous ObjectURL as soon as it unloads or crossfades out.
3. **CORS Limitations on Some Streams:** Audius discovery nodes and iTunes RSS support CORS, while occasional third-party Archive/external links might lack CORS headers for Web Audio `AnalyserNode`. Solution: Set `crossOrigin = "anonymous"` on audio elements for Engine A, and if a specific remote URL fails CORS preflight, automatically retry playback on a plain `HTMLAudioElement` fallback path (plays audio cleanly while temporarily bypassing the canvas visualizer for that single stream).
4. **Mobile Background Playback & Screen Lock:**
   - Engine A (HTML5 Audio + Media Session API) plays reliably in the background and with the phone screen locked on both Android Chrome and iOS Safari (installed PWA or browser tab).
   - Engine B (YouTube IFrame) is subject to iOS/Android mobile browser rules that pause embedded YouTube iframes when the screen locks; document this clearly in a small tooltip on mobile YouTube tracks.
5. **Large Library Performance (5,000+ Tracks):**
   - Use **list virtualization** (render only visible rows + overscan buffer) in Library, Vault, and large Playlists so scrolling stays locked at `60 FPS`.
   - Use **Web Workers** for ID3 metadata extraction and JSON backup serialization.
6. **YouTube Playback Errors:** Handle deleted/private/embed-restricted YouTube videos (`Error codes 100, 101, 150`) by showing a clear toast (*"Video owner disabled external embedding — skipping to next track"*) and auto-advancing cleanly after `1.5s` without freezing the queue.

### 10.3 PWA Service Worker & Offline Routing Diagram

```mermaid
flowchart LR
    Req["Incoming Browser Request"] --> Type{"Resource Category?"}
    Type -- "App Shell (HTML / JS / CSS / Icons)" --> SWCache["Service Worker Cache Storage"]
    SWCache -- "Cache Hit" --> Instant["Serve Immediately (<15ms)"]
    SWCache -- "Background Update" --> NetworkShell["Fetch Fresh Build & Prompt Toast"]

    Type -- "API Calls (Audius / iTunes / LRCLIB)" --> NetFirst["Network Request (4s Timeout)"]
    NetFirst -- "Success" --> UpdateIDB["Refresh chart_cache / lyrics_cache"]
    NetFirst -- "Offline / Timeout" --> ReadIDB["Fallback to IndexedDB Cache"]

    Type -- "Audio Playback" --> VaultCheck{"Saved in audio_blobs?"}
    VaultCheck -- "Yes" --> ServeBlob["Stream Directly from IndexedDB Blob"]
    VaultCheck -- "No" --> NetStream["Stream Live Over Network (Zero Disk Bloat)"]
```

---

## 11. DSP Equalizer Tuning & Audio Engineering Spec

### 11.1 Built-In 5-Band Graphic Equalizer Presets
All built-in presets apply gain values in decibels (`dB`) across the 5 Web Audio BiquadFilter nodes (`60 Hz` LowShelf, `230 Hz` Peaking Q=1.0, `910 Hz` Peaking Q=1.0, `3.6 kHz` Peaking Q=1.0, `14 kHz` HighShelf). Preamp compensation prevents digital clipping when boosting bass or treble frequencies.

| Preset Name | Preamp (dB) | 60 Hz | 230 Hz | 910 Hz | 3.6 kHz | 14 kHz | Intended Sound Profile |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Flat (Default)** | `0.0` | `0.0` | `0.0` | `0.0` | `0.0` | `0.0` | Uncolored reference output |
| **Bass Boost** | `-3.0` | `+6.0` | `+3.5` | `0.0` | `-0.5` | `+1.0` | Deep sub-bass punch for hip-hop & EDM |
| **Vocal Clarity** | `-1.5` | `-2.5` | `-1.0` | `+3.5` | `+4.5` | `+2.0` | Forward lyrics for podcasts & acoustic |
| **Electronic / EDM** | `-2.5` | `+5.0` | `+1.5` | `-1.5` | `+3.0` | `+4.5` | Classic V-curve energy & crisp hi-hats |
| **Pop** | `-1.5` | `+2.0` | `+1.0` | `+2.0` | `+3.0` | `+1.5` | Balanced warmth with bright vocals |
| **Rock** | `-2.0` | `+4.0` | `+2.0` | `-1.0` | `+3.5` | `+4.0` | Punchy kick drums and electric guitars |
| **Acoustic** | `-1.0` | `+1.5` | `+2.5` | `+1.5` | `+2.0` | `+3.0` | Natural warmth for strings & piano |
| **Late Night** | `-1.0` | `-3.0` | `+1.5` | `+2.0` | `+1.0` | `-2.5` | Tames booming lows & harsh highs at low volume |

### 11.2 Vibe FX Acoustic Parameters
- **Normal Mode:** `playbackRate = 1.0`, `preservesPitch = true` (or user-selected slider rate), Convolver dry/wet mix `100% Dry / 0% Wet`, Low-Pass filter bypassed (`20,000 Hz`).
- **Slowed + Reverb Mode:** `playbackRate = 0.84`, `preservesPitch = false` (creates authentic warm pitch-drop rather than robotic time-stretching), synthetic stereo Impulse Response (`2.4s` exponential decay stereo noise buffer generated in memory—zero audio asset downloads needed), dry/wet mix `68% Dry / 32% Wet`, gentle Low-Pass filter at `7,500 Hz` for lo-fi warmth.
- **Nightcore Mode:** `playbackRate = 1.22`, `preservesPitch = false`, Convolver bypassed, subtle `+2 dB` presence boost at `3.6 kHz`.

### 11.3 Equal-Power Crossfade & Clipping Protection
- **Equal-Power Gain Curve:** Linear fades (`1-t` and `t`) cause an audible `-3 dB` volume dip in the middle of a transition. Engine A uses sinusoidal equal-power gain ramps (`cos(t * π/2)` for outgoing deck and `sin(t * π/2)` for incoming deck) over the configured `crossfadeSec`.
- **Dynamics Limiter Safety:** Insert a subtle transparent `DynamicsCompressorNode` (threshold `-1.5 dB`, ratio `12:1`, attack `3ms`, release `150ms`) immediately before `Master Gain` so cranking multiple EQ bands + Bass Boost never produces harsh digital distortion.

### 11.4 Audio Visualizer Modes & Performance Rules
- **Analyser Configuration:** `fftSize = 256` (producing 128 frequency bins), `smoothingTimeConstant = 0.82` for silky decay without jitter.
- **3 Selectable Styles:**
  1. `Frequency Bars`: 48 rounded vertical bars colored with the active Theme Accent gradient, mirrored subtly with a `15%` alpha reflection underneath.
  2. `Mirrored Wave`: Smooth Bézier spline waveform pulsing symmetrically from the center axis.
  3. `Radial Pulse`: Circular spectrum ring radiating behind the album cover in Full-Screen Immersive Mode.
- **CPU & Battery Conservation:** Pause `requestAnimationFrame` visualizer loops automatically whenever `document.hidden === true` (tab backgrounded) or when playback is paused/muted, and honor the OS `prefers-reduced-motion` accessibility flag.

---

## 12. Keyboard Shortcuts, Context Menus & Touch Gestures

### 12.1 Global Keyboard Shortcut Map
Shortcuts are ignored automatically whenever focus is inside a text `<input>`, `<textarea>`, or metadata editing modal (except `Escape` and `Ctrl/Cmd + K`).

| Key / Combo | Action | Context Scope |
| :--- | :--- | :--- |
| `Space` | Play / Pause active track | Global |
| `ArrowLeft` / `ArrowRight` | Seek backward / forward `5 seconds` | Global |
| `Shift + ArrowLeft` / `Shift + ArrowRight` | Previous Track / Next Track | Global |
| `ArrowUp` / `ArrowDown` | Increase / Decrease volume by `5%` | Global |
| `M` | Toggle Mute / Restore previous volume | Global |
| `L` | Toggle Like (`♥`) on current track | Global |
| `S` | Toggle Shuffle (`Off` / `Standard` / `Smart`) | Global |
| `R` | Cycle Repeat (`Off` → `All` → `One`) | Global |
| `Q` | Toggle Right Drawer → `Queue` tab | Global |
| `Y` | Toggle Right Drawer → `Lyrics` tab | Global |
| `E` | Toggle Right Drawer → `Audio FX / EQ` tab | Global |
| `F` | Toggle Full-Screen Immersive Player | Global |
| `[` / `]` | Set A–B Loop `Point A` / `Point B` | Global |
| `\` | Clear active A–B Loop | Global |
| `/` or `Cmd/Ctrl + K` | Focus Search bar (navigate to Search if elsewhere) | Global |
| `?` | Open Keyboard Shortcuts Cheat Sheet modal | Global |
| `Escape` | Close active Modal, Context Menu, or Full-Screen Player | Global |

### 12.2 Context Menu Action Matrix
Right-clicking any track row (desktop) or tapping `⋮` (mobile) opens a contextual floating menu anchored safely inside viewport bounds:

| Action Item | Availability Condition | Resulting Behavior |
| :--- | :--- | :--- |
| **Play Now** | Always | Starts track immediately without replacing user's manually queued `Next in Queue` |
| **Play Next** | Always | Inserts track at index `0` of `priorityQueueIds` |
| **Add to Queue** | Always | Appends track to end of `priorityQueueIds` |
| **Add to Playlist ▸** | Always | Opens inline submenu of user playlists + `+ New Playlist` quick create |
| **Save for Offline** | Audius / Archive not yet cached | Downloads audio + artwork into `audio_blobs` & updates badge |
| **Remove Offline Copy** | Cached Audius track | Deletes `audio_blobs` entry while preserving playlist references |
| **Find Full Version** | 30s iTunes Chart Preview | Queries Audius & offers direct YouTube Mode search handoff |
| **View Lyrics** | Always | Opens Right Drawer → `Lyrics` tab for that track |
| **Edit Track Metadata** | Local imported file | Opens Metadata & Custom Artwork Editor modal |
| **Remove from Playlist** | Inside custom playlist | Removes `trackId` from `playlist.trackIds` (keeps track in Vault) |
| **Delete from Device Vault** | Local imported file | Prompts confirmation, then purges track + blobs + playlist refs |

### 12.3 Mobile Touch Gestures (< 1024px)
- **Horizontal Swipe Left/Right on Mini-Player:** Skips to Next / Previous track with smooth `150ms` slide transition.
- **Vertical Swipe Up on Mini-Player (or Tap):** Expands the Full-Screen Mobile Player Sheet.
- **Vertical Swipe Down on Full-Screen Player Header:** Collapses back to Mini-Player cleanly.
- **Double-Tap Left/Right Sides of Album Art (Full-Screen):** Seeks `-10s` / `+10s` with a subtle ripple overlay.
- **Long-Press (`450ms`) on Any Track Row:** Triggers haptic feedback (where supported) and opens the Track Context Action Sheet.

---

## 13. UI States, Empty Views, Error Recovery & Backup Relinking

### 13.1 Loading, Empty & Offline View Behavior

| View / Component | Loading State | Empty State | Offline Behavior |
| :--- | :--- | :--- | :--- |
| **Home View** | Animated shimmer cards (`6` quick tiles + `2` carousels) | Onboarding Welcome Hero with 3 quick-start cards | Hides online carousels cleanly; promotes `Offline Vault`, `Liked Songs`, and `Heavy Rotation` at top |
| **Search View** | Skeleton top-result card + `5` skeleton rows | Genre discovery mosaic + recent search history pills | Defaults filter chip automatically to `Offline Vault` and searches IndexedDB locally |
| **Global Charts View** | `10` ranked skeleton rows with pulse bars | Country/Genre filter reset prompt | Displays cached `chart_cache` snapshot with *"Showing cached charts (Offline)"* banner |
| **Offline Vault** | Progress bar during batch import; instant IDB read | Friendly dropzone illustration: *"Drop MP3, FLAC, M4A, or WAV files here"* | 100% functional—import, edit, organize, and play offline |
| **Playlist View** | Hero skeleton + virtualized row placeholders | *"This playlist is empty — Find tracks or import local audio"* + quick `Add Songs` button | Plays all `Offline Ready` tracks; dims online-only rows slightly with cloud-off icon |
| **Lyrics Drawer** | `6` staggered pulsing lyric bars | *"No synced lyrics found for this track"* + `Search Manually` input | Serves `lyrics_cache` offline; displays *"Connect to fetch lyrics"* only on cache miss |

### 13.2 Toast Notification Catalog
Non-blocking bottom-center/bottom-right toasts (auto-dismiss after `3.5s`, stack max `3` visible, include optional Undo action):
- `Added to Queue` / `Playing Next`
- `Added to [Playlist Name]` / `Removed from [Playlist Name]` *(with 5s Undo button)*
- `Saved for Offline Playback (12.4 MB)`
- `Imported 48 tracks (3 duplicates skipped)`
- `YouTube embed unavailable — skipped to next track`
- `Offline mode active — playing cached & local tracks only`
- `Backup exported successfully` / `Restored 6 playlists and 412 track stats`

### 13.3 Backup Export & Smart Relinking Sequence Diagram
Because JSON backups should stay portable and fast (megabytes rather than gigabytes of raw MP3 binaries), backups store all playlists, track metadata, content hashes, play stats, EQ presets, and settings. When restored on a new browser or device, re-importing the user's local music folder automatically relinks every playlist and play count.

```mermaid
sequenceDiagram
    actor User
    participant Backup as Backup Service
    participant IDB as IndexedDB
    participant Import as Local Folder Importer

    User->>Backup: Clicks "Export Full Backup (.json)"
    Backup->>IDB: Read playlists, tracks metadata, history, eq_presets, settings
    Backup-->>User: Download sonicvault-backup-YYYY-MM-DD.json

    Note over User,Import: Later on a fresh browser or device...
    User->>Backup: Uploads Backup JSON (Selects Merge or Replace)
    Backup->>IDB: Restore playlists, stats, EQ presets & track metadata stubs
    Backup-->>User: Prompt "Re-import your local music folder to relink offline files"
    User->>Import: Selects Local Music Folder
    Import->>Import: Compute contentHash & normalized (title + artist + duration)
    Import->>IDB: Match Stub Tracks by contentHash (or Fuzzy Signature)
    Import->>IDB: Attach audio_blobs & Clear "Missing File" Badges
    Import-->>User: Toast "Relinked 184 / 184 local tracks into playlists!"
```

### 13.4 Reactive State Update Architecture (60 FPS Guard)
To keep the UI silky-smooth even with 10,000 tracks in IndexedDB and 60 FPS visualizers running:

```mermaid
flowchart LR
    Tick["250ms Audio Time Tick"] --> TimeStore["Isolated PlaybackTime Store"]
    TimeStore --> Scrub["ScrubBar Component Only"]
    TimeStore --> Lrc["Active Lyric Line Highlighter Only"]

    UserAction["Playlist / Metadata / Like Action"] --> LibStore["Library & Queue Store"]
    LibStore --> Table["Virtualized Track Table (Visible Rows Only)"]
```

---

## 14. Accessibility (WCAG 2.1 AA), Security & Privacy Model

### 14.1 Accessibility & Inclusive Design
- **Semantic Landmarks & Headings:** Strict `<nav>`, `<main>`, `<aside>`, and `<footer>` landmark regions for the 4-zone shell so screen reader users jump directly between Navigation, Main Content, Contextual Drawer, and Player Controls.
- **Accessible Sliders:** Timeline ScrubBar, Volume Slider, and all 5 EQ Band Sliders use native or ARIA-compliant `role="slider"` semantics with `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and `aria-valuetext` (e.g., `"2 minutes 14 seconds of 3 minutes 45 seconds"`).
- **Live Announcements:** A polite `aria-live="polite"` region announces track changes (*"Now playing: Midnight City by M83"*) for screen reader users without interrupting active focus.
- **Focus Management & Contrast:** Visible `2px` high-contrast focus rings across all buttons/rows on keyboard navigation (`:focus-visible`), strict focus trapping inside modals with focus restoration on close, and minimum `4.5:1` contrast ratio for all primary/secondary text across all 5 theme presets.
- **Touch Targets:** Minimum `44×44px` hit areas on all mobile transport controls, queue handles, and row action triggers.

### 14.2 Security & Privacy Architecture
- **Zero Telemetry & Zero Analytics:** SonicVault never phones home, never embeds third-party ad pixels, and never collects listening behavior.
- **External Content Sanitization:** All text extracted from untrusted ID3/Vorbis tags, filenames, Audius track descriptions, and LRCLIB lyric lines must be rendered strictly as escaped plain text (never injected as raw HTML) to eliminate Cross-Site Scripting (XSS) risks from downloaded audio files.
- **Strict URL Validation:** Validate pasted YouTube URLs and remote stream URLs strictly against `https:` protocols and allowed host patterns (`youtube.com`, `youtu.be`, verified Audius discovery nodes) before loading iframes or audio elements.
- **User API Key Isolation:** If the user enters an optional YouTube Data API v3 key, store it solely in local `app_settings`, mask it by default in the Settings input field (`type="password"` with reveal toggle), and exclude it from exported JSON backups unless the user explicitly checks *"Include sensitive API keys in backup"*.

---

## 15. Recommended Zero-Cost Stack & Project Structure

### 15.1 Recommended Technology Stack (100% Free & Open Source)
- **Framework & Build Tool:** React 19 + TypeScript + Vite (fast builds, zero runtime cost, rock-solid PWA ecosystem).
- **Styling & Design System:** Tailwind CSS v4 (CSS custom properties for instant dynamic Theme Accent & AMOLED switching) + Lucide Icons.
- **State Management:** Zustand (lightweight, atomic selectors so 250ms playback progress ticks don't re-render the entire playlist table).
- **IndexedDB Wrapper:** Dexie.js (clean schema versioning, typed queries, effortless index management, zero bundle bloat).
- **Client-Side Audio Tag Parser:** `music-metadata` (or `music-metadata-browser`) running inside a dedicated Web Worker.
- **Drag & Drop Reordering:** `@dnd-kit/core` and `@dnd-kit/sortable` (accessible keyboard + touch + mouse drag-and-drop for Queue and Playlists).
- **List Virtualization:** `@tanstack/react-virtual` (handles 10,000+ track vaults smoothly).
- **PWA Plugin:** `vite-plugin-pwa` (Workbox service worker generation, offline manifest, iOS/Android installability icons).
- **Testing & QA:** Vitest (unit tests for queue, shuffle, LRC parser, DSP math, deduplication) + Playwright (end-to-end playback, import, offline mode, responsive mobile layout).

### 15.2 Clean Modular Folder Structure
- **Root Configuration:** Package manifest, TypeScript config, Vite + PWA manifest config, Tailwind theme tokens, environment defaults (none required).
- **`src/types/`:** Canonical domain models (`Track`, `Playlist`, `QueueState`, `EqPreset`, `LyricLine`, `ListeningEvent`, `AppSettings`, `SourceType`).
- **`src/db/`:** IndexedDB schema initialization, migration versions, CRUD repositories for tracks, blobs, playlists, lyrics, history, settings, and storage quota utilities.
- **`src/audio/`:**
  - `AudioContextManager`: Lazy unlock, Web Audio graph wiring (Preamp, 5-Band EQ, Vibe Convolver/Filter, AnalyserNode, Master Gain, Safety Limiter).
  - `EngineA`: Dual-deck HTMLAudio + equal-power crossfade scheduler + Blob URL lifecycle manager.
  - `EngineB`: YouTube IFrame API loader, command bridge, state poller, error handler.
  - `PlaybackRouter`: Unified controller coordinating Engine A, Engine B, Shuffle/Repeat/A–B Loop, Media Session API, and Listening History tracking.
- **`src/services/`:**
  - `audiusService`: Node health check, caching, trending, search, stream URL resolver, offline blob downloader.
  - `chartsService`: iTunes RSS charts + Search + artwork upscaler + "Resolve Full Version" bridge.
  - `lyricsService`: Normalization, LRCLIB client, LRC parser, local cache lookup.
  - `youtubeService`: URL/playlist ID parser, oEmbed metadata fetcher, optional YouTube Data API v3 search.
  - `importService` & `metadataWorker`: File/folder ingestion, Web Worker ID3/Vorbis parsing, Canvas artwork downscaler, dominant color extractor.
  - `backupService`: Full JSON export/import serializer and local-track relinker.
- **`src/stores/`:** Zustand stores (`usePlayerStore`, `usePlaybackTimeStore`, `useLibraryStore`, `useAudioFxStore`, `useSettingsStore`, `useUiStore`) kept decoupled from UI components.
- **`src/components/`:**
  - `layout/`: Desktop 4-zone shell, Sidebar, TopBar, RightDrawer, BottomPlayerBar, MobileNav, MobileMiniPlayer.
  - `player/`: ScrubBar with A–B Loop pins, VolumeSlider, EqSliders, VisualizerCanvas, FullScreenOverlay, SleepTimerPopover, YouTubeDock.
  - `library/`: VirtualizedTrackTable, TrackRow, PlaylistCard, ContextMenu, DropzoneOverlay, MetadataEditorModal, CreatePlaylistModal.
  - `views/`: HomeView, SearchView, ChartsView, VaultView, PlaylistView, StatsView, SettingsView, KeyboardShortcutsModal.
- **`public/`:** PWA icons (`192×192`, `512×512`, maskable icon), splash screens, offline fallback assets.

---

## 16. End-to-End Build Roadmap (Phases 1–8)

Execute the build sequentially in these 8 testable phases so every layer works cleanly before moving on.

### Phase 1: Project Initialization & Design System Foundation
1. Scaffold Vite + React + TypeScript + Tailwind CSS project inside the workspace.
2. Configure `vite-plugin-pwa` with manifest metadata, dark theme color, display standalone mode, and icon placeholders.
3. Define CSS custom properties for surface hierarchy, typography (`Plus Jakarta Sans` + `JetBrains Mono`), and all 5 Theme Accent presets + AMOLED mode.
4. Build the responsive **4-Zone Desktop Shell** (resizable Left Sidebar, Fluid Center Stage, collapsible Right Drawer, Bottom Player Bar) and **Mobile Navigation + Floating Mini-Player** breakpoints.
5. Verify responsiveness across `375px` (mobile), `768px` (tablet), and `1440px` (desktop) viewports.

### Phase 2: Local-First Database & Core State Layer
1. Implement IndexedDB schema with all 10 object stores and secondary indexes (`tracks`, `audio_blobs`, `artwork_blobs`, `playlists`, `lyrics_cache`, `listening_history`, `eq_presets`, `app_settings`, `playback_session`, `chart_cache`).
2. Seed default built-in `eq_presets` (Flat, Bass Boost, Vocal, Electronic, Pop, Rock, Acoustic, Late Night) and default `Liked Songs` smart playlist on first launch.
3. Implement Zustand stores with persistence hooks so `app_settings` and `playback_session` survive page reloads automatically.
4. Build Storage Quota monitor and Persistent Storage request helper.

### Phase 3: Local File Vault & Metadata Worker Pipeline
1. Build the Web Worker for non-blocking audio tag extraction and content-hash deduplication.
2. Implement Canvas-based embedded artwork downscaling (`≤512px`) and dominant color extraction.
3. Implement drag-and-drop overlay, file picker, and folder picker with batch progress indicator and duplicate skip reporting.
4. Build the **Offline Vault View** with filtering, sorting, bulk actions, and the inline **Edit Metadata Modal**.

### Phase 4: Dual-Engine Playback & Pro Audio DSP
1. Implement `AudioContextManager` and wire the complete Web Audio DSP graph (Dual Gain Decks → Preamp → 5-Band Biquad EQ → Vibe Convolver/Filter → Safety Limiter → Master Gain → AnalyserNode → Destination).
2. Implement `EngineA` with dual-deck equal-power crossfade, ObjectURL registry cleanup, and CORS-safe fallback.
3. Implement `EngineB` (YouTube IFrame API bridge) with clean cross-engine fade/pause handoff and embed error recovery.
4. Implement `PlaybackRouter` supporting: On-Demand Play, Unlimited Skips, Seek, Replay, Repeat (`Off`/`All`/`One`), Fisher–Yates Shuffle, Priority & Context Queue, A–B Loop, Playback Speed (`0.5x`–`2.0x`), Vibe Modes (`Normal`/`Slowed+Reverb`/`Nightcore`), and Sleep Timer with 15s fade-out.
5. Connect OS **Media Session API** and global keyboard shortcuts.

### Phase 5: Remote Free Sources & Unified Discovery
1. Build `audiusService` with discovery node health-check & failover, genre trending, search, stream URL resolution, and one-click `Download for Offline` to `audio_blobs`.
2. Build `chartsService` for iTunes global/country/genre charts, high-res artwork upscaling, 30s preview playback, and the `Find Full Version` smart bridge.
3. Build `youtubeService` for direct YouTube URL/playlist parsing, oEmbed metadata lookup, and optional user-supplied API v3 search.
4. Wire **Home View**, **Search View**, and **Global Charts View** with skeleton loaders, error banners, and `30-minute` `chart_cache`.

### Phase 6: Lyrics, Playlists, Smart Shuffle & Visualizations
1. Build `lyricsService` integrating LRCLIB with title normalization, `[mm:ss.xx]` LRC parser, click-to-seek cue interaction, auto-scroll pause/resync, and `lyrics_cache`.
2. Complete **Playlist View** with inline rename, 2×2 cover mosaic generator, drag-and-drop track reordering, `Download All Open Tracks`, and Smart Auto-Playlists (`Liked Songs`, `Offline Ready`, `Recently Played`, `Most Played`).
3. Implement **Smart Shuffle** queue interleaving using Audius/Charts genre matching.
4. Build the **60 FPS Canvas Audio Visualizer** (`Bars`, `Wave`, `Radial`) and **Full-Screen Immersive Player Overlay**.

### Phase 7: Listening Stats, Backup/Restore & Polish
1. Implement `listening_history` event logging (`≥20s` or `≥50%` listen threshold) and build the **Mini Wrapped Stats View**.
2. Build `backupService` for full JSON export/import and smart relinking when re-importing local music folders.
3. Build **Settings & Theme Studio View**, **Keyboard Shortcuts Modal**, and right-click context menus across every track row.
4. Add Document Picture-in-Picture mini-player support (with floating in-app fallback).

### Phase 8: Offline PWA Hardening, Testing & Deployment
1. Configure Service Worker precaching and verify complete offline boot with airplane mode / DevTools Offline mode enabled.
2. Run unit tests for queue logic, Fisher–Yates shuffle, LRC parsing, filename fallback metadata parsing, and deduplication hashing.
3. Run end-to-end tests covering local import, Audius streaming, offline caching, EQ adjustments, A–B loop, playlist CRUD, YouTube embed handoff, and mobile viewport layout.
4. Build production bundle and deploy statically at **$0 hosting cost**.

---

## 17. Zero-Cost Static Deployment & Hosting Playbook

Because SonicVault has **zero server-side logic or cloud databases**, any static hosting provider with HTTPS works out of the box for $0/month. HTTPS is mandatory for Service Workers, Persistent Storage (`navigator.storage.persist`), and OS Media Session integration (except on `localhost` during local development).

### 17.1 Recommended Free Hosting Options
- **Cloudflare Pages (Recommended):** Unlimited free bandwidth on static sites, global edge CDN, automatic Git deploys, clean SPA fallback handling when no `404.html` overrides routes.
- **GitHub Pages:** Completely free for public repositories; configure relative asset base path if hosted under a repository subpath (`username.github.io/sonicvault/`), and include a SPA redirect fallback for deep links like `/playlist/123`.
- **Netlify / Vercel Hobby Tier:** Instant drag-and-drop or Git-linked static deploys with automatic HTTPS certificates and SPA rewrite rules (`/* -> /index.html` status 200).

### 17.2 Local-Only Personal Mode (Zero Internet Needed)
- Users who prefer never hosting publicly can run the compiled static `dist/` folder directly on their own computer via any local static file server or install it as a desktop PWA from `localhost`, keeping 100% of data on their local machine.

---

## 18. Acceptance Criteria & Verification Checklist

Before declaring the project complete, verify every item below passes without console errors:

### Playback & "No Restrictions" Verification
- [ ] Clicking any song in any view plays that exact song immediately (no forced shuffle).
- [ ] Skipping forward/backward 50+ times in a row works with zero rate-limiting or paywall prompts.
- [ ] Scrubbing to any timestamp (`0%`–`99%`) responds within `150ms` for local/cached tracks.
- [ ] `Repeat Off`, `Repeat All`, and `Repeat One` behave accurately across queue boundaries.
- [ ] `Shuffle` randomizes `activeQueue` while pinning the current track and restores `originalQueue` cleanly when toggled off.
- [ ] Dragging tracks inside the `Up Next` queue updates playback order immediately without interrupting the active track.

### Multi-Source & Offline Verification
- [ ] Importing a mixed folder of `MP3`, `M4A`, `FLAC`, and `WAV` files extracts metadata and cover art without freezing the UI, and skips duplicates on re-import.
- [ ] Clicking `Download for Offline` on an Audius track saves it to `audio_blobs` and marks it `Offline Ready`.
- [ ] Turning on DevTools `Offline` mode (zero network): app loads from Service Worker, all local files and cached Audius tracks play smoothly, cached lyrics display, and online-only tracks show a clear offline indicator without crashing.
- [ ] Pasting a valid YouTube link loads and plays inside Engine B, updates the bottom progress bar, and transitions cleanly back to Engine A on the next local/Audius track.

### Audio FX, Lyrics & Bonus Features Verification
- [ ] Adjusting any of the 5 EQ sliders or switching presets audibly alters Engine A output in real time without audio clicks or distortion.
- [ ] Crossfade (`e.g. 5s`) smoothly overlaps two consecutive Engine A tracks and cleans up old ObjectURLs.
- [ ] Switching to `Slowed + Reverb` alters playback speed and adds smooth spatial reverb.
- [ ] Setting `Point A` and `Point B` loops that exact section accurately until cleared.
- [ ] Synced lyrics highlight line-by-line in time with playback, and clicking any future/past lyric line seeks directly to that timestamp.
- [ ] Sleep timer counts down accurately, fades audio gently during the final 15 seconds, and pauses playback cleanly.

### UX, Accessibility, Security & Zero-Cost Verification
- [ ] Zero advertisements, zero upgrade banners, and zero paid API/backend dependencies exist anywhere in the project.
- [ ] Reloading the browser tab restores the active theme, EQ preset, playlists, queue, current track, and timestamp position.
- [ ] Exporting a JSON backup, clearing IndexedDB, importing the JSON backup, and re-importing the local audio folder restores playlists and play stats cleanly.
- [ ] Desktop (`1440×900`) 4-zone layout and Mobile (`375×812`) bottom-tab + floating mini-player + full-screen sheet render cleanly with zero horizontal overflow.
- [ ] Hardware keyboard media keys (`Play/Pause`, `Next`, `Previous`) control playback via Media Session API.
- [ ] All interactive controls are keyboard reachable (`Tab`/`Shift+Tab`), show visible focus rings, and pass Lighthouse PWA + Accessibility (`≥95`) audits.
