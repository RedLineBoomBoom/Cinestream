# 🌌 CINESTREAM NOVA • [OFFICIAL FULL RELEASE v1.6.6]

<div align="center">

![CINESTREAM NOVA](https://img.shields.io/badge/CINESTREAM_NOVA-FULL_RELEASE_v1.6.6-0EA5E9?style=for-the-badge&logo=vercel&logoColor=white)
![React 19](https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.2.2-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4.17-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![HLS.js](https://img.shields.io/badge/HLS.js-Engine-FF6F00?style=for-the-badge&logo=html5&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Ready-4A90E2?style=for-the-badge&logo=pwa&logoColor=white)
![AdGuard Inside](https://img.shields.io/badge/ADBLOCK-BUILT_IN_NATIVE-00C853?style=for-the-badge&logo=adguard&logoColor=white)
![PLATFORMS](https://img.shields.io/badge/PLATFORMS-WEB_•_PWA_•_ANDROID_APK-blue?style=for-the-badge)
![LICENSE](https://img.shields.io/badge/LICENSE-MIT-red?style=for-the-badge)
</div>

<p align="center">
  <b>Cinestream Nova</b> is an ultra-modern, high-performance streaming web application & native Android app built with React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Capacitor, and Supabase. Engineered to deliver an uncompromising cinema, series & anime streaming experience with zero intrusive popups, multi-server failover, 32+ official streaming network hubs, strict cloud account isolation, real-time Danmaku comments, and serverless P2P Watch Party rooms.
</p>

---

## 🌟 Major Release: v1.6.6 (Latest Full Release — December 9, 2026)

> **Cinestream Nova v1.6.6** unveils a complete visual **Rebranding to Cinestream Nova**—replacing the legacy red-white identity with a signature **Aurora Cyan → Electric Azure → Cosmic Indigo** design system, custom **Play-Prism & Nova Star** logo, synchronized **installed PWA & Android APK launcher/splash icons**, and critical playback reliability fixes across **Server 7 VidCore**, **Continue Watching**, **Fullscreen Auto-Next**, and **Open in Full Tab**.

### ✨ What's New & Fixed in v1.6.6

#### 1. 🌌 Official Cinestream Nova Rebranding (`AURORA • STREAMING`)
- **Distinct Brand Identity & Logo**: Rebranded across the entire app as **Cinestream Nova** featuring a bespoke **Play-Prism & Nova Star** SVG emblem (`#67E8F9` → `#0EA5E9` → `#818CF8`) with zero visual resemblance to generic red streaming clones.
- **Aurora Cyan-Indigo Palette Overhaul**: Replaced legacy Crimson/Red theme tokens, glowing badges, player ambient auras, navigation highlights, Top 10 podium accents, buttons, and modals with the cohesive `#070B14` Cosmic Obsidian canvas and `#22D3EE` / `#0EA5E9` / `#6366F1` Aurora spectrum.

#### 2. 📱 Synchronized Installed App Icons (PWA + Android APK + Splash Screens)
- **Cache-Busted PWA App Icons**: Updated `index.html` and the Web App Manifest (`vite.config.ts`) to serve fresh Cinestream Nova icon paths (`nova-favicon.svg`, `nova-icon-192.png`, `nova-icon-512.png`, `nova-icon-maskable-512.png`, `nova-apple-touch-icon.png`) so newly installed Desktop, iOS, and Android PWAs immediately display the Nova emblem.
- **Native Android APK Launcher & Splash Injection**: Upgraded `scripts/update-apk-assets.ps1` to replace all `mipmap-*-v4` adaptive/legacy launcher icons (`ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground`) and 11 density/orientation Cosmic Nova `splash.png` screens directly inside `Cinestream.apk` and `Cinestream-v1.6.6.apk`.

#### 3. 🛠️ Critical Playback, Resume & Catalog Fixes
- **Server 7 (VidCore) ISO-639 Subtitle Fix**: Normalized VidCore subtitle query parameters (`defaultSub` / `sub`) to standard 2-letter ISO-639-1 codes (`id`, `en`) matching the `vidcore.io` API specification so subtitles load reliably on movies and series.
- **Accurate "Continue Watching" Episode Resume**: Fixed history resolution when resuming a series so clicking **Continue Watching** opens the exact last-watched **Season, Episode, and Timestamp** instead of reverting to Episode 1.
- **Persistent Fullscreen Across Auto-Next**: Preserved active Fullscreen state across automatic next-episode transitions so binge sessions never drop out of fullscreen between episodes.
- **Fixed "Open in Full Tab" Button**: Resolved broken external player launch handling on *"Buka Episode di Tab Penuh"* so it reliably opens the active server embed cleanly in a new tab.
- **Canonical Original Titles Guard**: Prevented TMDB/localized metadata overrides from replacing original titles and posters across detail cards and watch views.

---

## 🚀 Previous Release: v1.6.5 (December 2, 2026) — Networks Hub & BL/GL Discovery

> **Cinestream v1.6.5** introduced the **Networks Discovery Tab** featuring **32 official streaming platforms & broadcasters**, dedicated **Boys Love (BL)** and **Girls Love (GL)** strict discovery categories inside Advanced Search, **immutable original titles & posters** across UI language switches, and **Server 7 VidCore**.

#### 1. 📺 Dedicated `Networks` Discovery Tab (32 Official Platforms)
- **Complete 32-Platform Directory**: Browse curated tiles using **genuine official TMDB brand logos** for:
  - **Global & Western**: Netflix, HBO Max, Prime Video, Disney+, Apple TV+, NBC, Paramount+, BBC, FOX, Peacock, CBS, YouTube, Showtime, STARZ, Sky, Channel 4.
  - **Anime & Animation**: Crunchyroll, bilibili, TV Tokyo, Fuji TV, Cartoon Network.
  - **Korean Networks (K-Drama)**: tvN, SBS, MBC, KBS, JTBC, TVING, Wavve.
  - **Asian / Chinese Hubs**: Tencent Video, iQIYI, Youku, Mango TV.
- **Unified Multi-Format Discovery**: Queries both TMDB TV Networks (`with_networks`) and Watch Providers (`with_watch_providers`) so each platform surfaces **Movies, TV Series, and Anime** released on it.
- **Granular Platform Sorting & Filtering**: Filter each network's library by Media Type (`All`, `Movies`, `TV Series`, `Anime`), Genre, Release Year, Minimum Rating (`★ 6.0+` to `★ 8.5+`), live title search, and sort by Popularity, Latest Release, Highest Rating, or Title (`A-Z`), with **Load More** pagination.
- **Responsive Quick Platform Switcher**: Wrapped quick-switch chips and an all-32 platform dropdown selector in the platform header prevent horizontal label clipping on any viewport.

#### 2. 💙💖 Dedicated `Boys Love (BL)` & `Girls Love (GL)` Categories
- **Strict Genre & 1-Click Presets**: Added `💙 Boys Love (BL)` and `💖 Girls Love (GL)` filters and quick presets in **Advanced Search** (`/advanced-search`).
- **Verified TMDB Keyword Enforcement**: Filters `/discover/movie` and `/discover/tv` (plus keyword-verified `/search/multi` checks) strictly using verified TMDB BL/GL/Yaoi/Yuri/Shoujo-ai keyword sets and local catalog guards so **only** genuine BL and GL movies, series, and anime are displayed.

#### 3. 🌐 Immutable Original Titles & Posters Across Languages
- **Zero Unwanted Title Translation**: Switching website UI language (`ID` ↔ `EN`) no longer rewrites foreign movie/series/anime titles into Indonesian translations (e.g., *The Lord of the Rings: The Rings of Power* stays original rather than becoming *Cincin Kekuasaan*) or swaps foreign posters to Indonesian-localized posters.
- **Localized Synopses Kept Intact**: Indonesian titles retain their authentic Indonesian titles, while synopses and interface controls continue adapting seamlessly to `ID` or `EN`.

#### 4. 🎬 Server 7 • VidCore Ultra (`vidcore.io`)
- **Expanded 8-Server Architecture (`S0`–`S7`)**: Integrated VidCore via its active `vidcore.io` endpoint as **Server 7 • VidCore Ultra (`4K HDR & Multi-Sub`)** across Movies, TV Series, Smart Failover Resolver, and Admin Stream Tester.

---

## 🛡️ Previous Release: v1.6.4 (November 30, 2026) — Auth, Account Isolation & Guest Lock

#### 1. 🔒 Per-User Cloud Data Isolation & Profile Metadata Integrity
- **User-Scoped Watchlist & History**: Scoped all local persistence (`cinestream_watchlist_<userId>`) and Supabase sync states strictly to the authenticated user ID, completely preventing watchlist, watch history, continue watching, or watched status from bleeding between users or admin accounts on shared devices.
- **Signup Avatar & Palette Preservation**: Preserved user-chosen `avatar_type`, `emoji`, `initials`, and `theme_palette` from Supabase signup metadata without falling back to default popcorn icons.

#### 2. 👤 Clean & Locked Guest Mode
- **No Auto-Generated Guest Identities**: Unauthenticated visitors strictly appear as clean **Guest / Tamu** with no random generated persona names (`VELOXSTREAMER #...`) or `@username` handles.
- **Guest Edit Lock**: Hid profile customization controls (pencil edit button, Shuffle button, Share card actions, and Customize Avatar tab) and guarded context/modal mutations for unauthenticated users.

#### 3. 🔐 Security, Username Rules & Access Controls
- **Real-Time Username Validation & Admin Keyword Protection**: Live debounced uniqueness checking against Supabase `profiles`, preventing duplicate handles and reserving `admin` keywords exclusively for verified administrators.
- **Unlimited Admin Username Changes**: Verified admins bypass the 30-day username change cooldown, while standard members retain monthly cooldown protection.
- **Mandatory Login Gate for 18+ Adult Anime**: Opening Ecchi or Hentai anime pages requires active authentication; dismissing the sign-in modal cleanly exits back to the homepage (`/`).
- **Email Confirmation Workflow & Auth UI Polish**: Added an interactive *"Check Your Inbox"* email verification screen with resend cooldown timers and clear messaging for Supabase mail rate limits, plus aligned registration fields and interactive Terms of Service / Privacy Policy links.

---

## 📜 Earlier Releases & Changelog

### Version v1.6.3 (November 28, 2026)
- **🇯🇵 Server 6 • Vidora Anime Hub**: Dedicated anime streaming route prioritizing authentic Japanese voice tracks and responsive multi-language subtitles.
- **🇮🇩 Server 2 • AutoEmbed Ultra Subtitle Persistence**: Standardized Indonesian ISO code (`ind`), added sync-timer suppression after manual subtitle selection, persisted `STORAGE_SET` preferences, and sanitized embed URLs.
- **🛡️ Smart Embed Scroll-Through Guard**: Eliminated mouse-wheel and trackpad scroll trapping over third-party iframe embeds (`S1`–`S6`).
- **👑 Critics' Choice Masterpiece Vault (`★ 8.0+`)**: 2-zone interactive homepage showcase highlighting 5 top-rated masterpieces with 0% overlap against the Top 10 Global Podium.
- **🏆 Monumental Top 10 Global Podium**: 3D metallic gold rank numerals with mouse click-and-drag, touch swipe gestures, and widened glyph spacing for double-digit rank `10`.
- **🎨 Grand Crimson & Obsidian Cinema Architecture**: `#07080c` Obsidian Noir canvas, `#E50914` Crimson accents, Bebas Neue + Playfair Display typography, symmetric centered glass capsule navbar, and centered mobile carousels.

### Version v1.6.2 (October 3, 2026)
- **Split-Part Season Normalization & H+1 WIB Airing Gate**: Standardized Season & Part labels alongside Western Indonesian Time (WIB) countdowns.
- **Cinema-Grade Center Play/Pause Ripple & Persistent Fullscreen**: Preserved fullscreen cleanly across episode transitions with smooth play/pause ripple indicators.
- **Server 5 Upgraded to VidLink Pro**: Faster initialization and enhanced Indonesian subtitle reliability.

### Version v1.6.0 (September 30, 2026)
- **Hardware Audio Booster (up to 300%) & Dialogue Clarity**: Web Audio API Dynamics Compressor & GainNode vocal enhancement.
- **Real-Time Timed Danmaku Floating Comments**: Timestamp-synchronized floating bullet comments with anti-collision lane scheduling.
- **Sleep Timer & Cinemascope Resolution Mapping**: Timed pause controls (`15m`–`60m` or End of Episode) and accurate `1080p`/`4K` detection for ultrawide `21:9` aspect ratios.
- **Mobile Double-Tap Fullscreen & Touch Controls**: Refined touch ergonomics without accidental play/pause toggles.

### Version v1.5.0 – v1.5.1 (September 18–24, 2026)
- **Server 0 Direct HTML5 HLS Engine**: Ad-free `.m3u8` native streaming with dual-buffer memory pool, self-healing buffer watchdog, and universal multi-device update polling (`version.json`).
- **Native Android AdBlocker (AdGuard Engine)**: WebView-level `shouldInterceptRequest` ad/popup suppression inside the Android APK.
- **Serverless P2P Watch Party (WebRTC)**: Synchronized multi-viewer playback, live chat, and emoji reactions powered by PeerJS & Supabase Realtime.

---

## 🗺️ Streaming Server Matrix

| Server | Server Identifier | Core Architecture & Streaming Capabilities | Status |
| :---: | :--- | :--- | :---: |
| **S0** | **Direct HLS Native** | Native HTML5 master `.m3u8` playback, ad-free, True 1080p, instant buffer, auto-subtitles *(Temporary maintenance mode)* | Standby |
| **S1** | **VidSrc Prime** | High-speed primary mirror for popular Hollywood movies and global television series | Active |
| **S2** | **AutoEmbed Ultra** | Anti-Stutter HD mirror with persistent multi-language subtitles via standard ISO `ind` | Active |
| **S3** | **2Embed Super** | Reliable fallback mirror with expansive world cinema and classic library coverage | Active |
| **S4** | **MultiStream HD** | Flexible multi-source streaming routes tailored for serialized TV broadcasts | Active |
| **S5** | **VidLink Pro (ID Cinema)** | Optimized route dedicated to Indonesian cinema, Asian drama, and local subtitles | Active |
| **S6** | **Vidora Anime Hub** | Dedicated Anime hub with **Original Japanese Audio (Authentic Dub)** & rich subtitles | **Primary (Anime)** |
| **S7** | **VidCore Ultra (`vidcore.io`)** | Next-gen adaptive HLS mirror (`4K / 1080p HDR`) with Aurora Cyan UI theme & ISO-639 multi-subtitles | Active |

---

## ⌨️ Keyboard Shortcuts

Enjoy full playback navigation directly from your physical keyboard:

| Key | Player Action |
| :--- | :--- |
| <kbd>Space</kbd> / <kbd>K</kbd> | Play / Pause |
| <kbd>F</kbd> | Toggle Fullscreen |
| <kbd>T</kbd> | Toggle Theater Mode |
| <kbd>M</kbd> | Mute / Unmute Audio |
| <kbd>C</kbd> | Toggle Subtitles / Closed Captions |
| <kbd>S</kbd> | Open Custom Subtitle Studio Modal |
| <kbd>←</kbd> / <kbd>J</kbd> | Rewind 10 Seconds |
| <kbd>→</kbd> / <kbd>L</kbd> | Fast Forward 10 Seconds |
| <kbd>↑</kbd> | Volume Up (+5%) |
| <kbd>↓</kbd> | Volume Down (-5%) |
| <kbd>Shift</kbd> + <kbd>N</kbd> | Next Episode |
| <kbd>Shift</kbd> + <kbd>P</kbd> | Previous Episode |
| <kbd>Esc</kbd> | Exit Fullscreen / Close Dialogs |

---

## 🛠️ Technology Stack & Dependencies

- **Frontend Core**: [React 19](https://react.dev/) + [TypeScript 6](https://www.typescriptlang.org/)
- **Streaming Engine**: [Hls.js](https://github.com/video-dev/hls.js/) with Custom Buffer Watchdog & ABR
- **Build Engine & Tooling**: [Vite 8](https://vitejs.dev/) + [Rolldown](https://rolldown.rs/)
- **Styling & Theme**: [Tailwind CSS v3](https://tailwindcss.com/) with custom *Cosmic Obsidian* & *Aurora Cyan-Indigo* palettes
- **Animation Engine**: [Framer Motion 13](https://www.framer.com/motion/)
- **Audio Processing**: Web Audio API (*DynamicsCompressorNode*, *GainNode*)
- **Iconography**: [Lucide React](https://lucide.dev/)
- **P2P Networking**: [PeerJS](https://peerjs.com/) (WebRTC Data & Media Channels)
- **Backend & Cloud Sync**: [Supabase](https://supabase.com/) (PostgreSQL, Auth & Realtime)
- **Mobile Packaging**: [Capacitor 8](https://capacitorjs.com/) + Custom Native Java AdBlocker
- **PWA Service Worker**: [Vite PWA Plugin](https://vite-pwa-org.netlify.app/) (Workbox Caching Engine)
- **Metadata Discovery**: TMDB API (Discover, Networks, Watch Providers & Keywords), TVMaze, OMDb
- **Hosting & Edge Delivery**: [Vercel](https://vercel.com/) Edge Network

---

## 📱 Android App (APK) Distribution

The official Cinestream Nova standalone application for Android smartphones, tablets, and Smart TVs is available at:
- **Download Hub**: [cinestream-nova.vercel.app/app](https://cinestream-nova.vercel.app/app)
- **Direct Download v1.6.6**: [Cinestream-v1.6.6.apk](https://cinestream-nova.vercel.app/Cinestream-v1.6.6.apk)
- **Canonical Download**: [Cinestream.apk](https://cinestream-nova.vercel.app/Cinestream.apk)

---

## 📄 License & Legal Disclaimer

Distributed under the **MIT License**.

> **⚠️ Educational Disclaimer:**  
> **CINESTREAM NOVA** is developed solely as an educational open-source technical exploration of modern frontend web engineering, WebRTC peer-to-peer streaming interactivity, Web Audio DSP, and digital cinematic interface design. All movie and television metadata are retrieved from publicly accessible open APIs (TMDB and TVMaze).
