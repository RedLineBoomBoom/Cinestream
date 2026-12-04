import React, { useRef } from 'react';
import { Play, X, Clock, Sparkles, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import type { MediaItem } from '../../types/media';
import { useWatchlist } from '../../context/WatchlistContext';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatRemainingTime, formatGenre, getMediaTitle, getMediaPoster, getMediaBackdrop } from '../../utils/formatters';
import { getAbsoluteWatchUrl } from '../../utils/navigation';
import { buildCanonicalEpisodeId } from '../../utils/seriesNavigation';

interface ContinueWatchingRowProps {
  onPlayMedia: (media: MediaItem, resumeTime?: number, episodeId?: string) => void;
  onOpenDetails: (media: MediaItem) => void;
}

export const ContinueWatchingRow: React.FC<ContinueWatchingRowProps> = ({
  onPlayMedia,
  onOpenDetails,
}) => {
  const { historyItems, removeHistoryItem } = useWatchlist();
  const { playClick, playHover, playWhoosh } = useSound();
  const { t, language } = useLanguage();
  const sliderRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    playClick();
    if (!sliderRef.current) return;
    const { scrollLeft, clientWidth } = sliderRef.current;
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
    const scrollAmount = isMobileViewport ? clientWidth + 16 : clientWidth * 0.75;
    sliderRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
      behavior: 'smooth',
    });
  };

  // Group by mediaId so each series shows ONLY its most recently watched episode card (newest lastWatched)
  const inProgressItems = React.useMemo(() => {
    const rawInProgress = historyItems.filter(
      (item) => !item.completed && item.currentTime > 0 && item.duration > 0 && Boolean(item.media)
    );
    const byMedia = new Map<string, (typeof rawInProgress)[number]>();
    for (const item of rawInProgress) {
      const key = item.mediaId;
      const existing = byMedia.get(key);
      if (!existing || (item.lastWatched || 0) > (existing.lastWatched || 0)) {
        byMedia.set(key, item);
      }
    }
    return Array.from(byMedia.values()).sort((a, b) => (b.lastWatched || 0) - (a.lastWatched || 0));
  }, [historyItems]);

  if (inProgressItems.length === 0) {
    return null;
  }

  return (
    <section className="relative z-10 max-w-[1720px] 2xl:max-w-[1880px] 3xl:max-w-[2200px] 4xl:max-w-[2600px] mx-auto px-4 sm:px-8 lg:px-12 3xl:px-16 my-8 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded bg-gradient-to-br from-[#0EA5E9] to-[#4F46E5] flex items-center justify-center text-white shadow-md shadow-cyan-900/40 shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>{t('continueWatchingShelf')}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white font-bold">
                {inProgressItems.length}
              </span>
            </h2>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              {t('continueWatchingDesc')}
            </p>
          </div>
        </div>

        {/* Mobile Swipe Hint & Navigation Controls */}
        {inProgressItems.length > 1 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-slate-400 font-light flex items-center gap-0.5 sm:hidden mr-1 select-none">
              <ChevronRight className="w-3 h-3 text-cyan-400 animate-pulse" />
              <span>{language === 'en' ? 'Swipe' : 'Geser'}</span>
            </span>

            <button
              type="button"
              onClick={() => scroll('left')}
              className="p-1.5 rounded-full bg-white/[0.04] hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 active:scale-95 transition-all cursor-pointer"
              title={language === 'en' ? 'Previous' : 'Sebelumnya'}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              className="p-1.5 rounded-full bg-white/[0.04] hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 active:scale-95 transition-all cursor-pointer"
              title={language === 'en' ? 'Next' : 'Berikutnya'}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Cards Highlight Carousel (Centered 1-by-1 swipeable slider on mobile, responsive grid on desktop) */}
      <div
        ref={sliderRef}
        className="flex sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 4xl:grid-cols-7 gap-4 sm:gap-5 overflow-x-auto overflow-y-hidden sm:overflow-visible no-scrollbar scroll-smooth snap-x snap-mandatory pb-3 sm:pb-0 pt-1"
      >
        {inProgressItems.slice(0, 10).map((item) => {
          const effectiveEpId = buildCanonicalEpisodeId(
            item.mediaId,
            item.seasonNumber,
            item.episodeNumber,
            item.episodeId,
            item.media?.type === 'movie'
          );
          const itemKey = item.historyId || (effectiveEpId ? `${item.mediaId}__ep_${effectiveEpId}` : item.mediaId);
          const isSeriesEpisode = (item.media?.type !== 'movie') || Boolean(effectiveEpId || item.episodeNumber);
          const rawPercent = item.duration > 0 ? (item.currentTime / item.duration) * 100 : 0;
          const displayPercent = item.completed
            ? 100
            : item.currentTime > 0
            ? Math.min(100, Math.max(1, Math.round(rawPercent)))
            : 0;
          const barWidthPercent = item.completed
            ? 100
            : rawPercent > 0
            ? Math.min(100, Math.max(1, rawPercent))
            : 0;
          const remainingText = formatRemainingTime(item.currentTime, item.duration, language);

          const displayTitle = getMediaTitle(item.media, language);
          const displayBackdrop = getMediaBackdrop(item.media, language);
          const displayPoster = getMediaPoster(item.media, language);

          return (
            <div
              key={itemKey}
              onMouseEnter={playHover}
              className="w-full sm:w-auto shrink-0 snap-center sm:snap-start group relative flex flex-col rounded-xl sm:rounded-lg overflow-hidden bg-[#181818] border border-white/[0.08] hover:border-white/30 transition-all duration-300 sm:hover:scale-[1.03] shadow-lg sm:hover:shadow-2xl hover:shadow-black/95"
            >
              {/* Thumbnail Container */}
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    window.open(getAbsoluteWatchUrl(item.media.id, effectiveEpId), '_blank', 'noopener,noreferrer');
                    return;
                  }
                  playWhoosh();
                  onPlayMedia(item.media, item.currentTime, effectiveEpId);
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    window.open(getAbsoluteWatchUrl(item.media.id, effectiveEpId), '_blank', 'noopener,noreferrer');
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    playWhoosh();
                    onPlayMedia(item.media, item.currentTime, effectiveEpId);
                  }
                }}
                className="relative aspect-video w-full overflow-hidden bg-[#141414] cursor-pointer block no-underline text-inherit"
              >
                <img
                  src={item.episodeThumbnail || displayBackdrop || displayPoster || item.media.backdrop || item.media.poster}
                  alt={displayTitle}
                  loading="lazy"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 brightness-90 group-hover:brightness-100"
                />

                {/* Dark Vignette Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-black/30" />

                {/* Big Center Play Icon Button - Netflix White Circle */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-2xl group-hover:scale-110 transition-all duration-200">
                    <Play className="w-5 h-5 ml-0.5 fill-black" />
                  </div>
                </div>

                {/* Top Floating Badges */}
                <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between pointer-events-none">
                  <span className="text-[10px] font-sans uppercase tracking-wider px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-white border border-white/10 font-bold flex items-center gap-1">
                    <span>{item.media.type === 'movie' ? t('badgeFilm') : t('badgeSeries')}</span>
                    {isSeriesEpisode && (
                      <span className="text-[#46d369] font-mono font-bold">
                        • S{item.seasonNumber ?? 1}:E{item.episodeNumber ?? 1}
                      </span>
                    )}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {/* Open in New Tab Button */}
                    <a
                      href={getAbsoluteWatchUrl(item.media.id, effectiveEpId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        playClick();
                      }}
                      title={t('openInNewTabTooltip') || (language === 'en' ? 'Open in new tab' : 'Buka di tab baru')}
                      className="pointer-events-auto w-7 h-7 rounded-full bg-black/60 hover:bg-white/20 text-white flex items-center justify-center transition-all border border-white/20 hover:border-white cursor-pointer no-underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    {/* Dismiss / Remove Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        playClick();
                        removeHistoryItem(isSeriesEpisode ? item.mediaId : (item.historyId || item.mediaId), isSeriesEpisode ? undefined : effectiveEpId);
                      }}
                      title={t('removeFromHistory')}
                      className="pointer-events-auto w-7 h-7 rounded-full bg-black/60 hover:bg-[#0284C7] text-white flex items-center justify-center transition-all border border-white/20 hover:border-cyan-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Remaining Time Badge at Bottom Right */}
                <div className="absolute bottom-2.5 right-2.5 pointer-events-none">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/80 text-white backdrop-blur-md border border-white/10 font-medium">
                    {remainingText}
                  </span>
                </div>

                {/* Progress Bar at bottom of thumbnail - Nova Cyan */}
                <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                  <div
                    className="h-full bg-gradient-to-r from-[#06B6D4] to-[#6366F1] shadow-glow-red transition-all duration-300"
                    style={{ width: `${barWidthPercent}%` }}
                  />
                </div>
              </div>

              {/* Info & Action Row */}
              <div className="p-3.5 flex flex-col justify-between gap-2 flex-1">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      onClick={() => {
                        playClick();
                        onOpenDetails(item.media);
                      }}
                      className="font-sans font-bold text-white text-xs sm:text-sm truncate group-hover:text-white transition-colors cursor-pointer"
                    >
                      {displayTitle}
                    </h3>
                    <span className="text-[10px] font-mono text-cyan-400 font-bold shrink-0">
                      {displayPercent}%
                    </span>
                  </div>

                  {isSeriesEpisode ? (
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                      <span className="font-mono font-bold text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shrink-0">
                        S{item.seasonNumber ?? 1}:E{item.episodeNumber ?? 1}
                      </span>
                      <p className="text-[11px] text-brand-champagne/90 truncate font-light">
                        {item.episodeTitle || `${t('episodeProgress')} ${item.episodeNumber ?? 1}`}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {item.media.year} • {formatGenre(item.media.genres[0], language) || (language === 'en' ? 'Cinema' : 'Sinema')}
                    </p>
                  )}
                </div>

                {/* Bottom Buttons */}
                <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.05]">
                  <button
                    type="button"
                    onClick={() => {
                      playWhoosh();
                      onPlayMedia(item.media, item.currentTime, effectiveEpId);
                    }}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 min-w-0 border border-cyan-400/25 hover:border-cyan-400/55"
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" />
                    <span className="truncate">{language === 'en' ? 'Continue' : 'Lanjutkan'} · {displayPercent}%</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      onOpenDetails(item.media);
                    }}
                    title={t('detailsReviews')}
                    className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-400 hover:text-white border border-white/[0.08] transition-all shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
