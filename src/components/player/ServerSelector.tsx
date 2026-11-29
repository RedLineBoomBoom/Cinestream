import React, { useMemo, useRef, useState } from 'react';
import type { Server, MediaItem, Episode } from '../../types/media';
import { Server as ServerIcon, ShieldCheck, Loader2, Lock } from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { resolveBestServer } from '../../services/serverResolver';
import {
  formatServerName,
  formatServerQuality,
  getServerBadgeInfo,
  getDefaultServer,
  ensureDirectHlsServer,
  isAnimeMedia,
  isIndonesianMedia,
  isHentaiMedia,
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

  // Guarantee that Server 0 (Direct HLS), Server 5 (Server Indonesia), and Server 6 (Anime Hub) are ALWAYS present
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
          <div className="p-2 rounded-lg bg-[#E50914]/15 text-[#E50914]">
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
            <ShieldCheck className="w-3.5 h-3.5 text-[#E50914]" />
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
                        : 'bg-[#E50914]/15 border-[#E50914] text-white shadow-glow-red cursor-pointer'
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
                          : 'bg-[#E50914] shadow-glow-red scale-110'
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
