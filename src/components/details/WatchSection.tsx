import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Star,
  Plus,
  Check,
  Share2,
  MessageSquare,
  ThumbsUp,
  Film,
  Tv,
  ChevronRight,
  Clock,
  Calendar,
  Sparkles,
  Volume2,
  ExternalLink,
  Award,
  Globe,
  Loader2,
  CheckCircle2,
  Clapperboard,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Flag,
  Maximize2,
  Minimize2,
  RotateCw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import type { MediaItem, Server, Episode, Season, MediaTrailerItem } from '../../types/media';
import { FilmographyModal } from '../explore/FilmographyModal';
import { type CurationTarget, splitMultipleNames } from '../../services/curation';
import { CinematicPlayer, appendSubtitleParams } from '../player/CinematicPlayer';
import { ReportIssueModal } from '../player/ReportIssueModal';
import { ServerSelector } from '../player/ServerSelector';
import { EpisodeList } from '../player/EpisodeList';
import { CommunityReviewsSection } from './CommunityReviewsSection';
import { fetchMediaReviews } from '../../services/reviewService';
import { EpisodeCountdownBadge } from '../common/EpisodeCountdownBadge';
import { MovieCard } from '../home/MovieCard';
import { useWatchlist } from '../../context/WatchlistContext';
import { useAuth } from '../../context/AuthContext';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWatchParty } from '../../context/WatchPartyContext';
import { Capacitor } from '@capacitor/core';
import { fetchImdbDetails, getImdbUrl, type ImdbDetails } from '../../services/imdb';
import {
  fetchTmdbRecommendations,
  fetchFullMediaItem,
  fetchTrailerForMedia,
  fetchLogoForMedia,
  searchTMDB,
} from '../../services/tmdb';
import {
  fetchAllPortalReviews,
  type PortalBadgeInfo,
  type PortalReviewItem,
} from '../../services/portalReviews';
import { useAutoTranslateSynopsis, translateText } from '../../services/translator';
import { getSeriesStatus, formatGenre, getMediaTitle, getDefaultServer, ensureDirectHlsServer, formatServerName, parseDurationToSeconds, formatAudioTracks, formatSubtitles, extractTmdbId, getLocalizedEpisodeTitle, formatAgeRating, isHentaiMedia, isRestrictedAdultAnime } from '../../utils/formatters';
import { HENTAI_CATALOG_REGISTRY, generateHentaiSlug } from '../../services/hentaiEmbedResolver';
import { createHentaiServers } from '../../data/mockCatalog';
import { getAbsoluteWatchUrl, getMediaWatchUrl } from '../../utils/navigation';
import {
  getAdjacentEpisodes,
  getFlattenedEpisodes,
  resolveEpisodeSeasonNumber,
  resolveEpisodeNumber,
  isEpisodeUnreleased,
} from '../../utils/seriesNavigation';

interface WatchSectionProps {
  media: MediaItem;
  resumeTime?: number;
  resumeEpisodeId?: string;
  resumeSeq?: number;
  onBack: () => void;
  onExitToHome?: () => void;
  onPlayMedia: (media: MediaItem) => void;
  catalog: MediaItem[];
  onOpenWatchParty?: () => void;
  onTheaterModeChange?: (isTheater: boolean) => void;
  isMiniPlayer?: boolean;
  onToggleMiniPlayer?: () => void;
  onCloseMiniPlayer?: () => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  onOpenVpnNotice?: () => void;
}

