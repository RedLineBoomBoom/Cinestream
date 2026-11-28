# 🎬 CINESTREAM NOVA • [OFFICIAL FULL RELEASE v1.6.3]

<div align="center">

![CINESTREAM NOVA](https://img.shields.io/badge/CINESTREAM-FULL_RELEASE_v1.6.3-E50914?style=for-the-badge&logo=netflix&logoColor=white)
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
  <b>Cinestream Nova</b> is an ultra-modern, high-performance streaming web application & native Android app built with React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Capacitor, and Supabase. Engineered to deliver an uncompromising cinema & series streaming experience with zero intrusive popups, seamless automated multi-server failovers, real-time Danmaku bullet comments, and serverless P2P Watch Party rooms.
</p>

---

## 🌟 Major Release: v1.6.3 (Latest Full Release)

> **Cinestream v1.6.3** introduces **Server 6 (Vidora Anime Hub)** with authentic original Japanese audio, comprehensive **Server 2 (AutoEmbed Ultra)** subtitle persistence and anti-reset synchronization, the monumental **Grand Crimson & Obsidian Cinema Visual Architecture**, and full **APK v1.6.3 multi-device synchronization**.

---

### 🚀 Key Highlights & New Capabilities in v1.6.3:

#### 1. 🇯🇵 Server 6 • Vidora Anime Hub (Authentic Japanese Audio Default)
- **Dedicated Anime Streaming Engine**: Integrates Server 6 (Vidora Anime Hub), automatically prioritized as the default primary player for all Anime titles.
- **Original Japanese Dubbing**: Prioritizes authentic original Japanese voice acting (preventing unwanted English or foreign audio dubs), paired with complete, responsive multi-language subtitles.
- **Smart Failover Resilience**: Intelligently falls back to secondary anime-capable mirrors if needed without losing episode progression.

#### 2. 🇮🇩 Server 2 • AutoEmbed Ultra Subtitle Fix & Anti-Reset Guard
- **ISO 639-2 3-Letter Code Standardization (`ind`)**: Normalizes subtitle language signals to the standard 3-letter format (`ind` for Indonesian, `eng` for English), resolving previous dropdown element mismatches where choices defaulted back to English.
- **Sync Timer Override Suppression**: Automatically halts postMessage background synchronization timers as soon as the user selects a subtitle, guaranteeing choices **never get forcibly overwritten or reverted during playback**.
- **Persistent `STORAGE_SET` Synchronization**: Actively captures subtitle selection events from Server 2's iframe and persists them to `localStorage`, preserving preferences across movies, series, and episode changes.
- **Clean URL Parameter Matrix**: Sanitizes embed query strings, eliminating parameter bloat that previously triggered HTTP 400 `{"error":"bad path"}` on backend player endpoints.

#### 3. 🛡️ Smart Embed Scroll-Through Guard
- **Anti Mouse/Trackpad Pointer Trap**: Eliminates wheel and trackpad scroll-trapping over third-party iframe embed players (Servers 1 through 6) during vertical page navigation.
- **Dynamic Pointer-Events Passthrough**: Temporarily activates a transparent passthrough layer while the page is actively scrolling, immediately restoring full interactive control once movement stops.

#### 4. 👑 Critics' Choice Masterpiece Vault (★ 8.0+)
- **Interactive 2-Zone Homepage Showcase**: A curated homepage showcase presenting the 5 highest-rated cinematic masterpieces (★ 8.0 and above) from the TMDB catalog.
- **Guaranteed 0% Duplicate Titles**: Smart title exclusion filtering ensures complete distinction with zero overlap against the Top 10 Global Podium.

#### 5. 🏆 Monumental Top 10 Global Podium with Mouse Drag & Touch Gestures
- **Colossal 3D Metallic Gold Numerals**: Displays the day's top 10 trending movies and series alongside monumental 3D metallic numerals standing next to poster cards.
- **Click-and-Drag Mouse & Touch Swiping**: Full support for click-and-drag scrubbing on PC desktops and smooth horizontal flick gestures on mobile touchscreens.
- **Two-Digit Rank 10 Glyph Optimization**: Expanded typographic glyph padding ensures the two-digit numeral `10` is never cut off on any viewport.

#### 6. 🎨 Grand Crimson & Obsidian Cinema Architecture
- **Obsidian Noir Canvas (`#07080c`)**: Deep, distraction-free cinematic backdrop enhanced with layered atmospheric ambient glows.
- **Signature Crimson Red Accents (`#E50914`)**: Vibrant red accents across primary action buttons, playback scrubbers, and live status badges.
- **Prestigious Editorial Typography**: Harmonic blend of *Bebas Neue*, *Playfair Display*, and *Plus Jakarta Sans*.
- **Symmetric Centered Floating Capsule Navbar**: Glassmorphic header capsule positioned symmetrically in the screen center without redundant search triggers.
- **Centered One-by-One Mobile Carousels**: *Continue Watching* and *Critics' Choice* cards on smartphones snap cleanly to center viewports without cut-off borders.

#### 7. 📱 APK v1.6.3 Binary Synchronization & In-App Upgrade Pipeline
- **Official `Cinestream-v1.6.3.apk` Release**: Packaged and synchronized standalone Android APK binary in both the public root and edge distribution networks.
- **Real-Time Edge Version Watchdog (`version.json`)**: Android APK and PWA clients automatically detect version `1.6.3` availability and deliver an instant 1-tap download prompt.

---

## 🌟 Previous Releases & Changelog

### Version v1.6.2 (October 3, 2026)
- **Split-Part Season Normalization & H+1 WIB Airing Gate**: Standardized Season & Part labels for multi-part releases (such as *Money Heist*, *Lupin*) alongside accurate Western Indonesian Time (WIB) broadcast countdowns.
- **Cinema-Grade Center Play/Pause Ripple**: Glassmorphic center play/pause badge with outward radiating aura ripples upon player clicks on desktop browsers.
- **Persistent Fullscreen Across Episode Transitions**: Advancing to next or previous series episodes now seamlessly retains fullscreen mode without collapsing to standard viewports.
- **Server 5 Upgraded to High-Speed VidLink Pro**: Faster stream initialization and enhanced Indonesian subtitle reliability.

### Version v1.6.0 (September 30, 2026)
- **Hardware Audio Booster up to 300% & Dialogue Clarity**: Built-in Web Audio API Dynamics Compressor and gain booster enabling volume amplification up to 300% alongside a Dialogue Clarity mode for crisp vocal frequencies.
- **Real-Time Timed Danmaku Floating Comments**: Viewers can post and toggle timestamp-synchronized floating bullet comments across the video canvas with anti-collision lane scheduling.
- **Sleep Timer & End-of-Episode Pause**: Dedicated Sleep Timer (15m, 30m, 45m, 60m, or End of Episode) that automatically pauses playback cleanly.
- **Cinemascope Widescreen 1080p & 4K Resolution Mapping**: Accurately maps widescreen cropped cinema dimensions (such as 1920×800, 1920×804, and 3840×1600) to 1080p FHD and 4K UHD in the quality menu.
- **Mobile Touch Controls & Double-Tap Fullscreen**: Double-tapping the player on mobile devices toggles fullscreen, while single taps smoothly reveal controls without accidental pauses.

### Version v1.5.1 (September 24, 2026)
- **Universal Server 0 Direct HLS Guarantee**: Automatic synthesis of Server 0 across all movie, series, and watch party routes.
- **Multi-Device Instant Sync Watchdog**: Background version polling every 25 seconds for automated cache-busting and update deployment.

### Version v1.5.0 (September 18, 2026)
- **Server 0 Direct HTML5 HLS Engine**: Raw `.m3u8` master playback natively in the HTML5 video element (100% ad-free without third-party iframe overlays).
- **Dual-Buffer Memory Architecture**: 60s–120s forward buffer pool + 90s back-buffer for instantaneous reverse scrubbing (rewind 10s at 0ms latency).
- **Self-Healing Buffer Watchdog**: Automated `BUFFER_STALLED_ERROR` detection and playhead micro-nudging (`+0.1s`).
- **Native Android AdBlocker (AdGuard Engine)**: Network-level interception (`shouldInterceptRequest`) suppressing video ad networks and gambling domains across all Android APK webviews.
- **Serverless P2P Watch Party (WebRTC)**: Real-time synchronized playback, live chat, and floating emoji reactions powered by WebRTC.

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
- **Styling & Theme**: [Tailwind CSS v3](https://tailwindcss.com/) with custom *Obsidian Noir* & *Crimson Red* palettes
- **Animation Engine**: [Framer Motion 13](https://www.framer.com/motion/)
- **Audio Processing**: Web Audio API (*DynamicsCompressorNode*, *GainNode*)
- **Iconography**: [Lucide React](https://lucide.dev/)
- **P2P Networking**: [PeerJS](https://peerjs.com/) (WebRTC Data & Media Channels)
- **Backend & Cloud Sync**: [Supabase](https://supabase.com/) (PostgreSQL & Realtime)
- **Mobile Packaging**: [Capacitor 8](https://capacitorjs.com/) + Custom Native Java AdBlocker
- **PWA Service Worker**: [Vite PWA Plugin](https://vite-pwa-org.netlify.app/) (Workbox Caching Engine)
- **Metadata Discovery**: TMDB API, TVMaze, OMDb
- **Hosting & Edge Delivery**: [Vercel](https://vercel.com/) Edge Network

---

## 📱 Android App (APK) Distribution

The official Cinestream Nova standalone application for Android smartphones, tablets, and Smart TVs is available at:
- **Download Hub**: [cinestream-nova.vercel.app/app](https://cinestream-nova.vercel.app/app)
- **Direct Download v1.6.3**: [Cinestream-v1.6.3.apk](https://cinestream-nova.vercel.app/Cinestream-v1.6.3.apk)
- **Canonical Download**: [Cinestream.apk](https://cinestream-nova.vercel.app/Cinestream.apk)

---

## 📄 License & Legal Disclaimer

Distributed under the **MIT License**.

> **⚠️ Educational Disclaimer:**  
> **CINESTREAM NOVA** is developed solely as an educational open-source technical exploration of modern frontend web engineering, WebRTC peer-to-peer streaming interactivity, Web Audio DSP, and digital cinematic interface design. All movie and television metadata are retrieved from publicly accessible open APIs (TMDB and TVMaze).
