import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Star,
  Plus,
  Check,
  Share2,
  ExternalLink,
  Award,
  Globe,
  Clapperboard,
  Sparkles,
} from 'lucide-react';
import type { MediaItem, Server, Episode } from '../../types/media';
import { FilmographyModal } from '../explore/FilmographyModal';
import { type CurationTarget, splitMultipleNames } from '../../services/curation';
import { CinematicPlayer } from '../player/CinematicPlayer';
import { ServerSelector } from '../player/ServerSelector';
import { EpisodeList } from '../player/EpisodeList';
import { CommunityReviewsSection } from './CommunityReviewsSection';
import { fetchMediaReviews } from '../../services/reviewService';
import { EpisodeCountdownBadge } from '../common/EpisodeCountdownBadge';
import { MovieCard } from '../home/MovieCard';
import { useWatchlist } from '../../context/WatchlistContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { getImdbUrl } from '../../services/imdb';
import { getSeriesStatus, formatGenre, getMediaTitle, getMediaSynopsis, getDefaultServer, ensureDirectHlsServer, formatAudioTracks, formatSubtitles, formatAgeRating } from '../../utils/formatters';
import { getAbsoluteWatchUrl } from '../../utils/navigation';
import {
  getAdjacentEpisodes,
  getFlattenedEpisodes,
  resolveEpisodeSeasonNumber,
  resolveEpisodeNumber,
  isEpisodeUnreleased,
} from '../../utils/seriesNavigation';
import { useAutoTranslateSynopsis } from '../../services/translator';

interface DetailModalProps {
  media: MediaItem | null;
  onClose: () => void;
  onPlayMedia: (media: MediaItem) => void;
  catalog: MediaItem[];
}

