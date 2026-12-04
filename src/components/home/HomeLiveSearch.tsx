import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  Loader2,
  Film,
  Tv,
  Star,
  Play,
  Info,
  Flame,
  Sparkles,
  Clapperboard,
  Layers,
  Plus,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Calendar,
} from 'lucide-react';
import type { MediaItem } from '../../types/media';
import {
  fetchTmdbTrending,
  getGenreNames,
} from '../../services/tmdb';
import { getAbsoluteWatchUrl } from '../../utils/navigation';
import {
  searchHybrid,
  sortUnifiedSearchResults,
  resolveToPlayableMediaItem,
  type UnifiedSearchResult,
  type SearchSortOption,
} from '../../services/hybridSearch';
import { getSeriesStatus, formatGenres, getMediaTitle, getMediaPoster, getMediaBackdrop, formatMediaDuration } from '../../utils/formatters';
import { fetchTrendingAnime } from '../../services/anime';
import { useAutoTranslateSynopsis } from '../../services/translator';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWatchlist } from '../../context/WatchlistContext';

interface HomeLiveSearchProps {
  onPlayMedia: (media: MediaItem) => void;
  onOpenDetails: (media: MediaItem) => void;
}

const POPULAR_SUGGESTIONS = [
  'Dune: Part Two',
  'Deadpool & Wolverine',
  'Sousou no Frieren',
  'Shōgun',
  'The Last of Us',
  'Squid Game',
  'Solo Leveling',
  'Kimetsu no Yaiba',
  'Queen of Tears',
  'Oppenheimer',
  'Interstellar',
  'Breaking Bad',
  'Avatar',
];

const VALID_FILTERS = ['all', 'movie', 'tv', 'anime'] as const;
type MediaFilter = (typeof VALID_FILTERS)[number];

const getInitialFilter = (): MediaFilter => {
  if (typeof window !== 'undefined') {
    const pathOrHash = (window.location.pathname + window.location.hash).toLowerCase();
    if (pathOrHash.includes('movie') || pathOrHash.includes('film')) return 'movie';
    if (pathOrHash.includes('series') || pathOrHash.includes('tv')) return 'tv';
    if (pathOrHash.includes('anime')) return 'anime';
    if (pathOrHash.includes('all')) return 'all';

    try {
      const saved = localStorage.getItem('cinestream_homelive_filter');
      if (saved && (VALID_FILTERS as readonly string[]).includes(saved)) {
        return saved as MediaFilter;
      }
    } catch {
      // ignore
    }
  }
  return 'all';
};

