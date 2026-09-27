# 🎬 CINESTREAM NOVA • [OFFICIAL FULL RELEASE v1.5.1]

<div align="center">

![CINESTREAM NOVA](https://img.shields.io/badge/CINESTREAM-FULL_RELEASE_v1.5.1-E50914?style=for-the-badge&logo=netflix&logoColor=white)
![React 19](https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.2.2-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4.17-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![HLS.js](https://img.shields.io/badge/HLS.js-Engine-FF6F00?style=for-the-badge&logo=html5&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Ready-4A90E2?style=for-the-badge&logo=pwa&logoColor=white)
![AdGuard Inside](https://img.shields.io/badge/ADBLOCK-BUILT_IN_NATIVE-00C853?style=for-the-badge&logo=adguard&logoColor=white)
![PLATFORM](https://img.shields.io/badge/PLATFORMS-WEB_•_PWA_•_ANDROID_APK-blue?style=for-the-badge)
![LICENSE](https://img.shields.io/badge/LICENSE-MIT-red?style=for-the-badge)
</div>

<p align="center">
  <b>Cinestream Nova</b> is an ultra-modern, high-performance streaming web application & native Android app built with React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Capacitor, and Supabase. Engineered to deliver a premier movie & series discovery and streaming experience with zero intrusive popups, seamless automated multi-server failovers, real-time Danmaku bullet comments, and serverless P2P Watch Party rooms.
</p>

---

## 🌟 Major Release (v1.5.1) — Universal Server 0 & Multi-Device Live Sync

> **Cinestream v1.5.1** guarantees **Server 0 Direct HLS** universally across every film and series route, and deploys a **Multi-Device Instant Sync Architecture** that forces real-time cache busting and automated updates across all Browsers, PWA clients, and Android APK devices.

---

### 🚀 Key Highlights & New Capabilities in v1.5.1:

#### 1. ⚡ Universal Server 0 Direct HLS Guarantee
- **Pervasive Direct HLS Default**: Server 0 Direct HLS is automatically synthesized and guaranteed across all routes (`/?watch=`, `/?play=`, `/party`, and modal detail triggers), ensuring the primary player option is always pure ad-free direct HLS.
- **Dynamic TMDB Resolution & Fallback**: Automatically resolves TMDB identifiers and metadata for mock or external items, ensuring 100% route compatibility without relying on manual selection.

#### 2. 🔄 Multi-Device Instant Sync & Cache-Busting Pipeline
- **Real-Time Version Watchdog (`/version.json`)**: Actively polls the edge server every 25s, on app startup, and on resume/focus. If a new version is detected, it automatically clears stale caches and refreshes.
- **Dedicated In-App APK Upgrade System**: For native Android APK devices, the app detects new builds and presents an instant 1-tap download prompt directly delivering `Cinestream-v1.5.1.apk`.
- **Aggressive Edge & Browser Cache Busting**: Zero-cache headers (`no-cache, no-store, must-revalidate, max-age=0`) enforced across Vercel edge CDN, index.html, service worker manifests, and binary packages.
- **Synchronized Native Android Assets**: Production web bundles are automatically synchronized into `android/app/src/main/assets/public/` for unified offline and native packaging.

---

## 🌟 Previous Major Release (v1.5.0) — Direct HLS & AdBlock Engine

#### 1. ⚡ Server 0 • Direct HLS Native Engine (Ad-Free & Keyless)
- **Direct HTML5 Playback**: Plays raw master `.m3u8` streams natively in the HTML5 video element without third-party iframe embeds, eliminating all rogue ad scripts, pop-unders, and external player lag.
- **Local Stream Resolver & CORS Proxy**: Built-in streaming proxy engine (`/api/stream/resolve` & `/api/stream/proxy`) that dynamically extracts upstream streams and rewrites playlists for zero-CORS playback.
- **Automated Subtitle Binding**: Automatically searches, downloads, and binds clean Indonesian and English subtitles from public databases with zero API keys required.
- **Vercel Serverless Ready**: Full deployment parity on Vercel using serverless API routes (`api/stream/resolve.ts` & `api/stream/proxy.ts`).

#### 2. 🎯 Dynamic True Stream Resolution Display
- **Real-Time Manifest Inspection**: The player header dynamically detects and renders the stream's true maximum resolution (`1080P FHD`, `720P HD`, `480P SD`, `4K UHD`) parsed directly from HLS level manifests instead of hardcoded labels.
- **Adaptive Bitrate Selector**: Full resolution switcher in the bottom control bar showing active bitrate and quality levels (`Auto (1080p)`, `720p`, `480p`).

#### 3. 🏎️ Enterprise-Grade Buffer Architecture & Watchdog Pipeline
- **Dual-Buffer Memory Architecture**: 60s–120s forward buffer pool + 90s back-buffer for instantaneous reverse scrubbing (rewind 10s at 0ms latency).
- **Self-Healing Buffer Watchdog**: Automatically detects `BUFFER_STALLED_ERROR` and micro-nudges playhead forward (`+0.1s`) to bypass micro timestamp gaps without freezing or showing endless loading spinners.
- **Exponential Backoff Recovery**: Handles transient network drops with smart retries (1s, 2s, 3s) up to 6 times, adapted from Google Shaka Player specifications.
- **Dual-Stage Media Error Recovery**: Primary media recovery followed by automatic audio codec swapping (`swapAudioCodec()`) for stubborn stream decodes.
- **High-Speed Segment Caching**: Stream proxy responses are tagged with `Cache-Control: public, max-age=3600, immutable`, enabling the browser and CDN to cache video chunks in local RAM/disk.

#### 4. 🛡️ Built-in Native AdBlock & AdGuard Engine in Android APK
- **Network-Level Ad Interception (`shouldInterceptRequest`)**: Intercepts and silences requests to known video ad networks (*Adsterra, PropellerAds, PopAds, ExoClick, Monetag, ClickAdu, HilltopAds, Taboola, etc.*) and gambling/slot domains (*slot88, judibola, pragmaticplay, maxwin, gacor*) across **all embed servers (Server 1 to Server 5)**.
- **Silent 0-Byte Response**: Blocked ad requests return clean HTTP 200 empty responses to prevent broken-player crashes.
- **Pop-under & Window Hijack Suppression (`onCreateWindow = false`)**: Disallows third-party embed scripts from spawning popup tabs, new windows, or redirecting to browser apps.
- **Cross-Platform Web Shield**: Injected client-side AdGuard shield in `index.html` sanitizing `window.open` calls across web and PWA browsers.

#### 5. 💬 Subtitle Customization Studio & Local SRT/VTT Drag & Drop
- **Interactive Subtitle Modal**: Dedicated settings drawer to adjust subtitle font size, color palette, background opacity, and text position.
- **Real-Time Millisecond Delay Sync**: Fine-tune subtitle timing (`-5s` to `+5s`) with intuitive delay step buttons.
- **Drag & Drop Local Files**: Simply drag and drop any local `.srt` or `.vtt` file directly onto the video player for instant local subtitle rendering.

#### 6. 📱 Android APK & Smart TV Distribution
- **Synchronized Standalone APK**: One-click download for `Cinestream-v1.5.1.apk` and `Cinestream.apk` with optimized Android WebView runtime.
- **Big Screen & Android TV Ready**: Fully compatible with Android TV, Mi Box, and Smart TVs with native remote control D-pad navigation.

---

## 🌟 About Cinestream Nova

**CINESTREAM NOVA** is a modern, distraction-free web streaming platform engineered to deliver an ultra-premium cinematic experience without disruptive pop-up advertisements. It seamlessly blends a lavish *dark-cinema aesthetic*, editorial typography (*Bebas Neue*, *Plus Jakarta Sans*, *Montserrat*), and fluid micro-interactions powered by *Framer Motion*.

---

## 🚀 Previous Release Features & Highlights

### 1. 💬 Danmaku Floating Timed Comments
- **Real-Time Synchronized Bullet Comments**: Viewers can post timestamped reactions and commentary that fly horizontally across the video canvas in sync with the playback time.
- **Smart Anti-Duplication Engine**: Ensures comments submitted by the user appear instantaneously on-screen exactly once without duplicate lanes or conflicting dot colors.
- **In-Player Quick Toggle**: Easily switch Danmaku visibility on or off anytime via a dedicated HUD button without interrupting video playback.

### 2. 📅 Airing Schedule & Episode Countdown
- **Live Ongoing Broadcast Calendar**: A dedicated airing schedule calendar tracking ongoing TV series, K-dramas, and anime broadcasts.
- **Exact Release Hour & Countdown Badges**: Equipped with precise release timestamps and interactive countdown badges (`EpisodeCountdownBadge`) informing viewers exactly when the next episode drops.

### 3. 🎭 AI CineFinder & Mood Picker
- **Multi-Option Mood Picker**: Recommends varied, handpicked movies and series matching your current vibe (Chill, Thrill, Laugh, Cry, Mind-Bending, etc.) with real title diversity.
- **AI CineFinder**: Natural-language semantic search engine powered by AI that surfaces films based on storyline descriptions or specific thematic prompts.

### 4. 👤 User Profiles & Shareable Public Profile Cards
- **Persona & Cinema Palette Customization**: Choose from diverse emoji personas, monogram initials, and luxurious color themes (*Netflix Crimson, Cyberpunk Neon, Golden Luxury, Emerald Oasis, etc.*).
- **Public Profile Cards (/u/:username)**: Modern profile cards highlighting watch stats, watchlist counts, and completed titles, shareable with 1-click links or QR codes.

---

## ✨ Key Features Overview

| Category | Highlights & Capabilities |
| :--- | :--- |
| **Streaming Engine** | Server 0 Direct HLS (Native HTML5), multi-server automated failover, real-time latency monitoring, dynamic 1080p resolution detection. |
| **Ad Protection** | Built-in native Android AdBlock/AdGuard engine, network interception, pop-under suppression, zero iframe ads on Server 0. |
| **Interactivity & Social** | Danmaku floating timed comments, Serverless P2P Watch Party (WebRTC) with synchronized playback and in-player chat. |
| **Series & Episodes** | Cross-season progression, in-player episode drawer, consolidated series cards in viewing history (*Watched Tab*). |
| **Subtitles** | Auto-fetched Indonesian & English subtitles, subtitle sync offset adjustment, local file drag & drop (.srt / .vtt). |
| **Personalization** | Custom profile personas & color themes, Cloud sync (Supabase), personalized watchlists & history tracking. |
| **Localization & Audio** | 100% Bilingual (English & Indonesian), dynamic auto-translated synopses, synthetic Web Audio API sound effects. |

---

## ⌨️ Keyboard Shortcuts

Enjoy complete playback control directly from your keyboard:

| Key | Player Action |
| :--- | :--- |
| <kbd>Space</kbd> / <kbd>K</kbd> | Play / Pause |
| <kbd>F</kbd> | Toggle Fullscreen |
| <kbd>T</kbd> | Toggle Theater Mode |
| <kbd>M</kbd> | Mute / Unmute Audio |
| <kbd>C</kbd> | Toggle Subtitles / Captions |
| <kbd>S</kbd> | Open Subtitle Settings Modal |
| <kbd>←</kbd> / <kbd>J</kbd> | Rewind 10 Seconds |
| <kbd>→</kbd> / <kbd>L</kbd> | Fast Forward 10 Seconds |
| <kbd>↑</kbd> | Volume Up (+5%) |
| <kbd>↓</kbd> | Volume Down (-5%) |
| <kbd>Shift</kbd> + <kbd>N</kbd> | Next Episode |
| <kbd>Shift</kbd> + <kbd>P</kbd> | Previous Episode |
| <kbd>Esc</kbd> | Exit Fullscreen / Close Dialog Modals |

---

## 🛠️ Technologies & Stack

- **Frontend Core**: [React 19](https://react.dev/) + [TypeScript 6](https://www.typescriptlang.org/)
- **Streaming Engine**: [Hls.js](https://github.com/video-dev/hls.js/) with custom buffer watchdog & ABR
- **Bundler & Tooling**: [Vite 8](https://vitejs.dev/)
- **Styling**: [Tailwind CSS v3](https://tailwindcss.com/) with custom luxury cinema palettes
- **Animation Engine**: [Framer Motion 13](https://www.framer.com/motion/)
- **Iconography**: [Lucide React](https://lucide.dev/)
- **P2P Networking**: [PeerJS](https://peerjs.com/) (WebRTC Data & Media Channels)
- **Backend & Database**: [Supabase](https://supabase.com/) (PostgreSQL, Realtime, Cloud Sync)
- **Mobile & Desktop Wrapper**: [Capacitor 8](https://capacitorjs.com/) + Custom Android Native AdBlocker
- **PWA**: [Vite PWA Plugin](https://vite-pwa-org.netlify.app/) (Workbox Service Worker)
- **Metadata Aggregation**: TMDB API, TVMaze, OMDb
- **Deployment**: [Vercel](https://vercel.com/) with Serverless Functions (`/api/stream/*`)

---

## 📄 License & Disclaimer

Distributed under the **MIT License**.

> **⚠️ Educational Disclaimer:**  
> **CINESTREAM NOVA** is developed as an open-source technical exploration of modern frontend web engineering, WebRTC peer-to-peer interactivity, and digital cinematic interface design. All movie and television metadata are retrieved from publicly accessible open APIs (such as TMDB and TVMaze).