export const DetailModal: React.FC<DetailModalProps> = ({
  media,
  onClose,
  onPlayMedia,
  catalog,
}) => {
  useBodyScrollLock(Boolean(media));

  if (!media) return null;

  const { isInWatchlist, toggleWatchlist } = useWatchlist();
  const { playClick, playHover, playSuccess } = useSound();
  const { language, t } = useLanguage();
  const displayTitle = getMediaTitle(media, language);
  const { synopsis: autoSynopsis } = useAutoTranslateSynopsis(media, language);
  const displaySynopsis = autoSynopsis || getMediaSynopsis(media, language);

  // Duration localization: translate Indonesian terms when language is English
  const formatDuration = (dur?: string) => {
    if (!dur) return '';
    if (language === 'en') {
      return dur
        .replace(/j\b/g, 'h')
        .replace(/Musim/g, 'Season')
        .replace(/\bEpisode\b/g, 'Episodes');
    }
    return dur;
  };

  const [activeTab, setActiveTab] = useState<'info' | 'episodes' | 'reviews'>('info');
  const [activeServer, setActiveServer] = useState<Server>(() => {
    const srvs = ensureDirectHlsServer(media.servers, media);
    return getDefaultServer(srvs, undefined, media);
  });
  const [currentEpisode, setCurrentEpisode] = useState<Episode | undefined>(() => {
    const ep = media.seasons?.[0]?.episodes?.[0];
    if (!ep) return undefined;
    return {
      ...ep,
      servers: ensureDirectHlsServer(ep.servers, media, ep),
    };
  });
  const currentServers = useMemo(() => {
    return ensureDirectHlsServer(currentEpisode?.servers || media.servers, media, currentEpisode);
  }, [currentEpisode, media]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Community Reviews count state
  const [communityReviewsCount, setCommunityReviewsCount] = useState<number>(() => media.reviews?.length || 0);
  const [isTheaterMode, setIsTheaterMode] = useState(false);

  // Filmography / Country Curation Modal State
  const [curationTarget, setCurationTarget] = useState<CurationTarget | null>(null);
  const [isCurationOpen, setIsCurationOpen] = useState(false);

  const handleOpenCuration = (target: CurationTarget) => {
    playClick();
    setCurationTarget(target);
    setIsCurationOpen(true);
  };

  const isBookmarked = isInWatchlist(media.id);

  useEffect(() => {
    if (media.seasons && media.seasons.length > 0) {
      const firstEp = media.seasons[0].episodes[0];
      setCurrentEpisode(firstEp);
      setActiveServer(getDefaultServer(firstEp?.servers, media.servers, media, firstEp));
      setActiveTab('episodes');
    } else {
      setActiveServer(getDefaultServer(media.servers, undefined, media));
      setCurrentEpisode(undefined);
      setActiveTab('info');
    }
    
    // Sinkronkan jumlah ulasan komunitas
    let isMounted = true;
    fetchMediaReviews(media.id)
      .then((revs) => {
        if (isMounted) setCommunityReviewsCount(revs.length);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [media.id]);

  // Flatten all episodes across seasons in chronological order
  const allEpisodes = React.useMemo(() => {
    if (media.type === 'movie') return [];
    return getFlattenedEpisodes(media.seasons);
  }, [media.type, media.seasons]);

  // High-accuracy, season-aware resolution of Previous and Next episodes
  const { prevEpisode, nextEpisode: rawNextEpisode } = React.useMemo(() => {
    return getAdjacentEpisodes({
      currentEpisode,
      seasons: media.seasons,
      allEpisodes,
    });
  }, [currentEpisode, media.seasons, allEpisodes]);

  // Filter nextEpisode if it has not been released yet
  const nextEpisode = React.useMemo(() => {
    if (!rawNextEpisode) return undefined;
    if (isEpisodeUnreleased(rawNextEpisode, media)) {
      return undefined;
    }
    return rawNextEpisode;
  }, [rawNextEpisode, media]);

  const [autoPlayNext, setAutoPlayNext] = useState(false);

  const handleSelectEpisode = (ep: Episode, shouldAutoPlay = false) => {
    if (shouldAutoPlay) {
      setAutoPlayNext(true);
    }
    const resolvedSNum = resolveEpisodeSeasonNumber(ep, media.seasons);
    const resolvedEpNum = resolveEpisodeNumber(ep);
    const safeEpServers = ensureDirectHlsServer(ep.servers, media, { ...ep, seasonNumber: resolvedSNum, episodeNumber: resolvedEpNum });
    const safeEp: Episode = {
      ...ep,
      seasonNumber: resolvedSNum,
      episodeNumber: resolvedEpNum,
      servers: safeEpServers,
    };

    const activeIndex = currentServers.findIndex((s: Server) => s.id === activeServer?.id);
    const sameSrv = safeEp.servers?.find((s: Server) => s.id === activeServer?.id)
      || (activeIndex >= 0 && safeEp.servers && safeEp.servers[activeIndex]);
    const targetServer = sameSrv || getDefaultServer(safeEp.servers, media.servers, media, safeEp);
    setCurrentEpisode(safeEp);
    setActiveServer(targetServer);
  };

  const handleNextEpisode = () => {
    if (nextEpisode) {
      playClick();
      setAutoPlayNext(true);
      handleSelectEpisode(nextEpisode, true);
    }
  };

  const handlePrevEpisode = () => {
    if (prevEpisode) {
      playClick();
      setAutoPlayNext(true);
      handleSelectEpisode(prevEpisode, true);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isTheaterMode) {
          setIsTheaterMode(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isTheaterMode]);

  const handleShare = () => {
    playClick();
    const url = getAbsoluteWatchUrl(media.id, currentEpisode?.id);
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };


  const recommendations = catalog
    .filter((item) => item.id !== media.id && (item.type === media.type || item.genres.some((g) => media.genres.includes(g))))
    .slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto bg-black/90 backdrop-blur-2xl overscroll-contain">
      <div className="fixed inset-0 touch-none" onClick={onClose} />

      {/* Modal Box */}
      <div
        className={`relative w-full transition-all duration-500 ${
          isTheaterMode ? 'max-w-[96vw] max-h-[98vh] bg-[#141414] border-white/20' : 'max-w-5xl max-h-[94vh] bg-[#181818] border-white/10'
        } border rounded-2xl shadow-2xl overflow-hidden my-auto z-10 flex flex-col`}
      >
        {/* Floating Open in New Tab Button */}
        <a
          href={getAbsoluteWatchUrl(media.id, currentEpisode?.id)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => playClick()}
          onMouseEnter={playHover}
          aria-label={language === 'en' ? 'Open in new tab' : 'Buka di tab baru'}
          title={t('openInNewTabTooltip') || (language === 'en' ? 'Open in new tab' : 'Buka di tab baru')}
          className="absolute top-4 right-16 z-40 p-2.5 rounded-full bg-black/70 hover:bg-[#0284C7] hover:text-white border border-white/10 text-white transition-all shadow-xl backdrop-blur-md no-underline cursor-pointer flex items-center justify-center"
        >
          <ExternalLink className="w-4 h-4" />
        </a>

        {/* Floating Close Button */}
        <button
          onClick={() => {
            playClick();
            onClose();
          }}
          onMouseEnter={playHover}
          aria-label={language === 'en' ? 'Close' : 'Tutup'}
          className="absolute top-4 right-4 z-40 p-2.5 rounded-full bg-black/70 hover:bg-[#0284C7] hover:text-white border border-white/10 text-white transition-all shadow-xl backdrop-blur-md"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 p-3 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
          {/* Top Video Player Section */}
          <div className="space-y-3">
            <CinematicPlayer
              key={media.id}
              media={media}
              currentEpisode={currentEpisode}
              activeServer={activeServer}
              servers={currentServers}
              onSelectServer={(srv) => setActiveServer(srv)}
              autoPlay={autoPlayNext}
              isTheaterMode={isTheaterMode}
              onToggleTheaterMode={() => setIsTheaterMode((prev) => !prev)}
              onNextEpisode={handleNextEpisode}
              onPrevEpisode={handlePrevEpisode}
              nextEpisode={nextEpisode}
              prevEpisode={prevEpisode}
            />

            {/* Server Selector Bar */}
            <ServerSelector
              servers={currentServers}
              activeServerId={activeServer?.id || ''}
              media={media}
              currentEpisode={currentEpisode}
              onSelectServer={(srv) => setActiveServer(srv)}
            />
          </div>

          {/* Title & Metadata Row */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-white/[0.06]">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-md bg-[#0284C7] text-white text-[10px] font-sans font-bold uppercase tracking-wider shadow-sm">
                  {media.type.toUpperCase()}
                </span>
                {(() => {
                  const seriesStatus = getSeriesStatus(media);
                  if (!seriesStatus) return null;
                  if (seriesStatus.completedSeasonsLabel && seriesStatus.ongoingSeasonLabel) {
                    return (
                      <>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm">
                          <span className="text-xs leading-none">✓</span>
                          <span>{seriesStatus.completedSeasonsLabel}</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                          <span>{seriesStatus.ongoingSeasonLabel}</span>
                          {seriesStatus.progressText && (
                            <span className="text-[9px] opacity-80 font-mono">({seriesStatus.progressText})</span>
                          )}
                        </span>
                        <EpisodeCountdownBadge
                          airDate={media.nextEpisodeToAir}
                          episodeInfo={media.nextEpisodeInfo}
                        />
                      </>
                    );
                  }
                  return (
                    <>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 ${seriesStatus.badgeClass}`}
                      >
                        {seriesStatus.isOngoing ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        ) : (
                          <span className="text-xs leading-none">✓</span>
                        )}
                        <span>
                          {seriesStatus.isOngoing
                            ? (seriesStatus.ongoingSeasonLabel || seriesStatus.label)
                            : (seriesStatus.completedSeasonsLabel || seriesStatus.label)}
                        </span>
                        {seriesStatus.progressText && (
                          <span className="text-[9px] opacity-80 font-mono">({seriesStatus.progressText})</span>
                        )}
                      </span>
                      {(seriesStatus.isOngoing || Boolean(media.nextEpisodeToAir)) && (
                        <EpisodeCountdownBadge
                          airDate={media.nextEpisodeToAir}
                          episodeInfo={media.nextEpisodeInfo}
                        />
                      )}
                    </>
                  );
                })()}
                <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] text-slate-300 text-xs font-light">
                  {media.quality?.replace(/4K ULTRA HD/gi, '1080p Full HD').replace(/4K/gi, 'HD') || 'HD'}
                </span>
                {/* Official IMDb Pill Badge */}
                <a
                  href={media.imdbUrl || (media.imdbId ? getImdbUrl(media.imdbId) : 'https://www.imdb.com')}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={language === 'en' ? 'Open official data on IMDb.com' : 'Buka data resmi di IMDb.com'}
                  className="px-2.5 py-0.5 rounded-full bg-[#F5C518]/15 hover:bg-[#F5C518]/25 text-[#F5C518] border border-[#F5C518]/30 text-xs flex items-center gap-1.5 font-semibold transition-all hover:scale-105 group"
                >
                  <span className="bg-[#F5C518] text-black font-black text-[10px] px-1 py-0.2 rounded-sm leading-tight tracking-wider">
                    IMDb
                  </span>
                  <span>{(media.imdbRating || media.rating).toFixed(1)}</span>
                  <Star className="w-3 h-3 fill-[#F5C518] text-[#F5C518]" />
                  {media.imdbVotes && (
                    <span className="text-[10px] text-slate-300 font-normal hidden sm:inline">
                      ({media.imdbVotes})
                    </span>
                  )}
                  <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity" />
                </a>
                {media.rottenTomatoes && (
                  <span className="px-2 py-0.5 rounded bg-white/[0.03] text-slate-300 border border-white/10 text-xs font-light">
                    {media.rottenTomatoes}% RT
                  </span>
                )}
                <span className="text-xs text-slate-400 font-light tracking-wide">
                  {media.year} • {formatDuration(media.duration)} • {formatAgeRating(media.ageRating, language)}
                </span>
              </div>

              <h2 className="text-2xl sm:text-4xl font-display font-black text-white tracking-wide uppercase">
                {displayTitle}
              </h2>

              {media.originalTitle && media.originalTitle !== displayTitle && (
                <p className="text-xs text-slate-400 font-sans">
                  {language === 'en' ? 'Original / Alternative Title' : 'Judul Asli / Alternatif'}: {media.originalTitle}
                </p>
              )}

              {/* Genre Pills */}
              {media.genres && media.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {media.genres.map((g) => (
                    <button
                      key={g}
                      onClick={() => handleOpenCuration({ type: 'genre', name: g })}
                      onMouseEnter={playHover}
                      className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.05] hover:bg-[#0284C7]/20 text-slate-300 hover:text-white text-xs border border-white/10 hover:border-[#0284C7]/40 font-medium transition-all duration-200 cursor-pointer shadow-sm hover:shadow-glow-red/20"
                      title={language === 'en' ? `Explore all ${formatGenre(g, 'en')} titles` : `Jelajahi semua film & series ${formatGenre(g, 'id')}`}
                    >
                      <span>{formatGenre(g, language)}</span>
                      <Sparkles className="w-2.5 h-2.5 text-[#0284C7] transition-colors" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5 flex-shrink-0">
              <button
                onClick={() => {
                  const added = toggleWatchlist(media.id, media);
                  if (added) playSuccess();
                  else playClick();
                }}
                onMouseEnter={playHover}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs font-semibold tracking-wide transition-all ${
                  isBookmarked
                    ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-glow-red'
                    : 'bg-white/[0.05] border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {isBookmarked ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{language === 'en' ? 'In Watchlist' : 'Tersimpan'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{language === 'en' ? 'My Watchlist' : 'Daftar Saya'}</span>
                  </>
                )}
              </button>

              <button
                onClick={handleShare}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white hover:bg-white/10 text-xs font-medium transition-all"
              >
                <Share2 className="w-3.5 h-3.5 text-slate-300" />
                <span>{copiedLink ? (language === 'en' ? 'Link Copied' : 'Tautan Disalin') : (language === 'en' ? 'Share' : 'Bagikan')}</span>
              </button>

              <button
                onClick={() => {
                  playClick();
                  const targetStream =
                    activeServer?.url ||
                    (currentEpisode ? currentEpisode.videoUrl : getDefaultServer(media.servers, undefined, media)?.url);
                  if (targetStream) {
                    window.open(targetStream, '_blank', 'noopener,noreferrer');
                  }
                }}
                onMouseEnter={playHover}
                title={t('openInFullTabTooltip')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-red-600/20 hover:from-amber-500 hover:to-red-600 text-amber-200 hover:text-black border border-amber-500/40 text-xs font-bold transition-all cursor-pointer group shadow-sm hover:shadow-glow-gold"
              >
                <ExternalLink className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                <span>{t('openInFullTab')} ↗</span>
              </button>

              <a
                href={getAbsoluteWatchUrl(media.id, currentEpisode?.id)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playClick()}
                onMouseEnter={playHover}
                title={t('openInNewTabTooltip')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white hover:bg-white/10 hover:border-[#0284C7]/40 text-xs font-medium transition-all no-underline"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{t('openInNewTab')}</span>
              </a>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1.5 sm:gap-2 border-b border-white/[0.08] pb-2 overflow-x-auto no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0 scroll-smooth">
            {media.seasons && (
              <button
                onClick={() => {
                  playClick();
                  setActiveTab('episodes');
                }}
                onMouseEnter={playHover}
                className={`px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                  activeTab === 'episodes'
                    ? 'bg-[#0284C7] text-white shadow-glow-red'
                    : 'text-slate-400 hover:text-white bg-white/[0.04]'
                }`}
              >
                {language === 'en' ? 'Episodes' : 'Episode'} ({media.seasons.reduce((acc, s) => acc + s.episodes.length, 0)})
              </button>
            )}

            <button
              onClick={() => {
                playClick();
                setActiveTab('info');
              }}
              onMouseEnter={playHover}
              className={`px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                activeTab === 'info'
                  ? 'bg-[#0284C7] text-white shadow-glow-red'
                  : 'text-slate-400 hover:text-white bg-white/[0.04]'
              }`}
            >
              {language === 'en' ? 'Storyline & Cast' : 'Sinopsis & Pemeran'}
            </button>

            <button
              onClick={() => {
                playClick();
                setActiveTab('reviews');
              }}
              onMouseEnter={playHover}
              className={`px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                activeTab === 'reviews'
                  ? 'bg-[#0284C7] text-white shadow-glow-red'
                  : 'text-slate-400 hover:text-white bg-white/[0.04]'
              }`}
            >
              {language === 'en' ? `Audience Reviews (${communityReviewsCount})` : `Ulasan Penonton (${communityReviewsCount})`}
            </button>
          </div>

          {/* Tab 1: Episode Hub */}
          {activeTab === 'episodes' && media.seasons && (
            <EpisodeList
              mediaId={media.id}
              seasons={media.seasons}
              activeEpisodeId={currentEpisode?.id}
              status={media.status}
              isOngoing={media.isOngoing}
              totalEpisodes={media.totalEpisodes}
              releasedEpisodes={media.releasedEpisodes}
              currentSeasonTotalEpisodes={media.currentSeasonTotalEpisodes}
              currentSeasonReleasedEpisodes={media.currentSeasonReleasedEpisodes}
              completedSeasons={media.completedSeasons}
              ongoingSeason={media.ongoingSeason}
              nextEpisodeToAir={media.nextEpisodeToAir}
              nextEpisodeInfo={media.nextEpisodeInfo}
              networks={media.networks}
              originCountry={media.originCountry}
              originalLanguage={media.originalLanguage}
              tmdbId={media.tmdbId}
              onSelectEpisode={(ep) => handleSelectEpisode(ep, true)}
            />
          )}

          {/* Tab 2: Info & Synopsis */}
          {activeTab === 'info' && (
            <div className="space-y-6">
              {/* IMDb Official Verified Info Banner */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#F5C518]/10 via-black/40 to-white/[0.02] border border-[#F5C518]/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="bg-[#F5C518] text-black font-black text-xs px-1.5 py-0.5 rounded font-sans tracking-wide">
                      IMDb
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {language === 'en' ? 'Official IMDb Data' : 'Data Resmi IMDb'}
                    </span>
                    {media.imdbId && (
                      <span className="text-[11px] text-slate-400 font-mono">
                        ({media.imdbId})
                      </span>
                    )}
                  </div>

                  <a
                    href={media.imdbUrl || (media.imdbId ? getImdbUrl(media.imdbId) : 'https://www.imdb.com')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5C518] hover:bg-[#e0b415] text-black font-semibold text-xs transition-all shadow-sm hover:scale-105"
                  >
                    <span>{language === 'en' ? 'Visit IMDb ↗' : 'Kunjungi IMDb ↗'}</span>
                  </a>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-xs font-sans tracking-[0.2em] uppercase text-brand-champagne">
                    {language === 'en' ? 'Storyline & Synopsis' : 'Sinopsis & Alur Cerita'}
                  </h4>
                  <p className="text-sm sm:text-base text-slate-200 font-light leading-relaxed">
                    {displaySynopsis}
                  </p>
                  {media.imdbPlot && media.imdbPlot !== media.synopsis && (
                    <div className="pt-2 border-t border-white/[0.04]">
                      <span className="text-[11px] text-[#F5C518] font-medium block mb-0.5">
                        IMDb Official Storyline:
                      </span>
                      <p className="text-xs text-slate-300 italic font-serif leading-relaxed">
                        "{media.imdbPlot}"
                      </p>
                    </div>
                  )}
                </div>

                {(media.writer || media.awards) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/[0.06] text-xs">
                    {media.writer && (
                      <div className="p-2.5 rounded-lg bg-white/[0.02]">
                        <span className="text-slate-500 block text-[11px]">{language === 'en' ? 'Writer' : 'Penulis Skenario'}</span>
                        <span className="text-white font-medium">{media.writer}</span>
                      </div>
                    )}
                    {media.awards && (
                      <div className="p-2.5 rounded-lg bg-white/[0.02]">
                        <span className="text-slate-500 block text-[11px]">{language === 'en' ? 'Awards' : 'Penghargaan'}</span>
                        <span className="text-[#F5C518] font-medium flex items-center gap-1">
                          <Award className="w-3 h-3 shrink-0" />
                          {media.awards}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Technical Specifications */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] text-xs">
                <div>
                  <span className="text-slate-500 block mb-1">{language === 'en' ? 'Director' : 'Sutradara'}</span>
                  {media.director ? (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-white">
                      {splitMultipleNames(media.director).map((dir, idx, arr) => (
                        <React.Fragment key={dir}>
                          <button
                            onClick={() => handleOpenCuration({ type: 'director', name: dir })}
                            onMouseEnter={playHover}
                            className="group inline-flex items-center gap-1 hover:text-brand-champagne transition-all cursor-pointer"
                            title={language === 'en' ? `View all films directed by ${dir}` : `Lihat semua film karya ${dir}`}
                          >
                            <span className="underline decoration-white/20 group-hover:decoration-brand-gold underline-offset-4 transition-colors">
                              {dir}
                            </span>
                            <Clapperboard className="w-3 h-3 text-brand-gold/70 group-hover:text-brand-gold transition-colors shrink-0" />
                          </button>
                          {idx < arr.length - 1 && <span className="text-slate-500 font-normal">,</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  ) : (
                    <span className="font-medium text-white">-</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{language === 'en' ? 'Country' : 'Negara Produksi'}</span>
                  {media.country ? (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-white">
                      {splitMultipleNames(media.country).map((cntry, idx, arr) => (
                        <React.Fragment key={cntry}>
                          <button
                            onClick={() => handleOpenCuration({ type: 'country', name: cntry })}
                            onMouseEnter={playHover}
                            className="group inline-flex items-center gap-1 hover:text-brand-champagne transition-all cursor-pointer"
                            title={language === 'en' ? `Explore all titles from ${cntry}` : `Jelajahi semua film dari ${cntry}`}
                          >
                            <span className="underline decoration-white/20 group-hover:decoration-brand-gold underline-offset-4 transition-colors">
                              {cntry}
                            </span>
                            <Globe className="w-3 h-3 text-brand-gold/70 group-hover:text-brand-gold transition-colors shrink-0" />
                          </button>
                          {idx < arr.length - 1 && <span className="text-slate-500 font-normal">,</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  ) : (
                    <span className="font-medium text-white">-</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{language === 'en' ? 'Audio Format' : 'Format Audio'}</span>
                  <span className="font-medium text-white">{formatAudioTracks(media.audioTracks, language)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{language === 'en' ? 'Subtitles' : 'Takarir / Subtitle'}</span>
                  <span className="font-medium text-brand-champagne">{formatSubtitles(media.subtitles, language)}</span>
                </div>
              </div>

              {/* Cast Members */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-sans tracking-[0.2em] uppercase text-slate-400">
                    {language === 'en' ? 'Top Cast' : 'Daftar Pemeran Utama'}
                  </h4>
                  <span className="text-[10px] font-mono text-slate-500">
                    {language === 'en' ? 'Click cast member to view filmography' : 'Klik pemeran untuk lihat filmografi'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {media.cast.map((c) => (
                    <button
                      key={c.name}
                      onClick={() => handleOpenCuration({ type: 'cast', name: c.name, avatar: c.avatar, role: c.role })}
                      onMouseEnter={playHover}
                      className="group flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:border-brand-gold/50 hover:bg-white/[0.04] transition-all text-left cursor-pointer"
                      title={language === 'en' ? `View filmography of ${c.name}` : `Lihat filmografi ${c.name}`}
                    >
                      <img
                        src={c.avatar}
                        alt={c.name}
                        className="w-10 h-10 rounded-full object-cover border border-white/10 group-hover:border-brand-gold/70 group-hover:scale-105 transition-all"
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-xs text-white group-hover:text-brand-champagne truncate transition-colors">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate font-light">
                          {c.role}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Reviews */}
          {activeTab === 'reviews' && (
            <div className="pt-2 animate-in fade-in duration-300">
              <CommunityReviewsSection
                media={media}
                onReviewCountChange={setCommunityReviewsCount}
              />
            </div>
          )}

          {/* Similar Recommendations */}
          {recommendations.length > 0 && (
            <div className="pt-6 border-t border-white/[0.06] space-y-4">
              <h4 className="text-sm font-display font-medium text-white uppercase tracking-wider">
                {language === 'en' ? 'More Like This' : 'Karya Terkait Pilihan'}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {recommendations.map((rec) => (
                  <MovieCard
                    key={rec.id}
                    media={rec}
                    onPlay={() => onPlayMedia(rec)}
                    onOpenDetails={() => onPlayMedia(rec)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filmography & Country Curation Modal */}
      <FilmographyModal
        isOpen={isCurationOpen}
        onClose={() => setIsCurationOpen(false)}
        target={curationTarget}
        catalog={media ? (catalog.some((c) => c.id === media.id) ? catalog : [media, ...catalog]) : catalog}
        onSelectMedia={(selected) => {
          setIsCurationOpen(false);
          onClose();
          onPlayMedia(selected);
        }}
      />
    </div>
  );
};