export const HomeLiveSearch: React.FC<HomeLiveSearchProps> = ({
  onPlayMedia,
  onOpenDetails,
}) => {
  const { playClick, playHover, playWhoosh } = useSound();
  const { t, language } = useLanguage();
  const { isInWatchlist, toggleWatchlist } = useWatchlist();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MediaFilter>(getInitialFilter);
  const [searchSort, setSearchSort] = useState<SearchSortOption>('year-desc');
  const [results, setResults] = useState<UnifiedSearchResult[]>([]);
  const [trending, setTrending] = useState<UnifiedSearchResult[]>([]);
  const [trendingAnime, setTrendingAnime] = useState<UnifiedSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingTrending, setIsLoadingTrending] = useState(true);
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<'play' | 'details' | null>(null);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const podiumScrollRef = useRef<HTMLDivElement>(null);
  const [isPodiumDragging, setIsPodiumDragging] = useState(false);
  const podiumDragStateRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    hasMoved: false,
  });

  const handlePodiumMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !podiumScrollRef.current) return;
    podiumDragStateRef.current = {
      isDown: true,
      startX: e.pageX - podiumScrollRef.current.offsetLeft,
      scrollLeft: podiumScrollRef.current.scrollLeft,
      hasMoved: false,
    };
  };

  const handlePodiumMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!podiumDragStateRef.current.isDown || !podiumScrollRef.current) return;
    const x = e.pageX - podiumScrollRef.current.offsetLeft;
    const walk = (x - podiumDragStateRef.current.startX) * 1.35;
    if (Math.abs(walk) > 6) {
      if (!podiumDragStateRef.current.hasMoved) {
        podiumDragStateRef.current.hasMoved = true;
        setIsPodiumDragging(true);
      }
      e.preventDefault();
      podiumScrollRef.current.scrollLeft = podiumDragStateRef.current.scrollLeft - walk;
    }
  };

  const handlePodiumMouseUpOrLeave = () => {
    if (!podiumDragStateRef.current.isDown) return;
    podiumDragStateRef.current.isDown = false;
    setIsPodiumDragging(false);
    setTimeout(() => {
      podiumDragStateRef.current.hasMoved = false;
    }, 60);
  };

  const scrollPodium = (dir: 'left' | 'right') => {
    playClick();
    if (!podiumScrollRef.current) return;
    const { scrollLeft, clientWidth } = podiumScrollRef.current;
    const offset = clientWidth * 0.72;
    podiumScrollRef.current.scrollTo({
      left: dir === 'left' ? scrollLeft - offset : scrollLeft + offset,
      behavior: 'smooth',
    });
  };

  // Floating Pop Up Search Bar State & Refs
  const sectionRef = useRef<HTMLElement>(null);
  const searchCardRef = useRef<HTMLDivElement>(null);
  const floatingInputRef = useRef<HTMLInputElement>(null);
  const floatingContainerRef = useRef<HTMLDivElement>(null);
  const [showFloatingBar, setShowFloatingBar] = useState(false);
  const [isFloatingDropdownOpen, setIsFloatingDropdownOpen] = useState(true);
  const [floatingQuery, setFloatingQuery] = useState('');
  const [floatingResults, setFloatingResults] = useState<UnifiedSearchResult[]>([]);
  const [isFloatingSearching, setIsFloatingSearching] = useState(false);

  // Trending on TMDB Collapsible Dropdown State
  const [isTrendingOpen, setIsTrendingOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cinestream_trending_open');
        if (saved !== null) {
          return saved === 'true';
        }
      } catch {
        // ignore
      }
    }
    return true;
  });

  const toggleTrendingDropdown = () => {
    playClick();
    setIsTrendingOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cinestream_trending_open', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Close floating dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        floatingContainerRef.current &&
        !floatingContainerRef.current.contains(e.target as Node)
      ) {
        setIsFloatingDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Floating Pop Up Search Bar: appears when scrolling down past search bar, returns when scrolling back up to it
  useEffect(() => {
    const handleScroll = () => {
      if (searchCardRef.current) {
        const rect = searchCardRef.current.getBoundingClientRect();
        // Trigger only after the main search card completely scrolls out of the viewport
        const isPast = rect.bottom <= 0;
        setShowFloatingBar(isPast);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Hide floating search bar when mobile nav drawer or profile dropdown is open
  const [navOverlayOpen, setNavOverlayOpen] = useState(false);
  useEffect(() => {
    const check = () =>
      setNavOverlayOpen(document.body.hasAttribute('data-nav-overlay-open'));
    const observer = new MutationObserver(check);
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-nav-overlay-open'] });
    check();
    return () => observer.disconnect();
  }, []);

  // Keep activeFilter persisted in localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('cinestream_homelive_filter', activeFilter);
    } catch {
      // ignore
    }
  }, [activeFilter]);

  // Load trending on mount
  useEffect(() => {
    let isMounted = true;
    const loadTrending = async () => {
      setIsLoadingTrending(true);
      try {
        const [tmdbData, animeData] = await Promise.allSettled([
          fetchTmdbTrending('day', language),
          fetchTrendingAnime(),
        ]);

        if (isMounted) {
          if (tmdbData.status === 'fulfilled') {
            const mappedTmdb: UnifiedSearchResult[] = tmdbData.value.map((item) => ({
              id: `tmdb-${item.mediaType}-${item.id}`,
              source: 'tmdb',
              title: item.title,
              titleId: item.titleId,
              titleEn: item.titleEn,
              originalTitle: item.originalTitle,
              mediaType: item.mediaType === 'movie' ? 'movie' : 'series',
              poster: item.poster,
              posterId: item.posterId,
              posterEn: item.posterEn,
              backdrop: item.backdrop,
              backdropId: item.backdropId,
              backdropEn: item.backdropEn,
              originCountry: item.originCountry,
              originalLanguage: item.originalLanguage,
              rating: item.rating,
              year: item.year,
              duration: item.duration,
              episodeDuration: item.episodeDuration,
              synopsis: item.synopsis,
              synopsisEn: item.synopsisEn,
              synopsisId: item.synopsisId,
              genreIds: item.genreIds,
              extraBadge: 'TMDB',
              tmdbId: item.id,
              status: item.status,
              isOngoing: item.isOngoing,
              totalEpisodes: item.totalEpisodes,
              releasedEpisodes: item.releasedEpisodes,
              currentSeasonTotalEpisodes: item.currentSeasonTotalEpisodes,
              currentSeasonReleasedEpisodes: item.currentSeasonReleasedEpisodes,
              nextEpisodeToAir: item.nextEpisodeToAir,
              totalSeasons: item.totalSeasons,
              currentSeason: item.currentSeason,
              completedSeasons: item.completedSeasons,
              ongoingSeason: item.ongoingSeason,
              seasonBreakdown: item.seasonBreakdown,
              seasons: item.seasons,
            }));
            setTrending(mappedTmdb);
          }

          if (animeData.status === 'fulfilled') {
            const mappedAnime: UnifiedSearchResult[] = animeData.value.map((a) => ({
              id: a.id,
              source: 'anime',
              title: a.title,
              originalTitle: a.japaneseTitle,
              romajiTitle: a.romajiTitle,
              mediaType: 'anime',
              poster: a.poster,
              backdrop: a.backdrop,
              rating: a.rating,
              year: a.year,
              duration: a.episodeLength ? `${a.episodeLength}m` : undefined,
              episodeDuration: a.episodeLength ? `${a.episodeLength}m / ep` : undefined,
              synopsis: a.synopsis,
              extraBadge: a.episodeCount ? `${a.episodeCount} Eps` : 'Anime / MAL',
              animeId: a.id,
            }));
            setTrendingAnime(mappedAnime);
          }
        }
      } catch (err) {
        console.error('Failed to load trending items:', err);
      } finally {
        if (isMounted) {
          setIsLoadingTrending(false);
        }
      }
    };

    loadTrending();
    return () => {
      isMounted = false;
    };
  }, [language]);

  // Debounced search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timeout = setTimeout(async () => {
      try {
        const sourceMap: Record<MediaFilter, 'all' | 'tmdb' | 'anime' | 'tvmaze'> = {
          all: 'all',
          movie: 'tmdb',
          tv: 'tvmaze',
          anime: 'anime',
        };
        const data = await searchHybrid(trimmed, sourceMap[activeFilter], language);
        setResults(data);
      } catch (err) {
        console.error('Hybrid Search error:', err);
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timeout);
  }, [query, activeFilter, language]);

  // When user is at the top (not using floating bar), sync floatingQuery with main in-place query
  useEffect(() => {
    if (!showFloatingBar) {
      setFloatingQuery(query);
    }
  }, [query, showFloatingBar]);

  // Debounced search specifically for floating pop-up search bar (independent from in-place main query)
  useEffect(() => {
    const trimmed = floatingQuery.trim();
    if (!trimmed) {
      setFloatingResults([]);
      setIsFloatingSearching(false);
      return;
    }

    setIsFloatingSearching(true);
    const timeout = setTimeout(async () => {
      try {
        const sourceMap: Record<MediaFilter, 'all' | 'tmdb' | 'anime' | 'tvmaze'> = {
          all: 'all',
          movie: 'tmdb',
          tv: 'tvmaze',
          anime: 'anime',
        };
        const data = await searchHybrid(trimmed, sourceMap[activeFilter], language);
        setFloatingResults(data);
      } catch (err) {
        console.error('Floating hybrid search error:', err);
        setFloatingResults([]);
      } finally {
        setIsFloatingSearching(false);
      }
    }, 280);

    return () => clearTimeout(timeout);
  }, [floatingQuery, activeFilter, language]);

  // Filtered items based on 'all' | 'movie' | 'tv' | 'anime' and sorted by release year / criteria
  const displayItems = useMemo(() => {
    if (query.trim()) {
      const filtered = results.filter((item) => {
        if (activeFilter === 'all') return true;
        if (activeFilter === 'movie') return item.mediaType === 'movie';
        if (activeFilter === 'tv') return item.mediaType === 'series';
        if (activeFilter === 'anime') return item.mediaType === 'anime';
        return true;
      });
      return sortUnifiedSearchResults(filtered, searchSort);
    }

    if (activeFilter === 'anime') {
      return trendingAnime;
    }

    const sourceItems = trending.filter((item) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'movie') return item.mediaType === 'movie';
      if (activeFilter === 'tv') return item.mediaType === 'series';
      return true;
    });

    return sourceItems;
  }, [query, results, trending, trendingAnime, activeFilter, searchSort]);

  const handleSelectMedia = async (
    item: UnifiedSearchResult,
    action: 'play' | 'details'
  ) => {
    playWhoosh();
    setLoadingItemId(item.id);
    setLoadingAction(action);

    try {
      const fullMedia = await resolveToPlayableMediaItem(item);
      if (fullMedia) {
        if (action === 'play') {
          onPlayMedia(fullMedia);
        } else {
          onOpenDetails(fullMedia);
        }
      }
    } catch (err) {
      console.error('Error fetching media details:', err);
    } finally {
      setLoadingItemId(null);
      setLoadingAction(null);
    }
  };

  const handleWatchlistToggle = async (
    item: UnifiedSearchResult,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    playClick();
    // If already in watchlist, just remove it
    if (isInWatchlist(item.id)) {
      toggleWatchlist(item.id);
      return;
    }

    const fallbackMedia: MediaItem = {
      id: item.id,
      title: item.title,
      titleId: item.titleId || item.title,
      titleEn: item.titleEn || item.title,
      type: item.mediaType === 'anime' ? 'anime' : item.mediaType === 'series' ? 'series' : 'movie',
      year: item.year || new Date().getFullYear(),
      releaseDate: `${item.year || new Date().getFullYear()}-01-01`,
      poster: item.poster || '',
      backdrop: item.backdrop || item.poster || '',
      rating: item.rating || 0,
      duration: item.duration || (item.mediaType === 'movie' ? '1h 45m' : '45m / ep'),
      quality: '1080p FHD',
      ageRating: '13+',
      genres: item.genres || [],
      country: 'Internasional',
      director: '',
      synopsis: item.synopsis || item.title,
      cast: [],
      servers: [],
      audioTracks: ['Original'],
      subtitles: ['Indonesia', 'English'],
    };

    // Resolve full media to persist properly in custom catalog and watchlistMediaMap
    try {
      const fullMedia = await resolveToPlayableMediaItem(item);
      if (fullMedia) {
        toggleWatchlist(fullMedia.id, fullMedia);
      } else {
        toggleWatchlist(item.id, fallbackMedia);
      }
    } catch (err) {
      console.error('Error resolving media for watchlist:', err);
      toggleWatchlist(item.id, fallbackMedia);
    }
  };

  const handleClearQuery = () => {
    playClick();
    setQuery('');
    setResults([]);
    inputRef.current?.focus();
  };

  const handleSelectFilter = (filter: MediaFilter) => {
    playClick();
    setActiveFilter(filter);
    try {
      localStorage.setItem('cinestream_homelive_filter', filter);
    } catch {
      // ignore
    }
  };

  const handleSuggestionClick = (keyword: string) => {
    playClick();
    setQuery(keyword);
    inputRef.current?.focus();
  };

  return (
    <section
      ref={sectionRef}
      className="relative w-full max-w-[1720px] 2xl:max-w-[1880px] 3xl:max-w-[2200px] 4xl:max-w-[2600px] mx-auto px-3.5 sm:px-8 lg:px-12 3xl:px-16 py-5 sm:py-8 z-20 transition-all duration-300"
    >
      {/* Background Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3/4 h-3/4 bg-cyan-500/5 blur-[120px] pointer-events-none -z-10" />

      {/* Floating Pop Up Search Bar (Appears when scrolling down past search bar, returns when scrolling back up) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed top-[66px] sm:top-[74px] lg:top-[82px] inset-x-0 z-30 flex justify-center px-3 sm:px-6 pointer-events-none">
            <div
              ref={floatingContainerRef}
              className={`relative max-w-xl md:max-w-2xl w-full ${
                showFloatingBar && !navOverlayOpen ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <div
                className={`w-full bg-[#0c0e17]/95 backdrop-blur-2xl border border-white/20 hover:border-cyan-400/55 rounded-full px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2 sm:gap-3 transition-all duration-300 shadow-2xl ${
                  showFloatingBar && !navOverlayOpen
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 -translate-y-6 pointer-events-none'
                }`}
              >
                {/* Glowing Nova Search Icon / Spinner */}
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#0EA5E9] to-[#4F46E5] text-white flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/35">
                  {isFloatingSearching ? (
                    <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                </div>

                {/* Quick Search Input */}
                <input
                  ref={floatingInputRef}
                  type="text"
                  value={floatingQuery}
                  onChange={(e) => {
                    setFloatingQuery(e.target.value);
                    setIsFloatingDropdownOpen(true);
                  }}
                  onFocus={() => setIsFloatingDropdownOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const trimmed = floatingQuery.trim();
                      if (trimmed) {
                        setQuery(trimmed);
                        setIsFloatingDropdownOpen(false);
                        searchCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                    } else if (e.key === 'Escape') {
                      setIsFloatingDropdownOpen(false);
                    }
                  }}
                  placeholder={
                    activeFilter === 'anime'
                      ? language === 'en'
                        ? 'Search anime...'
                        : 'Cari anime...'
                      : language === 'en'
                      ? 'Search movies, series...'
                      : 'Cari film, serial...'
                  }
                  className="flex-1 bg-transparent text-white placeholder:text-neutral-400 text-xs sm:text-sm font-light focus:outline-none min-w-0"
                />

                {/* Clear Button */}
                {floatingQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setFloatingQuery('');
                      setFloatingResults([]);
                      floatingInputRef.current?.focus();
                    }}
                    className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer shrink-0"
                    title={language === 'en' ? 'Clear' : 'Hapus'}
                    aria-label={language === 'en' ? 'Clear' : 'Hapus'}
                  >
                    <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                )}

                {/* Quick Filter Pills (visible on tablet/desktop) */}
                <div className="hidden sm:flex items-center gap-1 border-l border-white/10 pl-2 shrink-0">
                  {(['all', 'movie', 'tv', 'anime'] as const).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => handleSelectFilter(filter)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                        activeFilter === filter
                          ? filter === 'anime'
                            ? 'bg-fuchsia-600 text-white font-bold shadow-sm'
                            : filter === 'all'
                            ? 'bg-white text-black font-bold shadow-sm'
                            : 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white font-bold shadow-sm shadow-cyan-500/35'
                          : 'text-neutral-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {filter === 'all'
                        ? language === 'en'
                          ? 'All'
                          : 'Semua'
                        : filter === 'movie'
                        ? language === 'en'
                          ? 'Movies'
                          : 'Film'
                        : filter === 'tv'
                        ? language === 'en'
                          ? 'Series'
                          : 'Serial'
                        : 'Anime'}
                    </button>
                  ))}
                </div>

                {/* Jump to Main Search Bar Button */}
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    if (floatingQuery.trim()) {
                      setQuery(floatingQuery);
                    }
                    searchCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setTimeout(() => inputRef.current?.focus(), 400);
                  }}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-[#0284C7] text-neutral-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title={language === 'en' ? 'Back to Search Card' : 'Kembali ke Kolom Pencarian'}
                  aria-label="Back to Search Card"
                >
                  <ArrowUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>

              {/* Quick Floating Live Search Results Pop-up Dropdown */}
              {floatingQuery.trim() && isFloatingDropdownOpen && (
                <div className="absolute top-full mt-2 inset-x-0 bg-[#10131e]/98 backdrop-blur-2xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden p-2 space-y-1 z-50 max-h-[min(380px,calc(100vh-160px))] overflow-y-auto animate-fadeIn">
                  {isFloatingSearching ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-neutral-400">
                      <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                      <span>{language === 'en' ? 'Searching...' : 'Mencari...'}</span>
                    </div>
                  ) : floatingResults.length > 0 ? (
                    <>
                      <div className="px-3 py-1 flex items-center justify-between text-[11px] text-neutral-400 font-mono border-b border-white/[0.06]">
                        <span>{language === 'en' ? 'Quick Results' : 'Hasil Cepat'}</span>
                        <span className="text-cyan-400">{floatingResults.length} {language === 'en' ? 'found' : 'ditemukan'}</span>
                      </div>
                      {floatingResults.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          onClick={() => {
                            setIsFloatingDropdownOpen(false);
                            handleSelectMedia(item, 'play');
                          }}
                          onMouseEnter={playHover}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer group"
                        >
                          <img
                            src={getMediaPoster(item, language)}
                            alt={getMediaTitle(item, language)}
                            className="w-10 h-14 object-cover rounded-lg shrink-0 shadow-sm"
                          />
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs font-bold text-white group-hover:text-cyan-300 truncate transition-colors">
                              {getMediaTitle(item, language)}
                            </h4>
                            <div className="flex items-center gap-2 text-[10px] text-neutral-400 font-mono mt-0.5">
                              <span>{item.year || 'N/A'}</span>
                              <span>•</span>
                              <span className="uppercase">{item.mediaType}</span>
                              {item.rating > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-amber-400">★ {item.rating.toFixed(1)}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsFloatingDropdownOpen(false);
                              handleSelectMedia(item, 'details');
                            }}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-[#0284C7] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                            title={language === 'en' ? 'Details' : 'Detail'}
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setQuery(floatingQuery);
                          setIsFloatingDropdownOpen(false);
                          searchCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="w-full py-2 text-center text-xs text-cyan-400 hover:text-white font-semibold hover:bg-cyan-500/20 rounded-xl transition-colors cursor-pointer mt-1"
                      >
                        {language === 'en'
                          ? `View all ${floatingResults.length} results in catalog ↓`
                          : `Lihat semua ${floatingResults.length} hasil di katalog ↓`}
                      </button>
                    </>
                  ) : (
                    <div className="py-6 text-center text-xs text-neutral-400">
                      {language === 'en' ? 'No matches found' : 'Tidak ada tayangan yang cocok'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Main Search Bar Card — Obsidian Noir Discovery Console */}
      <div
        ref={searchCardRef}
        className="relative w-full obsidian-dock rounded-2xl sm:rounded-3xl p-4 sm:p-7 mb-7 overflow-hidden"
      >
        {/* Subtle top Nova ambient rim glow */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-36 rounded-full opacity-40 pointer-events-none"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(14,165,233,0.45) 0%, rgba(99,102,241,0.22) 50%, transparent 75%)',
            filter: 'blur(40px)',
          }}
        />

        <div className="relative max-w-4xl mx-auto flex flex-col items-center">
          {/* Multi-Database Connected Indicator */}
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] mb-2.5 sm:mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[9.5px] sm:text-[10.5px] font-mono tracking-[0.2em] uppercase text-cyan-200/90">
              {t('multiDatabaseConnected')}
            </span>
          </div>

          <h3 className="text-xl sm:text-2xl md:text-3xl font-display font-black text-white text-center tracking-[0.04em] uppercase">
            {language === 'en'
              ? 'Discover Global Cinema, Series & Anime'
              : 'Eksplorasi Sinema Dunia, Serial & Anime'}
          </h3>
          <p className="editorial-serif italic text-xs sm:text-sm text-slate-400 text-center mt-1 mb-4 sm:mb-5">
            {language === 'en'
              ? 'Curated multi-archive streaming in native 1080p FHD with synchronized subtitles'
              : 'Kurasi arsip sinema global dalam kualitas 1080p FHD native & takarir tersinkronisasi'}
          </p>

          {/* Input Box */}
          <div className="relative w-full">
            <div className="absolute inset-y-0 left-0 pl-4 sm:pl-5 flex items-center pointer-events-none text-neutral-400">
              {isSearching ? (
                <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400 animate-spin" />
              ) : (
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
              )}
            </div>

            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeFilter === 'anime'
                  ? language === 'en'
                    ? 'Search anime by Romaji, English, or Japanese (Frieren, Demon Slayer)...'
                    : 'Cari anime berdasarkan judul Romaji atau Jepang (Frieren, Kimetsu)...'
                  : t('searchPlaceholderMulti')
              }
              className="w-full pl-11 sm:pl-14 pr-10 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl bg-[#07080c]/95 border border-white/15 hover:border-white/25 text-white placeholder:text-slate-500 text-xs sm:text-base focus:outline-none focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/20 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)] font-normal transition-all"
            />

            {query && (
              <button
                onClick={handleClearQuery}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-neutral-400 hover:text-white transition-colors"
                title={language === 'en' ? 'Clear search' : 'Hapus pencarian'}
                aria-label={language === 'en' ? 'Clear search' : 'Hapus pencarian'}
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 mt-3.5 sm:mt-4 flex-wrap">
            <button
              onClick={() => handleSelectFilter('all')}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 border cursor-pointer ${
                activeFilter === 'all'
                  ? 'gold-foil-badge border-transparent font-extrabold'
                  : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t('filterAll')}</span>
            </button>

            <button
              onClick={() => handleSelectFilter('movie')}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 border cursor-pointer ${
                activeFilter === 'movie'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white border-cyan-400/40 font-bold shadow-glow-red'
                  : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{t('filterMovies')}</span>
            </button>

            <button
              onClick={() => handleSelectFilter('tv')}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 border cursor-pointer ${
                activeFilter === 'tv'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white border-cyan-400/40 font-bold shadow-glow-red'
                  : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>{t('filterSeries')}</span>
            </button>

            <button
              onClick={() => handleSelectFilter('anime')}
              className={`flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 border cursor-pointer ${
                activeFilter === 'anime'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-fuchsia-400/40 font-bold shadow-md'
                  : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{t('badgeAnime')}</span>
            </button>
          </div>

          {/* Trending suggestions tags */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mt-3.5 sm:mt-4 w-full">
            <span className="text-[10px] sm:text-[11px] text-cyan-200 font-mono uppercase tracking-wider flex items-center gap-1 mr-1 shrink-0">
              <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
              <span>{language === 'en' ? 'Curated:' : 'Populer:'}</span>
            </span>
            {POPULAR_SUGGESTIONS.map((tag) => (
              <button
                key={tag}
                onClick={() => handleSuggestionClick(tag)}
                onMouseEnter={playHover}
                className="px-2.5 py-1 rounded-full bg-white/[0.03] hover:bg-cyan-500/20 text-slate-300 hover:text-white border border-white/[0.08] hover:border-cyan-400/55 text-[10.5px] sm:text-[11px] font-sans transition-all cursor-pointer shrink-0 whitespace-nowrap"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Section */}
      <div className="flex-1 mt-6">
        {/* Results / Trending Header Bar — Cinema Marquee Style */}
        <div
          className={`flex items-center justify-between pb-3.5 mb-6 border-b border-white/[0.08] ${
            !query.trim() ? 'cursor-pointer select-none group' : ''
          }`}
          onClick={!query.trim() ? toggleTrendingDropdown : undefined}
        >
          <div className="flex items-center gap-3">
            {query.trim() ? (
              <>
                <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-400">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-xl font-display font-black text-white tracking-wider uppercase">
                    {language === 'en' ? 'Search Results for' : 'Hasil Pencarian untuk'}{' '}
                    <span className="text-cyan-400 font-bold">&ldquo;{query}&rdquo;</span>
                  </h2>
                </div>
              </>
            ) : activeFilter === 'anime' ? (
              <>
                <div className="p-2.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/35 text-fuchsia-300 group-hover:scale-105 transition-transform">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-xl font-display font-black text-white group-hover:text-fuchsia-300 tracking-wider uppercase transition-colors leading-none">
                    {language === 'en' ? 'Top Trending Anime (MAL / Kitsu)' : 'Serial Anime Terpopuler Saat Ini'}
                  </h2>
                  <p className="editorial-serif italic text-xs text-slate-400 mt-0.5">
                    {language === 'en' ? 'Curated from global anime database' : 'Dihimpun dari database anime terkemuka dunia'}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/45 text-cyan-300 group-hover:scale-105 transition-transform shadow-[0_0_20px_rgba(14,165,233,0.25)]">
                  <Flame className="w-4 h-4 text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-base sm:text-xl font-display font-black text-white group-hover:text-cyan-300 tracking-wider uppercase transition-colors leading-none">
                    {language === 'en' ? 'Trending on TMDB Today' : 'Karya Tren Populer TMDB Hari Ini'}
                  </h2>
                  <p className="editorial-serif italic text-xs text-slate-400 mt-0.5">
                    {language === 'en' ? 'Most watched movies & series globally today' : 'Koleksi film dan serial paling banyak ditonton dunia hari ini'}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end">
            {query.trim() && (
              <div className="flex items-center gap-1.5 bg-[#0a0c13] hover:bg-[#111420] border border-white/15 focus-within:border-cyan-400 px-2.5 sm:px-3 py-1 rounded-full text-xs transition-colors shadow-sm">
                <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <label htmlFor="search-sort-select" className="text-[11px] text-neutral-400 font-sans hidden sm:inline shrink-0 select-none">
                  {t('sortByLabel')}:
                </label>
                <select
                  id="search-sort-select"
                  value={searchSort}
                  onChange={(e) => {
                    playClick();
                    setSearchSort(e.target.value as SearchSortOption);
                  }}
                  aria-label={t('sortByLabel')}
                  className="bg-transparent text-white font-medium text-xs focus:outline-none cursor-pointer pr-1"
                >
                  <option value="year-desc" className="bg-[#0c0e16] text-white">
                    {t('sortYearDesc')}
                  </option>
                  <option value="year-asc" className="bg-[#0c0e16] text-white">
                    {t('sortYearAsc')}
                  </option>
                  <option value="rating-desc" className="bg-[#0c0e16] text-white">
                    {t('sortRatingDesc')}
                  </option>
                </select>
              </div>
            )}

            <span className="text-[11px] font-mono font-bold text-cyan-100 bg-cyan-500/20 border border-cyan-400/45 px-3 py-1 rounded-full">
              {displayItems.length} {language === 'en' ? 'Titles' : 'Judul'}
            </span>

            {!query.trim() && isTrendingOpen && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTrendingDropdown();
                }}
                onMouseEnter={playHover}
                className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/15 hover:border-cyan-400/55 text-xs font-semibold text-slate-200 hover:text-white transition-all cursor-pointer select-none"
                title={language === 'en' ? 'Collapse trending section' : 'Sembunyikan bagian trending'}
              >
                <span className="hidden sm:inline">
                  {language === 'en' ? 'Collapse' : 'Sembunyikan'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 rotate-180 text-cyan-400" />
              </button>
            )}
          </div>
        </div>

        {/* If user is not searching and trending is collapsed: display sleek compact dropdown bar */}
        {!query.trim() && !isTrendingOpen ? (
          <div
            onClick={toggleTrendingDropdown}
            onMouseEnter={playHover}
            className="w-full py-4 px-5 sm:px-6 rounded-2xl obsidian-dock hover:border-cyan-400/55 flex items-center justify-between cursor-pointer transition-all duration-300 shadow-lg group select-none animate-fadeIn"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors">
                  {language === 'en'
                    ? `Click to view ${displayItems.length} trending titles`
                    : `Klik untuk menampilkan ${displayItems.length} karya tren populer`}
                </p>
                <p className="text-[11px] text-neutral-400 font-light">
                  {language === 'en'
                    ? 'Movies, series, and anime updated daily on TMDB'
                    : 'Film, serial, dan anime paling banyak ditonton hari ini'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 group-hover:bg-[#0284C7] text-xs font-semibold text-neutral-300 group-hover:text-white transition-colors">
              <span>{language === 'en' ? 'Expand' : 'Tampilkan'}</span>
              <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </div>
          </div>
        ) : (
          <div className="transition-all duration-500 ease-in-out animate-fadeIn">
            {/* Loading Skeleton */}
            {(isSearching || (isLoadingTrending && !query.trim())) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 3xl:grid-cols-8 4xl:grid-cols-9 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col rounded-2xl overflow-hidden bg-cinema-900/60 border border-white/[0.05] animate-pulse"
                  >
                    <div className="aspect-[2/3] w-full bg-cinema-850" />
                    <div className="p-3.5 space-y-2">
                      <div className="h-4 bg-white/10 rounded w-3/4" />
                      <div className="h-3 bg-white/5 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* No Results State */}
            {!isSearching && !isLoadingTrending && displayItems.length === 0 && (
              <div className="py-20 text-center space-y-4 max-w-md mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-center mx-auto text-slate-600">
                  <Clapperboard className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-medium text-white">{t('noResultsTitle')}</h3>
                  <p className="text-xs text-slate-400 font-light">
                    {t('noResultsDesc')}
                  </p>
                </div>
                <button
                  onClick={handleClearQuery}
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  {t('backToTrending')}
                </button>
              </div>
            )}

            {/* Movie/Series Cards Grid + Unified IMAX Spotlight Stage & Monumental Top 10 Podium */}
            {!isSearching && !isLoadingTrending && displayItems.length > 0 && (
              <div className="space-y-10 sm:space-y-12">
                {/* 1. UNIFIED PANORAMIC IMAX MASTERPIECE STAGE (Critics' Choice ★ 8.0+ Outside Top 10 Podium) */}
                {!query.trim() && displayItems.length > 0 && (() => {
                  const podiumIds = new Set(displayItems.slice(0, 10).map((it) => it.id));
                  const nonPodiumPool = displayItems.filter((it) => !podiumIds.has(it.id));
                  const topFive = (nonPodiumPool.length >= 5 ? [...nonPodiumPool] : [...displayItems])
                    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
                    .slice(0, 5);
                  const safeIdx = spotlightIndex < topFive.length ? spotlightIndex : 0;
                  const lead = topFive[safeIdx] || displayItems[0];
                  const leadRank = safeIdx + 1;
                  const leadTitle = getMediaTitle(lead as any, language) || lead.title;
                  const leadBackdrop = getMediaBackdrop(lead as any, language) || lead.backdrop || lead.poster;
                  const leadPoster = getMediaPoster(lead as any, language) || lead.poster;
                  const leadRawGenres = lead.genres || (lead.genreIds ? getGenreNames(lead.genreIds, language) : []);
                  const leadGenres = formatGenres(leadRawGenres, language);
                  const leadSynopsis =
                    language === 'en'
                      ? (lead.synopsisEn || lead.synopsis || lead.synopsisId)
                      : (lead.synopsisId || lead.synopsis || lead.synopsisEn);
                  const isLeadLoading = loadingItemId === lead.id;
                  const isLeadBookmarked = isInWatchlist(lead.id);

                  return (
                    <div className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-[#0284C7]/35 bg-[#080a11] shadow-[0_30px_80px_-15px_rgba(0,0,0,0.95),0_0_45px_-10px_rgba(14, 165, 233,0.18),inset_0_1px_0_rgba(255,150,155,0.22)] grid grid-cols-1 xl:grid-cols-12">
                      {/* LEFT & CENTER ZONE (8/12): GRAND IMAX STAGE */}
                      <div className="xl:col-span-8 relative min-h-0 sm:min-h-[420px] p-4 sm:p-8 lg:p-10 flex items-center overflow-hidden">
                        {/* Stage Widescreen Backdrop (Positioned center-top 20% so characters are never decapitated) */}
                        <div className="absolute inset-0 overflow-hidden pointer-events-none">
                          <img
                            key={`stage-bg-${lead.id}`}
                            src={leadBackdrop || leadPoster}
                            alt={leadTitle}
                            className="w-full h-full object-cover object-[center_20%] scale-[1.02] transition-all duration-700 filter brightness-[0.85] contrast-[1.08]"
                          />
                          {/* Multi-stop Obsidian & Crimson Atmospheric Blending Scrims */}
                          <div
                            className="absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(90deg, #07080c 0%, rgba(7,8,12,0.95) 38%, rgba(7,8,12,0.68) 68%, rgba(7,8,12,0.35) 100%)',
                            }}
                          />
                          <div
                            className="absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(0deg, #07080c 0%, rgba(7,8,12,0.65) 25%, rgba(7,8,12,0.25) 75%, rgba(7,8,12,0.6) 100%)',
                            }}
                          />
                          <div
                            className="absolute -left-16 -top-20 w-96 h-96 rounded-full opacity-35"
                            style={{
                              background: 'radial-gradient(circle, rgba(14, 165, 233,0.42) 0%, transparent 70%)',
                              filter: 'blur(65px)',
                            }}
                          />
                        </div>

                        {/* Sculptural Background Rank Watermark in Upper Right of Left Stage (Desktop lg+ only so it never collides with mobile text) */}
                        <div className="hidden lg:inline-block absolute right-6 top-3 text-[130px] lg:text-[165px] font-display font-black leading-none rank-monument opacity-30 pointer-events-none select-none z-[1]">
                          0{leadRank}
                        </div>

                        {/* Foreground Poster + Editorial Dossier */}
                        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-8 w-full">
                          {/* Physical 3D Framed Movie Poster with Explicit Dimensions */}
                          <div
                            onClick={() => !isLeadLoading && handleSelectMedia(lead, 'details')}
                            className="hidden sm:block relative w-[170px] h-[255px] md:w-[196px] md:h-[294px] lg:w-[216px] lg:h-[324px] rounded-2xl overflow-hidden shrink-0 border border-[#0284C7]/55 shadow-[0_24px_55px_rgba(0,0,0,0.95),0_0_28px_rgba(14, 165, 233,0.25)] cursor-pointer group/poster"
                          >
                            <img
                              key={`stage-poster-${lead.id}`}
                              src={leadPoster || leadBackdrop}
                              alt={leadTitle}
                              className="w-full h-full object-cover transition-transform duration-700 group-hover/poster:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                            <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between text-[9.5px] font-mono font-bold text-red-100 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-[#0284C7]/45">
                              <span>CRITERION #0{leadRank}</span>
                              <span>★ {(lead.rating || 8.0).toFixed(1)}</span>
                            </div>
                          </div>

                          {/* Editorial Dossier Text & Controls */}
                          <div className="space-y-2.5 sm:space-y-4 flex-1 min-w-0 w-full">
                            {/* Top Badges Row — Single clean line on mobile, full pills on sm+ */}
                            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
                              <span className="gold-foil-badge px-2.5 sm:px-3 py-1 rounded-full text-[9.5px] sm:text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] sm:tracking-[0.16em] flex items-center gap-1.5 shrink-0">
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span className="sm:hidden">
                                  {language === 'en'
                                    ? `CRITICS' CHOICE #0${leadRank}`
                                    : `PILIHAN KRITIKUS #0${leadRank}`}
                                </span>
                                <span className="hidden sm:inline">
                                  {language === 'en'
                                    ? `CRITICS' CHOICE MASTERPIECE #0${leadRank}`
                                    : `MAHAKARYA PILIHAN KRITIKUS #0${leadRank}`}
                                </span>
                              </span>

                              {lead.rating > 0 && (
                                <span className="px-2.5 py-1 rounded-full bg-black/80 border border-[#0284C7]/50 text-white text-[11px] font-mono font-bold backdrop-blur-md flex items-center gap-1 shrink-0">
                                  <Star className="w-3 h-3 fill-[#0284C7] text-[#0284C7]" />
                                  <span>{lead.rating.toFixed(1)}</span>
                                </span>
                              )}

                              <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/15 text-white/95 text-[10.5px] font-mono font-semibold backdrop-blur-md">
                                {lead.year || new Date().getFullYear()}
                              </span>

                              {leadGenres.slice(0, 2).map((g) => (
                                <span
                                  key={g}
                                  className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-slate-200 text-[10.5px] font-medium backdrop-blur-md"
                                >
                                  {g}
                                </span>
                              ))}

                              <span className="hidden md:inline-flex px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[9.5px] font-mono font-bold items-center gap-1 backdrop-blur-md">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                <span>1080P NATIVE</span>
                              </span>
                            </div>

                            {/* Monumental Title */}
                            <h3
                              onClick={() => !isLeadLoading && handleSelectMedia(lead, 'details')}
                              className="text-2xl sm:text-4xl lg:text-5xl xl:text-[54px] font-display font-black text-white hover:text-[#38BDF8] transition-colors uppercase tracking-[0.02em] leading-[0.98] sm:leading-[0.96] drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] cursor-pointer line-clamp-2"
                            >
                              {leadTitle}
                            </h3>

                            {/* Clean Single-Line Mobile Metadata Subtitle (Replaces stacked pill boxes on mobile) */}
                            <div className="flex sm:hidden items-center gap-1.5 text-[11px] font-mono text-slate-300 whitespace-nowrap overflow-hidden">
                              <span className="text-white font-semibold shrink-0">{lead.year || new Date().getFullYear()}</span>
                              {leadGenres.length > 0 && (
                                <>
                                  <span className="text-white/30 shrink-0">•</span>
                                  <span className="font-sans text-slate-200 truncate">{leadGenres.slice(0, 2).join(' · ')}</span>
                                </>
                              )}
                              <span className="text-white/30 shrink-0">•</span>
                              <span className="text-emerald-400 font-bold shrink-0">1080P HD</span>
                              <span className="text-white/30 shrink-0">•</span>
                              <span className="text-cyan-400 font-bold shrink-0">
                                {language === 'en' ? 'Ad-Free' : 'Bebas Iklan'}
                              </span>
                            </div>

                            {/* Editorial Serif Synopsis Quote */}
                            <p className="editorial-serif italic text-xs sm:text-sm md:text-base text-[#fbf9f5]/95 leading-relaxed line-clamp-2 sm:line-clamp-3 border-l-2 border-cyan-400 pl-3 sm:pl-4 max-w-2xl drop-shadow">
                              &ldquo;{leadSynopsis || (language === 'en' ? 'An extraordinary cinematic achievement streaming in full high-definition with synchronized multi-language subtitles.' : 'Mahakarya sinematik pilihan yang hadir dalam resolusi definisi tinggi dengan dukungan takarir multi-bahasa tersinkronisasi.')}&rdquo;
                            </p>

                            {/* Technical Telemetry Strip (Desktop/Tablet sm+ only to keep mobile clean & unstacked) */}
                            <div className="hidden sm:flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-mono text-slate-200">
                              <span className="px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-400/45 text-cyan-200 font-semibold">
                                {language === 'en' ? 'SERVER 0 • AD-FREE DIRECT HLS' : 'SERVER 0 • BEBAS IKLAN'}
                              </span>
                              <span className="px-2.5 py-1 rounded-md bg-white/[0.06] border border-white/12">
                                4K HDR • DOLBY AUDIO
                              </span>
                              <span className="px-2.5 py-1 rounded-md bg-white/[0.06] border border-white/12">
                                {language === 'en' ? 'MULTI-SUB (ID / EN)' : 'SUBTITLE INDO & INGGRIS'}
                              </span>
                            </div>

                            {/* Proportioned Action Buttons — Always 1 single horizontal row on mobile */}
                            <div className="flex items-center gap-2 sm:gap-3 pt-1.5 sm:pt-2">
                              <button
                                type="button"
                                onClick={() => !isLeadLoading && handleSelectMedia(lead, 'play')}
                                onMouseEnter={playHover}
                                className="flex-1 sm:flex-initial px-3.5 sm:px-8 py-2.5 sm:py-3 rounded-full bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:from-[#22D3EE] hover:via-[#0EA5E9] hover:to-[#6366F1] text-white font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 shadow-[0_10px_28px_rgba(14,165,233,0.42)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer min-w-0"
                              >
                                {isLeadLoading && loadingAction === 'play' ? (
                                  <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin text-white shrink-0" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white text-white shrink-0" />
                                )}
                                <span className="truncate">{t('playNow')}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => !isLeadLoading && handleSelectMedia(lead, 'details')}
                                onMouseEnter={playHover}
                                className="flex-1 sm:flex-initial px-3 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white/[0.1] hover:bg-white/[0.18] border border-white/20 hover:border-cyan-400/60 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 backdrop-blur-xl transition-all cursor-pointer active:scale-95 min-w-0"
                              >
                                <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
                                <span className="truncate">{t('viewDetails')}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleWatchlistToggle(lead, e)}
                                onMouseEnter={playHover}
                                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all cursor-pointer active:scale-95 backdrop-blur-xl shrink-0 ${
                                  isLeadBookmarked
                                    ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] border-cyan-400 text-white shadow-glow-red'
                                    : 'bg-black/50 border-white/20 text-white hover:border-cyan-400/60 hover:bg-white/15'
                                }`}
                                title={isLeadBookmarked ? t('removeWatchlistTooltip') : t('addWatchlistTooltip')}
                              >
                                {isLeadBookmarked ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-4 h-4 stroke-[3]" />}
                              </button>

                              <a
                                href={getAbsoluteWatchUrl(lead.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => playClick()}
                                onMouseEnter={playHover}
                                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/20 bg-black/50 hover:border-cyan-400/60 hover:bg-white/15 text-white flex items-center justify-center transition-all cursor-pointer active:scale-95 backdrop-blur-xl no-underline shrink-0"
                                title={language === 'en' ? 'Open in new tab' : 'Buka di tab baru'}
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* RIGHT ZONE (4/12): INTERACTIVE CRITICS' CHOICE MASTERPIECE DECK */}
                      <div className="xl:col-span-4 relative z-10 border-t xl:border-t-0 xl:border-l border-white/[0.1] bg-[#07080c]/85 backdrop-blur-2xl p-3.5 sm:p-6 flex flex-col justify-between gap-2.5 sm:gap-3">
                        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
                            <span className="text-[10px] sm:text-[10.5px] font-mono font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-cyan-100 truncate">
                              {language === 'en' ? "CRITICS' CHOICE VAULT (★ 8.0+)" : '5 MAHAKARYA KRITIKUS (★ 8.0+)'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10.5px] font-mono font-bold text-cyan-400">
                              0{leadRank} / 0{topFive.length}
                            </span>
                            {/* Mobile / Tablet Quick Prev/Next Controls for the 5 Critics' Choice Items */}
                            <div className="flex xl:hidden items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSpotlightIndex((prev) => (prev - 1 + topFive.length) % topFive.length);
                                }}
                                className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                                aria-label="Previous Masterpiece"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSpotlightIndex((prev) => (prev + 1) % topFive.length);
                                }}
                                className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                                aria-label="Next Masterpiece"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Mobile (< sm): Show the active selected item centered + dot selectors; Tablet/Desktop: full list */}
                        <div className="sm:hidden">
                          {(() => {
                            const activeMobileItem = topFive[safeIdx] || topFive[0];
                            if (!activeMobileItem) return null;
                            const mTitle = getMediaTitle(activeMobileItem as any, language) || activeMobileItem.title;
                            const mThumb = getMediaBackdrop(activeMobileItem as any, language) || activeMobileItem.backdrop || activeMobileItem.poster;
                            const mRawGenres = activeMobileItem.genres || (activeMobileItem.genreIds ? getGenreNames(activeMobileItem.genreIds, language) : []);
                            const mGenres = formatGenres(mRawGenres, language);

                            return (
                              <div className="space-y-2.5">
                                <div
                                  onClick={() => handleSelectMedia(activeMobileItem, 'details')}
                                  className="relative flex items-center gap-3 p-2.5 rounded-xl border bg-gradient-to-r from-cyan-500/20 via-white/[0.07] to-white/[0.02] border-cyan-400/65 shadow-[0_8px_24px_rgba(0,0,0,0.65)] cursor-pointer select-none"
                                >
                                  <span className="absolute left-0 inset-y-2 w-1 rounded-r-full bg-cyan-400 shadow-[0_0_10px_#22D3EE]" />
                                  <span className="text-sm font-mono font-black pl-1.5 text-cyan-300 shrink-0">
                                    0{safeIdx + 1}
                                  </span>
                                  <div className="relative w-20 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15">
                                    <img
                                      src={mThumb}
                                      alt={mTitle}
                                      className="w-full h-full object-cover"
                                    />
                                    <div className="absolute inset-0 bg-black/15" />
                                  </div>
                                  <div className="flex-1 min-w-0 text-left">
                                    <h4 className="text-xs font-bold text-white truncate">
                                      {mTitle}
                                    </h4>
                                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-300 mt-0.5 whitespace-nowrap overflow-hidden">
                                      <span className="shrink-0">{activeMobileItem.year || '2025'}</span>
                                      <span className="shrink-0">•</span>
                                      <span className="truncate font-sans">{mGenres[0] || 'Cinema'}</span>
                                      {activeMobileItem.rating > 0 && (
                                        <>
                                          <span className="shrink-0">•</span>
                                          <span className="text-cyan-300 font-bold shrink-0">★ {activeMobileItem.rating.toFixed(1)}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectMedia(activeMobileItem, 'play');
                                    }}
                                    className="w-8 h-8 rounded-full gold-foil-badge flex items-center justify-center shrink-0 transition-all cursor-pointer"
                                    title={t('playNow')}
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  </button>
                                </div>

                                {/* Numbered Pill Selector Bar (01 - 05) on Mobile */}
                                <div className="grid grid-cols-5 gap-1.5">
                                  {topFive.map((dotItem, dIdx) => {
                                    const isDotActive = dIdx === safeIdx;
                                    return (
                                      <button
                                        key={`mobile-critics-pill-${dotItem.id}`}
                                        type="button"
                                        onClick={() => {
                                          playClick();
                                          setSpotlightIndex(dIdx);
                                        }}
                                        className={`py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer border ${
                                          isDotActive
                                            ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] border-cyan-400 text-white shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                                            : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
                                        }`}
                                      >
                                        #0{dIdx + 1}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="hidden sm:flex xl:flex-col gap-3 xl:gap-2.5 overflow-x-auto overflow-y-hidden xl:overflow-visible no-scrollbar snap-x snap-mandatory scroll-smooth py-0.5">
                          {topFive.map((sItem, sIdx) => {
                            const isSelected = sIdx === safeIdx;
                            const sTitle = getMediaTitle(sItem as any, language) || sItem.title;
                            const sThumb = getMediaBackdrop(sItem as any, language) || sItem.backdrop || sItem.poster;
                            const sRawGenres = sItem.genres || (sItem.genreIds ? getGenreNames(sItem.genreIds, language) : []);
                            const sGenres = formatGenres(sRawGenres, language);

                            return (
                              <div
                                key={`spot-tab-${sItem.id}`}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  playClick();
                                  setSpotlightIndex(sIdx);
                                }}
                                onMouseEnter={() => {
                                  playHover();
                                  setSpotlightIndex(sIdx);
                                }}
                                className={`group/row relative flex items-center gap-3 p-2.5 rounded-xl border transition-all duration-300 shrink-0 w-full sm:w-[270px] xl:w-full snap-center sm:snap-start cursor-pointer select-none ${
                                  isSelected
                                    ? 'bg-gradient-to-r from-cyan-500/20 via-white/[0.07] to-white/[0.02] border-cyan-400/65 shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
                                    : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.07] opacity-70 hover:opacity-100'
                                }`}
                              >
                                {/* Left Nova Indicator Bar when Active */}
                                {isSelected && (
                                  <span className="absolute left-0 inset-y-2 w-1 rounded-r-full bg-cyan-400 shadow-[0_0_10px_#22D3EE]" />
                                )}

                                {/* Rank Numeral */}
                                <span
                                  className={`text-sm sm:text-base font-mono font-black pl-1 shrink-0 ${
                                    isSelected ? 'text-cyan-300' : 'text-slate-500 group-hover/row:text-slate-300'
                                  }`}
                                >
                                  0{sIdx + 1}
                                </span>

                                {/* Widescreen Scene Thumbnail */}
                                <div className="relative w-20 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15">
                                  <img
                                    src={sThumb}
                                    alt={sTitle}
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover/row:scale-110"
                                  />
                                  <div className="absolute inset-0 bg-black/20" />
                                </div>

                                {/* Title & Metadata */}
                                <div className="flex-1 min-w-0 text-left">
                                  <h4
                                    className={`text-xs sm:text-[13px] font-bold truncate transition-colors ${
                                      isSelected ? 'text-white' : 'text-slate-200 group-hover/row:text-white'
                                    }`}
                                  >
                                    {sTitle}
                                  </h4>
                                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 mt-0.5 whitespace-nowrap overflow-hidden">
                                    <span className="shrink-0">{sItem.year || '2025'}</span>
                                    <span className="shrink-0">•</span>
                                    <span className="truncate font-sans">{sGenres[0] || 'Cinema'}</span>
                                    {sItem.rating > 0 && (
                                      <>
                                        <span className="shrink-0">•</span>
                                        <span className="text-cyan-300 font-bold shrink-0">★ {sItem.rating.toFixed(1)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Quick Play Trigger */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectMedia(sItem, 'play');
                                  }}
                                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                                    isSelected
                                      ? 'gold-foil-badge scale-105'
                                      : 'bg-white/10 hover:bg-[#0284C7] text-white'
                                  }`}
                                  title={t('playNow')}
                                >
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 2. MONUMENTAL TOP 10 PODIUM RAIL (Colossal 3D Sculptural Crimson Numbers + Grand Posters) */}
                {!query.trim() && displayItems.length >= 5 && (
                  <div className="space-y-5 pt-2">
                    <div className="flex items-end justify-between border-b border-white/[0.08] pb-3.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)]" />
                          <span className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.28em] text-cyan-300">
                            {language === 'en' ? 'OFFICIAL BOX OFFICE RANKING' : 'PERINGKAT RESMI HARI INI'}
                          </span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl lg:text-4xl font-display font-black text-white tracking-wider uppercase mt-1">
                          {language === 'en' ? 'Top 10 Global Podium' : 'Podium Top 10 Dunia Hari Ini'}
                        </h3>
                      </div>

                      {/* Carousel Scroll Controls */}
                      <div className="flex items-center gap-2.5">
                        <span className="editorial-serif italic text-xs sm:text-sm text-slate-400 hidden md:inline mr-2">
                          {language === 'en' ? 'Explore top 10 ranking' : 'Geser peringkat 10 besar'}
                        </span>
                        <button
                          type="button"
                          onClick={() => scrollPodium('left')}
                          onMouseEnter={playHover}
                          aria-label="Scroll Podium Left"
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full obsidian-dock hover:border-cyan-400 text-slate-200 hover:text-cyan-300 flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollPodium('right')}
                          onMouseEnter={playHover}
                          aria-label="Scroll Podium Right"
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full obsidian-dock hover:border-cyan-400 text-slate-200 hover:text-cyan-300 flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div
                      ref={podiumScrollRef}
                      onMouseDown={handlePodiumMouseDown}
                      onMouseMove={handlePodiumMouseMove}
                      onMouseUp={handlePodiumMouseUpOrLeave}
                      onMouseLeave={handlePodiumMouseUpOrLeave}
                      className={`flex items-center gap-6 sm:gap-8 lg:gap-10 overflow-x-auto overflow-y-hidden no-scrollbar py-7 px-2 select-none ${
                        isPodiumDragging
                          ? 'cursor-grabbing snap-none scroll-auto'
                          : 'cursor-grab snap-x snap-mandatory scroll-smooth'
                      }`}
                    >
                      {displayItems.slice(0, 10).map((item, idx) => {
                        const rank = idx + 1;
                        const pTitle = getMediaTitle(item as any, language) || item.title;
                        const pPoster = getMediaPoster(item as any, language) || item.poster;
                        const rawPGenres = item.genres || (item.genreIds ? getGenreNames(item.genreIds, language) : []);
                        const pGenres = formatGenres(rawPGenres, language);
                        const isThisLoading = loadingItemId === item.id;

                        return (
                          <div
                            key={`podium-${item.id}`}
                            onClick={(e) => {
                              if (podiumDragStateRef.current.hasMoved) {
                                e.preventDefault();
                                e.stopPropagation();
                                return;
                              }
                              if (!isThisLoading) handleSelectMedia(item, 'details');
                            }}
                            onMouseEnter={playHover}
                            className={`group relative block shrink-0 snap-center sm:snap-start select-none ${
                              isPodiumDragging ? 'cursor-grabbing' : 'cursor-pointer'
                            } ${
                              rank === 10
                                ? 'pl-20 sm:pl-28 md:pl-36 lg:pl-44'
                                : 'pl-14 sm:pl-20 md:pl-24 lg:pl-28'
                            } pr-1`}
                          >
                            {/* Colossal 3D Metallic Crimson Number Standing Beside Poster */}
                            <span
                              className={`inline-block absolute left-0 bottom-0 ${
                                rank === 10
                                  ? 'text-[135px] sm:text-[170px] md:text-[205px] lg:text-[235px]'
                                  : 'text-[160px] sm:text-[205px] md:text-[240px] lg:text-[280px]'
                              } font-display font-black rank-monument z-0 transition-all duration-500 group-hover:scale-105 group-hover:-translate-x-1.5 select-none pointer-events-none`}
                            >
                              {rank}
                            </span>

                            {/* Grand Elevated Obsidian Poster Card with Explicit Height & Deep Left Overlap Shadow */}
                            <div className="relative z-10 w-[220px] h-[330px] sm:w-[250px] sm:h-[375px] md:w-[280px] md:h-[420px] lg:w-[310px] lg:h-[465px] rounded-2xl sm:rounded-3xl overflow-hidden obsidian-card shadow-[-18px_14px_38px_rgba(0,0,0,0.95)] group-hover:-translate-y-2.5">
                              <img
                                src={pPoster}
                                alt={pTitle}
                                loading="lazy"
                                draggable={false}
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 select-none"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#07080c] via-[#07080c]/20 to-black/25 opacity-90 group-hover:opacity-75 transition-opacity" />

                              {/* Top Left Crimson Rank Chip */}
                              <div className="absolute top-3.5 left-3.5 px-3 py-1 rounded-full gold-foil-badge text-[10px] sm:text-[11px] font-mono font-extrabold tracking-widest uppercase">
                                TOP #{rank < 10 ? `0${rank}` : rank}
                              </div>

                              {/* Top Right Nova Rating */}
                              {item.rating > 0 && (
                                <div className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-cyan-400/50 text-[10.5px] sm:text-xs font-mono font-bold text-white flex items-center gap-1 shadow-md">
                                  <Star className="w-3 h-3 fill-cyan-400 text-cyan-400" />
                                  <span>{item.rating.toFixed(1)}</span>
                                </div>
                              )}

                              {/* Center Hover Play & Details Overlay */}
                              <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px] opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3 z-20">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isThisLoading) handleSelectMedia(item, 'play');
                                  }}
                                  className="w-14 h-14 rounded-full gold-foil-badge flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                                  title={t('playNow')}
                                >
                                  {isThisLoading && loadingAction === 'play' ? (
                                    <Loader2 className="w-5 h-5 animate-spin text-white" />
                                  ) : (
                                    <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isThisLoading) handleSelectMedia(item, 'details');
                                  }}
                                  className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                                  title={t('viewDetails')}
                                >
                                  <Info className="w-5 h-5" />
                                </button>
                              </div>

                              {/* Clean Bottom Title & Genre Metadata */}
                              <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 pt-12 bg-gradient-to-t from-[#07080c] via-[#07080c]/90 to-transparent z-10">
                                <h4 className="text-sm sm:text-base lg:text-lg font-extrabold text-white group-hover:text-cyan-300 transition-colors truncate leading-snug drop-shadow">
                                  {pTitle}
                                </h4>
                                <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-300 font-mono mt-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-cyan-200 font-semibold">{item.year || '2025'}</span>
                                    <span className="text-slate-500">•</span>
                                    <span className="truncate font-sans text-slate-300">{pGenres[0] || (item.mediaType === 'series' ? 'Series' : 'Film')}</span>
                                  </div>
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-[9px] font-bold shrink-0">
                                    4K
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. EXTENDED DISCOVERY CATALOG GRID (Excludes both Top 10 Podium & Critics' Choice 5 items) */}
                {(() => {
                  const isSearchActive = Boolean(query.trim());
                  const podiumIds = new Set(displayItems.slice(0, 10).map((it) => it.id));
                  const nonPodiumPool = displayItems.filter((it) => !podiumIds.has(it.id));
                  const criticsIds = new Set(
                    (nonPodiumPool.length >= 5 ? [...nonPodiumPool] : [...displayItems])
                      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
                      .slice(0, 5)
                      .map((it) => it.id)
                  );
                  const archiveItems =
                    !isSearchActive && displayItems.length > 10
                      ? displayItems
                          .filter((it) => !podiumIds.has(it.id) && !criticsIds.has(it.id))
                          .slice(0, 18)
                      : displayItems;

                  if (archiveItems.length === 0) return null;

                  return (
                    <div className="space-y-4 pt-2">
                      {!isSearchActive && (
                        <div className="flex items-end justify-between border-b border-white/[0.08] pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]" />
                              <span className="text-[10.5px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.24em] text-cyan-300">
                                {language === 'en'
                                  ? 'MORE TRENDING & POPULAR RELEASES'
                                  : 'EKSPLORASI TREN & RILISAN POPULER LAINNYA'}
                              </span>
                            </div>
                            <h3 className="text-xl sm:text-2xl lg:text-3xl font-display font-black text-white tracking-wider uppercase mt-1">
                              {language === 'en'
                                ? 'Extended Discovery Catalog'
                                : 'Koleksi Pilihan Di Luar Top 10'}
                            </h3>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-[10.5px] font-mono font-bold text-cyan-200">
                            {archiveItems.length} {language === 'en' ? 'CURATED TITLES' : 'KARYA PILIHAN'}
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 3xl:grid-cols-8 4xl:grid-cols-9 gap-4 sm:gap-5">
                        {archiveItems.map((item) => (
                          <HomeLiveSearchCard
                            key={item.id}
                            item={item}
                            rankIndex={undefined}
                            language={language}
                            isLoadingThis={loadingItemId === item.id}
                            loadingAction={loadingAction}
                            isInWatchlist={isInWatchlist}
                            handleSelectMedia={handleSelectMedia}
                            handleWatchlistToggle={handleWatchlistToggle}
                            playClick={playClick}
                            playHover={playHover}
                            t={t}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {!query.trim() && isTrendingOpen && (
                  <div className="flex justify-center mt-6">
                    <button
                      type="button"
                      onClick={() => {
                        toggleTrendingDropdown();
                      }}
                      onMouseEnter={playHover}
                      className="flex items-center gap-2 px-5 py-2 rounded-full obsidian-dock hover:border-cyan-400/60 text-xs font-semibold text-slate-300 hover:text-white transition-all duration-200 cursor-pointer shadow-lg group select-none"
                    >
                      <ChevronDown className="w-3.5 h-3.5 rotate-180 group-hover:-translate-y-0.5 transition-transform text-cyan-400" />
                      <span>{language === 'en' ? 'Collapse Trending' : 'Tutup Bagian Tren'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

interface HomeLiveSearchCardProps {
  item: UnifiedSearchResult;
  rankIndex?: number;
  language: 'id' | 'en';
  isLoadingThis: boolean;
  loadingAction: 'play' | 'details' | null;
  isInWatchlist: (id: string) => boolean;
  handleSelectMedia: (item: UnifiedSearchResult, action: 'play' | 'details') => void;
  handleWatchlistToggle: (item: UnifiedSearchResult, e: React.MouseEvent) => void;
  playClick: () => void;
  playHover: () => void;
  t: (key: any) => string;
}

const HomeLiveSearchCard: React.FC<HomeLiveSearchCardProps> = ({
  item,
  rankIndex,
  language,
  isLoadingThis,
  loadingAction,
  isInWatchlist,
  handleSelectMedia,
  handleWatchlistToggle,
  playClick,
  playHover,
  t,
}) => {
  const rawGenres = item.genres || (item.genreIds ? getGenreNames(item.genreIds, language) : []);
  const genres = formatGenres(rawGenres, language);
  const seriesStatus = getSeriesStatus(item);
  const itemTitle = getMediaTitle(item as any, language) || item.title;
  const itemPoster = getMediaPoster(item as any, language) || item.poster;
  const durationLabel = formatMediaDuration(item as any, language);
  const { synopsis: autoCardSynopsis } = useAutoTranslateSynopsis(item as any, language);
  const displaySynopsis =
    autoCardSynopsis ||
    (language === 'en'
      ? (item.synopsisEn || item.synopsis || item.synopsisId)
      : (item.synopsisId || item.synopsis || item.synopsisEn));

  return (
    <div
      role="article"
      tabIndex={0}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          window.open(getAbsoluteWatchUrl(item.id), '_blank', 'noopener,noreferrer');
          return;
        }
        if (!isLoadingThis) {
          handleSelectMedia(item, 'details');
        }
      }}
      onAuxClick={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          window.open(getAbsoluteWatchUrl(item.id), '_blank', 'noopener,noreferrer');
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!isLoadingThis) {
            handleSelectMedia(item, 'details');
          }
        }
      }}
      onMouseEnter={playHover}
      className="group relative flex flex-col rounded-xl sm:rounded-2xl overflow-hidden cursor-pointer select-none hover:-translate-y-1.5 obsidian-card block no-underline text-inherit"
    >
      {/* Poster Image Container */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0a0c13]">
        {itemPoster ? (
          <img
            src={itemPoster}
            alt={itemTitle}
            loading="lazy"
            onError={(e) => {
              const fallback = getMediaBackdrop(item as any, language) || item.backdrop;
              if (fallback) {
                (e.target as HTMLImageElement).src = fallback;
              }
            }}
            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 brightness-[0.92] group-hover:brightness-100 contrast-[1.05]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#0a0c13] text-slate-500">
            <Film className="w-8 h-8" />
          </div>
        )}

        {/* Cinematic Vignette */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d14] via-black/15 to-black/30 opacity-75 group-hover:opacity-85 transition-opacity" />

        {/* Top 10 Sculptural Rank Badge (Lower Left on Poster) */}
        {rankIndex !== undefined && (
          <div className="absolute bottom-2 left-2.5 z-10 pointer-events-none flex items-baseline gap-1">
            <span className="text-3xl sm:text-4xl font-display font-black leading-none rank-monument select-none">
              {rankIndex < 10 ? `0${rankIndex}` : rankIndex}
            </span>
          </div>
        )}

        {/* Top Badges - Ultra-slim single row */}
        <div className="absolute top-2 inset-x-2 flex items-center justify-between pointer-events-none">
          {/* Media Type / Status Single Chip */}
          {seriesStatus?.isOngoing ? (
            <span className="text-[8.5px] uppercase font-sans tracking-wider px-2 py-0.5 rounded-full font-black backdrop-blur-md flex items-center gap-1 bg-amber-500 text-black shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
              <span>{seriesStatus.ongoingSeasonLabel || (seriesStatus.currentSeason ? `S${seriesStatus.currentSeason} ON GOING` : 'ON GOING')}</span>
            </span>
          ) : seriesStatus?.completedSeasonsLabel ? (
            <span className="text-[8.5px] uppercase font-sans tracking-wider px-2 py-0.5 rounded-full font-bold backdrop-blur-md flex items-center gap-1 bg-emerald-600 text-white shadow-sm">
              <span className="text-[9px] leading-none">✓</span>
              <span>{seriesStatus.completedSeasonsLabel}</span>
            </span>
          ) : (
            <span
              className={`text-[8.5px] uppercase font-sans tracking-widest px-2.5 py-0.5 rounded-full font-bold backdrop-blur-md shadow-sm ${
                item.source === 'anime' || item.mediaType === 'anime'
                  ? 'bg-fuchsia-600/90 text-white border border-fuchsia-400/30'
                  : item.mediaType === 'movie'
                  ? 'bg-[#0284C7]/90 text-white border border-cyan-400/35'
                  : 'bg-black/75 text-white border border-white/20'
              }`}
            >
              {item.source === 'anime' || item.mediaType === 'anime'
                ? t('badgeAnime')
                : item.mediaType === 'movie'
                ? t('badgeFilm')
                : t('badgeSeries')}
            </span>
          )}

          {/* Nova Rating */}
          {item.rating > 0 && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-md border border-cyan-400/45 text-[9.5px] font-mono font-bold text-white shadow-sm">
              <Star className="w-2.5 h-2.5 fill-cyan-400 text-cyan-400" />
              <span>{item.rating.toFixed(1)}</span>
            </div>
          )}
        </div>

        {/* Desktop-Only Hover Quick Action Buttons */}
        <div className="hidden md:flex absolute inset-0 flex-col items-center justify-center gap-2 p-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/75 backdrop-blur-[2px]">
          {/* Play Now Button (Solid White Netflix Button) */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isLoadingThis) {
                handleSelectMedia(item, 'play');
              }
            }}
            disabled={isLoadingThis}
            className="w-full py-2.5 px-3 rounded-md bg-white hover:bg-white/85 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-xl hover:scale-105 active:scale-95 transition-all duration-150 cursor-pointer"
            title={t('playNow')}
          >
            {isLoadingThis && loadingAction === 'play' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{language === 'en' ? 'Preparing...' : 'Menyiapkan...'}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-black text-black" />
                <span>{t('playNow')}</span>
              </>
            )}
          </button>

          {/* Details Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isLoadingThis) {
                handleSelectMedia(item, 'details');
              }
            }}
            disabled={isLoadingThis}
            className="w-full py-2 px-3 rounded-md bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center gap-1.5 backdrop-blur-sm transition-all duration-150 hover:scale-105 cursor-pointer"
            title={t('viewDetails')}
          >
            {isLoadingThis && loadingAction === 'details' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{language === 'en' ? 'Loading...' : 'Memuat Data...'}</span>
              </>
            ) : (
              <>
                <Info className="w-3.5 h-3.5" />
                <span>{t('viewDetails')}</span>
              </>
            )}
          </button>

          {/* Open in New Tab Button */}
          <a
            href={getAbsoluteWatchUrl(item.id)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              playClick();
            }}
            className="w-full py-2 px-3 rounded-md bg-white/10 hover:bg-[#0284C7] text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-all duration-150 hover:scale-105 cursor-pointer no-underline"
            title={t('openInNewTabTooltip') || (language === 'en' ? 'Open in new tab' : 'Buka di tab baru')}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'Open in New Tab' : 'Buka di Tab Baru'}</span>
          </a>

          {/* Add to Watchlist Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleWatchlistToggle(item, e);
            }}
            className={`w-full py-2 px-3 rounded-md font-medium text-xs flex items-center justify-center gap-1.5 transition-all duration-150 hover:scale-105 cursor-pointer ${
              isInWatchlist(item.id)
                ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white shadow-glow-red'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            {isInWatchlist(item.id) ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>{language === 'en' ? 'Saved to Watchlist' : 'Tersimpan'}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 text-white" />
                <span>{t('addToWatchlist')}</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile Quick Action Buttons (Compact, non-intrusive bottom-right controls on poster) */}
        <div className="md:hidden absolute bottom-2 right-2 z-10 flex items-center gap-1.5 pointer-events-auto">
          {/* Quick Bookmark Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleWatchlistToggle(item, e);
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center shadow-md backdrop-blur-md transition-all active:scale-90 ${
              isInWatchlist(item.id)
                ? 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white shadow-glow-red'
                : 'bg-black/60 border border-white/25 text-white/90 active:bg-white/20'
            }`}
            title={isInWatchlist(item.id) ? t('removeWatchlistTooltip') : t('addWatchlistTooltip')}
          >
            {isInWatchlist(item.id) ? (
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            ) : (
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            )}
          </button>

          {/* Quick Play Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isLoadingThis) {
                handleSelectMedia(item, 'play');
              }
            }}
            disabled={isLoadingThis}
            className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow-lg active:scale-90 transition-transform cursor-pointer"
            title={t('playNow')}
          >
            {isLoadingThis && loadingAction === 'play' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-black" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5 fill-black text-black" />
            )}
          </button>
        </div>
      </div>

      {/* Card Info Footer */}
      <div className="p-3 sm:p-3.5 flex flex-col justify-between gap-1 bg-gradient-to-b from-[#0f121d] to-[#0a0c13] flex-1">
        <h4 className="font-sans font-bold text-white text-xs sm:text-sm line-clamp-1 group-hover:text-cyan-300 transition-colors tracking-tight leading-snug">
          <a
            href={getAbsoluteWatchUrl(item.id)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                e.stopPropagation();
                if (!isLoadingThis) {
                  handleSelectMedia(item, 'details');
                }
              }
            }}
            className="hover:underline text-inherit no-underline"
          >
            {itemTitle}
          </a>
        </h4>

        <div className="flex items-center justify-between gap-2 min-w-0 text-[11px] font-medium mt-0.5">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            <span className="text-white/90 font-mono font-medium shrink-0">
              {item.year && item.year > 0 ? item.year : t('newRelease')}
            </span>
            <span className="text-slate-600 shrink-0">•</span>
            <span className="text-slate-400 truncate">{genres[0] || (item.source === 'anime' ? 'Anime' : (language === 'en' ? 'Movie' : 'Film'))}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {durationLabel ? (
              <span className="text-slate-400 font-mono text-[10px]">
                {durationLabel}
              </span>
            ) : null}
            <span className="border border-cyan-400/40 bg-cyan-500/15 text-[9px] font-mono font-bold text-cyan-200 px-1.5 py-0.5 rounded leading-none">
              HD
            </span>
          </div>
        </div>

        {displaySynopsis && (
          <p className="text-[10px] text-slate-400/90 line-clamp-2 mt-1 font-light leading-relaxed">
            {displaySynopsis}
          </p>
        )}
      </div>
    </div>
  );
};
