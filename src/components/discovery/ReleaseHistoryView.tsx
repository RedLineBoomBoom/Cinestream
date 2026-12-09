import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface ReleaseChangeItem {
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
}

interface ReleaseCategorySection {
  category: 'NEW' | 'IMPROVED' | 'FIXED';
  items: ReleaseChangeItem[];
}

interface ReleaseVersionEntry {
  version: string;
  isLatest?: boolean;
  dateId: string;
  dateEn: string;
  sections: ReleaseCategorySection[];
}

const RELEASE_HISTORY_DATA: ReleaseVersionEntry[] = [
  {
    version: 'v1.6.6',
    isLatest: true,
    dateId: '9 Desember 2026',
    dateEn: 'December 9, 2026',
    sections: [
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Rebranding Resmi Cinestream Nova & Palet Warna Aurora Cyan-Indigo',
            titleEn: 'Official Cinestream Nova Rebranding & Aurora Cyan-Indigo Palette',
            descId:
              'Memperkenalkan identitas visual baru Cinestream Nova (AURORA • STREAMING) dengan emblem SVG kustom Play-Prism & Bintang Nova, beralih dari aksen merah-putih lama ke gradasi Aurora Cyan -> Electric Azure -> Cosmic Indigo di seluruh tombol, badge, glow pemutar, bilah navigasi, dan tema antarmuka.',
            descEn:
              'Introduced the new Cinestream Nova visual identity (AURORA • STREAMING) with a custom Play-Prism & Nova Star SVG emblem, transitioning from the legacy red-white scheme to a cohesive Aurora Cyan -> Electric Azure -> Cosmic Indigo gradient across UI controls, badges, player accents, navigation bar, and modals.',
          },
          {
            titleId: 'Ikon Aplikasi Terinstall Baru untuk PWA & Android APK (Adaptive + Splash Screen)',
            titleEn: 'Refreshed Installed App Icons for PWA & Android APK (Adaptive + Splash Screen)',
            descId:
              'Memperbarui seluruh aset ikon terinstall: path ikon PWA non-cached baru (`nova-favicon.svg`, `nova-icon-192.png`, `nova-icon-512.png`, `nova-icon-maskable-512.png`, `nova-apple-touch-icon.png`) serta injeksi ikon launcher Android (`ic_launcher*`) dan 11 ukuran splash screen gelap kosmik langsung ke dalam `Cinestream.apk` & `Cinestream-v1.6.6.apk`.',
            descEn:
              'Updated all installed app icon assets: fresh cache-busted PWA icon paths (`nova-favicon.svg`, `nova-icon-192.png`, `nova-icon-512.png`, `nova-icon-maskable-512.png`, `nova-apple-touch-icon.png`) plus direct injection of Android adaptive launcher icons (`ic_launcher*`) and 11 cosmic dark splash screens into `Cinestream.apk` & `Cinestream-v1.6.6.apk`.',
          },
        ],
      },
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Normalisasi Kode Subtitle ISO-639 pada Server 7 (VidCore)',
            titleEn: 'ISO-639 Subtitle Language Code Normalization on Server 7 (VidCore)',
            descId:
              'Memperbaiki bug parameter subtitle VidCore agar menggunakan kode bahasa ISO-639-1 standar (`id` dan `en`) sesuai spesifikasi API vidcore.io sehingga subtitle otomatis langsung muncul saat diputar.',
            descEn:
              'Fixed VidCore subtitle query parameters to use standard ISO-639-1 language codes (`id` and `en`) matching the vidcore.io specification so default subtitles appear reliably during playback.',
          },
          {
            titleId: 'Perbaikan Tombol "Buka di Tab Penuh" & Navigasi Fullscreen Auto-Next',
            titleEn: 'Fixed "Open in Full Tab" Button & Persistent Fullscreen Auto-Next',
            descId:
              'Memperbaiki tombol "Buka di Tab Penuh" agar meneruskan URL embed server aktif dengan tepat ke tab baru tanpa terblokir pop-up, serta menjaga mode layar penuh (Fullscreen) tetap aktif saat Auto-Next berpindah ke episode berikutnya.',
            descEn:
              'Fixed the "Open in Full Tab" button so it reliably opens the active server embed URL in a clean new tab, and preserved fullscreen mode across automatic next-episode transitions.',
          },
          {
            titleId: 'Akurasi "Lanjutkan Menonton" & Konsistensi Judul Kanonis',
            titleEn: 'Continue Watching Episode Resume Accuracy & Canonical Titles',
            descId:
              'Memperbaiki fitur Lanjutkan Menonton agar benar-benar melanjutkan season, episode, dan stempel waktu terakhir yang ditonton (bukan reset ke S1E1), serta menyelaraskan judul & poster kanonis asli di seluruh halaman.',
            descEn:
              'Fixed Continue Watching so resuming jumps straight back to the exact last-watched season, episode, and timestamp rather than resetting to S1E1, while enforcing canonical native titles and posters.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.6.5',
    isLatest: false,
    dateId: '2 Desember 2026',
    dateEn: 'December 2, 2026',
    sections: [
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Tab Halaman Networks (32 Platform Streaming Resmi & Jaringan TV)',
            titleEn: 'Dedicated Networks Tab (32 Official Streaming Platforms & Broadcasters)',
            descId:
              'Hadir halaman khusus Networks di bilah navigasi utama menggunakan logo resmi asli TMDB untuk Netflix, HBO Max, Prime Video, Disney+, Apple TV+, Crunchyroll, bilibili, tvN, SBS, TV Tokyo, iQIYI, Tencent Video, dan 20+ jaringan dunia lainnya. Dilengkapi filter tipe tayangan (Film, Series, Anime), genre, tahun, rating, pencarian judul instan, serta tombol pindah platform yang rapi.',
            descEn:
              'Added a dedicated Networks hub in the main navigation bar featuring genuine official TMDB brand logos for Netflix, HBO Max, Prime Video, Disney+, Apple TV+, Crunchyroll, bilibili, tvN, SBS, TV Tokyo, iQIYI, Tencent Video, and 20+ global broadcasters with media type, genre, year, rating, and sorting controls.',
          },
          {
            titleId: 'Kategori Khusus Genre Boys Love (BL) & Girls Love (GL)',
            titleEn: 'Dedicated Boys Love (BL) & Girls Love (GL) Discovery Categories',
            descId:
              'Menambahkan genre khusus Boys Love (BL) dan Girls Love (GL) lengkap dengan preset 1-klik di Pencarian Lanjutan, terhubung langsung dengan penyaringan keyword resmi TMDB sehingga hanya menampilkan film, series/drama, dan anime BL atau GL.',
            descEn:
              'Added dedicated Boys Love (BL) and Girls Love (GL) categories and 1-click presets inside Advanced Search powered by verified TMDB keyword filtering to strictly surface BL & GL films, series, and anime.',
          },
          {
            titleId: 'Server 7 • VidCore Ultra (4K HDR & Multi-Sub)',
            titleEn: 'Server 7 • VidCore Ultra (4K HDR & Multi-Sub)',
            descId:
              'Menambahkan kembali VidCore via endpoint aktif vidcore.io sebagai Server 7 di seluruh pemutar film dan serial dengan aksen Crimson, subtitle otomatis, serta dukungan adaptive 1080p/4K.',
            descEn:
              'Integrated VidCore via the active vidcore.io endpoint as Server 7 across movie and TV players with Crimson theming, automated subtitles, and adaptive 1080p/4K streaming.',
          },
        ],
      },
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Judul & Poster Karya Tetap Original Saat Mengganti Bahasa',
            titleEn: 'Immutable Original Titles & Posters Across Language Switches',
            descId:
              'Memperbaiki seluruh halaman penjelajahan dan pemutar agar judul film/series/anime serta posternya tidak ikut diterjemahkan atau berubah saat mengganti bahasa antarmuka (ID ↔ EN), sementara sinopsis tetap menyesuaikan bahasa aktif.',
            descEn:
              'Locked canonical original/international titles and posters across all discovery feeds and player views when switching UI languages (ID ↔ EN), keeping synopses localized.',
          },
          {
            titleId: 'Tampilan Tombol Pindah Cepat Platform di Halaman Networks',
            titleEn: 'Responsive Wrapping for Quick Platform Switcher Chips',
            descId:
              'Memperbaiki baris tombol pindah cepat antar-platform di header Networks dengan layout wrap penuh serta pemilih dropdown seluruh 32 platform agar tidak ada label platform yang terpotong.',
            descEn:
              'Fixed quick platform switcher chips in the Networks header using full wrapping plus a direct 32-platform selector dropdown so labels never clip horizontally.',
          },
          {
            titleId: 'Akurasi Lanjutkan Menonton Tepat ke Episode Terakhir Series & Anime',
            titleEn: 'Accurate Continue Watching Episode Resume for Series & Anime',
            descId:
              'Memperbaiki bug saat mengklik Lanjutkan Menonton (termasuk data hasil sinkronisasi cloud) yang sebelumnya sempat kembali ke Episode 1. Kini aplikasi selalu memulihkan Season & Episode terakhir yang ditonton secara instan meski daftar episode masih dimuat, sekaligus mengelompokkan kartu Lanjutkan Menonton per judul series agar tidak tampil ganda.',
            descEn:
              'Fixed a Continue Watching bug (including cloud-synced progress) where resuming a series episode could fall back to Episode 1. Resuming now strictly locks onto your last watched Season & Episode immediately even while episode lists hydrate, and groups Continue Watching cards cleanly per series.',
          },
          {
            titleId: 'Mempertahankan Mode Fullscreen Saat Auto-Next & Ganti Episode',
            titleEn: 'Persistent Fullscreen Across Auto-Next & Episode Transitions',
            descId:
              'Memperbaiki masalah keluar dari mode fullscreen saat Auto-Next atau perpindahan episode berjalan pada pemutar embed iframe maupun native HLS. Elemen iframe kini dipertahankan tanpa unmount penuh dan transisi fullscreen otomatis dijaga pada kontainer pemutar.',
            descEn:
              'Fixed unexpected fullscreen exits when Auto-Next or Next/Previous episode transitions trigger on embed iframe or native HLS players by keeping the iframe element mounted in place and preserving fullscreen state on the player container.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.6.4',
    isLatest: false,
    dateId: '30 November 2026',
    dateEn: 'November 30, 2026',
    sections: [
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Penguncian Profil Tamu Bersih & Proteksi Akun',
            titleEn: 'Clean Guest Profile Lock & Account Protection',
            descId:
              'Akun tamu (unauthenticated) kini tampil bersih tanpa nama acak maupun username otomatis, dan seluruh akses kustomisasi (tombol edit pensil, tombol acak Shuffle, serta tab kustom avatar) dikunci khusus pengguna terdaftar.',
            descEn:
              'Unauthenticated guest profiles now strictly display as clean Guests without generated names or handles, and all profile editing controls (pencil icon, shuffle, and customize avatar tabs) are restricted to signed-in users.',
          },
          {
            titleId: 'Isolasi Mutlak Watchlist & Riwayat Antar-Akun',
            titleEn: 'Strict User-Scoped Watchlist & History Isolation',
            descId:
              'Memperbaiki pemisahan data tontonan, riwayat, dan daftar pantau antar akun pengguna sehingga data akun penonton biasa tidak lagi tercampur dengan akun admin atau akun lain pada perangkat yang sama.',
            descEn:
              'Completely separated watchlists, watch histories, and playback progresses per user ID, ensuring individual account activities never cross-contaminate admin or multi-user accounts.',
          },
          {
            titleId: 'Kebebasan Pergantian Username untuk Administrator',
            titleEn: 'Administrator Cooldown Bypass for Username Updates',
            descId:
              'Administrator kini dapat mengganti username handle kapan saja tanpa batasan cooldown 30 hari, sementara proteksi keamanan 30 hari tetap aktif bagi pengguna reguler.',
            descEn:
              'Administrators can now update username handles freely without the 30-day cooldown period, while standard monthly cooldown security remains active for regular members.',
          },
        ],
      },
      {
        category: 'IMPROVED',
        items: [
          {
            titleId: 'Alur Verifikasi Pendaftaran & Penanganan Layanan Email',
            titleEn: 'Registration Verification Flow & Email Service Resilience',
            descId:
              'Menambahkan layar verifikasi pendaftaran email interaktif dengan pengingat folder spam dan tombol kirim ulang bertimer, serta penanganan informatif batas pengiriman email bawaan cloud.',
            descEn:
              'Integrated an interactive email verification screen with spam folder guidance and cooldown timers, alongside informative handling for cloud mail rate limits.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.6.3',
    isLatest: false,
    dateId: '28 November 2026',
    dateEn: 'November 28, 2026',
    sections: [
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Sinkronisasi subtitle Bahasa Indonesia & anti-reset Server 2',
            titleEn: 'Indonesian subtitle sync & anti-reset guard on Server 2',
            descId:
              'Memperbaiki format kode subtitle menjadi standar ISO 3 huruf (ind), mencegah timer menimpa pilihan bahasa pengguna, serta menyimpan preferensi subtitle secara persisten.',
            descEn:
              'Fixed subtitle language formatting to standard 3-letter ISO (ind), prevented synchronization timers from overwriting user selections, and persisted subtitle preferences across sessions.',
          },
          {
            titleId: 'Scroll halaman di atas video player & Podium Top 10',
            titleEn: 'Page scrolling over video player & Top 10 Podium',
            descId:
              'Menambahkan Smart Embed Scroll-Through Guard pada pemutar iframe pihak ketiga (S1–S6) serta penguncian overflow vertikal pada Podium Top 10 sehingga putaran scroll mouse maupun trackpad tidak lagi tertahan saat kursor berada di atas video atau kartu peringkat.',
            descEn:
              'Added a Smart Embed Scroll-Through Guard on third-party iframe players (S1–S6) and vertical overflow locking on the Top 10 Podium so mouse-wheel and trackpad scrolling never get trapped over the player or ranking cards.',
          },
          {
            titleId: 'Penguncian pemeliharaan Server 0 & pengalihan otomatis',
            titleEn: 'Server 0 maintenance lock & automatic failover',
            descId:
              'Server 0 (Direct HLS) dikunci sementara dengan pemberitahuan maintenance interaktif. Pemutaran secara otomatis dialihkan ke jalur server yang aktif (Server 2 untuk film/serial global, Server 5 untuk sinema Indonesia, dan Server 6 untuk Anime).',
            descEn:
              'Temporarily locked Server 0 (Direct HLS) with an interactive maintenance notice. Playback automatically routes to active servers (Server 2 for global titles, Server 5 for Indonesian cinema, and Server 6 for Anime).',
          },
          {
            titleId: 'Proporsi thumbnail mobile & angka ranking dua digit',
            titleEn: 'Mobile hero thumbnails & two-digit rank numerals',
            descId:
              'Memperbaiki ukuran mini thumbnail Hero Banner di perangkat mobile agar tidak mengembang memenuhi layar, serta memperluas ruang glif pada angka 3D sehingga angka 10 di Podium tidak pernah terpotong.',
            descEn:
              'Fixed mobile Hero Banner mini-thumbnail dimensions so images never expand to full resolution on small viewports, and widened 3D numeral glyph padding so rank 10 is never clipped.',
          },
        ],
      },
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Server 6 • Vidora Anime Hub (Audio Asli Jepang)',
            titleEn: 'Server 6 • Vidora Anime Hub (Original Japanese Audio)',
            descId:
              'Server streaming khusus anime dengan prioritas audio original Jepang dan subtitle multi-bahasa lengkap tanpa dubbing asing yang tidak diinginkan.',
            descEn:
              'Dedicated anime streaming server prioritizing original Japanese voice tracks and rich multi-language subtitles without unwanted audio dubs.',
          },
          {
            titleId: 'Arsitektur Grand Crimson & Obsidian Cinema',
            titleEn: 'Grand Crimson & Obsidian Cinema architecture',
            descId:
              'Perombakan tampilan sinematik dengan kanvas Obsidian Noir (#07080c), aksen utama Crimson Red (#E50914), penanda peringkat 3D Metallic Gold, serta perpaduan tipografi Bebas Neue dan Playfair Display.',
            descEn:
              'Redesigned cinematic visual architecture featuring an Obsidian Noir (#07080c) canvas, signature Crimson Red (#E50914) accents, 3D Metallic Gold ranking monuments, and Bebas Neue + Playfair Display typography.',
          },
          {
            titleId: 'Panggung 5 Mahakarya Pilihan Kritikus (★ 8.0+)',
            titleEn: "Critics' Choice Masterpiece Vault (★ 8.0+)",
            descId:
              'Panggung kurasi interaktif 2-zona di beranda yang menampilkan 5 karya berating tertinggi (★ 8.0 ke atas) di luar daftar Podium Top 10 Dunia, memastikan 0% duplikasi judul antar bagian di halaman utama.',
            descEn:
              'A 2-zone interactive showcase on the homepage highlighting 5 highest-rated masterpieces (★ 8.0+) outside the Top 10 Global Podium, ensuring 0% duplicate overlap across homepage sections.',
          },
          {
            titleId: 'Podium Top 10 Dunia dengan geser mouse & sentuh',
            titleEn: 'Monumental Top 10 Global Podium with mouse drag',
            descId:
              'Deretan peringkat 1 hingga 10 terpopuler hari ini dengan angka 3D besar di samping poster yang mendukung klik-tahan-geser menggunakan mouse di PC maupun usapan layar sentuh di perangkat mobile.',
            descEn:
              'Daily Top 10 ranking rail with colossal 3D metallic numerals standing beside poster cards, supporting both click-and-drag mouse scrolling on desktop and touch swiping on mobile.',
          },
          {
            titleId: 'Halaman Riwayat Pembaruan',
            titleEn: 'Release History page',
            descId:
              'Tab khusus untuk melihat riwayat pembaruan, fitur baru, peningkatan desain, dan perbaikan bug yang telah dilakukan di setiap versi Cinestream.',
            descEn:
              'A dedicated changelog tab documenting every new feature, visual enhancement, and bug fix shipped across Cinestream releases.',
          },
        ],
      },
      {
        category: 'IMPROVED',
        items: [
          {
            titleId: 'Navbar kapsul mengambang yang simetris di tengah',
            titleEn: 'Centered floating capsule Navbar',
            descId:
              'Menyederhanakan navigasi atas dengan menghapus tombol pencarian ganda di header dan memusatkan kapsul menu utama secara presisi di tengah layar tanpa saling bertumpuk.',
            descEn:
              'Streamlined the top navigation bar by removing redundant header search triggers and centering the glassmorphic navigation capsule cleanly without overlap.',
          },
          {
            titleId: 'Carousel mobile selalu di tengah saat digeser satu per satu',
            titleEn: 'Centered one-by-one mobile carousels',
            descId:
              'Kartu Lanjutkan Menonton dan Mahakarya Pilihan Kritikus pada perangkat mobile kini terkunci utuh tepat di tengah layar saat digeser satu per satu tanpa terlihat terpotong di tepi layar.',
            descEn:
              "Continue Watching and Critics' Choice cards on mobile devices now snap cleanly to the center one by one when swiped so adjacent cards never look awkwardly cut off at the screen edge.",
          },
        ],
      },
    ],
  },
  {
    version: 'v1.6.2',
    dateId: '3 Oktober 2026',
    dateEn: 'October 3, 2026',
    sections: [
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Server 6 • VCR Anime sebagai server utama judul Anime',
            titleEn: 'Server 6 • VCR Anime default for Anime titles',
            descId:
              'Seluruh judul anime kini otomatis menggunakan Server 6 (VCR Anime) sebagai jalur utama untuk menghadirkan audio asli bahasa Jepang (Dub Original) beserta dukungan multi-subtitle.',
            descEn:
              'All anime titles now automatically default to Server 6 (VCR Anime) to provide authentic original Japanese audio alongside multi-language subtitles.',
          },
          {
            titleId: 'Normalisasi musim Split-Part & akurasi rilis H+1 WIB',
            titleEn: 'Split-Part season normalization & H+1 WIB airing offset',
            descId:
              'Serial dengan pembagian part (seperti Lupin dan Money Heist) kini menampilkan label Musim & Part yang terstandarisasi serta perhitungan jam tayang Waktu Indonesia Barat (WIB) yang akurat.',
            descEn:
              'Series with split parts (such as Lupin and Money Heist) now display canonical Season & Part labels alongside accurate Western Indonesian Time (WIB) episode release gates.',
          },
        ],
      },
      {
        category: 'IMPROVED',
        items: [
          {
            titleId: 'Animasi ripple Play/Pause sinematik di tengah layar',
            titleEn: 'Cinema-grade center Play/Pause aura ripple',
            descId:
              'Menambahkan indikator visual Play/Pause bergaya kaca dengan gelombang aura saat pengguna mengklik layar video untuk menjeda atau melanjutkan tayangan di PC.',
            descEn:
              'Added a glassmorphic center play/pause feedback badge with an outward radiating aura ripple when clicking the video surface on desktop browsers.',
          },
        ],
      },
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Layar penuh tetap bertahan saat berpindah episode',
            titleEn: 'Persistent fullscreen across series episode changes',
            descId:
              'Berpindah ke episode berikutnya atau sebelumnya pada serial TV kini tetap mempertahankan mode layar penuh (fullscreen) tanpa keluar kembali ke tampilan halaman biasa.',
            descEn:
              'Switching to the next or previous episode in a TV series now retains fullscreen mode seamlessly without exiting back to the standard page view.',
          },
          {
            titleId: 'Pembaruan Server 5 ke VidLink Pro berkecepatan tinggi',
            titleEn: 'Server 5 upgraded to high-speed VidLink Pro',
            descId:
              'Mengganti endpoint lama pada Server 5 (Server Indonesia) ke VidLink Pro untuk pemuatan video yang lebih cepat dan sinkronisasi Subtitle Indonesia yang lebih stabil.',
            descEn:
              'Replaced legacy endpoints on Server 5 (Server Indonesia) with high-speed VidLink Pro for faster startup and more reliable Indonesian subtitles.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.6.0',
    dateId: '30 September 2026',
    dateEn: 'September 30, 2026',
    sections: [
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Penguat Suara Hardware hingga 300% & Kejernihan Dialog',
            titleEn: 'Web Audio Hardware Booster up to 300% & Dialogue Clarity',
            descId:
              'Dilengkapi Web Audio API Dynamics Compressor dan penguat gain yang memungkinkan peningkatan volume hingga 300% serta mode Kejernihan Dialog untuk memperjelas suara percakapan aktor.',
            descEn:
              'Built-in Web Audio API dynamics compressor and gain booster enabling volume amplification up to 300% alongside a Dialogue Clarity mode for crisp vocal frequencies.',
          },
          {
            titleId: 'Komentar mengambang Danmaku real-time di menit video',
            titleEn: 'Real-time timed Danmaku floating comments',
            descId:
              'Penonton dapat mengirim dan melihat komentar mengambang yang tersinkronisasi tepat pada detik adegan video dengan pengaturan jalur otomatis agar teks tidak saling bertumpuk.',
            descEn:
              'Viewers can post and toggle timestamp-synchronized floating comments across the video canvas with anti-collision lane scheduling.',
          },
          {
            titleId: 'Pengatur Waktu Tidur (Sleep Timer) & jeda akhir episode',
            titleEn: 'Sleep Timer & End-of-Episode auto-pause',
            descId:
              'Fitur pengatur waktu tidur (15 menit, 30 menit, 45 menit, 60 menit, atau otomatis di akhir episode) yang menjeda pemutaran video dengan lembut saat waktu habis.',
            descEn:
              'Dedicated Sleep Timer (15m, 30m, 45m, 60m, or End of Episode) that automatically pauses playback so you can rest without losing your place.',
          },
        ],
      },
      {
        category: 'IMPROVED',
        items: [
          {
            titleId: 'Deteksi akurat resolusi layar lebar Cinemascope 1080p & 4K',
            titleEn: 'Cinemascope widescreen 1080p & 4K resolution mapping',
            descId:
              'Memetakan dimensi video layar lebar bioskop (seperti 1920×800, 1920×804, dan 3840×1600) secara akurat sebagai 1080p FHD dan 4K UHD di dalam menu pemilih kualitas.',
            descEn:
              'Accurately maps widescreen cropped cinema dimensions (such as 1920×800, 1920×804, and 3840×1600) to 1080p FHD and 4K UHD in the video quality menu.',
          },
          {
            titleId: 'Kontrol sentuh mobile & ketuk dua kali untuk layar penuh',
            titleEn: 'Mobile touch controls & double-tap fullscreen',
            descId:
              'Ketuk dua kali (double-tap) pada layar video di perangkat mobile untuk masuk atau keluar dari mode layar penuh, sementara satu ketukan menampilkan kontrol tanpa menjeda video secara tidak sengaja.',
            descEn:
              'Double-tapping the player on mobile devices toggles fullscreen mode, while a single tap cleanly reveals or hides controls without accidentally pausing playback.',
          },
        ],
      },
      {
        category: 'FIXED',
        items: [
          {
            titleId: 'Pergantian bahasa antarmuka & subtitle instan tanpa reload',
            titleEn: 'Instant bilingual UI & subtitle switching without reload',
            descId:
              'Mengganti bahasa antara Indonesia (ID) dan Inggris (EN) kini langsung menerjemahkan genre, label server, sinopsis, serta preferensi subtitle secara instan tanpa memuat ulang halaman.',
            descEn:
              'Switching between Indonesian (ID) and English (EN) immediately translates genres, server badges, synopses, and subtitle preferences without reloading the page.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.5.0',
    dateId: '18 September 2026',
    dateEn: 'September 18, 2026',
    sections: [
      {
        category: 'NEW',
        items: [
          {
            titleId: 'Rekomendasi pintar "Karena Anda Menonton"',
            titleEn: 'Because You Watched personalized recommendations',
            descId:
              'Deretan rekomendasi otomatis di beranda yang menyarankan film dan serial berdasarkan riwayat tontonan Anda, lengkap dengan skor kecocokan dan alasan rekomendasi.',
            descEn:
              'A personalized row on the homepage suggesting movies and series based on your watch history, complete with match percentage scores and recommendation rationales.',
          },
          {
            titleId: 'Lobi Watch Party publik/privat & sinkronisasi real-time',
            titleEn: 'Watch Party lobby & real-time playback synchronization',
            descId:
              'Tonton film dan serial bersama teman secara real-time dengan sinkronisasi putar, jeda, lompatan menit video, obrolan langsung, serta reaksi emoji mengambang.',
            descEn:
              'Watch movies and series together with friends in real time with synchronized play, pause, seek, live chat, and floating emoji reactions.',
          },
          {
            titleId: 'Mini Player 16:9 mengambang yang dapat digeser & diubah ukurannya',
            titleEn: 'Draggable & resizable 16:9 floating Mini Player',
            descId:
              'Pemutar video otomatis mengecil menjadi Mini Player di sudut layar saat halaman di-scroll ke bawah, mendukung geser bebas, snap magnetik ke 4 sudut, dan pengubahan ukuran rasio 16:9.',
            descEn:
              'Automatically docks into a floating corner Mini Player when scrolling down the page, supporting free drag, magnetic 4-corner snapping, and 16:9 aspect-ratio resizing.',
          },
          {
            titleId: 'Aplikasi Android APK & dukungan Progressive Web App (PWA)',
            titleEn: 'Native Android APK & Progressive Web App (PWA) support',
            descId:
              'Halaman unduhan khusus aplikasi Android (.apk) serta dukungan instalasi Web App dengan pendeteksi pembaruan otomatis di latar belakang.',
            descEn:
              'Dedicated download hub for the native Android APK alongside installable Progressive Web App support with automatic background update detection.',
          },
        ],
      },
    ],
  },
];

const CATEGORY_LABELS: Record<ReleaseCategorySection['category'], { id: string; en: string }> = {
  FIXED: { id: 'DIPERBAIKI', en: 'FIXED' },
  NEW: { id: 'BARU', en: 'NEW' },
  IMPROVED: { id: 'DITINGKATKAN', en: 'IMPROVED' },
};

export const ReleaseHistoryView: React.FC = () => {
  const { language } = useLanguage();

  return (
    <div className="min-h-screen pt-28 sm:pt-36 pb-24 px-5 sm:px-8">
      <div className="max-w-[780px] mx-auto">
        {/* Top Title Aligned with the Right Content Column (Matching Editorial Release History Layout) */}
        <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-4 md:gap-10 mb-12 sm:mb-16">
          <div className="hidden md:block" />
          <div>
            <h1 className="text-3xl sm:text-4xl font-sans font-extrabold text-white tracking-tight">
              {language === 'en' ? 'Release History' : 'Riwayat Pembaruan'}
            </h1>
          </div>
        </div>

        {/* Chronological Version Entries */}
        <div className="space-y-16 sm:space-y-20">
          {RELEASE_HISTORY_DATA.map((release) => (
            <section
              key={release.version}
              className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-4 md:gap-10"
            >
              {/* Left Column: Version Number + Latest Tag + Date */}
              <div className="md:pt-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13.5px] sm:text-sm font-bold text-white tracking-tight">
                    {release.version}
                  </span>
                  {release.isLatest && (
                    <span className="text-xs font-medium text-slate-400">
                      {language === 'en' ? 'Latest' : 'Terbaru'}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1.5 font-normal">
                  {language === 'en' ? release.dateEn : release.dateId}
                </div>
              </div>

              {/* Right Column: Categorized Changes (FIXED / NEW / IMPROVED) */}
              <div className="space-y-9">
                {release.sections.map((section) => (
                  <div key={`${release.version}-${section.category}`} className="space-y-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      {language === 'en'
                        ? CATEGORY_LABELS[section.category].en
                        : CATEGORY_LABELS[section.category].id}
                    </div>

                    <div className="space-y-6">
                      {section.items.map((item, idx) => (
                        <div key={idx} className="space-y-1.5">
                          <h3 className="text-sm sm:text-[15px] font-bold text-white tracking-tight leading-snug">
                            {language === 'en' ? item.titleEn : item.titleId}
                          </h3>
                          <p className="text-xs sm:text-[13.5px] text-slate-400 font-normal leading-relaxed">
                            {language === 'en' ? item.descEn : item.descId}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
