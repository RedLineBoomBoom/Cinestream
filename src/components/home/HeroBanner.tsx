import React, { useState, useEffect, useRef } from 'react';
import { Play, Info, Plus, Check, ExternalLink, Volume2, VolumeX, Sparkles, Film, Star } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import type { MediaItem } from '../../types/media';
import { useWatchlist } from '../../context/WatchlistContext';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { fetchLogoForMedia, fetchTrailerForMedia } from '../../services/tmdb';
import { useAutoTranslateSynopsis } from '../../services/translator';
import { formatGenre, getMediaTitle, getMediaBackdrop, getMediaSynopsis } from '../../utils/formatters';
import { getMediaWatchUrl, getAbsoluteWatchUrl } from '../../utils/navigation';
import { EpisodeCountdownBadge } from '../common/EpisodeCountdownBadge';

interface HeroBannerProps {
  featuredItems: MediaItem[];
  onPlay: (media: MediaItem) => void;
  onOpenDetails: (media: MediaItem) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  featuredItems,
  onPlay,
  onOpenDetails,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const { isInWatchlist, toggleWatchlist } = useWatchlist();
  const { playClick, playHover, playSuccess, playWhoosh } = useSound();
  const { t, language } = useLanguage();

  const currentMedia = featuredItems[currentIndex] || featuredItems[0];
  const displayTitle = getMediaTitle(currentMedia, language);
  // Keep banner backdrop image fixed and stable across language toggles
  const displayBackdrop = currentMedia?.backdrop || currentMedia?.backdropEn || currentMedia?.backdropId || getMediaBackdrop(currentMedia);
  const isBookmarked = currentMedia ? isInWatchlist(currentMedia.id) : false;
  const { synopsis: autoHeroSynopsis } = useAutoTranslateSynopsis(currentMedia, language);

  const [mediaLogo, setMediaLogo] = useState<string | undefined>(currentMedia?.logoUrl);

