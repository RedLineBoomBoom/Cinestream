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
![PLATFORM](https://img.shields.io/badge/PLATFORMS-WEB_•_PWA_•_ANDROID_APK-blue?style=for-the-badge)
![LICENSE](https://img.shields.io/badge/LICENSE-MIT-red?style=for-the-badge)
</div>

<p align="center">
  <b>Cinestream Nova</b> is an ultra-modern, high-performance streaming web application & native Android app built with React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Capacitor, and Supabase. Engineered to deliver an uncompromising cinema & series streaming experience with zero intrusive popups, seamless automated multi-server failovers, real-time Danmaku bullet comments, and serverless P2P Watch Party rooms.
</p>

---

## 🌟 Major Release: v1.6.3 (Latest Full Release)

> **Cinestream v1.6.3** delivers **Server 6 (Vidora Anime Hub)** with authentic original Japanese audio, complete **Server 2 (AutoEmbed Ultra)** subtitle persistence & anti-reset synchronization, the monumental **Grand Crimson & Obsidian Cinema Architecture**, and full **APK v1.6.3 multi-device synchronization**.

---

### 🚀 Semua Pembaruan & Fitur Baru di v1.6.3:

#### 1. 🇯🇵 Server 6 • Vidora Anime Hub (Audio Asli Jepang)
- **Default Dedicated Anime Hub**: Menambahkan Server 6 (Vidora Anime Hub) yang secara otomatis dikhususkan untuk semua judul Anime.
- **Dubbing Original Jepang**: Memprioritaskan audio asli bahasa Jepang (bukan dubbing bahasa Inggris atau bahasa asing yang tidak diinginkan), lengkap dengan subtitle multi-bahasa yang responsif dan lancar.
- **Failover Cadangan Otomatis**: Jika tayangan anime memerlukan cadangan, sistem secara cerdas tetap mengarahkan ke server pendukung tanpa kehilangan konteks episode.

#### 2. 🇮🇩 Server 2 • AutoEmbed Ultra Subtitle Fix & Anti-Reset Guard
- **Standarisasi Kode ISO 3-Huruf (`ind`)**: Menyesuaikan pengiriman kode bahasa ke format ISO 639-2 (`ind` untuk Indonesia, `eng` untuk Inggris), menghentikan kegagalan pencocokan elemen dropdown yang sebelumnya membuat player membatalkan pilihan.
- **Pemberhentian Timer Penimpa Otomatis**: Begitu pengguna memilih subtitle di dalam pemutar, timer sinkronisasi otomatis langsung dihentikan sehingga pilihan subtitle pengguna **tidak akan pernah lagi tertimpa atau mental kembali ke bahasa Inggris**.
- **Sinkronisasi Sinyal `STORAGE_SET` ke `localStorage`**: Mendengarkan event perubahan subtitle dari iframe Server 2 dan menyimpannya secara persisten sehingga preferensi tetap terjaga saat berpindah film, serial, maupun episode.
- **Pembersihan Query String URL**: Membersihkan URL embed Server 2 dari puluhan parameter berlebih yang sebelumnya memicu error HTTP 400 `{"error":"bad path"}` pada backend `va_src.php`.

#### 3. 🛡️ Smart Embed Scroll-Through Guard
- **Anti Mouse/Trackpad Trap**: Menyelesaikan masalah kursor mouse atau trackpad yang sering "tersangkut" di dalam iframe video player pihak ketiga (S1 hingga S6) saat pengguna sedang menggulir halaman ke atas atau ke bawah.
- **Pointer-Events Passthrough Cerdas**: Mengaktifkan lapisan passthrough transparan secara dinamis selama halaman digulir dan mengembalikannya ke interaktif penuh saat kursor berhenti.

#### 4. 👑 Panggung 5 Mahakarya Pilihan Kritikus (★ 8.0+)
- **Kurasi 2-Zona Interaktif di Beranda**: Panggung sorotan interaktif yang menampilkan 5 film/serial berating tertinggi (★ 8.0 ke atas) dari katalog TMDB.
- **Jaminan 0% Duplikasi Judul**: Sistem filter cerdas yang secara ketat memastikan tidak ada satupun judul yang bertabrakan atau ganda dengan deretan Podium Top 10 Dunia.

#### 5. 🏆 Monumental Top 10 Global Podium dengan Gestur Sentuh & Mouse
- **Angka 3D Metallic Gold Raksasa**: Menampilkan deretan 10 film & serial terpopuler hari ini dengan tipografi angka 3D monumental yang berdiri megah di samping kartu poster.
- **Dukungan Klik-Tahan-Geser (Mouse Drag) & Sentuh**: Mendukung navigasi geser bebas menggunakan mouse di desktop serta usapan layar sentuh halus di smartphone/tablet.
- **Perbaikan Glif Angka 10**: Memperluas padding glif angka 3D dua digit sehingga angka `10` tidak pernah terpotong pada resolusi layar apa pun.

#### 6. 🎨 Arsitektur Visual Grand Crimson & Obsidian Cinema
- **Kanvas Obsidian Noir (`#07080c`)**: Latar belakang hitam pekat sinematik dengan pantulan cahaya halus (*ambient glow*) bertingkat.
- **Aksen Khas Crimson Red (`#E50914`)**: Garis aksen merah menyala khas bioskop premium pada tombol, indikator pemutaran, dan lencana status.
- **Tipografi Editorial Bergengsi**: Perpaduan tipografi *Bebas Neue*, *Playfair Display*, dan *Plus Jakarta Sans*.
- **Navbar Kapsul Mengambang Simetris**: Header kaca transparan (*glassmorphic*) terpusat simetris di tengah layar tanpa tombol pencarian ganda.
- **Carousel Mobile Terpusat (One-by-One Snap)**: Kartu *Lanjutkan Menonton* dan *Pilihan Kritikus* di smartphone terkunci rapi di tengah layar saat digeser satu per satu.

#### 7. 📱 Sinkronisasi Binary APK v1.6.3 & In-App Upgrade Pipeline
- **Rilis APK Resmi `Cinestream-v1.6.3.apk`**: Binary APK Android mandiri resmi yang diperbarui dan disinkronkan langsung di folder publik dan server Vercel.
- **Deteksi Versi Real-Time (`version.json`)**: Aplikasi Android dan PWA secara otomatis mendeteksi ketersediaan versi `1.6.3` dan menyajikan notifikasi 1-klik unduh langsung.

---

## 🌟 Riwayat Rilis Sebelumnya

### Versi v1.6.2 (3 Oktober 2026)
- **Normalisasi Musim Split-Part & Rilis H+1 WIB**: Serial dengan sistem pembagian bagian (seperti *Money Heist*, *Lupin*) menampilkan label standar dan perhitungan jadwal tayang akurat Waktu Indonesia Barat.
- **Animasi Ripple Play/Pause Sinematik**: Indikator aura kaca melingkar di tengah layar saat video diklik untuk jeda atau lanjut di desktop.
- **Layar Penuh Persisten Antar Episode**: Berpindah episode berikutnya/sebelumnya tetap mempertahankan mode layar penuh (*fullscreen*) tanpa keluar ke halaman biasa.
- **Pembaruan Server 5 ke VidLink Pro**: Peningkatan performa pemuatan video dan kestabilan subtitle Bahasa Indonesia.

### Versi v1.6.0 (30 September 2026)
- **Penguat Suara Hardware hingga 300% & Kejernihan Dialog**: Web Audio API Dynamics Compressor dan penguat gain untuk meningkatkan volume hingga 300% serta mode *Dialogue Clarity* untuk memperjelas vokal aktor.
- **Danmaku Floating Timed Comments**: Penonton dapat mengirim komentar melayang yang tersinkronisasi tepat pada detik adegan video dengan anti-tabrakan jalur otomatis.
- **Sleep Timer (Pengatur Waktu Tidur)**: Pilihan jeda otomatis (15m, 30m, 45m, 60m, atau akhir episode).
- **Deteksi Resolusi Layar Lebar Cinemascope**: Memetakan dimensi 1920×800, 1920×804, dan 3840×1600 secara akurat sebagai 1080p FHD dan 4K UHD.
- **Kontrol Sentuh Mobile Double-Tap**: Ketuk dua kali untuk masuk/keluar layar penuh di ponsel.

### Versi v1.5.1 (24 September 2026)
- **Jaminan Universal Server 0 Direct HLS**: Sintesis otomatis Server 0 di seluruh rute film dan serial TV.
- **Multi-Device Instant Sync Watchdog**: Pemindaian berkala versi aplikasi di latar belakang untuk membersihkan cache usang.

### Versi v1.5.0 (18 September 2026)
- **Server 0 Direct HTML5 HLS Engine**: Pemutar master `.m3u8` murni tanpa iframe pihak ketiga (100% bebas iklan dan popup).
- **Dual-Buffer Memory Architecture**: Buffer maju 60–120 detik + buffer mundur 90 detik untuk lompatan instan (rewind 0ms).
- **Self-Healing Buffer Watchdog**: Deteksi otomatis `BUFFER_STALLED_ERROR` dan micro-nudge playback (`+0.1s`).
- **Native Android AdBlocker (AdGuard Engine)**: Penangkapan level jaringan (`shouldInterceptRequest`) terhadap domain iklan dan judi slot di APK Android.
- **Watch Party P2P Serverless (WebRTC)**: Ruang nonton bareng teman dengan sinkronisasi menit video, obrolan langsung, dan emoji terbang.

---

## 🗺️ Matriks Server Streaming Cinestream

| Server | Nama Server | Karakteristik & Keunggulan Utama | Status Default |
| :---: | :--- | :--- | :---: |
| **S0** | **Direct HLS Native** | Pemutar HTML5 langsung bebas iklan, True 1080p, buffer instan, Sub Indo otomatis *(Mode pemeliharaan sementara)* | Siaga |
| **S1** | **VidSrc Prime** | Server mirror tercepat untuk film Hollywood dan serial barat populer | Aktif |
| **S2** | **AutoEmbed Ultra** | Mirror stabil Anti-Macet HD dengan dukungan Sub Indo ISO `ind` via tombol CC player | Aktif |
| **S3** | **2Embed Super** | Jalur cadangan darurat dengan cakupan film bioskop klasik dunia | Aktif |
| **S4** | **MultiStream HD** | Pilihan multi-sumber fleksibel untuk serial TV berkelanjutan | Aktif |
| **S5** | **VidLink Pro (ID Cinema)** | Jalur khusus sinema Indonesia dan drama Asia dengan subtitle Bahasa Indonesia terintegrasi | Aktif |
| **S6** | **Vidora Anime Hub** | Jalur khusus judul Anime dengan prioritas **Audio Asli Jepang (Dub Original)** & Subtitle lengkap | **Utama (Anime)** |

---

## ⌨️ Pintasan Keyboard (Keyboard Shortcuts)

Kendalikan seluruh pemutaran film dan serial langsung dari keyboard Anda:

| Tombol | Aksi Pemutar |
| :--- | :--- |
| <kbd>Spasi</kbd> / <kbd>K</kbd> | Putar / Jeda (*Play / Pause*) |
| <kbd>F</kbd> | Beralih Layar Penuh (*Toggle Fullscreen*) |
| <kbd>T</kbd> | Beralih Mode Bioskop (*Toggle Theater Mode*) |
| <kbd>M</kbd> | Senyapkan / Nyalakan Suara (*Mute / Unmute*) |
| <kbd>C</kbd> | Aktifkan / Nonaktifkan Subtitle |
| <kbd>S</kbd> | Buka Pengaturan Subtitle Kustom |
| <kbd>←</kbd> / <kbd>J</kbd> | Mundur 10 Detik |
| <kbd>→</kbd> / <kbd>L</kbd> | Maju 10 Detik |
| <kbd>↑</kbd> | Naikkan Volume (+5%) |
| <kbd>↓</kbd> | Turunkan Volume (-5%) |
| <kbd>Shift</kbd> + <kbd>N</kbd> | Putar Episode Berikutnya |
| <kbd>Shift</kbd> + <kbd>P</kbd> | Putar Episode Sebelumnya |
| <kbd>Esc</kbd> | Keluar Layar Penuh / Tutup Modal Dialog |

---

## 🛠️ Arsitektur Teknologi & Dependensi

- **Frontend Core**: [React 19](https://react.dev/) + [TypeScript 6](https://www.typescriptlang.org/)
- **Streaming Engine**: [Hls.js](https://github.com/video-dev/hls.js/) dengan Custom Buffer Watchdog & ABR
- **Build Engine & Tooling**: [Vite 8](https://vitejs.dev/) + [Rolldown](https://rolldown.rs/)
- **Styling & Theme**: [Tailwind CSS v3](https://tailwindcss.com/) dengan palet kustom *Obsidian Noir* & *Crimson Red*
- **Animation Engine**: [Framer Motion 13](https://www.framer.com/motion/)
- **Audio Processing**: Web Audio API (*DynamicsCompressorNode*, *GainNode*)
- **Iconography**: [Lucide React](https://lucide.dev/)
- **P2P Networking**: [PeerJS](https://peerjs.com/) (WebRTC Data & Media Channels)
- **Backend & Cloud Sync**: [Supabase](https://supabase.com/) (PostgreSQL & Realtime)
- **Mobile Packaging**: [Capacitor 8](https://capacitorjs.com/) + Custom Android Native Java AdBlocker
- **PWA Service Worker**: [Vite PWA Plugin](https://vite-pwa-org.netlify.app/) (Workbox Caching Engine)
- **Metadata Discovery**: TMDB API, TVMaze, OMDb
- **Hosting & Serverless Edge**: [Vercel](https://vercel.com/) Edge Network

---

## 📱 Unduhan Aplikasi Android (APK)

Aplikasi resmi Cinestream Nova untuk smartphone, tablet, dan Smart TV Android tersedia di:
- **Halaman Resmi**: [cinestream-nova.vercel.app/app](https://cinestream-nova.vercel.app/app)
- **Download Langsung v1.6.3**: [Cinestream-v1.6.3.apk](https://cinestream-nova.vercel.app/Cinestream-v1.6.3.apk)
- **Canonical Download**: [Cinestream.apk](https://cinestream-nova.vercel.app/Cinestream.apk)

---

## 📄 Lisensi & Pernyataan Hukum

Proyek ini didistribusikan di bawah lisensi **MIT License**.

> **⚠️ Pernyataan Edukasi:**  
> **CINESTREAM NOVA** dikembangkan sebagai sarana eksplorasi rekayasa perangkat lunak web modern, WebRTC peer-to-peer, pemrosesan Web Audio, dan arsitektur UI bioskop digital. Seluruh data metadata film dan serial televisi diperoleh dari API publik terbuka (TMDB dan TVMaze).
