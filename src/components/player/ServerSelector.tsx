import React, { useMemo, useRef, useState } from 'react';
import type { Server, MediaItem, Episode } from '../../types/media';
import { Server as ServerIcon, ShieldCheck, Loader2, Lock, ShieldAlert, Play, ExternalLink, Globe } from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { resolveBestServer } from '../../services/serverResolver';
import { HENTAI_CATALOG_REGISTRY, generateHentaiSlug } from '../../services/hentaiEmbedResolver';
import {
  formatServerName,
  formatServerQuality,
  getServerBadgeInfo,
  getDefaultServer,
  ensureDirectHlsServer,
  isAnimeMedia,
  isIndonesianMedia,
  isHentaiMedia,
  getMediaTitle,
  getLocalizedEpisodeTitle,
} from '../../utils/formatters';

interface ServerSelectorProps {
  servers: Server[];
  activeServerId: string;
  onSelectServer: (server: Server) => void;
  isLoading?: boolean;
  media?: Partial<MediaItem> | null;
  currentEpisode?: Partial<Episode> | null;
}

export const ServerSelector: React.FC<ServerSelectorProps> = ({
  servers,
  activeServerId,
  onSelectServer,
  isLoading = false,
  media,
  currentEpisode,
}) => {
  const { playClick, playHover } = useSound();
  const { t, language } = useLanguage();
  const [isResolving, setIsResolving] = useState(false);
  const [maintenanceAlert, setMaintenanceAlert] = useState(false);
  const maintenanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failedServerIdsRef = useRef<Set<string>>(new Set());

  const isIndo = isIndonesianMedia(media);
  const isAnime = isAnimeMedia(media);
  const isHentai = isHentaiMedia(media);

  // Guarantee that Server 0 (Direct HLS), Server 5 (Server Indonesia), Server 6 (Anime Hub), and Server 7 (VidCore Ultra) are ALWAYS present
  const effectiveServers = useMemo(() => {
    return ensureDirectHlsServer(servers, media, currentEpisode);
  }, [servers, media, currentEpisode]);

  const activeServer =
    effectiveServers.find((s) => s.id === activeServerId) ||
    getDefaultServer(effectiveServers, undefined, media);

  const handleSmartFailover = async () => {
    if (effectiveServers.length <= 1 || isResolving) return;
    playClick();
    setIsResolving(true);
    failedServerIdsRef.current.add(activeServerId);

    try {
      const result = await resolveBestServer({
        servers: effectiveServers,
        currentServerId: activeServerId,
        media,
        failedServerIds: failedServerIdsRef.current,
        lang: language,
      });
      onSelectServer(result.bestServer);
    } catch (err) {
      console.warn('Smart server resolution fallback in ServerSelector:', err);
      const currIdx = effectiveServers.findIndex((s) => s.id === activeServerId);
      const nextIdx = (currIdx + 1) % effectiveServers.length;
      onSelectServer(effectiveServers[nextIdx]);
    } finally {
      setIsResolving(false);
    }
  };

  // 🔞 SPECIAL HENTAI HANDLING: Remove all embed servers and show official notice + direct gateways
  if (isHentai) {
    const cleanT = (media?.title || '').replace(/\([^)]*\)/g, '').trim();
    const fallbackSlug = generateHentaiSlug(cleanT);
    const tmdbNum = media?.tmdbId ? String(media.tmdbId).replace(/^tmdb-(?:movie|tv|series)-/i, '') : '';
    const entry = HENTAI_CATALOG_REGISTRY[tmdbNum];
    const slug = entry?.slug || fallbackSlug;
    const epNum = currentEpisode?.episodeNumber || 1;
    const hentaiHavenUrl = `https://hentaihaven.xxx/watch/${entry?.slug || slug}/episode-${epNum}/`;
    const hentaiHavenMirrorUrl = `https://hentaihaven.red/${entry?.slug || slug}-episode-${epNum}/`;
    const hanimeUrl = `https://hanime.tv/videos/hentai/${entry?.slug || slug}-${epNum}`;

    return (
      <div className="bg-[#181818]/95 border border-pink-500/30 rounded-2xl p-4 sm:p-6 backdrop-blur-xl shadow-2xl shadow-black/60 relative overflow-hidden">
        {/* Ambient Glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-pink-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-rose-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30 shadow-[0_0_15px_rgba(236,72,153,0.2)]">
              <ShieldAlert className="w-5 h-5 text-pink-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-sans font-bold text-white text-xs sm:text-sm tracking-wide uppercase">
                  {language === 'en'
                    ? 'ADULT ANIME (HENTAI 18+) OFFICIAL ACCESS NOTICE'
                    : 'PEMBERITAHUAN AKSES ANIME DEWASA (HENTAI 18+)'}
                </h4>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40 font-sans font-semibold">
                  {language === 'en' ? 'Official Web Gateway Only' : 'Akses Web Resmi Hentai Haven & Hanime'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                {language === 'en'
                  ? 'Standard embed servers are disabled for this category. Stream directly via official verified gateways below.'
                  : 'Semua tombol server embed reguler ditiadakan pada kategori ini. Tonton langsung melalui portal resmi terverifikasi di bawah.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center gap-1.5 text-xs text-pink-300 font-semibold bg-pink-950/60 px-3.5 py-1.5 rounded-full border border-pink-500/40 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-pink-500 animate-pulse" />
              <span>{language === 'en' ? 'Protected Official Portal' : 'Portal Resmi Terproteksi'}</span>
            </div>
          </div>
        </div>

        {/* Main Explanation Body */}
        <div className="relative z-10 space-y-4">
          <div className="p-4 sm:p-5 rounded-xl bg-pink-950/25 border border-pink-500/20 space-y-3.5">
            <h5 className="text-xs sm:text-sm font-bold text-pink-300 flex items-center gap-2">
              <span>🔞</span>
              <span>
                {language === 'en'
                  ? 'Why Adult Anime (Hentai) Must Be Opened via Official Websites?'
                  : 'Mengapa Pemutaran Anime Dewasa (Hentai) Harus Dibuka Melalui Web Resmi?'}
              </span>
            </h5>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed text-slate-300">
              {/* Reason 1 */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/5 space-y-1.5">
                <div className="font-semibold text-pink-200 flex items-center gap-1.5">
                  <span className="text-pink-400 font-mono text-[11px]">01.</span>
                  <span>{language === 'en' ? 'Anti-Embed Security (X-Frame-Options: SAMEORIGIN)' : 'Proteksi Anti-Embed (X-Frame-Options: SAMEORIGIN)'}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  {language === 'en'
                    ? 'Official adult anime servers (Hentai Haven, Hanime, Streamtape) lock video players with SAMEORIGIN headers. Third-party sites are strictly prohibited from embedding players inside iframes to prevent content theft, which causes blank white screens or connection refusals.'
                    : 'Server penyedia resmi (Hentai Haven, Hanime, Streamtape) mengunci pemutar video dengan header proteksi SAMEORIGIN. Situs luar dilarang menanam (embed) iframe player untuk mencegah pencurian konten, sehingga pemaksaan iframe akan berakibat layar putih kosong (blank screen) atau koneksi ditolak.'}
                </p>
              </div>

              {/* Reason 2 */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/5 space-y-1.5">
                <div className="font-semibold text-pink-200 flex items-center gap-1.5">
                  <span className="text-pink-400 font-mono text-[11px]">02.</span>
                  <span>{language === 'en' ? 'Cloudflare Turnstile Anti-Bot Verification' : 'Verifikasi Anti-Bot Cloudflare Turnstile'}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  {language === 'en'
                    ? 'Official hosting employs Cloudflare human browser challenges. This verification requires direct browser interaction and automatically blocks embedded frames, ensuring secure direct delivery only.'
                    : 'Hosting resmi menerapkan verifikasi peramban asli Cloudflare. Validasi ini memerlukan interaksi browser langsung pengguna dan otomatis memblokir frame tersemat, sehingga video hanya dapat diputar dengan sempurna saat dibuka langsung di tab peramban.'}
                </p>
              </div>

              {/* Reason 3 */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/5 space-y-1.5">
                <div className="font-semibold text-pink-200 flex items-center gap-1.5">
                  <span className="text-pink-400 font-mono text-[11px]">03.</span>
                  <span>{language === 'en' ? 'Public Embed Networks Reject 18+ Content' : 'Server Embed Reguler Menolak Konten 18+'}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  {language === 'en'
                    ? 'Mainstream embed networks (AutoEmbed, 2Embed, VidLink, VidSrc) enforce strict SafeSearch rules and return 404 (Not Found) for all adult anime titles.'
                    : 'Jaringan embed umum (AutoEmbed, 2Embed, VidLink, VidSrc) mematuhi kebijakan perlindungan konten umum (SafeSearch) sehingga anime kategori dewasa tidak diindeks dan otomatis menghasilkan galat 404 (Not Found).'}
                </p>
              </div>

              {/* Reason 4 */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/5 space-y-1.5">
                <div className="font-semibold text-pink-200 flex items-center gap-1.5">
                  <span className="text-pink-400 font-mono text-[11px]">04.</span>
                  <span>{language === 'en' ? 'Maximum 1080p Quality & Original Audio' : 'Kualitas Maksimal 1080p FHD & Audio Asli'}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  {language === 'en'
                    ? 'Accessing official web portals gives you uninterrupted 1080p Full HD playback, uncensored original Japanese audio, and subtitles (Sub Indo & English).'
                    : 'Melalui portal web resmi, Anda mendapatkan video Full HD 1080p murni dengan bitrate tinggi, audio asli bahasa Jepang (Uncensored), serta takarir lengkap (Sub Indo / English) tanpa kendala kompresi.'}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Direct Link Buttons */}
          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <span>🚀</span>
                <span>
                  {language === 'en'
                    ? 'Direct Official Watch Links (Click to Stream):'
                    : 'Tautan Resmi Nonton Langsung (Klik untuk Memulai):'}
                </span>
              </span>
              <span className="text-[11px] text-pink-300 font-mono">
                {getMediaTitle(media as any, language) || media?.title} {currentEpisode ? `• ${getLocalizedEpisodeTitle(currentEpisode as any, language) || (language === 'en' ? `Episode ${currentEpisode.episodeNumber}` : `Episode ${currentEpisode.episodeNumber}`)}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href={hentaiHavenUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playClick()}
                onMouseEnter={playHover}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white text-xs font-bold shadow-lg shadow-pink-600/30 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{language === 'en' ? 'Hentai Haven (Official)' : 'Hentai Haven (Resmi)'}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              <a
                href={hanimeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playClick()}
                onMouseEnter={playHover}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-pink-400" />
                <span>Hanime.tv</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>

              <a
                href={hentaiHavenMirrorUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playClick()}
                onMouseEnter={playHover}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-rose-400" />
                <span>Hentai Haven (.red)</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            </div>
          </div>

          {/* Anti-Blokir ISP Notice */}
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
            <span className="text-base leading-none shrink-0 mt-0.5">💡</span>
            <div>
              <span className="font-bold text-amber-300">
                {language === 'en' ? 'ISP DNS Anti-Blocking Tip: ' : 'Tips Anti-Blokir ISP Lokal: '}
              </span>
              <span>
                {language === 'en'
                  ? 'If your local internet provider (MyRepublic, Telkomsel, Indihome, FirstMedia, etc.) displays an Internet Positif page, simply enable Cloudflare DNS (1.1.1.1) or Secure DNS (DoH) in your browser settings (Chrome / Brave / Edge / Firefox) to stream smoothly without VPN apps.'
                  : 'Jika provider internet Anda (MyRepublic, Telkomsel, Indihome, FirstMedia, dll.) menampilkan halaman blokir Internet Positif saat membuka web resmi di atas, cukup aktifkan DNS Aman (Cloudflare 1.1.1.1 / Google DNS 8.8.8.8) di pengaturan peramban Anda (Chrome / Brave / Edge / Firefox) untuk akses lancar tanpa perlu aplikasi VPN.'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400 font-normal">
          <div className="flex items-center gap-2">
            <span className="text-pink-400 font-semibold">💡 {t('guide')}:</span>
            <span>
              {language === 'en'
                ? 'Use the official watch buttons on the player screen above or the quick links here to stream in full 1080p.'
                : 'Gunakan tombol resmi di layar pemutar di atas atau tombol tautan cepat di sini untuk mulai menonton dalam kualitas 1080p.'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // If only 1 server exists (Single High-Performance Engine mode requested by user)
  if (effectiveServers.length <= 1 && activeServer) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-cinema-900/60 border border-white/[0.06] rounded-2xl px-4 sm:px-6 py-3.5 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center flex-shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="absolute w-4 h-4 rounded-full bg-emerald-400/30 animate-ping" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-medium text-xs sm:text-sm text-white uppercase tracking-wider">
                {formatServerName(activeServer?.name || '', language)}
              </span>
              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-sans font-medium border ${getServerBadgeInfo(activeServer, language, isAnime, isIndo).color}`}>
                {getServerBadgeInfo(activeServer, language, isAnime, isIndo).label} • {formatServerQuality(activeServer?.quality, language)}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-light mt-0.5">
              {t('singleTransmissionNotice')} {activeServer?.speed || '18 ms'}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-brand-champagne font-light bg-white/[0.02] px-3.5 py-1.5 rounded-full border border-white/5 self-start sm:self-auto">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-champagne" />
          <span>{t('protectedServerNotice')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#181818]/90 border border-white/10 rounded-xl p-4 sm:p-5 backdrop-blur-xl shadow-xl shadow-black/40">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-[#0284C7]/15 text-[#0284C7]">
            <ServerIcon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-sans font-bold text-white text-xs sm:text-sm tracking-wide uppercase flex items-center gap-2">
              {t('serverStreamingRoutes')}
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-sans normal-case font-semibold">
                {effectiveServers.length} {language === 'en' ? 'Engines Online' : 'Mesin Aktif'}
              </span>
            </h4>
            <p className="text-[11px] text-slate-400 font-normal">
              {t('switchRouteNotice')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleSmartFailover}
            onMouseEnter={playHover}
            disabled={isResolving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-400 text-amber-200 hover:text-black border border-amber-500/30 text-xs font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-60"
            title={language === 'en' ? 'Auto-select verified working server' : 'Otomatis memilih server lancar & aktif'}
          >
            {isResolving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />
                <span>{t('findingBestServer')}</span>
              </>
            ) : (
              <span>⚡ {t('switchServerIfError')}</span>
            )}
          </button>
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 bg-white/[0.03] px-3.5 py-1.5 rounded-full border border-white/10">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{t('encryptedStreamProtected')}</span>
          </div>
        </div>
      </div>

      {/* VIP Hentai Notice Banner OR Server 0 Maintenance Notice Banner */}
      {isHentai ? (
        <div className="mb-3.5 px-3.5 py-2.5 rounded-xl border border-pink-500/40 bg-pink-950/30 text-pink-200/95 flex items-start sm:items-center justify-between gap-2.5 shadow-[0_0_15px_rgba(236,72,153,0.15)]">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <span className="text-base leading-none">🔞</span>
            <div>
              <span className="font-bold text-pink-400">
                {language === 'en'
                  ? 'VIP 18+ Hentai Cinema Fleet: '
                  : 'Jalur Khusus VIP Anime Hentai 18+: '}
              </span>
              <span className="text-slate-200/90 font-normal">
                {language === 'en'
                  ? 'Dedicated high-speed adult anime streaming nodes with Japanese audio, English & Sub Indo. Multi-mirror player active.'
                  : 'Node streaming khusus anime dewasa 18+ berkecepatan tinggi dengan audio Jepang, Sub Indo, dan English. Dilengkapi multi-mirror player.'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`mb-3.5 px-3.5 py-2.5 rounded-xl border flex items-start sm:items-center justify-between gap-2.5 transition-all duration-300 ${
            maintenanceAlert
              ? 'bg-rose-500/20 border-rose-400 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.35)] scale-[1.01]'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200/95'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <Lock className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${maintenanceAlert ? 'text-rose-400 animate-bounce' : 'text-amber-400'}`} />
            <div>
              <span className="font-bold">
                {language === 'en'
                  ? 'Maintenance Notice — Server 0 (Direct HLS): '
                  : 'Pemberitahuan Maintenance — Server 0 (Direct HLS): '}
              </span>
              <span className="text-slate-200/90 font-normal">
                {language === 'en'
                  ? 'Temporarily locked for system maintenance & stream optimization. Playback is automatically routed to active servers (Server 2, Server 5 Indo, or Server 6 Anime).'
                  : 'Sementara dikunci untuk pemeliharaan & peningkatan sistem. Pemutaran otomatis dialihkan ke jalur aktif (Server 2, Server 5 Indo, atau Server 6 Anime).'}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {effectiveServers.map((server, idx) => {
          const isActive = !server.isLocked && server.status !== 'locked' && (server.id === activeServerId || server.id === activeServer?.id);
          const isDirect = Boolean(server.isDirectHls);
          const isLocked = Boolean(server.isLocked || server.status === 'locked');
          const isHentaiServer = server.id.includes('hentai') || server.name.includes('🔞');
          const badge = getServerBadgeInfo(server, language, isAnime, isIndo);
          const srvNumMatch = server.name.match(/Server (\d+)/);
          const serverIndexLabel = isLocked
            ? 'Maintenance'
            : isHentaiServer
            ? '🔞 VIP'
            : isDirect
            ? 'Direct'
            : `S${srvNumMatch ? srvNumMatch[1] : idx}`;
          return (
            <button
              key={server.id}
              type="button"
              aria-disabled={isLocked}
              onClick={() => {
                if (isLocked) {
                  playHover();
                  setMaintenanceAlert(true);
                  if (maintenanceTimerRef.current) clearTimeout(maintenanceTimerRef.current);
                  maintenanceTimerRef.current = setTimeout(() => setMaintenanceAlert(false), 3000);
                  return;
                }
                playClick();
                onSelectServer(server);
              }}
              onMouseEnter={playHover}
              disabled={isLoading}
              className={`relative flex items-center justify-between p-3 rounded-xl border text-left transition-all duration-200 ${
                isLocked
                  ? 'bg-rose-950/25 border-rose-500/30 text-slate-400 opacity-75 cursor-not-allowed hover:bg-rose-950/40 hover:border-rose-400/50'
                  : isActive
                    ? isHentaiServer
                      ? 'bg-pink-500/20 border-pink-400 text-white shadow-lg shadow-pink-500/20 cursor-pointer'
                      : isDirect
                        ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-lg shadow-emerald-500/20 cursor-pointer'
                        : 'bg-[#0284C7]/15 border-[#0284C7] text-white shadow-glow-red cursor-pointer'
                    : isHentaiServer
                      ? 'bg-pink-950/20 border-pink-500/30 text-pink-200 hover:bg-pink-500/20 hover:border-pink-400/50 cursor-pointer'
                      : isDirect
                        ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20 hover:border-emerald-400/50 cursor-pointer'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07] hover:border-white/20 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-2.5 h-2.5 rounded-full flex-shrink-0 transition-all ${
                    isLocked
                      ? 'bg-rose-500/50'
                      : isActive
                        ? isDirect
                          ? 'bg-emerald-400 shadow-lg shadow-emerald-400/60 scale-110'
                          : 'bg-[#0284C7] shadow-glow-red scale-110'
                        : isDirect
                          ? 'bg-emerald-500/60'
                          : 'bg-slate-600'
                  }`}
                />
                <div className="truncate flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-semibold text-xs text-white truncate flex items-center gap-1.5">
                      {isLocked && <Lock className="w-3 h-3 text-rose-400 flex-shrink-0" />}
                      <span>{formatServerName(server.name, language)}</span>
                    </span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded font-sans border font-semibold whitespace-nowrap ${badge.color}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-1 font-normal">
                    <span className="text-slate-300 font-mono">{server.speed}</span>
                    <span>•</span>
                    <span className="text-slate-400">{formatServerQuality(server.quality, language)}</span>
                    <span>•</span>
                    <span className="text-slate-400 font-mono">{serverIndexLabel}</span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center gap-2 text-[11px] text-slate-400 font-normal">
        <span className="text-red-400 font-semibold">💡 {t('guide')}:</span>
        <span>
          {isIndo
            ? t('guideIndoServerNotice')
            : isAnime
            ? t('guideAnimeServerNotice')
            : t('guideServerNotice')}
        </span>
      </div>
    </div>
  );
};