  // YouTube Trailer State (Auto-plays after viewing photo for a few moments)
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isBannerInView, setIsBannerInView] = useState(true);
  const bannerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Helper to immediately terminate YouTube video playback and buffer downloads
  const stopTrailerPlayback = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'stopVideo', args: [] }),
        '*'
      );
    } catch {}
    setShowTrailer(false);
  };

  // Toggle trailer mute state seamlessly via postMessage
  const toggleTrailerMute = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    playClick();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    try {
      const targetWin = iframeRef.current?.contentWindow;
      if (targetWin) {
        if (nextMuted) {
          targetWin.postMessage(
            JSON.stringify({
              event: 'command',
              func: 'mute',
              args: [],
            }),
            '*'
          );
        } else {
          targetWin.postMessage(
            JSON.stringify({
              event: 'command',
              func: 'unMute',
              args: [],
            }),
            '*'
          );
          targetWin.postMessage(
            JSON.stringify({
              event: 'command',
              func: 'setVolume',
              args: [100],
            }),
            '*'
          );
        }
      }
    } catch {}
  };

  // Touch swipe support for mobile hero banner switching
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return;
    const distance = touchStartX.current - touchEndX.current;
    const isLeftSwipe = distance > 45;
    const isRightSwipe = distance < -45;

    if (isLeftSwipe && featuredItems.length > 1) {
      playClick();
      stopTrailerPlayback();
      setCurrentIndex((prev) => (prev + 1) % featuredItems.length);
    } else if (isRightSwipe && featuredItems.length > 1) {
      playClick();
      stopTrailerPlayback();
      setCurrentIndex((prev) => (prev - 1 + featuredItems.length) % featuredItems.length);
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  // Stop trailer and cut bandwidth immediately when user scrolls away from the banner
  useEffect(() => {
    const el = bannerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const inView = entry.isIntersecting && entry.intersectionRatio >= 0.25;
        setIsBannerInView(inView);
        if (!inView) {
          stopTrailerPlayback();
        }
      },
      { threshold: [0, 0.25, 0.5] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Stop trailer and cut bandwidth when browser tab is hidden or minimized
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopTrailerPlayback();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Fetch official YouTube trailer key whenever the current hero item changes
  useEffect(() => {
    let isMounted = true;
    setShowTrailer(false);
    setTrailerKey(null);
    setIsMuted(true);

    // Always dynamically resolve verified widescreen trailer to avoid stale/portrait cached keys
    if (currentMedia?.tmdbId) {
      fetchTrailerForMedia(currentMedia.tmdbId, currentMedia.type, currentMedia.title).then((tr) => {
        if (isMounted && tr?.key) {
          setTrailerKey(tr.key);
        }
      });
    } else if (currentMedia?.trailerYoutubeKey) {
      setTrailerKey(currentMedia.trailerYoutubeKey);
    }

    return () => {
      isMounted = false;
    };
  }, [currentMedia?.id, currentMedia?.tmdbId, currentMedia?.type, currentMedia?.title]);

  // Auto-play trailer after viewing the photo for 3.5 seconds, only if banner is actively in viewport & trailer exists.
  // In native Android APK (Capacitor), do NOT autoplay background YouTube iframes to prevent Android WebView
  // from triggering Google's automated traffic checkpoint ("Masuk untuk mengonfirmasi bahwa Anda bukan bot").
  const isNativeApp = typeof window !== 'undefined' && Capacitor.isNativePlatform();

  useEffect(() => {
    if (isNativeApp || !isBannerInView || !trailerKey) {
      setShowTrailer(false);
      return;
    }

    const timer = setTimeout(() => {
      setShowTrailer(true);
    }, 3500);

    return () => {
      clearTimeout(timer);
    };
  }, [currentMedia?.id, isBannerInView, trailerKey, isNativeApp]);

  // Listen to YouTube player state: let trailer play until the end, then advance to next banner highlight
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof event.origin === 'string' && !event.origin.includes('youtube')) return;

      try {
        let data = event.data;
        if (typeof data === 'string') {
          if (data.startsWith('{') && data.endsWith('}')) {
            data = JSON.parse(data);
          } else {
            return;
          }
        }

        if (!data || typeof data !== 'object') return;

        // If YouTube throws an error or bot challenge, gracefully hide trailer iframe and keep backdrop photo
        if (data.event === 'onError' || (data.event === 'onStateChange' && data.info === -1 && showTrailer)) {
          setShowTrailer(false);
          return;
        }

        // YouTube IFrame API reports ended state via:
        // 1. data.event === 'onStateChange' with data.info === 0 (0 = YT.PlayerState.ENDED)
        // 2. data.event === 'infoDelivery' with data.info?.playerState === 0
        const isEnded =
          (data.event === 'onStateChange' && (data.info === 0 || data.info?.playerState === 0)) ||
          (data.event === 'infoDelivery' && data.info?.playerState === 0);

        // Also check if current play time reached near end of duration
        const isNearEnd =
          data.info &&
          typeof data.info.currentTime === 'number' &&
          typeof data.info.duration === 'number' &&
          data.info.duration > 0 &&
          data.info.currentTime >= data.info.duration - 0.5;

        if (isEnded || isNearEnd) {
          // Trailer reached the very end! Advance smoothly to next banner
          setShowTrailer(false);
          setIsMuted(true);
          setCurrentIndex((prev) => (prev + 1) % featuredItems.length);
        }
      } catch {
        // Ignore non-json or unrelated messages
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [featuredItems.length, showTrailer]);

  useEffect(() => {
    let isMounted = true;
    if (currentMedia?.logoUrl) {
      setMediaLogo(currentMedia.logoUrl);
    } else if (currentMedia?.tmdbId) {
      fetchLogoForMedia(currentMedia.tmdbId, currentMedia.type).then((logo) => {
        if (isMounted && logo) {
          setMediaLogo(logo);
        }
      });
    } else {
      setMediaLogo(undefined);
    }
    return () => {
      isMounted = false;
    };
  }, [currentMedia?.id, currentMedia?.logoUrl, currentMedia?.tmdbId, currentMedia?.type]);

  // Carousel slide timer:
  // - If trailer is actively playing, DO NOT auto-advance on timer; let it play until it ends!
  // - If trailer is not playing (e.g. photo only, or no trailer available), advance every 12 seconds.
  useEffect(() => {
    if (featuredItems.length <= 1) return;

    // When trailer is actively playing, let the trailer play completely until it ends!
    if (showTrailer) {
      // Safety fallback: only if the ended event is completely blocked or dropped (e.g. strict adblocker),
      // advance after 210s (3.5 minutes) so the carousel doesn't remain frozen indefinitely.
      const safetyTimeout = setTimeout(() => {
        setShowTrailer(false);
        setIsMuted(true);
        setCurrentIndex((prev) => (prev + 1) % featuredItems.length);
      }, 210000);
      return () => clearTimeout(safetyTimeout);
    }

    // When trailer is NOT playing:
    // If no trailer is available or banner is out of view, advance slide on timer
    if (!trailerKey || !isBannerInView) {
      const interval = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % featuredItems.length);
      }, isBannerInView ? 12000 : 16000);
      return () => clearInterval(interval);
    }
  }, [featuredItems.length, showTrailer, trailerKey, isBannerInView]);

  const formatDuration = (dur?: string) => {
    if (!dur) return '';
    if (language === 'en') {
      return dur
        .replace(/j\b/g, 'h')
        .replace(/m\b/g, 'm')
        .replace(/Musim/g, 'Season')
        .replace(/\bEpisode\b/g, 'Episodes');
    }
    return dur;
  };

  if (!currentMedia) return null;

  return (
    <div
      ref={bannerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative w-full min-h-[520px] sm:min-h-[560px] lg:h-[80vh] lg:min-h-[580px] lg:max-h-[820px] 2xl:max-h-[880px] 3xl:max-h-[1000px] 4xl:max-h-[1100px] flex items-end justify-start pb-4 sm:pb-5 lg:pb-7 pt-16 sm:pt-20 lg:pt-24 select-none"
    >
      {/* Full bleed cinematic backdrop */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Photo Backdrop */}
        <img
          key={currentMedia.id}
          src={displayBackdrop || currentMedia.backdrop}
          alt={displayTitle}
          className={`w-full h-full object-cover object-center scale-[1.03] animate-ken-burns filter brightness-90 transition-opacity duration-1000 ${
            showTrailer && trailerKey ? 'opacity-25 blur-sm scale-105' : 'opacity-100'
          }`}
        />

        {/* Cinematic Auto-playing YouTube Trailer (480p, Muted, Netflix-style) - Web/Desktop only */}
        {!isNativeApp && showTrailer && trailerKey && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-1000 animate-in fade-in">
            <iframe
              ref={iframeRef}
              src={`https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&mute=1&controls=0&showinfo=0&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&iv_load_policy=3&disablekb=1&vq=medium${
                typeof window !== 'undefined' &&
                window.location.origin &&
                !window.location.origin.includes('localhost') &&
                !window.location.origin.startsWith('capacitor://')
                  ? `&origin=${encodeURIComponent(window.location.origin)}`
                  : ''
              }`}
              title={`${displayTitle} Official Trailer`}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="autoplay; encrypted-media"
              onLoad={() => {
                try {
                  // Register listening with YouTube IFrame API to receive playback and ended events
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening' }),
                    '*'
                  );
                  // Explicitly lock playback quality to 480p ('medium')
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'command', func: 'setPlaybackQuality', args: ['medium'] }),
                    '*'
                  );
                } catch {}
              }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[115vw] h-[115vh] min-w-[177.77vh] min-h-[56.25vw] pointer-events-none scale-105 filter brightness-95 contrast-105"
            />
          </div>
        )}

        {/* Bottom gradient — seamless Obsidian Noir (#07080c) fade */}
        <div
          className={`absolute inset-x-0 bottom-0 pointer-events-none transition-all duration-700 ${
            showTrailer && trailerKey ? 'h-[38%]' : 'h-[50%]'
          }`}
          style={{
            background: showTrailer && trailerKey
              ? 'linear-gradient(to top, #07080c 0%, #07080c 10%, rgba(7,8,12,0.72) 38%, rgba(7,8,12,0.18) 72%, transparent 100%)'
              : 'linear-gradient(to top, #07080c 0%, #07080c 14%, rgba(7,8,12,0.85) 42%, rgba(7,8,12,0.28) 76%, transparent 100%)',
          }}
        />
        {/* Left vignette for editorial typography legibility */}
        <div
          className={`absolute inset-0 pointer-events-none transition-all duration-700 ${
            showTrailer && trailerKey
              ? 'bg-gradient-to-r from-[#07080c]/92 via-[#07080c]/35 to-transparent lg:w-[48%] w-full'
              : 'bg-gradient-to-r from-[#07080c]/96 via-[#07080c]/50 to-transparent lg:w-[56%] w-full'
          }`}
        />
        {/* Top navbar fade */}
        <div className="absolute top-0 inset-x-0 h-28 sm:h-32 bg-gradient-to-b from-[#07080c]/85 via-[#07080c]/30 to-transparent pointer-events-none" />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 max-w-[1720px] 2xl:max-w-[1880px] 3xl:max-w-[2200px] 4xl:max-w-[2600px] mx-auto px-4 sm:px-8 lg:px-12 3xl:px-16 w-full">
        <div className="max-w-xl sm:max-w-2xl lg:max-w-3xl 3xl:max-w-4xl space-y-2.5 sm:space-y-3 lg:space-y-3.5">
          {/* Editorial Cinema Metadata & Technical Spec Strip */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            {/* Custom Spotlight Badge vs Luxury Gold/Crimson Premiere Pill */}
            {currentMedia.isSpotlight || currentMedia.customBadge ? (
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.14em] shadow-lg ${
                  currentMedia.customBadgeColor === 'red'
                    ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-red-900/50 border border-red-400/40'
                    : currentMedia.customBadgeColor === 'purple'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-purple-900/50 border border-purple-400/40'
                    : currentMedia.customBadgeColor === 'emerald'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-emerald-900/50 border border-emerald-400/40'
                    : currentMedia.customBadgeColor === 'cyan'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-black shadow-cyan-900/50 border border-cyan-300'
                    : 'gold-foil-badge'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>{currentMedia.customBadge || (language === 'en' ? "CRITERION SPOTLIGHT" : 'SOROTAN UTAMA')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white text-[10px] sm:text-[10.5px] font-black uppercase tracking-[0.16em] border border-white/20 shadow-[0_4px_16px_rgba(14,165,233,0.42)]">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-200 animate-pulse" />
                <span>TOP 10 PREMIERE</span>
              </div>
            )}

            {/* Nova Rating Badge */}
            {currentMedia.rating > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/65 border border-cyan-400/50 text-white text-[10.5px] sm:text-xs font-mono font-bold backdrop-blur-md shadow-sm">
                <Star className="w-3 h-3 fill-cyan-400 text-cyan-400" />
                <span>{currentMedia.rating.toFixed(1)}</span>
              </div>
            )}

            {/* Release Year */}
            {currentMedia.year ? (
              <span className="text-white/95 font-mono font-semibold text-xs sm:text-sm tracking-wider px-1">
                {currentMedia.year}
              </span>
            ) : null}

            {/* Age Rating Box */}
            <span className="px-2 py-0.5 bg-white/[0.06] border border-white/20 text-white/90 text-[9.5px] sm:text-[10px] font-mono font-bold rounded uppercase tracking-widest backdrop-blur-md">
              {currentMedia.ageRating || '16+'}
            </span>

            {/* Technical Quality Badge */}
            <span className="px-2 py-0.5 bg-cyan-500/15 border border-cyan-400/45 text-cyan-200 text-[9.5px] sm:text-[10px] font-mono font-bold rounded tracking-widest uppercase backdrop-blur-md">
              4K • DOLBY VISION
            </span>

            <span className="text-[11px] sm:text-xs text-slate-300 font-medium">
              {formatDuration(currentMedia.duration)} • {language === 'en' ? 'Multi-Sub' : 'Sub Indo'}
            </span>

            {/* Episode Countdown Badge for Ongoing Series */}
            {currentMedia?.isOngoing && (
              <EpisodeCountdownBadge
                airDate={currentMedia.nextEpisodeToAir}
                episodeInfo={currentMedia.nextEpisodeInfo}
              />
            )}
          </div>

          {/* Grand Cinematic Title - Official Logo Image or High-Impact Typography */}
          {mediaLogo ? (
            <div className="py-0.5 sm:py-1 animate-in fade-in zoom-in-95 duration-500 min-h-[48px] sm:min-h-[72px] flex items-center">
              <img
                key={mediaLogo}
                src={mediaLogo}
                alt={displayTitle}
                className="max-h-16 sm:max-h-22 md:max-h-28 max-w-[80%] sm:max-w-[440px] w-auto object-contain drop-shadow-[0_14px_34px_rgba(0,0,0,0.95)] filter brightness-110 select-none pointer-events-none"
                onError={() => {
                  setMediaLogo(undefined);
                }}
              />
              <h1 className="sr-only">{displayTitle}</h1>
            </div>
          ) : (
            <h1 className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-display font-black text-white tracking-[0.02em] uppercase leading-[0.96] drop-shadow-[0_8px_30px_rgba(0,0,0,0.95)]">
              {displayTitle}
            </h1>
          )}

          {/* Custom Editorial Spotlight Tagline */}
          {currentMedia.customTagline && (
            <div className="flex items-center gap-2.5 py-0.5 animate-in fade-in slide-in-from-left-2 duration-300">
              <span className="w-6 h-[1px] bg-gradient-to-r from-cyan-400 to-transparent shrink-0" />
              <p className="text-xs sm:text-sm md:text-base editorial-serif italic text-cyan-200 drop-shadow-md">
                &ldquo;{currentMedia.customTagline}&rdquo;
              </p>
            </div>
          )}

          {/* Editorial Director Credit & Glassmorphic Genre Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="editorial-serif italic text-cyan-200 text-xs sm:text-sm tracking-wide">
              {currentMedia.director
                ? language === 'en'
                  ? `Directed by ${currentMedia.director}`
                  : `Karya Sutradara ${currentMedia.director}`
                : currentMedia.type === 'movie'
                ? language === 'en'
                  ? 'Feature Presentation'
                  : 'Sinema Layar Lebar'
                : language === 'en'
                ? 'Original Series'
                : 'Serial Orisinal'}
            </span>
            <span className="text-white/30 hidden sm:inline">•</span>
            <div className="flex flex-wrap gap-1.5">
              {currentMedia.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="px-2.5 sm:px-3 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.12] text-white/90 text-[10px] sm:text-[11px] font-medium backdrop-blur-md"
                >
                  {formatGenre(g, language)}
                </span>
              ))}
              {currentMedia.genres.length > 3 && (
                <span className="hidden sm:inline-flex px-2.5 sm:px-3 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.12] text-white/90 text-[10px] sm:text-[11px] font-medium backdrop-blur-md">
                  {formatGenre(currentMedia.genres[3], language)}
                </span>
              )}
            </div>
          </div>

          {/* Synopsis */}
          <p className="text-xs sm:text-sm text-slate-200/90 font-normal max-w-xl line-clamp-2 leading-relaxed drop-shadow-md transition-opacity duration-300">
            {autoHeroSynopsis || getMediaSynopsis(currentMedia, language)}
          </p>

          {/* Action CTAs - Sculpted Luxury Pill Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1 sm:pt-1.5">
            {/* Primary Play Pill */}
            <a
              href={getMediaWatchUrl(currentMedia.id)}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) {
                  return;
                }
                e.preventDefault();
                playClick();
                stopTrailerPlayback();
                onPlay(currentMedia);
              }}
              onMouseEnter={playHover}
              className="group/play flex items-center justify-center gap-2 sm:gap-2.5 px-5 sm:px-7 py-2.5 sm:py-3 rounded-full bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:from-[#22D3EE] hover:via-[#0EA5E9] hover:to-[#6366F1] active:scale-95 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-[0_12px_32px_rgba(14,165,233,0.42),inset_0_1px_0_rgba(255,255,255,0.3)] hover:scale-[1.02] transition-all duration-300 no-underline cursor-pointer flex-1 sm:flex-initial"
            >
              <Play className="w-4 h-4 sm:w-4.5 sm:h-4.5 fill-white text-white" />
              <span>{currentMedia.type === 'movie' ? t('watchMovie') : t('watchSeries')}</span>
            </a>

            {/* Obsidian Glass Details Button */}
            <button
              onClick={() => {
                playClick();
                playWhoosh();
                stopTrailerPlayback();
                onOpenDetails(currentMedia);
              }}
              onMouseEnter={playHover}
              className="flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white/[0.1] hover:bg-white/[0.18] border border-white/20 hover:border-cyan-400/60 active:scale-95 text-white font-semibold text-xs sm:text-sm tracking-wide backdrop-blur-xl shadow-[0_10px_28px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 cursor-pointer flex-1 sm:flex-initial"
            >
              <Info className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-cyan-400" />
              <span>{t('detailsReviews')}</span>
            </button>

            {/* Quick Trailer Button */}
            {trailerKey && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  stopTrailerPlayback();
                  if (isNativeApp) {
                    window.open(`https://www.youtube.com/watch?v=${trailerKey}`, '_system');
                  } else {
                    onOpenDetails(currentMedia);
                  }
                }}
                onMouseEnter={playHover}
                className="flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full bg-black/50 hover:bg-white/[0.15] border border-white/15 hover:border-white/35 active:scale-95 text-white font-semibold text-xs sm:text-sm tracking-wide backdrop-blur-xl transition-all duration-300 cursor-pointer flex-1 sm:flex-initial"
                title={language === 'en' ? 'Watch Official Trailer' : 'Putar Trailer Resmi'}
              >
                <Film className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-cyan-400" />
                <span>{language === 'en' ? 'Trailer' : 'Trailer'}</span>
              </button>
            )}

            {/* Open in New Tab Button */}
            <a
              href={getAbsoluteWatchUrl(currentMedia.id)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                playClick();
                stopTrailerPlayback();
              }}
              onMouseEnter={playHover}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/20 bg-black/50 hover:border-cyan-400/60 hover:bg-white/15 text-white transition-all duration-300 shadow-lg backdrop-blur-xl cursor-pointer flex items-center justify-center active:scale-95 shrink-0"
              title={t('openInNewTabTooltip') || (language === 'en' ? 'Open in new tab' : 'Buka di tab baru')}
            >
              <ExternalLink className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </a>

            {/* Bookmark Button */}
            <button
              onClick={() => {
                const added = toggleWatchlist(currentMedia.id, currentMedia);
                if (added) playSuccess();
                else playClick();
              }}
              onMouseEnter={playHover}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border transition-all duration-300 flex items-center justify-center active:scale-95 cursor-pointer shrink-0 backdrop-blur-xl ${
                isBookmarked
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] border-cyan-400 text-white shadow-glow-red'
                  : 'bg-black/50 border-white/20 text-white hover:border-cyan-400/60 hover:bg-white/15'
              }`}
              title={isBookmarked ? t('inWatchlist') : t('addToWatchlist')}
            >
              {isBookmarked ? <Check className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[3]" /> : <Plus className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[3]" />}
            </button>
          </div>

          {/* Mobile & Tablet Highlight Thumbnails Strip & Controls (< 2xl) */}
          <div className="flex 2xl:hidden flex-col gap-2 pt-2 sm:pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] sm:text-[11px] font-mono font-bold tracking-[0.18em] text-cyan-400 uppercase">
                  {t('popularNow')}
                </span>
                <div className="flex items-center gap-1">
                  {featuredItems.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        playClick();
                        stopTrailerPlayback();
                        setCurrentIndex(idx);
                      }}
                      aria-label={`Highlight ${idx + 1}`}
                      className={`transition-all duration-300 rounded-full ${
                        currentIndex === idx
                          ? 'w-5 h-1.5 bg-cyan-400'
                          : 'w-1.5 h-1.5 bg-white/35 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Trailer Audio Toggle Button on Mobile & Tablet */}
              {showTrailer && trailerKey && (
                <button
                  type="button"
                  onClick={toggleTrailerMute}
                  title={isMuted ? (language === 'en' ? 'Unmute Trailer' : 'Aktifkan Suara') : (language === 'en' ? 'Mute Trailer' : 'Bisukan Suara')}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 hover:bg-black border border-white/25 text-white text-[10px] font-semibold backdrop-blur-md shadow-md active:scale-95 cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>{isMuted ? (language === 'en' ? 'Muted' : 'Mute') : (language === 'en' ? 'Sound On' : 'Suara On')}</span>
                </button>
              )}
            </div>

            {/* Mobile & Tablet Scrollable Highlight Mini Thumbnails */}
            <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto overflow-y-hidden no-scrollbar py-0.5 -mx-1 px-1">
              {featuredItems.map((item, idx) => (
                <button
                  key={item.id}
                  onClick={() => {
                    playClick();
                    stopTrailerPlayback();
                    setCurrentIndex(idx);
                  }}
                  className={`relative w-24 sm:w-28 md:w-32 h-14 sm:h-16 md:h-18 rounded-xl overflow-hidden border shrink-0 transition-all duration-300 ${
                    currentIndex === idx
                      ? 'border-cyan-400 ring-2 ring-cyan-400/60 scale-[1.03] shadow-lg shadow-black/80'
                      : 'border-white/15 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.backdrop || item.backdropEn || item.backdropId || item.poster}
                    alt={getMediaTitle(item, language)}
                    onError={(e) => {
                      const fallback = item.poster || item.backdrop;
                      if (fallback) {
                        (e.target as HTMLImageElement).src = fallback;
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className={`absolute inset-0 transition-colors ${currentIndex === idx ? 'bg-black/15' : 'bg-black/45'}`} />
                  <span className="absolute top-1 left-1.5 text-[7.5px] sm:text-[8px] font-mono font-bold text-cyan-200 drop-shadow">
                    0{idx + 1}
                  </span>
                  <span className="absolute bottom-1 left-1.5 right-1 text-[8px] sm:text-[9px] font-bold text-white line-clamp-1 drop-shadow-md text-left leading-tight">
                    {getMediaTitle(item, language)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Ultra-Wide Desktop Controls & Numbered Filmstrip Showcase Dock at Bottom Right (>= 2xl) */}
        <div className="hidden 2xl:flex items-center gap-3 absolute bottom-5 3xl:bottom-9 right-8 lg:right-12 3xl:right-16 z-20">
          {/* Audio Mute / Unmute Button for Trailer */}
          {showTrailer && trailerKey && (
            <button
              type="button"
              onClick={toggleTrailerMute}
              title={isMuted ? (language === 'en' ? 'Unmute Trailer' : 'Aktifkan Suara') : (language === 'en' ? 'Mute Trailer' : 'Bisukan Suara')}
              className="flex items-center justify-center w-10 h-10 rounded-full obsidian-dock hover:border-cyan-400/60 text-white transition-all hover:scale-110 active:scale-95 cursor-pointer shrink-0"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
          )}

          <div className="flex items-center gap-2.5 p-2 rounded-2xl obsidian-dock">
            <div className="flex flex-col items-end px-2 border-r border-white/10">
              <span className="text-[9px] font-mono font-bold tracking-[0.22em] text-cyan-400 uppercase">
                {t('popularNow')}
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                0{currentIndex + 1} / 0{featuredItems.length}
              </span>
            </div>
            {featuredItems.map((item, idx) => (
              <button
                key={item.id}
                onClick={() => {
                  playClick();
                  stopTrailerPlayback();
                  setCurrentIndex(idx);
                }}
                onMouseEnter={playHover}
                className={`group/thumb relative w-24 h-14 rounded-xl overflow-hidden border transition-all duration-300 cursor-pointer ${
                  currentIndex === idx
                    ? 'border-cyan-400 scale-105 shadow-[0_0_24px_rgba(34,211,238,0.45)] ring-1 ring-cyan-400/70'
                    : 'border-white/15 opacity-55 hover:opacity-100 hover:border-white/40'
                }`}
              >
                <img
                  src={item.backdrop || item.backdropEn || item.backdropId || item.poster}
                  alt={getMediaTitle(item, language)}
                  onError={(e) => {
                    const fallback = item.poster || item.backdrop;
                    if (fallback) {
                      (e.target as HTMLImageElement).src = fallback;
                    }
                  }}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover/thumb:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <span className={`absolute top-1 left-1.5 text-[8.5px] font-mono font-extrabold ${
                  currentIndex === idx ? 'text-cyan-300' : 'text-white/70'
                }`}>
                  0{idx + 1}
                </span>
                <span className="absolute bottom-1 inset-x-1.5 text-[8.5px] font-semibold text-white truncate text-left drop-shadow">
                  {getMediaTitle(item, language)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