export const WatchSection: React.FC<WatchSectionProps> = ({
  media: propMedia,
  resumeTime,
  resumeEpisodeId,
  resumeSeq,
  onBack,
  onExitToHome,
  onPlayMedia,
  catalog,
  onOpenWatchParty,
  onTheaterModeChange,
  isMiniPlayer = false,
  onToggleMiniPlayer,
  onCloseMiniPlayer,
  onFullscreenChange,
  onOpenVpnNotice,
}) => {
  const { isInWatchlist, toggleWatchlist, historyItems, toggleCompleted, recordWatch, continueWatching } = useWatchlist();
  const { user, isLoading: isAuthLoading, openAuthModal } = useAuth();
  const [activeMedia, setActiveMedia] = useState<MediaItem>(propMedia);
  const [isHydratingCast, setIsHydratingCast] = useState<boolean>(false);
  const media = activeMedia;

  const isCompleted = Boolean(historyItems.find((h) => h.mediaId === media.id)?.completed);
  const { playClick, playHover, playSuccess } = useSound();
  const { t, language } = useLanguage();
  const { status: partyStatus, isHost, changeMedia } = useWatchParty();
  const displayTitle = getMediaTitle(media, language);

  const isAdultRestricted = isRestrictedAdultAnime(activeMedia) || isRestrictedAdultAnime(propMedia);
  const isBlockedByAuth = !user && !isAuthLoading && isAdultRestricted;
  const hasAutoPromptedAuthRef = useRef(false);

  // Automatically prompt login modal ONCE when opening restricted adult anime page while unauthenticated
  useEffect(() => {
    if (isBlockedByAuth && !hasAutoPromptedAuthRef.current) {
      hasAutoPromptedAuthRef.current = true;
      openAuthModal(
        'signin',
        language === 'en'
          ? '18+ Adult Anime (Ecchi & Hentai) requires an active account login.'
          : 'Anime kategori Ecchi & Hentai (18+) memerlukan login akun terlebih dahulu.'
      );
    }
  }, [isBlockedByAuth, openAuthModal, language]);

  useEffect(() => {
    setActiveMedia(propMedia);
  }, [propMedia]);

  // If movie, series, or anime has missing/empty cast, generic director, or dummy 1-episode seasons,
  // asynchronously hydrate full details (cast, director, country, runtime, seasons/episodes) from TMDB
  useEffect(() => {
    let isMounted = true;
    const effectiveTmdbId =
      propMedia.tmdbId ||
      extractTmdbId(propMedia) ||
      (propMedia.id && !isNaN(Number(propMedia.id)) ? Number(propMedia.id) : undefined);

    const needsCastOrCredits =
      !propMedia.cast ||
      propMedia.cast.length === 0 ||
      !propMedia.director ||
      propMedia.director === 'Kreator Sinematik' ||
      propMedia.director === 'Various' ||
      propMedia.director === 'Studio Produksi';

    const needsSeriesEpisodes =
      propMedia.type !== 'movie' &&
      (!propMedia.seasons ||
        !propMedia.seasons.some((s) => s.episodes && s.episodes.length > 0) ||
        (propMedia.seasons.length === 1 &&
          propMedia.seasons[0].episodes?.length === 1 &&
          propMedia.seasons[0].episodes[0].title === 'Episode 1'));

    const hasIncompleteSeriesMetadata =
      propMedia.type !== 'movie' &&
      (Boolean(propMedia.isOngoing) ||
        Boolean(
          propMedia.seasons?.some((s) =>
            s.episodes?.some(
              (ep) =>
                /^episode\s+\d+$/i.test((ep.title || '').trim()) ||
                !((ep.synopsis || ep.synopsisEn || ep.synopsisId || '').trim())
            )
          )
        ));

    if (needsCastOrCredits || needsSeriesEpisodes || hasIncompleteSeriesMetadata) {
      if (needsCastOrCredits) setIsHydratingCast(true);
      const tmdbMediaType = propMedia.type === 'movie' ? 'movie' : 'tv';

      const applyFullMedia = (full: MediaItem) => {
        if (!isMounted || !full) return;
        setActiveMedia((prev) => {
          const isHentaiItem = isHentaiMedia(full) || isHentaiMedia(prev);
          return {
            ...prev,
            ...full,
            id: prev.id || full.id,
            isHentai: isHentaiItem ? true : prev.isHentai,
            servers: isHentaiItem
              ? createHentaiServers({ ...full, isHentai: true }, 1, 1)
              : (full.servers && full.servers.length > 0 ? full.servers : prev.servers),
            cast: full.cast && full.cast.length > 0 ? full.cast : prev.cast,
            director: full.director && full.director !== 'Kreator Sinematik' ? full.director : prev.director,
            country: full.country && full.country !== 'Internasional' ? full.country : prev.country,
            seasons:
              full.seasons && full.seasons.some((s) => s.episodes && s.episodes.length > 0)
                ? full.seasons
                : prev.seasons,
          };
        });
      };

      const hydrateByTitleFallback = async () => {
        if (!propMedia.title) return;
        try {
          const results = await searchTMDB(propMedia.title, 1, 'en');
          const match =
            results.find((r) => (propMedia.type === 'movie' ? r.mediaType === 'movie' : r.mediaType === 'tv')) ||
            results[0];
          if (match?.id) {
            const fullByTitle = await fetchFullMediaItem(match.id, match.mediaType);
            if (fullByTitle) applyFullMedia(fullByTitle);
          }
        } catch {
          // ignore
        }
      };

      if (effectiveTmdbId && !String(propMedia.id || '').startsWith('anime-')) {
        fetchFullMediaItem(effectiveTmdbId, tmdbMediaType)
          .then(async (full) => {
            if (full && full.cast && full.cast.length > 0) {
              applyFullMedia(full);
            } else {
              if (full) applyFullMedia(full);
              await hydrateByTitleFallback();
            }
          })
          .catch(() => hydrateByTitleFallback())
          .finally(() => {
            if (isMounted) setIsHydratingCast(false);
          });
      } else {
        hydrateByTitleFallback().finally(() => {
          if (isMounted) setIsHydratingCast(false);
        });
      }
    } else {
      setIsHydratingCast(false);
    }

    return () => {
      isMounted = false;
    };
  }, [propMedia.id, propMedia.type, propMedia.tmdbId]);

  const parseEpisodeCoords = (epId?: string): { seasonNumber?: number; episodeNumber?: number } => {
    if (!epId) return {};
    const m = epId.match(/s(\d+)[-_eE]+(\d+)/i) || epId.match(/(\d+)x(\d+)/i);
    if (!m) return {};
    return { seasonNumber: parseInt(m[1], 10), episodeNumber: parseInt(m[2], 10) };
  };

  const doesEpisodeMatchId = (ep?: Episode, epId?: string): boolean => {
    if (!ep || !epId) return false;
    if (ep.id && ep.id.toLowerCase() === epId.toLowerCase()) return true;
    const coords = parseEpisodeCoords(epId);
    return Boolean(
      coords.seasonNumber !== undefined &&
        coords.episodeNumber !== undefined &&
        Number(ep.seasonNumber || 1) === coords.seasonNumber &&
        Number(resolveEpisodeNumber(ep)) === coords.episodeNumber
    );
  };

  const buildPlaceholderEpisode = (
    targetMedia: MediaItem,
    epId?: string,
    sNum = 1,
    epNum = 1,
    hint?: { episodeTitle?: string; episodeThumbnail?: string; duration?: number }
  ): Episode => {
    const effTmdbId =
      targetMedia.tmdbId ||
      extractTmdbId(targetMedia) ||
      (targetMedia.id && !isNaN(Number(targetMedia.id)) ? Number(targetMedia.id) : undefined);
    const resolvedId = epId || (effTmdbId ? `tmdb-tv-${effTmdbId}-s${sNum}-e${epNum}` : `${targetMedia.id}-s${sNum}-e${epNum}`);
    const dummyEp: any = { seasonNumber: sNum, episodeNumber: epNum, id: resolvedId };
    return {
      id: resolvedId,
      episodeNumber: epNum,
      seasonNumber: sNum,
      title: hint?.episodeTitle || `Episode ${epNum}`,
      duration: hint?.duration && hint.duration > 0 ? `${Math.max(1, Math.round(hint.duration / 60))}m` : '24m',
      thumbnail: hint?.episodeThumbnail || targetMedia.backdrop || targetMedia.poster || '',
      synopsis: targetMedia.synopsis || '',
      videoUrl: effTmdbId
        ? `/api/stream/resolve?tmdbId=${effTmdbId}&type=tv&season=${sNum}&episode=${epNum}`
        : '',
      servers: ensureDirectHlsServer([], targetMedia, dummyEp),
    };
  };

  // Helper to find an episode across seasons by id or season/episode numbers
  const findEpisode = (seasons: Season[] | undefined, epId?: string, sNum?: number, epNum?: number): Episode | undefined => {
    if (!seasons || seasons.length === 0) return undefined;
    if (epId) {
      for (const season of seasons) {
        const actualS = Number(season.seasonNumber || (season as any).season_number || 1);
        const found = season.episodes?.find((ep) => ep.id === epId || (Boolean(ep.id) && ep.id.toLowerCase() === epId.toLowerCase()));
        if (found) {
          return {
            ...found,
            seasonNumber: Number(found.seasonNumber || actualS),
            episodeNumber: resolveEpisodeNumber(found),
          };
        }
      }
      const { seasonNumber: parsedS, episodeNumber: parsedE } = parseEpisodeCoords(epId);
      if (parsedS !== undefined && parsedE !== undefined) {
        for (const season of seasons) {
          const actualS = Number(season.seasonNumber || (season as any).season_number);
          if (actualS === parsedS) {
            const found = season.episodes?.find((ep) => resolveEpisodeNumber(ep) === parsedE);
            if (found) {
              return {
                ...found,
                seasonNumber: Number(found.seasonNumber || actualS),
                episodeNumber: parsedE,
              };
            }
          }
        }
      }
    }
    if (sNum !== undefined && epNum !== undefined) {
      for (const season of seasons) {
        const actualS = Number(season.seasonNumber || (season as any).season_number);
        if (actualS === sNum) {
          const found = season.episodes?.find((ep) => resolveEpisodeNumber(ep) === epNum);
          if (found) {
            return {
              ...found,
              seasonNumber: Number(found.seasonNumber || actualS),
              episodeNumber: epNum,
            };
          }
        }
      }
    }
    return undefined;
  };

  const getTargetEpisode = (targetMedia: MediaItem): Episode | undefined => {
    if (targetMedia.type === 'movie') return undefined;
    const seasons = targetMedia.seasons;

    // 1. If explicit resumeEpisodeId was requested, ALWAYS honor it (even while full seasons hydrate)
    if (resumeEpisodeId) {
      const found = findEpisode(seasons, resumeEpisodeId);
      if (found) return found;

      const coords = parseEpisodeCoords(resumeEpisodeId);
      const histHint = historyItems.find(
        (h) =>
          h.mediaId === targetMedia.id &&
          ((h.episodeId && h.episodeId.toLowerCase() === resumeEpisodeId.toLowerCase()) ||
            (coords.seasonNumber !== undefined &&
              coords.episodeNumber !== undefined &&
              h.seasonNumber === coords.seasonNumber &&
              h.episodeNumber === coords.episodeNumber))
      );
      const targetS = coords.seasonNumber ?? histHint?.seasonNumber ?? 1;
      const targetE = coords.episodeNumber ?? histHint?.episodeNumber ?? 1;
      return buildPlaceholderEpisode(targetMedia, resumeEpisodeId, targetS, targetE, histHint);
    }

    // 2. Query most recently watched episode from historyItems (prefer in-progress, sorted newest first)
    const matchingHistory = historyItems
      .filter(
        (h) =>
          h.mediaId === targetMedia.id &&
          (Boolean(h.episodeId) || (h.seasonNumber !== undefined && h.episodeNumber !== undefined))
      )
      .sort((a, b) => (b.lastWatched || 0) - (a.lastWatched || 0));
    const lastHist = matchingHistory.find((h) => !h.completed) || matchingHistory[0];
    if (lastHist) {
      const found = findEpisode(seasons, lastHist.episodeId, lastHist.seasonNumber, lastHist.episodeNumber);
      if (found) {
        if (lastHist.completed && found.seasonNumber !== undefined) {
          const nextInSeason = findEpisode(seasons, undefined, found.seasonNumber, found.episodeNumber + 1);
          if (nextInSeason && !isEpisodeUnreleased(nextInSeason, targetMedia)) return nextInSeason;
          const nextSeasonEp = findEpisode(seasons, undefined, found.seasonNumber + 1, 1);
          if (nextSeasonEp && !isEpisodeUnreleased(nextSeasonEp, targetMedia)) return nextSeasonEp;
        }
        return found;
      }
      if (!lastHist.completed && (lastHist.episodeId || lastHist.episodeNumber)) {
        const coords = parseEpisodeCoords(lastHist.episodeId);
        return buildPlaceholderEpisode(
          targetMedia,
          lastHist.episodeId,
          lastHist.seasonNumber ?? coords.seasonNumber ?? 1,
          lastHist.episodeNumber ?? coords.episodeNumber ?? 1,
          lastHist
        );
      }
    }

    // 3. Query newest continueWatching entry
    const lastCw = continueWatching
      .filter((c) => c.mediaId === targetMedia.id && Boolean(c.episodeId))
      .sort((a, b) => (b.lastWatched || 0) - (a.lastWatched || 0))[0];
    if (lastCw) {
      const found = findEpisode(seasons, lastCw.episodeId);
      if (found) return found;
      const coords = parseEpisodeCoords(lastCw.episodeId);
      if (coords.episodeNumber !== undefined) {
        return buildPlaceholderEpisode(targetMedia, lastCw.episodeId, coords.seasonNumber ?? 1, coords.episodeNumber, {
          duration: lastCw.duration,
        });
      }
    }

    // 4. Default to first episode if no resume/history target exists
    if (seasons && seasons.length > 0) {
      for (const season of seasons) {
        if (season.episodes && season.episodes.length > 0) {
          const firstEp = season.episodes[0];
          return {
            ...firstEp,
            seasonNumber: firstEp.seasonNumber ?? season.seasonNumber ?? 1,
          };
        }
      }
    }

    return buildPlaceholderEpisode(targetMedia, undefined, 1, 1);
  };

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeTab, setActiveTab] = useState<'episodes' | 'info' | 'trailer' | 'reviews'>('info');
  const [activeServer, setActiveServer] = useState<Server>(() => {
    if (media.type !== 'movie') {
      const targetEp = getTargetEpisode(media);
      const epServers = ensureDirectHlsServer(targetEp?.servers, media, targetEp);
      return getDefaultServer(epServers, media.servers, media, targetEp);
    }
    const movieServers = ensureDirectHlsServer(media.servers, media);
    return getDefaultServer(movieServers, undefined, media);
  });
  const [currentEpisode, setCurrentEpisode] = useState<Episode | undefined>(() => {
    const ep = getTargetEpisode(media);
    if (!ep) return undefined;
    return {
      ...ep,
      servers: ensureDirectHlsServer(ep.servers, media, ep),
    };
  });
  const currentServers = React.useMemo(() => {
    return ensureDirectHlsServer(currentEpisode?.servers || activeMedia.servers, activeMedia, currentEpisode);
  }, [currentEpisode, activeMedia]);

  // If the currently active server becomes locked (e.g. Server 0 locked for maintenance),
  // automatically redirect playback to the default unlocked active server
  useEffect(() => {
    if (
      activeServer &&
      (activeServer.isLocked ||
        activeServer.status === 'locked' ||
        activeServer.isDirectHls ||
        activeServer.id?.includes('direct-m3u8'))
    ) {
      const fallbackSrv = getDefaultServer(currentServers, activeMedia.servers, activeMedia, currentEpisode);
      if (fallbackSrv && fallbackSrv.id !== activeServer.id) {
        setActiveServer(fallbackSrv);
      }
    }
  }, [activeServer, currentServers, activeMedia, currentEpisode]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Auto Mini Player on Scroll State
  const [isScrolledMiniPlayer, setIsScrolledMiniPlayer] = useState(false);
  const [isAutoMiniDismissed, setIsAutoMiniDismissed] = useState(false);
  const [isDocking, setIsDocking] = useState(false);
  const playerSentinelRef = useRef<HTMLDivElement | null>(null);
  const dockingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear docking timer on unmount
  useEffect(() => {
    return () => {
      if (dockingTimerRef.current) clearTimeout(dockingTimerRef.current);
    };
  }, []);

  // Reset auto-scrolled mini player state when changing media or episode
  useEffect(() => {
    if (dockingTimerRef.current) {
      clearTimeout(dockingTimerRef.current);
      dockingTimerRef.current = null;
    }
    setIsScrolledMiniPlayer(false);
    setIsAutoMiniDismissed(false);
    setIsDocking(false);
  }, [activeMedia.id, currentEpisode?.id]);

  // Smoothly scroll back to the main theatrical player
  const handleScrollToPlayer = useCallback(() => {
    setIsAutoMiniDismissed(false);
    setIsDocking(true);
    const el = playerSentinelRef.current || document.getElementById('theatrical-player-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (dockingTimerRef.current) clearTimeout(dockingTimerRef.current);
    dockingTimerRef.current = setTimeout(() => {
      setIsScrolledMiniPlayer(false);
      setIsDocking(false);
      dockingTimerRef.current = null;
    }, 350);
  }, []);

  const isAutoMiniActive = isScrolledMiniPlayer && !isAutoMiniDismissed;
  const effectiveMiniPlayer = isMiniPlayer || isAutoMiniActive;

  // Handle mini player toggle (click expand icon on floating player)
  const handleToggleMini = useCallback(() => {
    if (isAutoMiniActive) {
      handleScrollToPlayer();
    } else if (onToggleMiniPlayer) {
      onToggleMiniPlayer();
    }
  }, [isAutoMiniActive, handleScrollToPlayer, onToggleMiniPlayer]);

  // Handle mini player close (click X icon on floating player)
  const handleCloseMini = useCallback(() => {
    if (isAutoMiniActive) {
      setIsAutoMiniDismissed(true);
    } else if (onCloseMiniPlayer) {
      onCloseMiniPlayer();
    }
  }, [isAutoMiniActive, onCloseMiniPlayer]);

  // IntersectionObserver to auto-float mini player when scrolling past player with smooth hysteresis
  useEffect(() => {
    if (isMiniPlayer || isFullscreen) {
      if (dockingTimerRef.current) {
        clearTimeout(dockingTimerRef.current);
        dockingTimerRef.current = null;
      }
      setIsScrolledMiniPlayer(false);
      setIsDocking(false);
      return;
    }

    const sentinel = playerSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const rect = entry.boundingClientRect;
        const ratio = entry.intersectionRatio;

        // When entry is scrolled out of view past the top navbar
        if ((!entry.isIntersecting || ratio <= 0.02) && rect.top < 0) {
          if (dockingTimerRef.current) {
            clearTimeout(dockingTimerRef.current);
            dockingTimerRef.current = null;
          }
          setIsDocking(false);
          setIsScrolledMiniPlayer(true);
        } else if (entry.isIntersecting && (rect.top >= 0 || ratio >= 0.55)) {
          // When user scrolls back up into view with comfortable visibility
          if (isScrolledMiniPlayer && !isDocking && !dockingTimerRef.current) {
            setIsDocking(true);
            dockingTimerRef.current = setTimeout(() => {
              setIsScrolledMiniPlayer(false);
              setIsDocking(false);
              setIsAutoMiniDismissed(false);
              dockingTimerRef.current = null;
            }, 200);
          }
        }
      },
      {
        root: null,
        threshold: [0, 0.02, 0.2, 0.55, 0.75, 1.0],
        rootMargin: '-70px 0px 0px 0px',
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [isMiniPlayer, isFullscreen, isScrolledMiniPlayer, isDocking]);

  // Flatten all episodes across seasons in chronological order
  const allEpisodes = React.useMemo(() => {
    if (activeMedia.type === 'movie') return [];
    return getFlattenedEpisodes(activeMedia.seasons);
  }, [activeMedia.type, activeMedia.seasons]);

  // High-accuracy, season-aware resolution of Previous and Next episodes
  const { prevEpisode, nextEpisode: rawNextEpisode } = React.useMemo(() => {
    return getAdjacentEpisodes({
      currentEpisode,
      seasons: activeMedia.seasons,
      allEpisodes,
    });
  }, [currentEpisode, activeMedia.seasons, allEpisodes]);

  // Filter nextEpisode if it has not been released yet
  const nextEpisode = React.useMemo(() => {
    if (!rawNextEpisode) return undefined;
    if (isEpisodeUnreleased(rawNextEpisode, activeMedia)) {
      return undefined;
    }
    return rawNextEpisode;
  }, [rawNextEpisode, activeMedia]);

  const [autoPlayNext, setAutoPlayNext] = useState(false);

  // Unified Episode Selection Handler
  const handleSelectEpisode = React.useCallback(
    (ep: Episode, autoScroll = true, shouldAutoPlay = false) => {
      if (shouldAutoPlay) {
        setAutoPlayNext(true);
      }

      const resolvedSNum = resolveEpisodeSeasonNumber(ep, activeMedia.seasons);
      const resolvedEpNum = resolveEpisodeNumber(ep);
      const safeEpServers = ensureDirectHlsServer(ep.servers, activeMedia, { ...ep, seasonNumber: resolvedSNum, episodeNumber: resolvedEpNum });
      const safeEp: Episode = {
        ...ep,
        seasonNumber: resolvedSNum,
        episodeNumber: resolvedEpNum,
        servers: safeEpServers,
      };

      const currServers = ensureDirectHlsServer(currentEpisode?.servers || activeMedia.servers, activeMedia, currentEpisode);
      const activeIndex = currServers.findIndex((s) => s.id === activeServer?.id);
      const sameSrv = safeEp.servers?.find((s) => s.id === activeServer?.id)
        || (activeIndex >= 0 && safeEp.servers && safeEp.servers[activeIndex]);
      const targetServer = sameSrv || getDefaultServer(safeEp.servers, activeMedia.servers, activeMedia, safeEp);

      setCurrentEpisode(safeEp);
      setActiveServer(targetServer);

      // Check saved progress for this episode
      const epHistory = historyItems.find((h) => h.mediaId === activeMedia.id && h.episodeId === safeEp.id);
      const epTime = epHistory?.currentTime || 0;
      const epDur = epHistory?.duration || parseDurationToSeconds(safeEp.duration);

      recordWatch(activeMedia, {
        currentTime: epTime,
        duration: epDur,
        episode: safeEp,
        seasonNumber: safeEp.seasonNumber,
      });

      try {
        const targetUrl = getMediaWatchUrl(activeMedia.id, safeEp.id);
        window.history.replaceState({ type: 'watch', mediaId: activeMedia.id, episodeId: safeEp.id }, '', targetUrl);
      } catch {}

      // Synchronize new episode with all Watch Party participants if user is Host
      if (partyStatus === 'connected' && isHost) {
        changeMedia({
          mediaId: activeMedia.id,
          mediaTitle: activeMedia.title,
          mediaPoster: activeMedia.poster,
          mediaType: activeMedia.type,
          episodeId: safeEp.id,
          seasonNumber: safeEp.seasonNumber,
          episodeNumber: safeEp.episodeNumber,
          episodeTitle: safeEp.title,
        });
      }

      if (autoScroll && !isFullscreen) {
        window.scrollTo({ top: 120, behavior: 'smooth' });
      }
    },
    [activeMedia, currentEpisode?.servers, activeServer?.id, historyItems, recordWatch, partyStatus, isHost, changeMedia]
  );

  const handleNextEpisode = React.useCallback(() => {
    if (nextEpisode) {
      playClick();
      setAutoPlayNext(true);
      handleSelectEpisode(nextEpisode, false, true);
    }
  }, [nextEpisode, playClick, handleSelectEpisode]);

  const handlePrevEpisode = React.useCallback(() => {
    if (prevEpisode) {
      playClick();
      setAutoPlayNext(true);
      handleSelectEpisode(prevEpisode, false, true);
    }
  }, [prevEpisode, playClick, handleSelectEpisode]);

  // Auto Next Episode Preference State (persisted in localStorage)
  const [isAutoNext, setIsAutoNext] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cinestream_auto_next_episode');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true; // Default ON
  });

  const toggleAutoNext = React.useCallback(() => {
    playClick();
    setIsAutoNext((prev) => {
      const nextVal = !prev;
      try {
        localStorage.setItem('cinestream_auto_next_episode', String(nextVal));
      } catch {}
      return nextVal;
    });
  }, [playClick]);

  const lastAppliedResumeKeyRef = useRef<string>(`${resumeSeq ?? 0}:${resumeEpisodeId ?? ''}`);
  const prevActiveMediaIdRef = useRef<string>(activeMedia.id);

  // Synchronize target episode and server when resumeEpisodeId / resumeSeq or media changes
  useEffect(() => {
    const currentResumeKey = `${resumeSeq ?? 0}:${resumeEpisodeId ?? ''}`;
    const isMediaChanged = prevActiveMediaIdRef.current !== activeMedia.id;
    prevActiveMediaIdRef.current = activeMedia.id;

    if (activeMedia.type === 'movie') {
      lastAppliedResumeKeyRef.current = currentResumeKey;
      setCurrentEpisode(undefined);
      const mServers = ensureDirectHlsServer(activeMedia.servers, activeMedia);
      setActiveServer((prev) => {
        const found = mServers.find((s) => s.id === prev?.id);
        return found || getDefaultServer(mServers, undefined, activeMedia);
      });
      return;
    }

    const isExplicitResumeChange =
      Boolean(resumeEpisodeId) && currentResumeKey !== lastAppliedResumeKeyRef.current;

    // Only keep/re-enrich currentEpisode when user didn't just trigger a fresh Continue/Resume click on a different episode
    if (!isExplicitResumeChange && !isMediaChanged && currentEpisode) {
      const matched = findEpisode(
        activeMedia.seasons,
        currentEpisode.id,
        currentEpisode.seasonNumber,
        currentEpisode.episodeNumber
      );
      if (matched) {
        const epServers = ensureDirectHlsServer(matched.servers, activeMedia, matched);
        const enrichedEp: Episode = {
          ...matched,
          servers: epServers,
        };
        setCurrentEpisode((prev) => (prev ? { ...prev, ...enrichedEp } : enrichedEp));
        setActiveServer((prevSrv) => {
          const foundSrv = epServers.find((s) => s.id === prevSrv.id);
          return foundSrv || getDefaultServer(epServers, activeMedia.servers, activeMedia, matched);
        });
        return;
      }
      // If seasons haven't loaded the episode yet and it matches requested resumeEpisodeId, keep placeholder until TMDB arrives
      if (!resumeEpisodeId || doesEpisodeMatchId(currentEpisode, resumeEpisodeId)) {
        return;
      }
    }

    lastAppliedResumeKeyRef.current = currentResumeKey;
    const targetEp = getTargetEpisode(activeMedia);
    if (targetEp) {
      const epServers = ensureDirectHlsServer(targetEp.servers, activeMedia, targetEp);
      const safeTargetEp: Episode = {
        ...targetEp,
        servers: epServers,
      };
      setCurrentEpisode(safeTargetEp);
      setActiveServer(getDefaultServer(epServers, activeMedia.servers, activeMedia, safeTargetEp));
      try {
        const targetUrl = getMediaWatchUrl(activeMedia.id, safeTargetEp.id);
        window.history.replaceState(
          { type: 'watch', mediaId: activeMedia.id, episodeId: safeTargetEp.id },
          '',
          targetUrl
        );
      } catch {}
    } else {
      const mServers = ensureDirectHlsServer(activeMedia.servers, activeMedia);
      setActiveServer(getDefaultServer(mServers, undefined, activeMedia));
    }
  }, [resumeEpisodeId, resumeSeq, activeMedia.id, activeMedia.seasons, activeMedia.type]);

  // Sync theater mode to parent for full-page immersive effects
  useEffect(() => {
    onTheaterModeChange?.(!isMiniPlayer && isTheaterMode);
  }, [isTheaterMode, isMiniPlayer, onTheaterModeChange]);

  // Auto-scroll into view when Theater Mode is toggled
  useEffect(() => {
    if (isTheaterMode && !isMiniPlayer) {
      const el = document.getElementById('theatrical-player-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [isTheaterMode, isMiniPlayer]);

  // YouTube Trailer State & Fullscreen Controller
  const [trailerInfo, setTrailerInfo] = useState<{
    key?: string;
    url: string;
    allTrailers: MediaTrailerItem[];
  }>({
    key: media.trailerYoutubeKey,
    url: media.trailerUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(media.title + ' official trailer')}`,
    allTrailers: media.allTrailers || [],
  });
  const [activeTrailerIndex, setActiveTrailerIndex] = useState(0);
  const [trailerEmbedError, setTrailerEmbedError] = useState(false);
  const [isTrailerFullscreen, setIsTrailerFullscreen] = useState(false);
  const trailerContainerRef = useRef<HTMLDivElement | null>(null);

  const toggleTrailerFullscreen = useCallback(() => {
    const elem = trailerContainerRef.current;
    if (!elem) return;
    const fsElem = document.fullscreenElement || (document as any).webkitFullscreenElement;
    const isCurrentTrailerFs = Boolean(fsElem && (fsElem === elem || elem.contains(fsElem)));

    if (!isCurrentTrailerFs) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen().catch(() => {
          setIsTrailerFullscreen(true);
        });
      } else if ((elem as any).webkitRequestFullscreen) {
        try {
          (elem as any).webkitRequestFullscreen();
        } catch {
          setIsTrailerFullscreen(true);
        }
      } else {
        setIsTrailerFullscreen(true);
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if ((document as any).webkitExitFullscreen) {
        try {
          (document as any).webkitExitFullscreen();
        } catch {}
      }
      setIsTrailerFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const handleTrailerFsChange = () => {
      const fsElem = document.fullscreenElement || (document as any).webkitFullscreenElement;
      const isFs = Boolean(fsElem && trailerContainerRef.current && (fsElem === trailerContainerRef.current || trailerContainerRef.current.contains(fsElem)));
      setIsTrailerFullscreen(isFs);
    };

    document.addEventListener('fullscreenchange', handleTrailerFsChange);
    document.addEventListener('webkitfullscreenchange', handleTrailerFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleTrailerFsChange);
      document.removeEventListener('webkitfullscreenchange', handleTrailerFsChange);
    };
  }, []);

  // Official Title Logo State
  const [mediaLogo, setMediaLogo] = useState<string | undefined>(media.logoUrl);

  // Duration localization helper
  const formatDuration = (dur: string) => {
    if (!dur) return '';
    if (language === 'id') return dur;
    return dur
      .replace(/j /g, 'h ')
      .replace(/j/g, 'h')
      .replace(/Musim/g, 'Season')
      .replace(/Episode/g, 'Episodes');
  };

  // Fetch YouTube Trailer & Official Logo for current media
  useEffect(() => {
    let isMounted = true;
    setActiveTrailerIndex(0);
    setTrailerEmbedError(false);

    if (media.tmdbId) {
      fetchTrailerForMedia(media.tmdbId, media.type, media.title).then((tr) => {
        if (!isMounted) return;
        let trailers = tr.allTrailers || [];
        if (media.trailerYoutubeKey && !trailers.some((t) => t.key === media.trailerYoutubeKey)) {
          trailers = [
            { key: media.trailerYoutubeKey, name: 'Trailer Pilihan', type: 'Trailer', official: true },
            ...trailers,
          ];
        }
        setTrailerInfo({
          key: media.trailerYoutubeKey || tr.key || trailers[0]?.key,
          url: media.trailerUrl || tr.url,
          allTrailers: trailers,
        });
      });
    } else if (media.trailerYoutubeKey) {
      const trailers: MediaTrailerItem[] = media.allTrailers && media.allTrailers.length > 0 ? media.allTrailers : [
        { key: media.trailerYoutubeKey, name: 'Trailer Resmi', type: 'Trailer', official: true }
      ];
      setTrailerInfo({
        key: media.trailerYoutubeKey,
        url: media.trailerUrl || `https://www.youtube.com/watch?v=${media.trailerYoutubeKey}`,
        allTrailers: trailers,
      });
    } else {
      setTrailerInfo({
        key: undefined,
        url: media.trailerUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(media.title + ' official trailer')}`,
        allTrailers: [],
      });
    }

    if (media.logoUrl) {
      setMediaLogo(media.logoUrl);
    } else if (media.tmdbId) {
      fetchLogoForMedia(media.tmdbId, media.type).then((lg) => {
        if (isMounted && lg) setMediaLogo(lg);
      });
    } else {
      setMediaLogo(undefined);
    }

    return () => {
      isMounted = false;
    };
  }, [media.id, media.trailerYoutubeKey, media.trailerUrl, media.logoUrl, media.tmdbId, media.type, media.title, media.allTrailers]);

  // YouTube postMessage error detector: automatically detect error 150 (geo-blocked), 101 (embed blocked), 100 (private/deleted)
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (data?.event === 'onError' || (data?.info && [100, 101, 150, 2, 5].includes(data.info))) {
          console.warn('YouTube Trailer Embed Error detected:', data?.info || data);
          const total = trailerInfo.allTrailers.length;
          if (total > 1 && activeTrailerIndex < total - 1) {
            // Auto-advance to next alternative trailer
            setActiveTrailerIndex((prev) => prev + 1);
            setTrailerEmbedError(false);
          } else {
            setTrailerEmbedError(true);
          }
        }
      } catch {}
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [trailerInfo.allTrailers, activeTrailerIndex]);

  // Live IMDb data state
  const [imdbData, setImdbData] = useState<ImdbDetails | null>(null);
  const [loadingImdb, setLoadingImdb] = useState(false);

  // Auto-translated synopsis hook with seamless language reactivity
  const {
    synopsis: autoSynopsis,
    isTranslating: isTranslatingSynopsis,
    activeLang: synopsisActiveLang,
    setActiveLang: setSynopsisActiveLang,
  } = useAutoTranslateSynopsis(media, language);

  // Community Reviews count state
  const [communityReviewsCount, setCommunityReviewsCount] = useState<number>(() => media.reviews?.length || 0);

  // Official Review Portals state
  const [portalBadges, setPortalBadges] = useState<PortalBadgeInfo[]>([]);
  const [portalReviews, setPortalReviews] = useState<PortalReviewItem[]>([]);
  const [loadingPortalReviews, setLoadingPortalReviews] = useState<boolean>(false);
  const [selectedPortalFilter, setSelectedPortalFilter] = useState<string>('all');
  const [translatedReviews, setTranslatedReviews] = useState<Record<string, string>>({});
  const [translatingReviewId, setTranslatingReviewId] = useState<string | null>(null);
  const [isAutoTranslatingReviews, setIsAutoTranslatingReviews] = useState<boolean>(false);
  const [manualViewOriginal, setManualViewOriginal] = useState<Record<string, boolean>>({});

  // Reset manual overrides whenever global language changes or media changes
  useEffect(() => {
    setManualViewOriginal({});
  }, [language, media.id]);

  // Automatically translate reviews to Indonesian when language is 'id'
  useEffect(() => {
    if (language !== 'id' || portalReviews.length === 0) {
      setIsAutoTranslatingReviews(false);
      return;
    }

    let isMounted = true;
    const pendingReviews = portalReviews.filter(
      (r) => !translatedReviews[r.id] && r.content && r.content.trim().length > 0
    );

    if (pendingReviews.length === 0) {
      setIsAutoTranslatingReviews(false);
      return;
    }

    setIsAutoTranslatingReviews(true);

    Promise.all(
      pendingReviews.map(async (r) => {
        try {
          const translated = await translateText(r.content, 'id');
          return { id: r.id, text: translated };
        } catch {
          return { id: r.id, text: r.content };
        }
      })
    )
      .then((results) => {
        if (!isMounted) return;
        setTranslatedReviews((prev) => {
          const next = { ...prev };
          for (const item of results) {
            if (item.text) {
              next[item.id] = item.text;
            }
          }
          return next;
        });
        setIsAutoTranslatingReviews(false);
      })
      .catch(() => {
        if (isMounted) setIsAutoTranslatingReviews(false);
      });

    return () => {
      isMounted = false;
    };
  }, [language, portalReviews, translatedReviews]);

  const handleToggleTranslateReview = async (reviewId: string, originalText: string) => {
    // If not yet translated, fetch translation immediately
    if (!translatedReviews[reviewId]) {
      setTranslatingReviewId(reviewId);
      try {
        const res = await translateText(originalText, 'id');
        if (res) {
          setTranslatedReviews((prev) => ({
            ...prev,
            [reviewId]: res,
          }));
        }
      } catch (err) {
        console.error('Failed to translate review:', err);
      } finally {
        setTranslatingReviewId(null);
      }
    }

    // Toggle individual manual override
    setManualViewOriginal((prev) => ({
      ...prev,
      [reviewId]: !prev[reviewId],
    }));
  };

  const isBookmarked = isInWatchlist(media.id);

  // Fetch live IMDb details if an IMDb ID is available
  useEffect(() => {
    let isMounted = true;
    const targetImdbId = media.imdbId;
    if (targetImdbId) {
      setLoadingImdb(true);
      fetchImdbDetails(targetImdbId).then((data) => {
        if (isMounted && data) {
          setImdbData(data);
        }
        if (isMounted) setLoadingImdb(false);
      });
    } else {
      setImdbData(null);
    }
    return () => {
      isMounted = false;
    };
  }, [media.id, media.imdbId]);

  // Fetch official reviews from the 5 portals (Metacritic, Rotten Tomatoes, Montase Film, IMDb, Letterboxd)
  useEffect(() => {
    let isMounted = true;
    setLoadingPortalReviews(true);

    fetchAllPortalReviews(media, imdbData, language)
      .then((data) => {
        if (isMounted) {
          setPortalBadges(data.portalBadges);
          setPortalReviews(data.reviews);
          setLoadingPortalReviews(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load official portal reviews:', err);
        if (isMounted) setLoadingPortalReviews(false);
      });

    return () => {
      isMounted = false;
    };
  }, [media.id, imdbData, language]);

  const activeImdbId = imdbData?.imdbId || media.imdbId;
  const activeImdbUrl = imdbData?.imdbUrl || media.imdbUrl || (activeImdbId ? getImdbUrl(activeImdbId) : 'https://www.imdb.com');
  const activeImdbRating = imdbData?.rating || media.imdbRating || media.rating;
  const activeImdbVotes = imdbData?.votes || media.imdbVotes;
  const activeImdbPlot = imdbData?.plot || media.imdbPlot;
  const activeWriter = imdbData?.writer || media.writer;
  const activeAwards = imdbData?.awards || media.awards;
  const activeDirector = imdbData?.director || media.director;

  // Initialize or reset tab and reviews when media changes
  useEffect(() => {
    if (media.seasons && media.seasons.length > 0) {
      setActiveTab('episodes');
    } else {
      setActiveTab('info');
    }
    let isMounted = true;
    fetchMediaReviews(media.id)
      .then((revs) => {
        if (isMounted) setCommunityReviewsCount(revs.length);
      })
      .catch(() => {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      isMounted = false;
    };
  }, [media.id, media.seasons]);

  const handleShare = () => {
    playClick();
    const url = getAbsoluteWatchUrl(media.id, currentEpisode?.id);
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const directFullTabUrl = React.useMemo(() => {
    if (isHentaiMedia(media)) {
      const cleanT = (media.title || '').replace(/\([^)]*\)/g, '').trim();
      const fallbackSlug = generateHentaiSlug(cleanT);
      const tmdbNum = media.tmdbId ? String(media.tmdbId).replace(/^tmdb-(?:movie|tv|series)-/i, '') : '';
      const entry = tmdbNum ? HENTAI_CATALOG_REGISTRY[tmdbNum] : undefined;
      const slug = entry?.slug || fallbackSlug;
      const epNum = currentEpisode?.episodeNumber || 1;
      return `https://hentaihaven.xxx/watch/${entry?.slug || slug}/episode-${epNum}/`;
    }

    const activeUrl = activeServer?.url || '';
    const isActiveHttp = Boolean(activeUrl.startsWith('http') && !activeServer?.isLocked && !activeServer?.isDirectHls);
    const targetServer = isActiveHttp
      ? activeServer
      : currentServers.find((s) => s.url?.startsWith('http') && !s.isLocked && !s.isDirectHls) ||
        getDefaultServer(currentServers, activeMedia.servers, activeMedia, currentEpisode);

    const raw =
      (targetServer?.url && targetServer.url.startsWith('http') ? targetServer.url : '') ||
      (currentEpisode?.videoUrl && currentEpisode.videoUrl.startsWith('http') ? currentEpisode.videoUrl : '') ||
      (activeUrl.startsWith('http') ? activeUrl : '');

    if (!raw) return '';
    return targetServer?.isEmbed !== false ? appendSubtitleParams(raw, language) : raw;
  }, [media, activeMedia, activeServer, currentServers, currentEpisode, language]);

  const handleOpenDirectStream = (e?: React.MouseEvent<HTMLElement>) => {
    playClick();
    if (!directFullTabUrl) {
      e?.preventDefault();
      return;
    }
    if (Capacitor.isNativePlatform()) {
      e?.preventDefault();
      window.open(directFullTabUrl, '_system');
    }
  };

  // Filmography / Country Curation Modal State
  const [curationTarget, setCurationTarget] = useState<CurationTarget | null>(null);
  const [isCurationOpen, setIsCurationOpen] = useState(false);

  const handleOpenCuration = (target: CurationTarget) => {
    playClick();
    setCurationTarget(target);
    setIsCurationOpen(true);
  };

  // Dynamic TMDB Recommendations based on currently watched movie/series
  const [recommendations, setRecommendations] = useState<MediaItem[]>(() => {
    return catalog
      .filter((item) => item.id !== media.id && (item.type === media.type || item.genres.some((g) => media.genres.includes(g))))
      .slice(0, 6);
  });
  const [isLoadingRecs, setIsLoadingRecs] = useState<boolean>(false);
  const [loadingRecId, setLoadingRecId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const targetTmdbId = media.tmdbId || (() => {
      if (media.id.startsWith('tmdb-movie-')) return Number(media.id.replace('tmdb-movie-', ''));
      if (media.id.startsWith('tmdb-tv-')) return Number(media.id.replace('tmdb-tv-', ''));
      return undefined;
    })();

    const loadRecs = async () => {
      if (targetTmdbId) {
        setIsLoadingRecs(true);
        try {
          const recs = await fetchTmdbRecommendations(targetTmdbId, media.type, 12);
          if (isMounted && recs.length > 0) {
            setRecommendations(recs);
            setIsLoadingRecs(false);
            return;
          }
        } catch (err) {
          console.error('Failed to load TMDB recommendations:', err);
        }
      }

      if (isMounted) {
        // Fallback: genre-matched catalog if offline or no TMDB recommendations
        const fallback = catalog
          .filter((item) => item.id !== media.id && (item.type === media.type || item.genres.some((g) => media.genres.includes(g))))
          .slice(0, 6);
        setRecommendations(fallback);
        setIsLoadingRecs(false);
      }
    };

    loadRecs();
    return () => {
      isMounted = false;
    };
  }, [media.id, media.tmdbId, media.type, catalog]);

  const handleSelectRecommendation = async (rec: MediaItem) => {
    playClick();
    setLoadingRecId(rec.id);

    try {
      if (rec.tmdbId) {
        const mediaType = rec.type === 'movie' ? 'movie' : 'tv';
        const full = await fetchFullMediaItem(rec.tmdbId, mediaType);
        if (full) {
          onPlayMedia(full);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
    } catch (err) {
      console.error('Failed to load full recommendation item:', err);
    } finally {
      setLoadingRecId(null);
    }

    onPlayMedia(rec);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'movie': return language === 'en' ? 'Movie' : 'Koleksi Film';
      case 'series': return language === 'en' ? 'TV Series' : 'Serial Televisi';
      case 'anime': return language === 'en' ? 'Anime Series' : 'Anime Series';
      case 'drama': return language === 'en' ? 'Asian Drama' : 'Drama Asia';
      default: return language === 'en' ? 'Catalog' : 'Katalog Tayangan';
    }
  };

  const renderPortalIcon = (portalId: string) => {
    switch (portalId) {
      case 'rottentomatoes':
        return <span className="text-base select-none">🍅</span>;
      case 'imdb':
        return (
          <span className="bg-[#F5C518] text-black text-[9px] font-black px-1.5 py-0.5 rounded font-sans tracking-tight shadow-sm select-none">
            IMDb
          </span>
        );
      case 'metacritic':
        return (
          <span className="bg-[#33cc33] text-black text-[9px] font-black w-4 h-4 rounded-full inline-flex items-center justify-center font-sans shadow-sm select-none">
            M
          </span>
        );
      case 'letterboxd':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#202830] border border-orange-500/30 text-[9px] font-bold text-orange-400 select-none">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 inline-block" />
            <span>LB</span>
          </span>
        );
      case 'montasefilm':
        return (
          <span className="bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 font-bold text-[9px] px-1.5 py-0.5 rounded tracking-wider uppercase select-none">
            Montase
          </span>
        );
      default:
        return <Film className="w-3.5 h-3.5 text-brand-gold" />;
    }
  };

  return (
    <div className={isMiniPlayer || isFullscreen ? 'contents' : 'min-h-screen bg-cinema-950 text-white pb-20 pt-[calc(env(safe-area-inset-top,0px)+5.5rem)] sm:pt-[calc(env(safe-area-inset-top,0px)+6.25rem)] lg:pt-[calc(env(safe-area-inset-top,0px)+6.75rem)] animate-in fade-in duration-500 relative'}>
      {/* Dynamic Ambient Glow from Media Backdrop */}
      {!isMiniPlayer && !isFullscreen && (
        <div
          className={`fixed top-0 inset-x-0 pointer-events-none transition-all duration-1000 -z-10 ${
            isTheaterMode
              ? 'h-screen bg-cover bg-center opacity-35 blur-[100px] scale-110'
              : 'h-[600px] bg-cover bg-center opacity-15 blur-3xl'
          }`}
          style={{ backgroundImage: `url(${media.backdrop})` }}
        />
      )}

      {/* Cinema Lights-Out Backdrop Dimmer for Theater Mode */}
      {!isMiniPlayer && !isFullscreen && (
        <div
          onClick={() => {
            playClick();
            setIsTheaterMode(false);
          }}
          className={`fixed inset-0 z-20 transition-all duration-700 ${
            isTheaterMode
              ? 'opacity-100 bg-black/85 backdrop-blur-md cursor-pointer pointer-events-auto'
              : 'opacity-0 pointer-events-none backdrop-blur-none'
          }`}
          title={isTheaterMode ? t('exitTheaterMode') : undefined}
        />
      )}

      <div className={isMiniPlayer || isFullscreen ? 'contents' : 'max-w-[1560px] 2xl:max-w-[1760px] 3xl:max-w-[2100px] 4xl:max-w-[2500px] mx-auto px-4 sm:px-6 lg:px-10 3xl:px-14 space-y-6 sm:space-y-8'}>
        
        {/* Navigation Breadcrumbs & Back Button */}
        {!isMiniPlayer && !isFullscreen && (
          <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4 transition-all duration-500 relative z-10 ${
            isTheaterMode
              ? 'opacity-20 blur-[2px] filter brightness-[0.4] hover:opacity-100 hover:blur-none hover:brightness-100'
              : 'opacity-100 blur-none'
          }`}>
            <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm text-slate-400">
              <button
                onClick={() => {
                  playClick();
                  onBack();
                }}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full bg-white/[0.04] hover:bg-[#0284C7] hover:text-white border border-white/[0.08] text-slate-200 font-medium transition-all group shadow-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                <span>{t('backToHome')}</span>
              </button>

              <span className="text-white/20 hidden sm:inline">•</span>

              <nav className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-light">
                <span className="hover:text-white cursor-pointer" onClick={onBack}>{t('navHome')}</span>
                <ChevronRight className="w-3 h-3 text-slate-600" />
                <span className="text-brand-champagne font-medium">{getTypeLabel(media.type)}</span>
                <ChevronRight className="w-3 h-3 text-slate-600" />
                <span className="text-slate-200 truncate max-w-[200px] font-medium">{displayTitle}</span>
              </nav>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => {
                  const added = toggleWatchlist(media.id, media);
                  if (added) playSuccess();
                  else playClick();
                }}
                onMouseEnter={playHover}
                className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full border text-xs font-semibold tracking-wide transition-all ${
                  isBookmarked
                    ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-glow-red'
                    : 'bg-white/[0.05] border-white/[0.12] text-slate-300 hover:text-white hover:bg-white/[0.1]'
                }`}
              >
                {isBookmarked ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{t('inWatchlist')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{t('addToWatchlist')}</span>
                  </>
                )}
              </button>

              {/* Quick Watch Official YouTube Trailer Button */}
              <button
                onClick={() => {
                  playClick();
                  try {
                    window.dispatchEvent(new CustomEvent('cinestream:playback-control', { detail: { action: 'pause' } }));
                  } catch {}
                  setActiveTab('trailer');
                  const tabsEl = document.getElementById('watch-section-tabs');
                  if (tabsEl) tabsEl.scrollIntoView({ behavior: 'smooth' });
                }}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full bg-red-600/15 hover:bg-red-600 border border-red-500/30 text-red-300 hover:text-white text-xs font-medium transition-all shadow-sm group cursor-pointer"
              >
                <span className="text-xs group-hover:scale-110 transition-transform">▶️</span>
                <span>{t('watchTrailer')}</span>
              </button>

              <button
                onClick={handleShare}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full bg-white/[0.03] border border-white/[0.1] text-slate-300 hover:text-white hover:bg-white/[0.07] text-xs font-medium transition-all cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-brand-champagne" />
                <span className="hidden xs:inline">{copiedLink ? t('copied') : t('share')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Section 1: The Grand Theatrical Player */}
        <section
          id="theatrical-player-section"
          ref={playerSentinelRef}
          className={isMiniPlayer ? 'contents' : `relative z-30 ${
            isTheaterMode
              ? 'transition-all duration-500 -mx-4 sm:-mx-6 lg:-mx-10 xl:-mx-[calc((100vw-100%)/2)] w-[calc(100%+2rem)] sm:w-[calc(100%+3rem)] lg:w-[calc(100%+5rem)] xl:w-screen xl:max-w-none bg-black/95 border-y border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.95)] pt-0 pb-0 ring-1 ring-white/10'
              : 'space-y-4'
          }`}
        >
          {/* Ambient Cinema Lighting Behind Video in Theater Mode */}
          {!isMiniPlayer && isTheaterMode && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none -z-10">
              <div
                className="absolute -inset-10 bg-cover bg-center opacity-30 blur-3xl scale-110 transition-all duration-1000"
                style={{ backgroundImage: `url(${media.backdrop})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black opacity-90" />
              <div className="absolute inset-0 bg-gradient-to-r from-black via-transparent to-black opacity-90" />
            </div>
          )}

          <div
            className={isMiniPlayer ? 'contents' : `${
              isTheaterMode
                ? 'transition-all duration-500 w-full max-w-[2200px] 3xl:max-w-[2600px] mx-auto rounded-none border-none py-2 sm:py-4 flex items-center justify-center relative'
                : 'w-full'
            }`}
          >
            {/* Placeholder when video is floating in Auto Mini-Player mode */}
            {isAutoMiniActive && (
              <div className="space-y-3 w-full animate-placeholder-in">
                <div
                  className={`w-full aspect-video rounded-2xl sm:rounded-3xl border border-dashed border-brand-gold/30 bg-cinema-900/60 flex flex-col items-center justify-center p-6 text-center shadow-xl relative overflow-hidden group ${
                    isTheaterMode ? 'max-w-[calc(80vh*16/9)] max-h-[80vh] mx-auto' : ''
                  }`}
                >
                  {/* Ambient Glow */}
                  <div className="absolute inset-0 bg-gradient-to-br from-brand-gold/5 via-transparent to-brand-gold/10 pointer-events-none" />

                  <div className="relative z-10 flex flex-col items-center max-w-md space-y-3">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-brand-gold/10 border border-brand-gold/30 flex items-center justify-center text-brand-gold shadow-glow-gold animate-pulse">
                      <Film className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm sm:text-base font-semibold text-white tracking-wide">
                        {t('playingInMiniPlayer')}
                      </p>
                      <p className="text-xs text-slate-400">
                        {t('scrollAutoMiniPlayerTip')}
                      </p>
                    </div>

                    <button
                      onClick={handleScrollToPlayer}
                      disabled={isDocking}
                      className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-gold hover:bg-brand-gold-light text-cinema-950 font-semibold text-xs transition-all shadow-md active:scale-95 cursor-pointer hover:shadow-glow-gold disabled:opacity-80"
                    >
                      {isDocking ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-cinema-950" />
                          <span>{language === 'en' ? 'Returning to Theater...' : 'Mengembalikan ke Pemutar...'}</span>
                        </>
                      ) : (
                        <>
                          <ArrowUp className="w-4 h-4" />
                          <span>{t('returnToMainPlayer')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Exact Height Stabilizer: matches the 46px helper bar in normal mode to achieve 0px layout shift */}
                {!isTheaterMode && (
                  <div className="h-[46px] w-full rounded-2xl bg-cinema-900/30 border border-dashed border-white/[0.06] pointer-events-none opacity-40" />
                )}
              </div>
            )}

            {isBlockedByAuth ? (
              <div className="relative w-full aspect-video min-h-[340px] sm:min-h-[460px] md:min-h-[520px] rounded-2xl sm:rounded-3xl overflow-hidden border border-red-500/30 bg-[#0d090a] shadow-[0_0_60px_rgba(239,68,68,0.18)] flex flex-col items-center justify-center p-6 text-center select-none animate-in fade-in zoom-in-95 duration-300">
                {/* Blurred Backdrop Atmosphere */}
                <div
                  className="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110 pointer-events-none"
                  style={{ backgroundImage: `url(${media.backdrop || media.poster})` }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d090a] via-[#0d090a]/85 to-[#0d090a]/90 pointer-events-none" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.14)_0%,transparent_70%)] pointer-events-none" />

                {/* Content Card */}
                <div className="relative z-10 flex flex-col items-center max-w-lg space-y-4 px-4">
                  {/* 18+ Warning Badge */}
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-600/20 border border-red-500/40 text-red-400 shadow-lg shadow-red-950/50">
                    <ShieldAlert className="w-4 h-4 text-red-500 animate-pulse" />
                    <span className="text-[11px] sm:text-xs font-black tracking-wider uppercase">
                      {language === 'en' ? '🔞 18+ Adult Content • Login Required' : '🔞 Konten 18+ Dewasa • Login Diperlukan'}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1.5">
                    <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-tight">
                      {language === 'en' ? 'Adult Anime Restricted Access' : 'Akses Anime 18+ Dibatasi'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed max-w-md">
                      {language === 'en'
                        ? `${displayTitle} is categorized as 18+ Adult Anime (Ecchi & Hentai). In accordance with content safety and age compliance policies, please sign in or register to open and watch this anime.`
                        : `${displayTitle} termasuk dalam kategori Anime 18+ (Ecchi & Hentai). Demi kepatuhan verifikasi usia dan keamanan konten, Anda diwajibkan untuk masuk (login) atau mendaftar akun terlebih dahulu untuk membuka dan menonton anime ini.`}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto pt-2">
                    <button
                      onClick={() => {
                        playClick();
                        openAuthModal(
                          'signin',
                          language === 'en'
                            ? '18+ Adult Anime (Ecchi & Hentai) requires an active account login.'
                            : 'Anime kategori Ecchi & Hentai (18+) memerlukan login akun terlebih dahulu.'
                        );
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs sm:text-sm shadow-xl shadow-red-600/30 hover:shadow-red-600/50 transition-all cursor-pointer active:scale-95"
                    >
                      <span>🔐</span>
                      <span>{language === 'en' ? 'Sign In / Register Free' : 'Masuk / Daftar Akun Gratis'}</span>
                    </button>

                    <button
                      onClick={() => {
                        playClick();
                        if (onExitToHome) {
                          onExitToHome();
                        } else {
                          onBack();
                        }
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white font-semibold text-xs sm:text-sm transition-all cursor-pointer active:scale-95"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>{language === 'en' ? 'Exit to Home' : 'Kembali ke Beranda Utama'}</span>
                    </button>
                  </div>

                  {/* Trust Footnotes */}
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      {language === 'en' ? '100% Free Forever' : '100% Gratis Selamanya'}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <span>☁️</span>
                      {language === 'en' ? 'Cloud Watchlist Sync' : 'Sinkronisasi Cloud'}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <span>🛡️</span>
                      {language === 'en' ? '256-bit Secure Session' : 'Sesi Aman Terenkripsi'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <CinematicPlayer
                key={activeMedia.id}
                media={activeMedia}
                currentEpisode={currentEpisode}
                activeServer={activeServer}
                servers={currentServers}
                onSelectServer={(srv) => {
                  setActiveServer(srv);
                }}
                onOpenServerModal={() => {
                  const el = document.getElementById('theatrical-server-selector');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                onOpenEpisodeDrawer={() => {
                  setActiveTab('episodes');
                  const el = document.getElementById('media-tabs-section');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                autoPlay={autoPlayNext}
                resumeTime={!resumeEpisodeId || doesEpisodeMatchId(currentEpisode, resumeEpisodeId) ? resumeTime : undefined}
                isTheaterMode={isTheaterMode}
                onToggleTheaterMode={() => setIsTheaterMode((prev) => !prev)}
                onOpenWatchParty={onOpenWatchParty}
                isMiniPlayer={effectiveMiniPlayer}
                isDocking={isDocking}
                onToggleMiniPlayer={handleToggleMini}
                onCloseMiniPlayer={handleCloseMini}
                onFullscreenChange={(isFs) => {
                  setIsFullscreen(isFs);
                  onFullscreenChange?.(isFs);
                }}
                onOpenVpnNotice={onOpenVpnNotice}
                onNextEpisode={handleNextEpisode}
                onPrevEpisode={handlePrevEpisode}
                nextEpisode={nextEpisode}
                prevEpisode={prevEpisode}
                isAutoNext={isAutoNext}
                onToggleAutoNext={toggleAutoNext}
              />
            )}
          </div>

          {/* Series Quick Episode Navigation Bar */}
          {!isMiniPlayer && !isFullscreen && !isBlockedByAuth && activeMedia.type !== 'movie' && currentEpisode && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 sm:p-4 rounded-2xl bg-cinema-900/70 border border-white/[0.08] backdrop-blur-xl shadow-lg">
              {/* Left Controls Group: Prev Button & Auto-Next Toggle */}
              <div className="flex items-center gap-2">
                {/* Previous Episode Button */}
                <button
                  onClick={handlePrevEpisode}
                  disabled={!prevEpisode}
                  onMouseEnter={playHover}
                  className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                    prevEpisode
                      ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15 hover:border-white/30 shadow-sm active:scale-95'
                      : 'bg-white/[0.02] text-slate-600 border border-white/5 cursor-not-allowed opacity-40'
                  }`}
                  title={prevEpisode ? `${t('prevEpisode')}: S${prevEpisode.seasonNumber ?? 1}:E${prevEpisode.episodeNumber} - ${getLocalizedEpisodeTitle(prevEpisode, language)}` : t('noPrevEpisode')}
                >
                  <SkipBack className="w-4 h-4 text-slate-200 shrink-0" />
                  <div className="flex items-center gap-1.5 min-w-0 max-w-[140px] sm:max-w-[200px] md:max-w-[260px] truncate">
                    <span className="shrink-0">
                      {prevEpisode ? `S${prevEpisode.seasonNumber ?? 1}:E${prevEpisode.episodeNumber} ${t('prevEpisodeShort')}` : t('prevEpisodeShort')}
                    </span>
                    {prevEpisode?.title && (
                      <span className="font-light text-slate-300 truncate hidden sm:inline">
                        • {getLocalizedEpisodeTitle(prevEpisode, language)}
                      </span>
                    )}
                  </div>
                </button>

                {/* Auto Next Toggle Button */}
                <button
                  onClick={toggleAutoNext}
                  onMouseEnter={playHover}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                    isAutoNext
                      ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300 shadow-sm'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                  title={t('autoNextEpisodeTooltip')}
                >
                  <span className={`w-2 h-2 rounded-full ${isAutoNext ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'}`} />
                  <span className="font-sans hidden md:inline">{t('autoNextEpisodeLabel')}:</span>
                  <span className={`font-mono font-bold text-[11px] ${isAutoNext ? 'text-amber-300' : 'text-slate-400'}`}>
                    {isAutoNext ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Current Episode Info Badge & Drawer/Tab Launcher */}
              <button
                onClick={() => {
                  playClick();
                  setActiveTab('episodes');
                  const el = document.getElementById('media-tabs-section');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-brand-gold/15 via-amber-500/10 to-brand-gold/15 border border-brand-gold/30 hover:border-brand-gold/60 text-brand-champagne text-xs font-medium transition-all shadow-sm group/badge cursor-pointer max-w-[220px] sm:max-w-xs md:max-w-md"
                title={`${t('episodeNavigation')} (${t('allEpisodesLabel')})`}
              >
                <Tv className="w-3.5 h-3.5 text-brand-gold shrink-0 group-hover/badge:scale-110 transition-transform" />
                <div className="flex items-center gap-1.5 min-w-0 truncate">
                  <span className="font-mono font-bold text-white shrink-0">
                    S{currentEpisode.seasonNumber ?? 1}:E{currentEpisode.episodeNumber}
                  </span>
                  <span className="text-slate-300 font-light truncate max-w-[120px] sm:max-w-[200px] md:max-w-[280px]">
                    • {getLocalizedEpisodeTitle(currentEpisode, language)}
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-brand-champagne/70 shrink-0 group-hover/badge:translate-x-0.5 transition-transform" />
              </button>

              {/* Next Episode Button */}
              <button
                onClick={handleNextEpisode}
                disabled={!nextEpisode}
                onMouseEnter={playHover}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  nextEpisode
                    ? 'bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:brightness-110 text-white shadow-lg shadow-cyan-950/60 border border-cyan-400/40 active:scale-95'
                    : 'bg-white/[0.02] text-slate-600 border border-white/5 cursor-not-allowed opacity-40'
                }`}
                title={nextEpisode ? `${t('nextEpisode')}: S${nextEpisode.seasonNumber ?? 1}:E${nextEpisode.episodeNumber} - ${getLocalizedEpisodeTitle(nextEpisode, language)}` : t('noNextEpisode')}
              >
                <div className="flex items-center gap-1.5 min-w-0 max-w-[180px] sm:max-w-[260px] md:max-w-[340px] truncate">
                  <span className="shrink-0">
                    {nextEpisode ? `${t('nextEpisodeShort')} S${nextEpisode.seasonNumber ?? 1}:E${nextEpisode.episodeNumber}` : t('nextEpisodeShort')}
                  </span>
                  {nextEpisode?.title && (
                    <span className="font-medium text-white/90 truncate">
                      • {getLocalizedEpisodeTitle(nextEpisode, language)}
                    </span>
                  )}
                </div>
                <SkipForward className="w-4 h-4 text-white fill-current shrink-0" />
              </button>
            </div>
          )}

          {/* 🚀 FITUR UTAMA: Direct Full Tab Cinema Mode Banner */}
          {!isMiniPlayer && !isFullscreen && !isBlockedByAuth && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-sky-950/80 via-[#0e1424] to-indigo-950/65 border border-cyan-400/35 shadow-2xl backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
              <div className="flex items-center gap-3.5 min-w-0 relative z-10">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#22D3EE] via-[#0EA5E9] to-[#6366F1] flex items-center justify-center text-white font-black shadow-lg shadow-cyan-600/30 shrink-0">
                  <ExternalLink className="w-6 h-6 stroke-[2.5] text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display font-black text-white text-sm sm:text-base tracking-wide flex items-center gap-1.5">
                      <span>{language === 'en' ? 'Direct Full Tab Player' : 'Mode Pemutar Tab Penuh'}</span>
                    </h3>
                    <span className="text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full bg-[#0284C7] text-white font-black tracking-wider shadow-sm animate-pulse">
                      {language === 'en' ? '★ Primary Feature' : '★ Fitur Utama'}
                    </span>
                    <span className="text-[11px] font-mono text-amber-300 font-semibold bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">
                      {isHentaiMedia(media) ? (
                        language === 'en' ? '🔞 Official Hentai Haven 1080p' : '🔞 Web Resmi Hentai Haven 1080p'
                      ) : (() => {
                        const localized = formatServerName(activeServer?.name || '', language);
                        return localized.split('•')[1]?.trim() || localized;
                      })()}
                    </span>
                    {onOpenVpnNotice && (
                      <button
                        onClick={onOpenVpnNotice}
                        onMouseEnter={playHover}
                        className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 hover:text-white border border-amber-500/40 text-[11px] font-bold transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95"
                        title={language === 'en' ? 'Playback Troubleshooting: VPN & Cloudflare DNS' : 'Tips Pemutaran: VPN & DNS Cloudflare'}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                        <span>{language === 'en' ? 'VPN / DNS Tips' : 'Tips VPN / DNS'}</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        playClick();
                        setIsReportModalOpen(true);
                      }}
                      onMouseEnter={playHover}
                      className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600/20 hover:bg-red-600/35 text-red-200 hover:text-white border border-red-500/40 text-[11px] font-bold transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95"
                      title={language === 'en' ? 'Report broken stream, audio or subtitle issue' : 'Laporkan masalah video, audio, atau subtitle'}
                    >
                      <Flag className="w-3.5 h-3.5 text-red-400" />
                      <span>{language === 'en' ? 'Report Stream' : 'Lapor Masalah'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-white/70 mt-1 leading-relaxed">
                    {language === 'en'
                      ? 'Play directly in a dedicated full tab: 100% maximum hardware volume, no iframe restrictions, and pure distraction-free screen.'
                      : 'Nonton langsung di tab penuh browser: Volume audio 100% kencang maksimal, bebas batasan iframe, dan layar murni.'}
                  </p>
                </div>
              </div>

              <a
                href={directFullTabUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleOpenDirectStream}
                onMouseEnter={playHover}
                aria-disabled={!directFullTabUrl}
                className={`w-full md:w-auto py-3 px-6 rounded-xl bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:from-[#22D3EE] hover:to-[#6366F1] active:scale-[0.98] text-white font-black text-xs sm:text-sm tracking-wide shadow-xl shadow-cyan-600/30 flex items-center justify-center gap-2.5 transition-all cursor-pointer shrink-0 hover:shadow-glow-red relative z-10 no-underline ${!directFullTabUrl ? 'opacity-50 pointer-events-none' : ''}`}
              >
                <ExternalLink className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {isHentaiMedia(media)
                    ? (language === 'en' ? 'Open in Official Hentai Haven ↗' : 'Buka di Hentai Haven Resmi (Tab Baru) ↗')
                    : media.type === 'movie'
                    ? (language === 'en' ? 'Open Film in Full Tab ↗' : 'Buka Film di Tab Penuh ↗')
                    : (language === 'en' ? `Open Episode ${currentEpisode?.episodeNumber || ''} in Full Tab ↗` : `Buka Episode ${currentEpisode?.episodeNumber || ''} di Tab Penuh ↗`)}
                </span>
              </a>
            </div>
          )}

          {/* Real Streaming Server Selector */}
          {!isMiniPlayer && !isFullscreen && !isBlockedByAuth && (
            <div
              id="theatrical-server-selector"
              className={`transition-all duration-300 ${
                isTheaterMode
                  ? 'max-w-[1560px] 2xl:max-w-[1760px] 3xl:max-w-[2100px] 4xl:max-w-[2500px] mx-auto px-4 sm:px-6 lg:px-10 3xl:px-14 py-4 sm:py-5 bg-cinema-950/95 border-t border-white/[0.08]'
                  : ''
              }`}
            >
              <ServerSelector
                servers={currentServers}
                activeServerId={activeServer?.id || ''}
                media={activeMedia}
                currentEpisode={currentEpisode}
                onSelectServer={(srv) => {
                  setActiveServer(srv);
                }}
              />
            </div>
          )}
        </section>

        {/* Surrounding Background Content (Dimmed and Blurred in Theater Mode) */}
        {!isMiniPlayer && !isFullscreen && (
        <div className={`space-y-6 sm:space-y-8 transition-all duration-700 relative z-10 ${
          isTheaterMode
            ? 'opacity-20 blur-[3px] filter brightness-[0.4] hover:opacity-95 hover:blur-none hover:brightness-100 transition-all duration-500 pointer-events-none hover:pointer-events-auto'
            : 'opacity-100 blur-none brightness-100'
        }`}>
          {/* Section 2: Title, Metadata, Badges & Synopsis */}
          <section className="space-y-6 bg-cinema-900/40 border border-white/[0.05] rounded-3xl p-5 sm:p-8 backdrop-blur-xl">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pb-6 border-b border-white/[0.06]">
            <div className="space-y-3 max-w-4xl">
              {/* Badges Chips */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="px-3 py-1 rounded-full bg-[#0284C7] text-white text-[11px] font-sans uppercase tracking-[0.18em] font-bold shadow-glow-red">
                  {media.type.toUpperCase()}
                </span>
                {(() => {
                  const seriesStatus = getSeriesStatus(media);
                  if (!seriesStatus) return null;
                  if (seriesStatus.completedSeasonsLabel && seriesStatus.ongoingSeasonLabel) {
                    return (
                      <>
                        <span className="px-3 py-1 rounded-full text-[11px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm">
                          <span className="text-xs leading-none">✓</span>
                          <span>{seriesStatus.completedSeasonsLabel}</span>
                        </span>
                        <span className="px-3 py-1 rounded-full text-[11px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm">
                          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                          <span>{seriesStatus.ongoingSeasonLabel}</span>
                          {seriesStatus.progressText && (
                            <span className="text-[10px] opacity-80 font-mono">({seriesStatus.progressText})</span>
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
                        className={`px-3 py-1 rounded-full text-[11px] font-sans uppercase tracking-wider font-semibold border flex items-center gap-1.5 ${seriesStatus.badgeClass}`}
                      >
                        {seriesStatus.isOngoing ? (
                          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                        ) : (
                          <span className="text-xs leading-none">✓</span>
                        )}
                        <span>
                          {seriesStatus.isOngoing
                            ? (seriesStatus.ongoingSeasonLabel || seriesStatus.label)
                            : (seriesStatus.completedSeasonsLabel || seriesStatus.label)}
                        </span>
                        {seriesStatus.progressText && (
                          <span className="text-[10px] opacity-80 font-mono">({seriesStatus.progressText})</span>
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
                <span className="px-3 py-1 rounded-full bg-white/[0.05] text-slate-200 text-xs font-light border border-white/10">
                  {media.quality?.replace(/4K ULTRA HD/gi, '1080p Full HD').replace(/4K/gi, 'HD') || 'HD'}
                </span>
                {/* Official Clickable IMDb Badge */}
                <a
                  href={activeImdbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka data lengkap di IMDb.com"
                  className="px-2.5 py-1 rounded-full bg-[#F5C518]/15 hover:bg-[#F5C518]/25 text-[#F5C518] border border-[#F5C518]/30 text-xs flex items-center gap-1.5 font-semibold transition-all hover:scale-105 group shadow-sm"
                >
                  <span className="bg-[#F5C518] text-black font-black text-[10px] px-1 py-0.5 rounded-sm leading-none tracking-wider">
                    IMDb
                  </span>
                  <span>{activeImdbRating.toFixed(1)}</span>
                  <Star className="w-3 h-3 fill-[#F5C518] text-[#F5C518]" />
                  {activeImdbVotes && (
                    <span className="text-[10px] text-slate-300 font-normal hidden sm:inline">
                      ({activeImdbVotes})
                    </span>
                  )}
                  <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity ml-0.5" />
                </a>
                {media.rottenTomatoes && (
                  <span className="px-2.5 py-1 rounded-full bg-white/[0.03] text-slate-300 border border-white/10 text-xs font-light">
                    {media.rottenTomatoes}% RT
                  </span>
                )}
                {/* Mark as Watched / Completed Action Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    playSuccess();
                    toggleCompleted(media.id, undefined, media);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm ${
                    isCompleted
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/10'
                  }`}
                  title={isCompleted ? t('markAsUncompleted') : t('markAsCompleted')}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${isCompleted ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span>{isCompleted ? t('completed') : t('markAsCompleted')}</span>
                </button>
                <span className="text-xs text-slate-400 font-light tracking-wide flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {media.year}
                  <span>•</span>
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  {formatDuration(media.duration)}
                  <span>•</span>
                  <span>{formatAgeRating(media.ageRating, language)}</span>
                </span>
              </div>

              {/* Main Title - Official Logo or Cinematic Typography */}
              {mediaLogo ? (
                <div className="py-1">
                  <img
                    src={mediaLogo}
                    alt={displayTitle}
                    className="max-h-20 sm:max-h-28 md:max-h-32 max-w-[85%] sm:max-w-[440px] w-auto object-contain drop-shadow-xl filter brightness-110 mb-2 select-none pointer-events-none"
                    onError={() => setMediaLogo(undefined)}
                  />
                  <h1 className="sr-only">{displayTitle}</h1>
                </div>
              ) : (
                <h1 className="text-2xl sm:text-4xl md:text-5xl font-display font-medium text-white tracking-wide leading-tight">
                  {displayTitle}
                </h1>
              )}

              {media.originalTitle && media.originalTitle !== displayTitle && (
                <p className="text-sm text-slate-400 italic font-serif">
                  {t('originalReleaseTitle')}: {media.originalTitle}
                </p>
              )}

              {/* Genre Pills */}
              <div className="flex flex-wrap gap-2 pt-1">
                {media.genres.map((g) => (
                  <button
                    key={g}
                    onClick={() => handleOpenCuration({ type: 'genre', name: g })}
                    onMouseEnter={playHover}
                    className="group inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.03] hover:bg-brand-gold/15 text-slate-300 hover:text-brand-champagne text-xs border border-white/[0.06] hover:border-brand-gold/40 font-light hover:font-medium transition-all duration-200 cursor-pointer shadow-sm hover:shadow-glow-gold/10 hover:-translate-y-0.5"
                    title={language === 'en' ? `Explore all ${formatGenre(g, 'en')} titles` : `Jelajahi semua film & series ${formatGenre(g, 'id')}`}
                  >
                    <span>{formatGenre(g, language)}</span>
                    <Sparkles className="w-2.5 h-2.5 text-brand-gold/60 group-hover:text-brand-gold transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div id="watch-section-tabs" className="flex items-center gap-1.5 sm:gap-2 border-b border-white/[0.08] pb-3 overflow-x-auto no-scrollbar -mx-2 px-2 sm:mx-0 sm:px-0 scroll-smooth">
            {media.seasons && media.seasons.length > 0 && (
              <button
                onClick={() => {
                  playClick();
                  setActiveTab('episodes');
                }}
                onMouseEnter={playHover}
                className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                  activeTab === 'episodes'
                    ? 'bg-[#0284C7] text-white shadow-glow-red'
                    : 'text-slate-400 hover:text-white bg-white/[0.04]'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>{t('tabEpisodes')} ({media.seasons.reduce((acc, s) => acc + s.episodes.length, 0)})</span>
              </button>
            )}

            <button
              onClick={() => {
                playClick();
                setActiveTab('info');
              }}
              onMouseEnter={playHover}
              className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                activeTab === 'info'
                  ? 'bg-[#0284C7] text-white shadow-glow-red'
                  : 'text-slate-400 hover:text-white bg-white/[0.04]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{t('tabInfo')}</span>
            </button>

            <button
              onClick={() => {
                playClick();
                try {
                  window.dispatchEvent(new CustomEvent('cinestream:playback-control', { detail: { action: 'pause' } }));
                } catch {}
                setActiveTab('trailer');
              }}
              onMouseEnter={playHover}
              className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                activeTab === 'trailer'
                  ? 'bg-[#0284C7] text-white shadow-glow-red'
                  : 'text-slate-400 hover:text-white bg-white/[0.04]'
              }`}
            >
              <span className="text-sm">🎬</span>
              <span>{t('tabTrailerOfficial')}</span>
            </button>

            <button
              onClick={() => {
                playClick();
                setActiveTab('reviews');
              }}
              onMouseEnter={playHover}
              className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 whitespace-nowrap ${
                activeTab === 'reviews'
                  ? 'bg-[#0284C7] text-white shadow-glow-red'
                  : 'text-slate-400 hover:text-white bg-white/[0.04]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t('tabReviewsOfficial')} ({portalReviews.length + communityReviewsCount})</span>
            </button>

          </div>

          {/* Tab 1: Episode Hub */}
          {activeTab === 'episodes' && activeMedia.seasons && (
            <div className="space-y-4 animate-in fade-in duration-300">
              {isBlockedByAuth ? (
                <div className="p-8 rounded-2xl bg-red-950/20 border border-red-500/25 flex flex-col items-center justify-center text-center space-y-3">
                  <ShieldAlert className="w-8 h-8 text-red-500 animate-pulse" />
                  <p className="text-sm font-bold text-white">
                    {language === 'en'
                      ? 'Episodes locked for guest users'
                      : 'Daftar episode dikunci untuk pengguna tamu'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    {language === 'en'
                      ? 'Please sign in or create an account to access the complete episode list and streaming servers for this adult anime.'
                      : 'Silakan masuk (login) atau daftar akun terlebih dahulu untuk membuka seluruh episode dan server streaming anime ini.'}
                  </p>
                  <button
                    onClick={() => {
                      playClick();
                      openAuthModal(
                        'signin',
                        language === 'en'
                          ? '18+ Adult Anime (Ecchi & Hentai) requires an active account login.'
                          : 'Anime kategori Ecchi & Hentai (18+) memerlukan login akun terlebih dahulu.'
                      );
                    }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                  >
                    🔐 {language === 'en' ? 'Sign In to Unlock' : 'Masuk untuk Buka Kunci'}
                  </button>
                </div>
              ) : (
                <EpisodeList
                  seasons={activeMedia.seasons}
                  activeEpisodeId={currentEpisode?.id}
                  mediaId={activeMedia.id}
                  status={activeMedia.status}
                  isOngoing={activeMedia.isOngoing}
                  totalEpisodes={activeMedia.totalEpisodes}
                  releasedEpisodes={activeMedia.releasedEpisodes}
                  currentSeasonTotalEpisodes={activeMedia.currentSeasonTotalEpisodes}
                  currentSeasonReleasedEpisodes={activeMedia.currentSeasonReleasedEpisodes}
                  completedSeasons={activeMedia.completedSeasons}
                  ongoingSeason={activeMedia.ongoingSeason}
                  nextEpisodeToAir={activeMedia.nextEpisodeToAir}
                  nextEpisodeInfo={activeMedia.nextEpisodeInfo}
                  networks={activeMedia.networks}
                  originCountry={activeMedia.originCountry}
                  originalLanguage={activeMedia.originalLanguage}
                  tmdbId={activeMedia.tmdbId}
                  onSelectEpisode={(ep) => {
                    handleSelectEpisode(ep, true, true);
                  }}
                />
              )}
            </div>
          )}

          {/* Tab 2: Info & Synopsis */}
          {activeTab === 'info' && (
            <div className="space-y-8 animate-in fade-in duration-300">
              {/* IMDb Official Verified Banner & Storyline Box */}
              <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-[#F5C518]/10 via-black/40 to-white/[0.02] border border-[#F5C518]/20 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="bg-[#F5C518] text-black font-black text-xs px-2 py-0.5 rounded font-sans tracking-wide shadow-sm">
                      IMDb
                    </span>
                    <div>
                      <h4 className="text-xs font-semibold text-white tracking-wide flex items-center gap-1.5">
                        {t('imdbOfficialData')}
                        {loadingImdb && (
                          <span className="text-[10px] text-brand-gold animate-pulse font-normal">
                            • {t('syncing')}
                          </span>
                        )}
                      </h4>
                      {activeImdbId && (
                        <span className="text-[11px] text-slate-400 font-mono">
                          ID: {activeImdbId}
                        </span>
                      )}
                    </div>
                  </div>

                  <a
                    href={activeImdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5C518] hover:bg-[#e0b415] text-black font-semibold text-xs transition-all shadow-md hover:scale-105"
                  >
                    <span>{t('openOfficialImdb')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Synopsis Language / Source Toggle */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-sans tracking-[0.2em] uppercase text-brand-champagne font-semibold flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5" />
                      {t('fullSynopsis')}
                      {isTranslatingSynopsis && (
                        <span className="text-[10px] text-brand-champagne font-normal animate-pulse">
                          • {language === 'en' ? 'Translating...' : 'Menerjemahkan sinopsis...'}
                        </span>
                      )}
                    </h3>

                    <div className="flex items-center bg-black/50 border border-white/10 rounded-full p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setSynopsisActiveLang('id');
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                          synopsisActiveLang === 'id'
                            ? 'bg-[#0284C7] text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        🇮🇩 {t('showIndo')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setSynopsisActiveLang('en');
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all flex items-center gap-1 ${
                          synopsisActiveLang === 'en'
                            ? 'bg-[#F5C518] text-black font-semibold shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className="bg-[#F5C518] text-black text-[9px] px-1 py-0.2 rounded font-black">
                          EN
                        </span>
                        <span>{t('imdbStoryline')}</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base text-slate-200 font-light leading-relaxed max-w-5xl transition-all duration-300">
                    {synopsisActiveLang === 'en' && activeImdbPlot
                      ? activeImdbPlot
                      : (autoSynopsis || media.synopsis)}
                  </p>
                </div>

                {/* Additional IMDb Highlights */}
                {(activeWriter || activeAwards || activeImdbVotes) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/[0.06] text-xs">
                    {activeWriter && (
                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                        <span className="text-slate-500 block mb-1">{t('writer')}</span>
                        <span className="text-white font-medium">{activeWriter}</span>
                      </div>
                    )}
                    {activeAwards && (
                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                        <span className="text-slate-500 block mb-1">{t('awards')}</span>
                        <span className="text-[#F5C518] font-medium flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 shrink-0" />
                          {activeAwards}
                        </span>
                      </div>
                    )}
                    {activeImdbVotes && (
                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                        <span className="text-slate-500 block mb-1">{t('imdbAudienceVotes')}</span>
                        <span className="text-white font-medium flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 fill-[#F5C518] text-[#F5C518]" />
                          {activeImdbRating.toFixed(1)} / 10 ({activeImdbVotes})
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Technical Specifications */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] text-xs">
                <div>
                  <span className="text-slate-500 block mb-1">{t('director')}</span>
                  {activeDirector ? (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium text-white">
                      {splitMultipleNames(activeDirector).map((dir, idx, arr) => (
                        <React.Fragment key={dir}>
                          <button
                            onClick={() => handleOpenCuration({ type: 'director', name: dir })}
                            onMouseEnter={playHover}
                            className="group inline-flex items-center gap-1 hover:text-brand-champagne transition-all cursor-pointer"
                            title={language === 'en' ? `View all titles directed by ${dir}` : `Lihat semua film karya ${dir}`}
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
                    <span className="font-medium text-white text-sm">-</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{t('country')}</span>
                  {media.country ? (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium text-white">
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
                    <span className="font-medium text-white text-sm">-</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{t('audioFormat')}</span>
                  <span className="font-medium text-brand-champagne text-sm flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5" />
                    {formatAudioTracks(media.audioTracks, language)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">{t('subtitles')}</span>
                  <span className="font-medium text-brand-champagne text-sm">{formatSubtitles(media.subtitles, language)}</span>
                </div>
              </div>

              {/* Cast Members */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-sans tracking-[0.2em] uppercase text-slate-400 font-semibold">
                    {t('mainCast')}
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    {language === 'en' ? 'Click cast to view filmography' : 'Klik pemeran untuk lihat filmografi'}
                  </span>
                </div>
                {(() => {
                  const effectiveCast =
                    media.cast && media.cast.length > 0
                      ? media.cast
                      : imdbData?.actors && imdbData.actors !== 'N/A'
                      ? imdbData.actors
                          .split(',')
                          .map((n) => n.trim())
                          .filter(Boolean)
                          .map((actorName) => ({
                            name: actorName,
                            role: language === 'en' ? 'Main Cast' : 'Pemeran Utama',
                            avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(actorName)}&background=1f1215&color=ff4d57&bold=true&size=240`,
                          }))
                      : [];

                  if (isHydratingCast && effectiveCast.length === 0) {
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                        {[...Array(6)].map((_, idx) => (
                          <div
                            key={idx}
                            className="flex flex-col items-center text-center p-3 rounded-2xl bg-white/[0.02] border border-white/[0.05] animate-pulse"
                          >
                            <div className="w-14 h-14 rounded-full bg-white/10 mb-2.5" />
                            <div className="h-3 w-20 bg-white/10 rounded mb-1.5" />
                            <div className="h-2.5 w-14 bg-white/[0.06] rounded" />
                          </div>
                        ))}
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                      {effectiveCast.map((c) => (
                        <button
                          key={c.name}
                          onClick={() => handleOpenCuration({ type: 'cast', name: c.name, avatar: c.avatar, role: c.role })}
                          onMouseEnter={playHover}
                          className="group flex flex-col items-center text-center p-3 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-[#0284C7]/50 hover:bg-white/[0.04] hover:shadow-glow-red/15 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                          title={language === 'en' ? `Explore filmography of ${c.name}` : `Lihat filmografi ${c.name}`}
                        >
                          <div className="relative mb-2.5">
                            <img
                              src={c.avatar}
                              alt={c.name}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(c.name || 'Actor')}&background=1f1215&color=ff4d57&bold=true&size=240`;
                              }}
                              className="w-14 h-14 rounded-full object-cover border border-white/10 group-hover:border-[#0284C7]/70 shadow-md group-hover:scale-105 transition-all duration-300"
                            />
                            <div className="absolute inset-0 rounded-full bg-[#0284C7]/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <Film className="w-4 h-4 text-[#38BDF8] drop-shadow" />
                            </div>
                          </div>
                          <div className="font-medium text-xs text-white group-hover:text-[#38BDF8] truncate w-full transition-colors">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate w-full font-light mt-0.5">
                            {c.role}
                          </div>
                          <span className="text-[9px] font-mono text-[#38BDF8]/80 opacity-0 group-hover:opacity-100 transition-opacity mt-1">
                            {language === 'en' ? 'Filmography ↗' : 'Filmografi ↗'}
                          </span>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Tab 3: Official YouTube Trailer */}
          {activeTab === 'trailer' && (() => {
            const currentTrailer = trailerInfo.allTrailers[activeTrailerIndex] || (trailerInfo.key ? { key: trailerInfo.key, name: 'Trailer Utama', type: 'Trailer', official: true } : null);
            const activeKey = currentTrailer?.key || trailerInfo.key;
            const activeTrailerWatchUrl = activeKey ? `https://www.youtube.com/watch?v=${activeKey}` : trailerInfo.url;
            const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent((displayTitle || media.title) + ' official trailer')}`;

            return (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-red-600/10 via-black/50 to-white/[0.02] border border-red-500/25 space-y-5 shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                    <div>
                      <h3 className="text-base sm:text-xl font-display font-medium text-white flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600 text-white text-xs font-black shadow-md">
                          ▶
                        </span>
                        {t('officialTrailerTitle')}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
                        {t('officialTrailerDesc')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {trailerInfo.allTrailers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            setActiveTrailerIndex((prev) => (prev + 1) % trailerInfo.allTrailers.length);
                            setTrailerEmbedError(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-all border border-white/15 cursor-pointer shadow-md hover:scale-105 active:scale-95"
                          title={language === 'en' ? 'Try alternative trailer' : 'Ganti ke trailer alternatif'}
                        >
                          <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                          <span>{language === 'en' ? 'Next Trailer' : 'Trailer Lain'}</span>
                        </button>
                      )}

                      {activeKey && (
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            toggleTrailerFullscreen();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-all border border-white/15 cursor-pointer shadow-md hover:scale-105 active:scale-95"
                          title={isTrailerFullscreen ? t('exitFullscreen') : t('fullscreen')}
                        >
                          {isTrailerFullscreen ? (
                            <>
                              <Minimize2 className="w-3.5 h-3.5" />
                              <span>{t('exitFullscreen')}</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3.5 h-3.5 text-brand-champagne" />
                              <span>{t('fullscreen')}</span>
                            </>
                          )}
                        </button>
                      )}

                      <a
                        href={activeTrailerWatchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          playClick();
                          if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
                            e.preventDefault();
                            window.open(activeTrailerWatchUrl, '_system');
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold text-xs transition-all shadow-md hover:scale-105 cursor-pointer"
                      >
                        <span>{t('watchOnYoutube')}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {activeKey ? (
                    <div className="space-y-4">
                      {/* Multi-Trailer Version Switcher */}
                      {trailerInfo.allTrailers.length > 1 && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/[0.03] p-2.5 rounded-2xl border border-white/[0.08]">
                          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1.5 mr-1">
                              <Film className="w-3.5 h-3.5 text-red-500" />
                              <span>{language === 'en' ? 'Version:' : 'Versi Trailer:'}</span>
                            </span>
                            {trailerInfo.allTrailers.slice(0, 7).map((tr, idx) => {
                              const isActive = idx === activeTrailerIndex;
                              return (
                                <button
                                  key={tr.key + idx}
                                  type="button"
                                  onClick={() => {
                                    playClick();
                                    setActiveTrailerIndex(idx);
                                    setTrailerEmbedError(false);
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                                    isActive
                                      ? 'bg-red-600 text-white shadow-md shadow-red-900/40 ring-1 ring-red-400'
                                      : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 hover:text-white'
                                  }`}
                                >
                                  <span>{tr.type === 'Trailer' ? '🎬' : tr.type === 'Teaser' ? '✨' : '🎥'}</span>
                                  <span className="max-w-[140px] truncate">
                                    {tr.name ? tr.name : `${tr.type} ${idx + 1}`}
                                  </span>
                                  {tr.language === 'id' && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/25 text-emerald-300 font-bold border border-emerald-500/30">
                                      Sub Indo
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono shrink-0 hidden sm:inline-block">
                            {activeTrailerIndex + 1} / {trailerInfo.allTrailers.length}
                          </span>
                        </div>
                      )}

                      <div
                        ref={trailerContainerRef}
                        className={`relative aspect-video w-full max-w-5xl mx-auto rounded-2xl overflow-hidden border border-white/10 bg-black shadow-2xl transition-all ${
                          isTrailerFullscreen
                            ? 'fixed inset-0 z-[99999] max-w-none rounded-none border-none w-screen h-screen'
                            : ''
                        }`}
                      >
                        <iframe
                          key={activeKey}
                          src={`https://www.youtube.com/embed/${activeKey}?rel=0&modestbranding=1&autoplay=1&fs=1&enablejsapi=1&origin=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin : '')}`}
                          title={`${displayTitle} Official Trailer`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer *; autoplay *; clipboard-write *; encrypted-media *; gyroscope *; picture-in-picture *; web-share *; fullscreen *"
                          allowFullScreen
                          // @ts-expect-error - vendor fullscreen attributes
                          webkitallowfullscreen="true"
                          mozallowfullscreen="true"
                          className="w-full h-full border-0"
                        />

                        {/* Floating Exit Fullscreen Button in Trailer Fullscreen Mode */}
                        {isTrailerFullscreen && (
                          <button
                            type="button"
                            onClick={toggleTrailerFullscreen}
                            className="absolute top-4 right-4 z-50 p-2.5 rounded-full bg-black/70 hover:bg-black/90 text-white backdrop-blur-md border border-white/20 transition-all cursor-pointer shadow-xl hover:scale-105"
                            title={t('exitFullscreen')}
                          >
                            <Minimize2 className="w-5 h-5 text-white" />
                          </button>
                        )}
                      </div>

                      {/* Video unavailable / Geo-block Troubleshooter Card */}
                      <div className={`p-3.5 rounded-2xl transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs ${
                        trailerEmbedError
                          ? 'bg-red-500/15 border border-red-500/40 text-red-200'
                          : 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                      }`}>
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${trailerEmbedError ? 'text-red-400' : 'text-amber-400'}`} />
                          <div className="space-y-0.5">
                            <strong className={`font-bold block ${trailerEmbedError ? 'text-red-300' : 'text-amber-300'}`}>
                              {trailerEmbedError
                                ? (language === 'en'
                                    ? 'Studio embed blocked / Geo-restricted in your country'
                                    : 'Sematan video dibatasi hak siar wilayah oleh studio YouTube (Geo-blocked)')
                                : (language === 'en'
                                    ? 'Trailer showing "Video unavailable" or blocked in your country?'
                                    : 'Trailer menampilkan "Video unavailable" atau dibatasi wilayah (Geo-blocked)?')}
                            </strong>
                            <p className="text-slate-300 text-[11px] leading-relaxed">
                              {language === 'en'
                                ? 'Studio uploaders (e.g. Warner, Sony) often restrict embeds in certain countries. Try another version above, or open directly on YouTube.'
                                : 'Studio pemilik kadang membatasi sematan video untuk penonton di luar AS/Eropa. Coba pilih versi trailer lain di atas, atau buka langsung di YouTube.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                          {trailerInfo.allTrailers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setActiveTrailerIndex((prev) => (prev + 1) % trailerInfo.allTrailers.length);
                                setTrailerEmbedError(false);
                              }}
                              className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>{language === 'en' ? 'Try Next' : 'Ganti Trailer'}</span>
                            </button>
                          )}
                          <a
                            href={activeTrailerWatchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={playClick}
                            className="flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                          >
                            <span>{language === 'en' ? 'Open in YouTube' : 'Buka di YouTube'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={youtubeSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={playClick}
                            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
                            title={language === 'en' ? 'Search Alternative Trailers on YouTube' : 'Cari Trailer Bebas Blokir di YouTube'}
                          >
                            <Search className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>

                      {/* Native App Direct Play helper if on Capacitor */}
                      {typeof window !== 'undefined' && Capacitor.isNativePlatform() && (
                        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-300">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                            <span>{language === 'en' ? 'Trouble playing trailer inside APK?' : 'Kendala memutar trailer di aplikasi?'}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              window.open(activeTrailerWatchUrl, '_system');
                            }}
                            className="px-3 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] shrink-0 transition-all cursor-pointer shadow-md"
                          >
                            {language === 'en' ? 'Open in YouTube App' : 'Buka di Aplikasi YouTube'}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="aspect-video w-full max-w-5xl mx-auto rounded-2xl border border-white/10 bg-black/60 flex flex-col items-center justify-center text-center p-8 space-y-4">
                      <div className="w-16 h-16 rounded-full bg-red-600/20 text-red-500 flex items-center justify-center text-2xl shadow-inner">
                        🎬
                      </div>
                      <div>
                        <h4 className="text-white font-medium text-base mb-1">{displayTitle}</h4>
                        <p className="text-xs text-slate-400 max-w-md">{t('noTrailerAvailable')}</p>
                      </div>
                      <a
                        href={youtubeSearchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={playClick}
                        className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold text-xs flex items-center gap-2 transition-all shadow-lg"
                      >
                        <span>{t('watchOnYoutube')}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Tab 4: Official Review Portals & Reviews */}
          {activeTab === 'reviews' && (
            <div className="space-y-8 animate-in fade-in duration-300">
              {/* Official Aggregation Hub: 5 Official Portals */}
              <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-white/[0.04] via-black/40 to-white/[0.02] border border-white/[0.08] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-display font-medium text-white flex items-center gap-2">
                      <Globe className="w-4 h-4 text-brand-gold" />
                      {t('officialPortalsHub')}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                      {t('officialPortalsDesc')}
                    </p>
                  </div>

                  {loadingPortalReviews && (
                    <div className="flex items-center gap-2 text-xs text-brand-champagne/80 font-light">
                      <span className="w-2 h-2 rounded-full bg-brand-gold animate-pulse" />
                      <span>{t('updatingRecs')}</span>
                    </div>
                  )}
                </div>

                {/* 5 Official Portals Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {portalBadges.map((badge) => (
                    <a
                      key={badge.id}
                      href={badge.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={playClick}
                      onMouseEnter={playHover}
                      className={`p-4 rounded-xl border transition-all duration-300 flex flex-col justify-between group hover:scale-[1.02] ${badge.badgeBg} ${badge.badgeBorder}`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {renderPortalIcon(badge.id)}
                          <span className="text-xs font-semibold text-white tracking-wide">{badge.name}</span>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition-colors" />
                      </div>

                      <div className="my-2">
                        <div className={`text-xl font-bold font-mono tracking-tight ${badge.textColor}`}>
                          {badge.scoreText}
                        </div>
                        <div className="text-[11px] text-slate-400 font-medium mt-0.5">{badge.scoreLabel}</div>
                      </div>

                      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px]">
                        <span className="text-slate-400 truncate max-w-[120px]">{badge.tagline}</span>
                        <span className="text-brand-champagne group-hover:underline flex items-center gap-0.5 shrink-0 ml-1">
                          {t('visitPortal')} ↗
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              </div>

              {/* Filter Pills Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-b border-white/[0.06] pb-4">
                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('all'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    selectedPortalFilter === 'all'
                      ? 'bg-white text-black font-bold shadow-md'
                      : 'bg-white/[0.04] text-neutral-300 hover:text-white border border-white/10'
                  }`}
                >
                  {t('allPortals')} ({portalReviews.length + communityReviewsCount})
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('rottentomatoes'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'rottentomatoes'
                      ? 'bg-red-500 text-white font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span>🍅</span>
                  <span>Rotten Tomatoes</span>
                  <span className="text-[10px] opacity-75">
                    ({portalReviews.filter((r) => r.portalId === 'rottentomatoes').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('imdb'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'imdb'
                      ? 'bg-[#F5C518] text-black font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span className="bg-[#F5C518] text-black px-1 rounded text-[9px] font-black">IMDb</span>
                  <span>IMDb</span>
                  <span className="text-[10px] opacity-75">
                    ({portalReviews.filter((r) => r.portalId === 'imdb').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('metacritic'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'metacritic'
                      ? 'bg-emerald-500 text-cinema-950 font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span className="bg-[#33cc33] text-black w-3.5 h-3.5 rounded-full text-[9px] font-black inline-flex items-center justify-center">M</span>
                  <span>Metacritic</span>
                  <span className="text-[10px] opacity-75">
                    ({portalReviews.filter((r) => r.portalId === 'metacritic').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('letterboxd'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'letterboxd'
                      ? 'bg-orange-500 text-cinema-950 font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" />
                  <span>Letterboxd</span>
                  <span className="text-[10px] opacity-75">
                    ({portalReviews.filter((r) => r.portalId === 'letterboxd').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('montasefilm'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'montasefilm'
                      ? 'bg-cyan-500 text-cinema-950 font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span className="text-[10px]">🎬</span>
                  <span>Montase Film</span>
                  <span className="text-[10px] opacity-75">
                    ({portalReviews.filter((r) => r.portalId === 'montasefilm').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { playClick(); setSelectedPortalFilter('user'); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                    selectedPortalFilter === 'user'
                      ? 'bg-brand-champagne text-cinema-950 font-semibold'
                      : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>{t('userReviewsTab')}</span>
                  <span className="text-[10px] opacity-75">({communityReviewsCount})</span>
                </button>
              </div>

              {/* Auto-Translate Status Indicator Banner */}
              {portalReviews.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-gold/10 via-brand-gold/5 to-transparent border border-brand-gold/20 text-xs">
                  <div className="flex items-center gap-2 text-brand-champagne">
                    <Globe className="w-4 h-4 text-brand-gold shrink-0" />
                    <span>
                      {language === 'id'
                        ? isAutoTranslatingReviews
                          ? 'Sedang menerjemahkan ulasan kritikus ke Bahasa Indonesia secara otomatis...'
                          : 'Ulasan resmi internasional otomatis diterjemahkan ke Bahasa Indonesia'
                        : 'Authentic reviews displayed in original language (English)'}
                    </span>
                    {isAutoTranslatingReviews && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-gold shrink-0" />}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {language === 'id'
                      ? 'Klik “Teks Asli (EN)” untuk membaca ulasan asli pengulas.'
                      : 'Click “Translate to ID” on any card to view Indonesian translation.'}
                  </span>
                </div>
              )}

              {/* Reviews List */}
              <div className="space-y-4">
                {/* Official Portal Reviews */}
                {portalReviews
                  .filter((rev) => selectedPortalFilter === 'all' || selectedPortalFilter === rev.portalId)
                  .map((rev) => {
                    const isManualOverride = !!manualViewOriginal[rev.id];
                    // If language is 'id', show translated by default unless user toggled manual override
                    // If language is 'en', show original by default unless user toggled manual override
                    const showTranslated = language === 'id' ? !isManualOverride : isManualOverride;
                    const hasTranslation = !!translatedReviews[rev.id];
                    const isCurrentlyTranslated = showTranslated && hasTranslation;
                    const isTranslatingThis =
                      translatingReviewId === rev.id ||
                      (showTranslated && isAutoTranslatingReviews && !hasTranslation);
                    const displayText = isCurrentlyTranslated ? translatedReviews[rev.id] : rev.content;

                    return (
                      <div
                        key={rev.id}
                        className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3.5 hover:border-white/[0.12] transition-all"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={rev.avatar}
                              alt={rev.author}
                              className="w-10 h-10 rounded-full object-cover border border-white/10 shadow-sm"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm text-slate-200">{rev.author}</span>
                                {rev.isCriticConsensus && (
                                  <span className="px-2 py-0.5 rounded-full bg-brand-gold/15 text-brand-gold text-[10px] font-semibold border border-brand-gold/30">
                                    ★ {t('verifiedCriticReview')}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                <div className="flex items-center gap-1">
                                  {renderPortalIcon(rev.portalId)}
                                  <span className="font-light">{rev.publication}</span>
                                </div>
                                <span>•</span>
                                <span>{rev.date}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${rev.badgeBg} ${rev.badgeBorder} ${rev.textColor}`}>
                              {rev.originalScoreText}
                            </span>
                            <div className="flex items-center gap-0.5 text-brand-gold">
                              {Array.from({ length: rev.ratingValue }).map((_, i) => (
                                <Star key={i} className="w-3.5 h-3.5 fill-brand-gold" />
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Review Body */}
                        <div className="space-y-2">
                          <p className="text-xs sm:text-sm text-slate-300 font-light leading-relaxed whitespace-pre-line">
                            &ldquo;{displayText}&rdquo;
                          </p>

                          {/* Translation Badge indicator if translated */}
                          {isCurrentlyTranslated && (
                            <div className="flex items-center gap-1.5 text-[11px] text-brand-champagne/90 bg-brand-gold/10 px-2.5 py-0.5 rounded-md border border-brand-gold/20 w-fit">
                              <Globe className="w-3 h-3 text-brand-gold" />
                              <span>{language === 'en' ? 'Translated to Indonesian' : 'Diterjemahkan otomatis ke Bahasa Indonesia'}</span>
                            </div>
                          )}
                          {isTranslatingThis && (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 bg-white/[0.04] px-2.5 py-0.5 rounded-md border border-white/10 w-fit">
                              <Loader2 className="w-3 h-3 animate-spin text-brand-gold" />
                              <span>{language === 'en' ? 'Translating to Indonesian...' : 'Menerjemahkan ulasan ke Bahasa Indonesia...'}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.04] text-xs">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={playClick}
                              className="flex items-center gap-1.5 text-slate-400 hover:text-brand-champagne transition-colors"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span>{rev.likes} {t('appreciations')}</span>
                            </button>

                            {/* One-click inline translation button */}
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                handleToggleTranslateReview(rev.id, rev.content);
                              }}
                              disabled={isTranslatingThis}
                              className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-brand-champagne transition-all"
                            >
                              {isTranslatingThis ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin text-brand-gold" />
                                  <span>{language === 'en' ? 'Translating...' : 'Menerjemahkan...'}</span>
                                </>
                              ) : (
                                <>
                                  <Globe className="w-3 h-3 text-brand-gold" />
                                  <span>
                                    {isCurrentlyTranslated
                                      ? (language === 'en' ? 'Show Original (EN)' : 'Teks Asli (EN)')
                                      : (language === 'en' ? 'Translate to ID' : 'Terjemahkan ke ID')}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>

                          <a
                            href={rev.reviewUrl || rev.portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={playClick}
                            className="flex items-center gap-1 text-slate-400 hover:text-white transition-colors group text-[11px]"
                          >
                            <span>{t('openOnPortal')} {rev.portalName}</span>
                            <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                          </a>
                        </div>
                      </div>
                    );
                  })}

                {/* Empty State when no reviews match or none available */}
                {portalReviews.filter((rev) => selectedPortalFilter === 'all' || selectedPortalFilter === rev.portalId).length === 0 && !loadingPortalReviews && selectedPortalFilter !== 'user' && (
                  <div className="py-12 px-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-center max-w-xl mx-auto space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-brand-gold/10 border border-brand-gold/25 flex items-center justify-center mx-auto text-brand-gold">
                      <Globe className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-base font-medium text-white">
                        {language === 'en' ? 'No Reviews Found in This Category' : 'Belum Ada Ulasan di Kategori Ini'}
                      </h4>
                      <p className="text-xs text-slate-400 font-light leading-relaxed">
                        {language === 'en'
                          ? 'Explore complete community reviews and critical discussions directly on the integrated portals:'
                          : 'Jelajahi ulasan lengkap para penikmat film dan kritikus langsung di portal resmi terkait:'}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      {portalBadges.map((b) => (
                        <a
                          key={b.id}
                          href={b.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={playClick}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 hover:text-white transition-all"
                        >
                          <span>{b.name}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Community Reviews & Audience Ratings */}
                {(selectedPortalFilter === 'all' || selectedPortalFilter === 'user') && (
                  <div className="pt-4 border-t border-white/[0.08]">
                    <CommunityReviewsSection
                      media={activeMedia}
                      onReviewCountChange={setCommunityReviewsCount}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Section 3: Recommended & Similar Titles in the same section */}
        {(isLoadingRecs || recommendations.length > 0) && (
          <section className="space-y-5 pt-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div>
                <h3 className="text-base sm:text-xl font-display font-medium text-white uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-champagne" />
                  {t('relatedCurated')}
                </h3>
                <p className="text-xs text-slate-400 font-light">
                  {t('recommendationsFor')} &ldquo;{displayTitle}&rdquo;
                </p>
              </div>

              {isLoadingRecs && (
                <div className="flex items-center gap-2 text-xs text-brand-champagne/80 font-light">
                  <span className="w-2 h-2 rounded-full bg-brand-gold animate-pulse" />
                  <span className="hidden sm:inline">{t('updatingRecs')}</span>
                </div>
              )}
            </div>

            {isLoadingRecs && recommendations.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[2/3] rounded-xl bg-white/[0.03] animate-pulse border border-white/5"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-5">
                {recommendations.map((rec) => (
                  <div key={rec.id} className="relative">
                    <MovieCard
                      media={rec}
                      onPlay={() => handleSelectRecommendation(rec)}
                      onOpenDetails={() => handleSelectRecommendation(rec)}
                    />
                    {loadingRecId === rec.id && (
                      <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] rounded-xl flex flex-col items-center justify-center gap-2 z-20 pointer-events-none">
                        <div className="w-6 h-6 border-2 border-brand-gold border-t-transparent rounded-full animate-spin" />
                        <span className="text-[10px] text-brand-champagne tracking-wider uppercase font-medium">
                          {t('loading')}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
        </div>
        )}

      </div>

      {/* Filmography & Country Curation Modal */}
      {!isMiniPlayer && (
        <FilmographyModal
          isOpen={isCurationOpen}
          onClose={() => setIsCurationOpen(false)}
          target={curationTarget}
          catalog={media ? (catalog.some((c) => c.id === media.id) ? catalog : [media, ...catalog]) : catalog}
          onSelectMedia={(selected) => {
            setIsCurationOpen(false);
            onPlayMedia(selected);
          }}
        />
      )}

      {/* Stream Issue Report Modal */}
      <ReportIssueModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        media={activeMedia}
        currentEpisode={currentEpisode}
        activeServer={activeServer}
        onSwitchServerPrompt={() => {
          const el = document.getElementById('theatrical-server-selector');
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
      />
    </div>
  );
};
