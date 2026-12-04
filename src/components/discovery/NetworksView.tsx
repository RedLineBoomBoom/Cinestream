import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  Tv,
  Film,
  Sparkles,
  Layers,
  Star,
  Calendar,
  Eye,
  ArrowDownAZ,
  RotateCcw,
  Loader2,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import type { MediaItem } from '../../types/media';
import { MovieCard } from '../home/MovieCard';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { NetworkLogo } from './NetworkLogos';
import {
  STREAMING_NETWORKS,
  NETWORK_GENRES,
  fetchNetworkCatalog,
  type StreamingNetwork,
  type NetworkCategory,
  type NetworkMediaType,
  type NetworkSortOption,
} from '../../services/networksService';

interface NetworksViewProps {
  onPlayMedia: (media: MediaItem) => void;
  onOpenDetails: (media: MediaItem) => void;
  catalog?: MediaItem[];
}

export const NetworksView: React.FC<NetworksViewProps> = ({
  onPlayMedia,
  onOpenDetails,
}) => {
  const { playClick, playHover, playWhoosh } = useSound();
  const { language } = useLanguage();

  // Read initial platform from URL query (?platform=netflix) if present
  const [selectedNetwork, setSelectedNetwork] = useState<StreamingNetwork | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const slug = params.get('platform')?.toLowerCase();
      if (slug) {
        return STREAMING_NETWORKS.find((n) => n.id === slug) || null;
      }
    } catch {}
    return null;
  });

  // Grid directory filter state
  const [categoryFilter, setCategoryFilter] = useState<NetworkCategory>('all');
  const [networkSearch, setNetworkSearch] = useState('');

  // Platform catalog filter & sort state
  const [mediaType, setMediaType] = useState<NetworkMediaType>('all');
  const [sortBy, setSortBy] = useState<NetworkSortOption>('popularity');
  const [genreId, setGenreId] = useState<number>(0);
  const [year, setYear] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [titleQuery, setTitleQuery] = useState<string>('');

  // Fetched results state
  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [totalResults, setTotalResults] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  const activeRequestRef = useRef<number>(0);

  // Sync ?platform=<id> URL query smoothly
  const syncUrlPlatform = useCallback((network: StreamingNetwork | null) => {
    if (typeof window === 'undefined') return;
    try {
      const targetUrl = network ? `/networks?platform=${encodeURIComponent(network.id)}` : '/networks';
      window.history.replaceState({ type: 'tab', tab: 'networks', platform: network?.id }, '', targetUrl);
    } catch {}
  }, []);

  const handleSelectNetwork = (network: StreamingNetwork) => {
    playWhoosh();
    setSelectedNetwork(network);
    setMediaType('all');
    setSortBy('popularity');
    setGenreId(0);
    setYear('all');
    setMinRating(0);
    setTitleQuery('');
    setItems([]);
    setPage(1);
    syncUrlPlatform(network);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToGrid = () => {
    playClick();
    setSelectedNetwork(null);
    setItems([]);
    syncUrlPlatform(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Filtered networks list for directory view
  const visibleNetworks = useMemo(() => {
    const q = networkSearch.trim().toLowerCase();
    return STREAMING_NETWORKS.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (q && !n.name.toLowerCase().includes(q) && !n.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [categoryFilter, networkSearch]);

  // Fetch catalog whenever selected network or filter criteria change
  const loadCatalog = useCallback(
    async (targetPage = 1, append = false) => {
      if (!selectedNetwork) return;

      const reqId = ++activeRequestRef.current;
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      try {
        const res = await fetchNetworkCatalog({
          network: selectedNetwork,
          mediaType,
          sortBy,
          genreId,
          year,
          minRating,
          page: targetPage,
          language,
        });

        if (reqId !== activeRequestRef.current) return;

        setPage(res.page);
        setHasMore(res.hasMore);
        setTotalResults(res.totalResults);

        if (append) {
          setItems((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const next = res.items.filter((item) => !seen.has(item.id));
            return [...prev, ...next];
          });
        } else {
          setItems(res.items);
        }
      } catch (err) {
        console.warn('[NetworksView] Error loading catalog:', err);
      } finally {
        if (reqId === activeRequestRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [selectedNetwork, mediaType, sortBy, genreId, year, minRating, language]
  );

  useEffect(() => {
    if (selectedNetwork) {
      loadCatalog(1, false);
    }
  }, [selectedNetwork, loadCatalog]);

  // Client-side instant title filter over loaded items
  const displayedItems = useMemo(() => {
    const q = titleQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.originalTitle && item.originalTitle.toLowerCase().includes(q)) ||
        (item.genres && item.genres.some((g) => g.toLowerCase().includes(q)))
    );
  }, [items, titleQuery]);

  const handleResetPlatformFilters = () => {
    playWhoosh();
    setMediaType('all');
    setSortBy('popularity');
    setGenreId(0);
    setYear('all');
    setMinRating(0);
    setTitleQuery('');
  };

  const hasCustomFilters =
    mediaType !== 'all' ||
    sortBy !== 'popularity' ||
    genreId !== 0 ||
    year !== 'all' ||
    minRating > 0 ||
    titleQuery.trim().length > 0;

  const categoryTabs: Array<{ id: NetworkCategory; labelId: string; labelEn: string }> = [
    { id: 'all', labelId: 'Semua Platform', labelEn: 'All Platforms' },
    { id: 'global', labelId: 'Global & Hollywood', labelEn: 'Global & US/UK' },
    { id: 'anime', labelId: 'Anime & Animasi', labelEn: 'Anime & Animation' },
    { id: 'korean', labelId: 'Korea (K-Drama)', labelEn: 'Korean Networks' },
    { id: 'asian', labelId: 'Asia / Tiongkok', labelEn: 'Asian / C-Drama' },
  ];

  // ==========================================
  // VIEW 1: NETWORKS DIRECTORY GRID (Screenshot #2)
  // ==========================================
  if (!selectedNetwork) {
    return (
      <div className="pt-28 pb-20 px-4 sm:px-8 lg:px-12 3xl:px-16 max-w-[1720px] 2xl:max-w-[1880px] 3xl:max-w-[2200px] 4xl:max-w-[2600px] mx-auto space-y-6 min-h-[75vh]">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.06] pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-wide flex items-center gap-2.5">
              <span>Networks</span>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#0284C7]/15 text-[#38BDF8] border border-[#0284C7]/30 uppercase tracking-widest">
                {STREAMING_NETWORKS.length} Platforms
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
              {language === 'en'
                ? 'Choose any streaming platform or broadcast network below to explore and sort its movies, TV series, and anime.'
                : 'Pilih platform streaming atau jaringan TV di bawah untuk menjelajahi dan menyortir katalog film, series, maupun anime yang dirilis di dalamnya.'}
            </p>
          </div>

          {/* Search Network Input */}
          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={networkSearch}
              onChange={(e) => setNetworkSearch(e.target.value)}
              placeholder={language === 'en' ? 'Find platform (e.g. Netflix, tvN)...' : 'Cari platform (cth: Netflix, Crunchyroll)...'}
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.08] border border-white/[0.08] focus:border-[#0284C7]/50 text-xs sm:text-sm text-white placeholder-slate-500 outline-none transition-all"
            />
            {networkSearch && (
              <button
                type="button"
                onClick={() => setNetworkSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {categoryTabs.map((cat) => {
            const isActive = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  playClick();
                  setCategoryFilter(cat.id);
                }}
                onMouseEnter={playHover}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-[0_4px_14px_rgba(14, 165, 233,0.4)]'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 hover:text-white border-white/[0.08]'
                }`}
              >
                {language === 'en' ? cat.labelEn : cat.labelId}
              </button>
            );
          })}
        </div>

        {/* 5-Column Network Card Grid (Matching Screenshot #2 Aesthetic) */}
        {visibleNetworks.length === 0 ? (
          <div className="py-20 text-center space-y-3 bg-white/[0.02] border border-white/[0.06] rounded-2xl">
            <Tv className="w-10 h-10 text-slate-600 mx-auto" />
            <p className="text-sm text-slate-300 font-medium">
              {language === 'en' ? 'No streaming platforms match your filter.' : 'Tidak ada platform streaming yang cocok dengan pencarian Anda.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setNetworkSearch('');
              }}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-all cursor-pointer"
            >
              {language === 'en' ? 'Show All Platforms' : 'Tampilkan Semua Platform'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
            {visibleNetworks.map((network) => (
              <button
                key={network.id}
                type="button"
                onClick={() => handleSelectNetwork(network)}
                onMouseEnter={playHover}
                className="group relative flex flex-col items-center justify-center gap-2.5 h-28 sm:h-32 px-4 py-4 rounded-xl bg-[#0d0f14] hover:bg-[#141720] border border-white/[0.07] hover:border-white/25 transition-all duration-300 cursor-pointer overflow-hidden shadow-lg hover:shadow-2xl hover:-translate-y-0.5 active:scale-[0.98]"
              >
                {/* Subtle radial hover accent glow */}
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-300 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle at center, ${network.accentColor}, transparent 72%)`,
                  }}
                />
                {/* Top highlight hairline */}
                <div
                  className="absolute top-0 inset-x-8 h-[2px] rounded-full opacity-0 group-hover:opacity-90 transition-opacity duration-300"
                  style={{ backgroundColor: network.accentColor }}
                />

                {/* Official TMDB Brand Logo */}
                <div className="relative z-10 flex items-center justify-center h-10 sm:h-11 w-full opacity-75 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300">
                  <NetworkLogo
                    networkId={network.id}
                    logoPath={network.logoPath}
                    name={network.name}
                    className="max-h-9 sm:max-h-10 w-auto h-auto max-w-[135px]"
                  />
                </div>

                {/* Network Name Label */}
                <span className="relative z-10 text-[11px] sm:text-xs font-medium text-slate-400 group-hover:text-white transition-colors tracking-wide">
                  {network.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 2: SELECTED PLATFORM CATALOG & FILTERS
  // ==========================================
  const supportsMovies = Boolean(selectedNetwork.watchProviderIds);

  return (
    <div className="pt-28 pb-20 px-4 sm:px-8 lg:px-12 3xl:px-16 max-w-[1720px] 2xl:max-w-[1880px] 3xl:max-w-[2200px] 4xl:max-w-[2600px] mx-auto space-y-6 min-h-[75vh]">
      {/* Top Bar: Back + Network Brand Header */}
      <div className="relative rounded-2xl bg-gradient-to-br from-[#12141c] via-[#0b0d13] to-[#08090d] border border-white/10 p-5 sm:p-6 overflow-hidden shadow-2xl">
        {/* Ambient Brand Glow */}
        <div
          className="absolute -right-12 -top-12 w-72 h-72 rounded-full blur-3xl opacity-20 pointer-events-none"
          style={{ backgroundColor: selectedNetwork.accentColor }}
        />

        <div className="relative z-10 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={handleBackToGrid}
                onMouseEnter={playHover}
                className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-slate-200 hover:text-white transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'All Networks' : 'Semua Networks'}</span>
              </button>

              <div className="flex items-center gap-4 min-w-0">
                <div
                  className="w-28 sm:w-32 h-14 sm:h-16 rounded-xl bg-[#0b0c10] border border-white/15 flex items-center justify-center px-3 text-white shadow-inner shrink-0"
                  style={{ boxShadow: `0 0 24px -8px ${selectedNetwork.accentColor}60` }}
                >
                  <NetworkLogo
                    networkId={selectedNetwork.id}
                    logoPath={selectedNetwork.logoPath}
                    name={selectedNetwork.name}
                    className="max-h-9 sm:max-h-10 w-auto h-auto max-w-[106px]"
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-display font-bold text-white tracking-wide">
                      {selectedNetwork.name}
                    </h1>
                    <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/10">
                      {totalResults > 0 ? `${totalResults.toLocaleString()} ${language === 'en' ? 'Titles' : 'Judul'}` : 'Catalog'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {language === 'en' ? selectedNetwork.taglineEn : selectedNetwork.taglineId}
                  </p>
                </div>
              </div>
            </div>

            {/* Direct All-32 Platform Selector */}
            <div className="flex items-center gap-2 shrink-0 self-start lg:self-auto">
              <div className="flex items-center gap-2 bg-black/45 border border-white/15 hover:border-white/25 rounded-xl px-3 py-2">
                <Tv className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <select
                  value={selectedNetwork.id}
                  onChange={(e) => {
                    const next = STREAMING_NETWORKS.find((n) => n.id === e.target.value);
                    if (next) handleSelectNetwork(next);
                  }}
                  aria-label={language === 'en' ? 'Switch streaming platform' : 'Pindah platform streaming'}
                  className="bg-transparent text-xs font-semibold text-white outline-none cursor-pointer [&>option]:bg-[#141414]"
                >
                  {STREAMING_NETWORKS.map((net) => (
                    <option key={net.id} value={net.id}>
                      {net.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Wrapped Quick Platform Switcher (never clipped horizontally) */}
          <div className="pt-3.5 border-t border-white/[0.08] flex flex-wrap items-center gap-1.5 sm:gap-2">
            {STREAMING_NETWORKS.filter((n) =>
              [
                'netflix',
                'hbo',
                'prime-video',
                'disney-plus',
                'apple-tv',
                'tencent-video',
                'tvn',
                'iqiyi',
                'sbs',
                'tv-tokyo',
                'bilibili',
                'crunchyroll',
              ].includes(n.id) || n.id === selectedNetwork.id
            ).map((net) => {
              const isCurrent = net.id === selectedNetwork.id;
              return (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => !isCurrent && handleSelectNetwork(net)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                    isCurrent
                      ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-md shadow-[#0284C7]/30'
                      : 'bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 hover:text-white border-white/[0.08]'
                  }`}
                >
                  {net.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Comprehensive Sort & Filter Bar */}
      <div className="rounded-2xl bg-white/[0.025] border border-white/[0.08] p-4 space-y-4">
        {/* Top Filter Row: Media Type Tabs + Quick Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Media Type Switcher */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', labelId: 'Semua', labelEn: 'All', icon: Layers },
                { id: 'movie', labelId: 'Film', labelEn: 'Movies', icon: Film, hidden: !supportsMovies },
                { id: 'series', labelId: 'Series', labelEn: 'TV Series', icon: Tv },
                { id: 'anime', labelId: 'Anime', labelEn: 'Anime', icon: Sparkles },
              ] as Array<{ id: NetworkMediaType; labelId: string; labelEn: string; icon: any; hidden?: boolean }>
            )
              .filter((t) => !t.hidden)
              .map((typeOption) => {
                const Icon = typeOption.icon;
                const isActive = mediaType === typeOption.id;
                return (
                  <button
                    key={typeOption.id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setMediaType(typeOption.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-[0_4px_14px_rgba(14, 165, 233,0.4)]'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border-white/[0.08]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{language === 'en' ? typeOption.labelEn : typeOption.labelId}</span>
                  </button>
                );
              })}
          </div>

          {/* Search within Platform + Reset */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={titleQuery}
                onChange={(e) => setTitleQuery(e.target.value)}
                placeholder={
                  language === 'en'
                    ? `Filter ${selectedNetwork.name} titles...`
                    : `Cari judul di ${selectedNetwork.name}...`
                }
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-[#0284C7]/50 text-xs text-white placeholder-slate-500 outline-none"
              />
              {titleQuery && (
                <button
                  type="button"
                  onClick={() => setTitleQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasCustomFilters && (
              <button
                type="button"
                onClick={handleResetPlatformFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-slate-200 transition-all cursor-pointer shrink-0"
                title={language === 'en' ? 'Reset filters' : 'Reset filter'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Filter Row: Sort, Genre, Year, Min Rating */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-white/[0.06]">
          {/* Sort Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-xl px-3 py-2">
            {sortBy === 'popularity' && <Eye className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />}
            {sortBy === 'release_date' && <Calendar className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />}
            {sortBy === 'rating' && <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            {sortBy === 'title' && <ArrowDownAZ className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />}
            <select
              value={sortBy}
              onChange={(e) => {
                playClick();
                setSortBy(e.target.value as NetworkSortOption);
              }}
              aria-label="Sort results"
              className="w-full bg-transparent text-xs font-semibold text-white outline-none cursor-pointer [&>option]:bg-[#141414]"
            >
              <option value="popularity">{language === 'en' ? 'Sort: Most Popular' : 'Urut: Paling Populer'}</option>
              <option value="release_date">{language === 'en' ? 'Sort: Latest Release' : 'Urut: Rilis Terbaru'}</option>
              <option value="rating">{language === 'en' ? 'Sort: Highest Rated' : 'Urut: Rating Tertinggi'}</option>
              <option value="title">{language === 'en' ? 'Sort: Title (A-Z)' : 'Urut: Judul (A-Z)'}</option>
            </select>
          </div>

          {/* Genre Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-xl px-3 py-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={genreId}
              onChange={(e) => {
                playClick();
                setGenreId(Number(e.target.value));
              }}
              aria-label="Filter by genre"
              className="w-full bg-transparent text-xs font-semibold text-white outline-none cursor-pointer [&>option]:bg-[#141414]"
            >
              {NETWORK_GENRES.map((g) => (
                <option key={g.id} value={g.tmdbId}>
                  {language === 'en' ? g.nameEn : g.nameId}
                </option>
              ))}
            </select>
          </div>

          {/* Year Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-xl px-3 py-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={year}
              onChange={(e) => {
                playClick();
                setYear(e.target.value);
              }}
              aria-label="Filter by year"
              className="w-full bg-transparent text-xs font-semibold text-white outline-none cursor-pointer [&>option]:bg-[#141414]"
            >
              <option value="all">{language === 'en' ? 'All Years' : 'Semua Tahun'}</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
              <option value="2020-2022">2020 – 2022</option>
              <option value="2010s">2010 – 2019</option>
              <option value="classics">{language === 'en' ? 'Classics (< 2010)' : 'Klasik (< 2010)'}</option>
            </select>
          </div>

          {/* Min Rating Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-xl px-3 py-2">
            <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <select
              value={minRating}
              onChange={(e) => {
                playClick();
                setMinRating(Number(e.target.value));
              }}
              aria-label="Filter by minimum rating"
              className="w-full bg-transparent text-xs font-semibold text-white outline-none cursor-pointer [&>option]:bg-[#141414]"
            >
              <option value={0}>{language === 'en' ? 'All Ratings' : 'Semua Rating'}</option>
              <option value={8.5}>★ 8.5+ ({language === 'en' ? 'Masterpiece' : 'Mahakarya'})</option>
              <option value={8.0}>★ 8.0+ ({language === 'en' ? 'Great' : 'Sangat Bagus'})</option>
              <option value={7.0}>★ 7.0+ ({language === 'en' ? 'Good' : 'Bagus'})</option>
              <option value={6.0}>★ 6.0+ ({language === 'en' ? 'Watchable' : 'Cukup'})</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 3xl:grid-cols-8 gap-4 sm:gap-5">
          {Array.from({ length: 14 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] rounded-xl bg-white/[0.04] border border-white/[0.06] animate-pulse"
            />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="py-20 text-center space-y-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] max-w-lg mx-auto px-6">
          <Tv className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">
              {language === 'en' ? 'No Titles Found' : 'Belum Ada Tayangan Ditemukan'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {language === 'en'
                ? `No matching movies, series, or anime found on ${selectedNetwork.name} for these filters.`
                : `Tidak ditemukan film, series, atau anime yang cocok di ${selectedNetwork.name} dengan filter saat ini.`}
            </p>
          </div>
          {hasCustomFilters && (
            <button
              type="button"
              onClick={handleResetPlatformFilters}
              className="px-5 py-2.5 rounded-full bg-[#0284C7] hover:bg-[#0EA5E9] text-white text-xs font-bold transition-all cursor-pointer"
            >
              {language === 'en' ? 'Reset Filters' : 'Reset Semua Filter'}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 3xl:grid-cols-8 4xl:grid-cols-9 gap-4 sm:gap-5">
            {displayedItems.map((item) => (
              <MovieCard
                key={item.id}
                media={item}
                onPlay={onPlayMedia}
                onOpenDetails={onOpenDetails}
              />
            ))}
          </div>

          {/* Load More Pagination */}
          {hasMore && !titleQuery.trim() && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => {
                  playClick();
                  loadCatalog(page + 1, true);
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/[0.06] hover:bg-[#0284C7] border border-white/15 hover:border-[#0284C7] text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-50 shadow-lg"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{language === 'en' ? 'Loading more...' : 'Memuat lebih banyak...'}</span>
                  </>
                ) : (
                  <span>{language === 'en' ? 'Load More Titles' : 'Muat Tayangan Lainnya'}</span>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
