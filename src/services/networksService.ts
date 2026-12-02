/**
 * Streaming Networks & Platform Discovery Service
 * Enables browsing & sorting movies, TV series, and anime by streaming network or platform via TMDB.
 */

import type { MediaItem, Server, NextEpisodeAirInfo } from '../types/media';
import { createMovieServers, createTvServers, createHentaiServers } from '../data/mockCatalog';
import { getTmdbApiKey, getTvShowDetailsFast, calculateSeriesStatusFromTmdb } from './tmdb';
import { getCachedAniListId } from './animeIdResolver';
import { isHentaiMedia, isEcchiMedia, NON_LATIN_REGEX } from '../utils/formatters';
import { isAirDateUnreleased, extractAirTimeOptions } from '../utils/releaseTime';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_W500 = 'https://image.tmdb.org/t/p/w500';
const IMAGE_BASE_ORIGINAL = 'https://image.tmdb.org/t/p/original';

export type NetworkCategory = 'all' | 'global' | 'korean' | 'asian' | 'anime';
export type NetworkMediaType = 'all' | 'movie' | 'series' | 'anime';
export type NetworkSortOption = 'popularity' | 'release_date' | 'rating' | 'title';

export interface StreamingNetwork {
  id: string;
  name: string;
  category: Exclude<NetworkCategory, 'all'>;
  /** Verified official TMDB PNG logo path */
  logoPath: string;
  /** TMDB TV Network IDs (pipe-separated for OR queries) */
  tmdbNetworkIds?: string;
  /** TMDB Watch Provider IDs (pipe-separated) */
  watchProviderIds?: string;
  /** Region code for watch provider queries */
  watchRegion?: string;
  /** Official origin language boost for anime/donghua filtering */
  animeLanguages?: string;
  accentColor: string;
  countryCode?: string;
  taglineId: string;
  taglineEn: string;
}

export const STREAMING_NETWORKS: StreamingNetwork[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'global',
    logoPath: '/wwemzKWzjKYJFfCeiB57q3r4Bcm.png',
    tmdbNetworkIds: '213',
    watchProviderIds: '8|1796',
    watchRegion: 'US',
    accentColor: '#E50914',
    taglineId: 'Serial original, film blockbuster & anime global',
    taglineEn: 'Original series, blockbuster films & global anime',
  },
  {
    id: 'hbo',
    name: 'HBO',
    category: 'global',
    logoPath: '/xbYyhmzn6oq3RoV6MT03ZUMMo7L.png',
    tmdbNetworkIds: '49|3186',
    watchProviderIds: '1899|1825',
    watchRegion: 'US',
    accentColor: '#9B51E0',
    taglineId: 'Serial drama prestisius & film Max Originals',
    taglineEn: 'Prestige drama series & Max Original films',
  },
  {
    id: 'prime-video',
    name: 'Prime Video',
    category: 'global',
    logoPath: '/ifhbNuuVnlwYy5oXA5VIb2YR8AZ.png',
    tmdbNetworkIds: '1024',
    watchProviderIds: '9|119',
    watchRegion: 'US',
    accentColor: '#00A8E1',
    taglineId: 'Amazon Originals, aksi & tayangan eksklusif',
    taglineEn: 'Amazon Originals, action & exclusive titles',
  },
  {
    id: 'disney-plus',
    name: 'Disney+',
    category: 'global',
    logoPath: '/1edZOYAfoyZyZ3rklNSiUpXX30Q.png',
    tmdbNetworkIds: '2739',
    watchProviderIds: '337|122',
    watchRegion: 'US',
    accentColor: '#1E6BFF',
    taglineId: 'Disney, Pixar, Marvel, Star Wars & National Geographic',
    taglineEn: 'Disney, Pixar, Marvel, Star Wars & NatGeo',
  },
  {
    id: 'apple-tv',
    name: 'Apple TV+',
    category: 'global',
    logoPath: '/bngHRFi794mnMq34gfVcm9nDxN1.png',
    tmdbNetworkIds: '2552',
    watchProviderIds: '350',
    watchRegion: 'US',
    accentColor: '#E2E8F0',
    taglineId: 'Apple Originals sinematik dengan kualitas 4K HDR',
    taglineEn: 'Cinematic Apple Originals in 4K HDR quality',
  },
  {
    id: 'tencent-video',
    name: 'Tencent Video',
    category: 'asian',
    logoPath: '/6Lfll43wYG2eyereOBjpYFRSGs4.png',
    tmdbNetworkIds: '2007',
    watchProviderIds: '623|509',
    watchRegion: 'ID',
    animeLanguages: 'zh|ja',
    accentColor: '#FF6A00',
    countryCode: 'CN',
    taglineId: 'Drama Tiongkok populer, Wuxia & Donghua',
    taglineEn: 'Hit Chinese dramas, Wuxia & Donghua',
  },
  {
    id: 'tvn',
    name: 'tvN',
    category: 'korean',
    logoPath: '/4iJILrndsUAvriueBVHe8u0nVqo.png',
    tmdbNetworkIds: '866',
    accentColor: '#E50914',
    countryCode: 'KR',
    taglineId: 'Rumah drama Korea hits & variety show unggulan',
    taglineEn: 'Home of hit K-Dramas & top Korean variety shows',
  },
  {
    id: 'iqiyi',
    name: 'iQIYI',
    category: 'asian',
    logoPath: '/fNxBFqWr7eWEgNeBDvvCxsSItXx.png',
    tmdbNetworkIds: '1330',
    watchProviderIds: '581',
    watchRegion: 'US',
    animeLanguages: 'zh|ja',
    accentColor: '#00BE06',
    countryCode: 'CN',
    taglineId: 'Drama Asia, C-Drama kolosal & animasi Tiongkok',
    taglineEn: 'Asian dramas, historical C-Dramas & animation',
  },
  {
    id: 'sbs',
    name: 'SBS',
    category: 'korean',
    logoPath: '/uHQFPvRTlpgaIFQVN8eKWEnFOll.png',
    tmdbNetworkIds: '156',
    accentColor: '#3B82F6',
    countryCode: 'KR',
    taglineId: 'Jaringan TV Korea Selatan dengan drama aksi & romansa',
    taglineEn: 'Major South Korean network for thriller & romance K-Dramas',
  },
  {
    id: 'mbc',
    name: 'MBC',
    category: 'korean',
    logoPath: '/pOSCKaZhndUFYtxHXjQOV6xJi1s.png',
    tmdbNetworkIds: '97',
    accentColor: '#A855F7',
    countryCode: 'KR',
    taglineId: 'Drama sejarah Korea (Sageuk) & serial romansa klasik',
    taglineEn: 'Classic Korean dramas, Sageuk & entertainment',
  },
  {
    id: 'tv-tokyo',
    name: 'TV Tokyo',
    category: 'anime',
    logoPath: '/7IWCMKOsv737j9RBWwbGS2p3bA9.png',
    tmdbNetworkIds: '98',
    animeLanguages: 'ja',
    accentColor: '#F43F5E',
    countryCode: 'JP',
    taglineId: 'Penyiaran anime shonen legendaris & drama Jepang',
    taglineEn: 'Legendary shonen anime broadcaster & J-Dramas',
  },
  {
    id: 'kbs',
    name: 'KBS',
    category: 'korean',
    logoPath: '/nFmWwUAf2D3iAtizUcmkxufaM0q.png',
    tmdbNetworkIds: '342|1168',
    accentColor: '#0EA5E9',
    countryCode: 'KR',
    taglineId: 'Jaringan penyiaran nasional Korea & drama keluarga',
    taglineEn: 'Korean public broadcaster & beloved drama series',
  },
  {
    id: 'jtbc',
    name: 'JTBC',
    category: 'korean',
    logoPath: '/44I4aVlasm8Blb8WPGXTkMYuZJF.png',
    tmdbNetworkIds: '885',
    accentColor: '#EC4899',
    countryCode: 'KR',
    taglineId: 'Drama Korea modern berkualitas tinggi & misteri',
    taglineEn: 'Modern high-budget K-Dramas & mystery hits',
  },
  {
    id: 'fuji-tv',
    name: 'Fuji TV',
    category: 'anime',
    logoPath: '/4x4GsmRmSLLL0RVNKsoqAVH43tz.png',
    tmdbNetworkIds: '1',
    animeLanguages: 'ja',
    accentColor: '#E11D48',
    countryCode: 'JP',
    taglineId: 'Anime klasik Jepang (Noitamina) & Dorama ternama',
    taglineEn: 'Iconic Japanese anime & classic J-Dramas',
  },
  {
    id: 'youku',
    name: 'Youku',
    category: 'asian',
    logoPath: '/w2TeR3fvPZ9a617tNIF1oOfyPtk.png',
    tmdbNetworkIds: '1419',
    animeLanguages: 'zh|ja',
    accentColor: '#0EA5E9',
    countryCode: 'CN',
    taglineId: 'Platform streaming C-Drama fantasi & Xianxia',
    taglineEn: 'C-Drama streaming hub for fantasy & Xianxia',
  },
  {
    id: 'nbc',
    name: 'NBC',
    category: 'global',
    logoPath: '/xvlUXMeLKKyR1rxqNztAlovvmXX.png',
    tmdbNetworkIds: '6',
    accentColor: '#F59E0B',
    countryCode: 'US',
    taglineId: 'Komedi situasi populer, drama prosedural & TV Amerika',
    taglineEn: 'Iconic American sitcoms, dramas & TV classics',
  },
  {
    id: 'tving',
    name: 'TVING',
    category: 'korean',
    logoPath: '/cfMtt9sNl2bDyHuoPSZouEqDB9N.png',
    tmdbNetworkIds: '3897',
    watchProviderIds: '1883',
    watchRegion: 'KR',
    accentColor: '#FF153C',
    countryCode: 'KR',
    taglineId: 'Platform OTT Korea untuk thriller & drama original',
    taglineEn: 'Korean OTT platform for gritty original dramas',
  },
  {
    id: 'paramount-plus',
    name: 'Paramount+',
    category: 'global',
    logoPath: '/16OxSHMEIM8grzWahocwOH1ZOtw.png',
    tmdbNetworkIds: '4330',
    watchProviderIds: '531|2303',
    watchRegion: 'US',
    accentColor: '#0064FF',
    taglineId: 'Film Paramount Pictures, Star Trek & serial eksklusif',
    taglineEn: 'Paramount blockbusters, Star Trek & originals',
  },
  {
    id: 'mango-tv',
    name: 'Mango TV',
    category: 'asian',
    logoPath: '/iE3rtBcUfWGiJosaZv2TroBxEZz.png',
    tmdbNetworkIds: '1631',
    animeLanguages: 'zh|ja',
    accentColor: '#F97316',
    countryCode: 'CN',
    taglineId: 'Drama romansa Tiongkok & program hiburan populer',
    taglineEn: 'Popular Chinese romance dramas & variety hits',
  },
  {
    id: 'bbc',
    name: 'BBC',
    category: 'global',
    logoPath: '/mVn7xESaTNmjBUyUtGNvDQd3CT1.png',
    tmdbNetworkIds: '4|332|3|100',
    watchProviderIds: '38',
    watchRegion: 'GB',
    accentColor: '#CBD5E1',
    countryCode: 'GB',
    taglineId: 'Serial misteri Inggris, fiksi ilmiah & dokumenter terbaik',
    taglineEn: 'British drama, mystery, sci-fi & world documentaries',
  },
  {
    id: 'wavve',
    name: 'Wavve',
    category: 'korean',
    logoPath: '/5x28VbYCOuLfMRePMDOcax94SD9.png',
    tmdbNetworkIds: '3357',
    watchProviderIds: '356',
    watchRegion: 'KR',
    accentColor: '#2563EB',
    countryCode: 'KR',
    taglineId: 'Platform OTT Korea untuk aksi remaja & drama orisinal',
    taglineEn: 'Korean streaming hub for action & original series',
  },
  {
    id: 'fox',
    name: 'FOX',
    category: 'global',
    logoPath: '/1DSpHrWyOORkL9N2QHX7Adt31mQ.png',
    tmdbNetworkIds: '19',
    accentColor: '#38BDF8',
    countryCode: 'US',
    taglineId: 'Animasi dewasa ikonik, drama kriminal & fiksi ilmiah',
    taglineEn: 'Iconic adult animation, crime & sci-fi series',
  },
  {
    id: 'peacock',
    name: 'Peacock',
    category: 'global',
    logoPath: '/gIAcGTjKKr0KOHL5s4O36roJ8p7.png',
    tmdbNetworkIds: '3353',
    watchProviderIds: '386|387',
    watchRegion: 'US',
    accentColor: '#FACC15',
    taglineId: 'Film Universal Pictures, komedi & Peacock Originals',
    taglineEn: 'Universal films, comedies & Peacock Originals',
  },
  {
    id: 'cbs',
    name: 'CBS',
    category: 'global',
    logoPath: '/wWA5mILSAyahtdNQh1WiADi6PRI.png',
    tmdbNetworkIds: '16',
    accentColor: '#60A5FA',
    countryCode: 'US',
    taglineId: 'Serial investigasi kriminal, aksi & drama jaringan AS',
    taglineEn: 'Crime procedurals, action & US network dramas',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'global',
    logoPath: '/kST2GYq5hCx34B80yfwSVpJ1f4D.png',
    tmdbNetworkIds: '1436|247',
    watchProviderIds: '188|192',
    watchRegion: 'US',
    accentColor: '#FF0000',
    taglineId: 'YouTube Originals, serial web & film dokumenter',
    taglineEn: 'YouTube Originals, web series & feature films',
  },
  {
    id: 'bilibili',
    name: 'bilibili',
    category: 'anime',
    logoPath: '/cdRh1NZIUaqDUhwjgqWbp6zhWHK.png',
    tmdbNetworkIds: '1605',
    animeLanguages: 'zh|ja',
    accentColor: '#FB7299',
    countryCode: 'CN',
    taglineId: 'Pusat Donghua, anime & serial animasi Asia terbaik',
    taglineEn: 'Leading Donghua & Asian animation streaming hub',
  },
  {
    id: 'showtime',
    name: 'Showtime',
    category: 'global',
    logoPath: '/Allse9kbjiP6ExaQrnSpIhkurEi.png',
    tmdbNetworkIds: '67',
    accentColor: '#EF4444',
    countryCode: 'US',
    taglineId: 'Serial thriller kriminal dewasa & drama premium',
    taglineEn: 'Premium adult crime thrillers & prestige dramas',
  },
  {
    id: 'cartoon-network',
    name: 'Cartoon Network',
    category: 'anime',
    logoPath: '/c5OC6oVCg6QP4eqzW6XIq17CQjI.png',
    tmdbNetworkIds: '56',
    accentColor: '#F8FAFC',
    countryCode: 'US',
    taglineId: 'Serial animasi ikonik, petualangan & kartun klasik',
    taglineEn: 'Iconic animated series, adventure & classics',
  },
  {
    id: 'starz',
    name: 'STARZ',
    category: 'global',
    logoPath: '/qx3Y9LCaK4mq1ykFuDIfjshlo3U.png',
    tmdbNetworkIds: '318',
    watchProviderIds: '43',
    watchRegion: 'US',
    accentColor: '#94A3B8',
    countryCode: 'US',
    taglineId: 'Serial drama sejarah, aksi & film pilihan STARZ',
    taglineEn: 'Historical epics, action series & STARZ films',
  },
  {
    id: 'sky',
    name: 'Sky',
    category: 'global',
    logoPath: '/iVij5p9Mxfoj7mOmcLvVlKgIx9p.png',
    tmdbNetworkIds: '1063|214',
    watchProviderIds: '29|130',
    watchRegion: 'GB',
    accentColor: '#38BDF8',
    countryCode: 'GB',
    taglineId: 'Sky Atlantic & Sky Originals dari Inggris & Eropa',
    taglineEn: 'Sky Atlantic & Sky Originals from UK & Europe',
  },
  {
    id: 'channel-4',
    name: 'Channel 4',
    category: 'global',
    logoPath: '/7Ai64ZDaVbGDtm7f0QSZAKohjk4.png',
    tmdbNetworkIds: '26',
    watchProviderIds: '103',
    watchRegion: 'GB',
    accentColor: '#A78BFA',
    countryCode: 'GB',
    taglineId: 'Serial kultus Inggris, antologi & komedi gelap',
    taglineEn: 'British cult series, anthologies & dark comedies',
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    category: 'anime',
    logoPath: '/qqyXcZlJQKlRmAD1TCKV7mGLQlt.png',
    watchProviderIds: '283',
    watchRegion: 'US',
    animeLanguages: 'ja',
    accentColor: '#F47521',
    countryCode: 'JP',
    taglineId: 'Platform anime resmi terbesar: simulcast & anime movie',
    taglineEn: 'World largest anime streaming library & simulcasts',
  },
];

export const NETWORK_GENRES = [
  { id: 'all', tmdbId: 0, nameId: 'Semua Genre', nameEn: 'All Genres' },
  { id: '28', tmdbId: 28, nameId: 'Aksi (Action)', nameEn: 'Action' },
  { id: '12', tmdbId: 12, nameId: 'Petualangan', nameEn: 'Adventure' },
  { id: '16', tmdbId: 16, nameId: 'Animasi / Anime', nameEn: 'Animation' },
  { id: '35', tmdbId: 35, nameId: 'Komedi', nameEn: 'Comedy' },
  { id: '80', tmdbId: 80, nameId: 'Kriminal', nameEn: 'Crime' },
  { id: '18', tmdbId: 18, nameId: 'Drama', nameEn: 'Drama' },
  { id: '14', tmdbId: 14, nameId: 'Fantasi', nameEn: 'Fantasy' },
  { id: '27', tmdbId: 27, nameId: 'Horor', nameEn: 'Horror' },
  { id: '9648', tmdbId: 9648, nameId: 'Misteri', nameEn: 'Mystery' },
  { id: '10749', tmdbId: 10749, nameId: 'Romantis', nameEn: 'Romance' },
  { id: '878', tmdbId: 878, nameId: 'Sci-Fi', nameEn: 'Sci-Fi' },
  { id: '53', tmdbId: 53, nameId: 'Thriller', nameEn: 'Thriller' },
  { id: '99', tmdbId: 99, nameId: 'Dokumenter', nameEn: 'Documentary' },
];

const TMDB_GENRE_NAMES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

// Map movie genre IDs to TMDB TV genre equivalents when querying /discover/tv
function mapGenreIdForTv(genreId: number): string {
  if (genreId === 28 || genreId === 12) return '10759';
  if (genreId === 14 || genreId === 878) return '10765';
  if (genreId === 10752) return '10768';
  return String(genreId);
}

export interface NetworkFetchParams {
  network: StreamingNetwork;
  mediaType: NetworkMediaType;
  sortBy: NetworkSortOption;
  genreId?: number;
  year?: string;
  minRating?: number;
  page?: number;
  language?: 'id' | 'en';
}

export interface NetworkFetchResult {
  items: MediaItem[];
  page: number;
  hasMore: boolean;
  totalResults: number;
}

export async function fetchNetworkCatalog(params: NetworkFetchParams): Promise<NetworkFetchResult> {
  const {
    network,
    mediaType,
    sortBy,
    genreId = 0,
    year = 'all',
    minRating = 0,
    page = 1,
    language = 'id',
  } = params;

  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    return { items: [], page, hasMore: false, totalResults: 0 };
  }

  const tmdbMovieSortMap: Record<NetworkSortOption, string> = {
    popularity: 'popularity.desc',
    release_date: 'primary_release_date.desc',
    rating: 'vote_average.desc',
    title: 'title.asc',
  };

  const tmdbTvSortMap: Record<NetworkSortOption, string> = {
    popularity: 'popularity.desc',
    release_date: 'first_air_date.desc',
    rating: 'vote_average.desc',
    title: 'name.asc',
  };

  // Date / Year filter params
  let movieYearParam = '';
  let tvYearParam = '';
  if (year && year !== 'all') {
    if (year === '2020-2022') {
      movieYearParam = '&primary_release_date.gte=2020-01-01&primary_release_date.lte=2022-12-31';
      tvYearParam = '&first_air_date.gte=2020-01-01&first_air_date.lte=2022-12-31';
    } else if (year === '2010s') {
      movieYearParam = '&primary_release_date.gte=2010-01-01&primary_release_date.lte=2019-12-31';
      tvYearParam = '&first_air_date.gte=2010-01-01&first_air_date.lte=2019-12-31';
    } else if (year === 'classics') {
      movieYearParam = '&primary_release_date.lte=2009-12-31';
      tvYearParam = '&first_air_date.lte=2009-12-31';
    } else if (/^\d{4}$/.test(year)) {
      movieYearParam = `&primary_release_year=${year}`;
      tvYearParam = `&first_air_date_year=${year}`;
    }
  }

  // Min rating & vote count floor when sorting by rating
  let ratingParam = '';
  if (minRating > 0) {
    ratingParam = `&vote_average.gte=${minRating}&vote_count.gte=50`;
  } else if (sortBy === 'rating') {
    ratingParam = '&vote_count.gte=120';
  }

  const todayIso = new Date().toISOString().split('T')[0];
  if (sortBy === 'release_date') {
    movieYearParam += `&primary_release_date.lte=${todayIso}`;
    tvYearParam += `&first_air_date.lte=${todayIso}`;
  }

  const shouldQueryMovie =
    (mediaType === 'all' || mediaType === 'movie' || mediaType === 'anime') &&
    Boolean(network.watchProviderIds);
  const shouldQueryTv =
    (mediaType === 'all' || mediaType === 'series' || mediaType === 'anime') &&
    Boolean(network.tmdbNetworkIds || network.watchProviderIds);

  const requests: Promise<{
    kind: 'movie' | 'movie-id' | 'tv' | 'tv-id';
    results: any[];
    totalPages: number;
    totalResults: number;
  }>[] = [];

  if (shouldQueryMovie && network.watchProviderIds) {
    const region = network.watchRegion || 'US';
    // Always fetch en-US first so titles and posters remain canonical regardless of UI language
    let movieUrl = `${BASE_URL}/discover/movie?api_key=${apiKey}&language=en-US&sort_by=${tmdbMovieSortMap[sortBy]}&page=${page}&with_watch_providers=${encodeURIComponent(network.watchProviderIds)}&watch_region=${region}&include_image_language=en,null`;

    if (mediaType === 'anime') {
      const animLang = network.animeLanguages || 'ja';
      movieUrl += `&with_genres=${genreId && genreId !== 16 ? `16,${genreId}` : '16'}&with_original_language=${encodeURIComponent(animLang)}`;
    } else if (genreId > 0) {
      movieUrl += `&with_genres=${genreId}`;
    }

    movieUrl += movieYearParam + ratingParam;

    requests.push(
      fetch(movieUrl)
        .then((r) => (r.ok ? r.json() : { results: [], total_pages: 1, total_results: 0 }))
        .then((d) => ({
          kind: 'movie' as const,
          results: d.results || [],
          totalPages: d.total_pages || 1,
          totalResults: d.total_results || 0,
        }))
    );

    if (language === 'id') {
      requests.push(
        fetch(movieUrl.replace('language=en-US', 'language=id-ID').replace('include_image_language=en,null', 'include_image_language=id,null,en'))
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .then((d) => ({
            kind: 'movie-id' as const,
            results: d.results || [],
            totalPages: 1,
            totalResults: 0,
          }))
      );
    }
  }

  if (shouldQueryTv) {
    let tvFilter = '';
    if (network.tmdbNetworkIds) {
      tvFilter = `&with_networks=${encodeURIComponent(network.tmdbNetworkIds)}`;
    } else if (network.watchProviderIds) {
      tvFilter = `&with_watch_providers=${encodeURIComponent(network.watchProviderIds)}&watch_region=${network.watchRegion || 'US'}`;
    }

    // Always fetch en-US first so titles and posters remain canonical regardless of UI language
    let tvUrl = `${BASE_URL}/discover/tv?api_key=${apiKey}&language=en-US&sort_by=${tmdbTvSortMap[sortBy]}&page=${page}${tvFilter}&include_image_language=en,null`;

    if (mediaType === 'anime') {
      const animLang = network.animeLanguages || 'ja';
      const extraGenre = genreId && genreId !== 16 ? `,${mapGenreIdForTv(genreId)}` : '';
      tvUrl += `&with_genres=16${extraGenre}&with_original_language=${encodeURIComponent(animLang)}`;
    } else if (genreId > 0) {
      tvUrl += `&with_genres=${mapGenreIdForTv(genreId)}`;
    }

    tvUrl += tvYearParam + ratingParam;

    requests.push(
      fetch(tvUrl)
        .then((r) => (r.ok ? r.json() : { results: [], total_pages: 1, total_results: 0 }))
        .then((d) => ({
          kind: 'tv' as const,
          results: d.results || [],
          totalPages: d.total_pages || 1,
          totalResults: d.total_results || 0,
        }))
    );

    if (language === 'id') {
      requests.push(
        fetch(tvUrl.replace('language=en-US', 'language=id-ID').replace('include_image_language=en,null', 'include_image_language=id,null,en'))
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .then((d) => ({
            kind: 'tv-id' as const,
            results: d.results || [],
            totalPages: 1,
            totalResults: 0,
          }))
      );
    }
  }

  if (requests.length === 0) {
    return { items: [], page, hasMore: false, totalResults: 0 };
  }

  try {
    const responses = await Promise.all(requests);
    const primaryResponses = responses.filter((r) => r.kind === 'movie' || r.kind === 'tv');
    const maxPages = primaryResponses.length > 0 ? Math.max(...primaryResponses.map((r) => r.totalPages || 1)) : 1;
    const totalResults = primaryResponses.reduce((sum, r) => sum + (r.totalResults || 0), 0);

    const idMap = new Map<string, any>();
    for (const res of responses) {
      if (res.kind === 'movie-id' || res.kind === 'tv-id') {
        const mediaKind = res.kind === 'movie-id' ? 'movie' : 'tv';
        for (const item of res.results || []) {
          if (item.id) idMap.set(`${mediaKind}-${item.id}`, item);
        }
      }
    }

    // Batch-fetch TV details for top TV results to populate accurate episode/season status
    const tvIds: number[] = [];
    for (const res of primaryResponses) {
      if (res.kind === 'tv') {
        for (const item of res.results || []) {
          if (item.id && !tvIds.includes(item.id)) tvIds.push(item.id);
        }
      }
    }

    const tvDetailsMap = new Map<number, any>();
    if (tvIds.length > 0) {
      await Promise.allSettled(
        tvIds.slice(0, 20).map(async (id) => {
          const details = await getTvShowDetailsFast(id, apiKey);
          if (details) tvDetailsMap.set(id, details);
        })
      );
    }

    const mappedItems: Array<MediaItem & { _popularity?: number }> = [];
    const seenIds = new Set<string>();
    const currentYear = new Date().getFullYear();

    for (const res of primaryResponses) {
      const isTv = res.kind === 'tv';
      for (const item of res.results || []) {
        if (!item?.id || !item?.poster_path) continue;
        const uniqueKey = `${isTv ? 'tv' : 'movie'}-${item.id}`;
        if (seenIds.has(uniqueKey)) continue;

        const origTitle = ((isTv ? item.original_name : item.original_title) || '').trim();
        const enTitle = ((isTv ? item.name : item.title) || '').trim();
        const idItem = idMap.get(uniqueKey);

        const isIndo =
          item.original_language === 'id' ||
          (Array.isArray(item.origin_country) && item.origin_country.includes('ID'));

        // Always keep canonical original/international title — NEVER translate foreign titles to Indonesian
        let canonicalTitle = '';
        if (isIndo) {
          canonicalTitle = origTitle || enTitle;
        } else if (enTitle && !NON_LATIN_REGEX.test(enTitle)) {
          canonicalTitle = enTitle;
        } else if (origTitle && !NON_LATIN_REGEX.test(origTitle)) {
          canonicalTitle = origTitle;
        } else {
          canonicalTitle = enTitle || origTitle;
        }

        const title = canonicalTitle;
        const titleId = canonicalTitle;
        const titleEn = canonicalTitle;

        if (!title) continue;

        const dateStr = (isTv ? item.first_air_date : item.release_date) || '';
        const itemYear = dateStr ? new Date(dateStr).getFullYear() : 2024;
        const genres = (item.genre_ids || [])
          .map((id: number) => TMDB_GENRE_NAMES[id])
          .filter(Boolean) as string[];

        let detectedType: MediaItem['type'] = isTv ? 'series' : 'movie';
        if (
          mediaType === 'anime' ||
          ((item.original_language === 'ja' || item.original_language === 'zh') &&
            (genres.includes('Animation') || item.genre_ids?.includes(16)))
        ) {
          detectedType = 'anime';
        } else if (isTv && ['ko', 'ja', 'zh', 'th'].includes(item.original_language)) {
          detectedType = 'drama';
        }

        // If user selected Series specifically, skip pure animation anime if desired? Actually keep TV series & shows unless filtering.
        // If user selected Anime, ensure it's anime
        if (mediaType === 'anime' && detectedType !== 'anime') continue;

        let tvStatus: string | undefined;
        let isOngoing = false;
        let totalSeasons: number | undefined;
        let totalEpisodes: number | undefined;
        let currentSeasonTotalEpisodes: number | undefined;
        let currentSeasonReleasedEpisodes: number | undefined;
        let releasedEpisodes: number | undefined;
        let seasonBreakdown: string | undefined;
        let completedSeasons: number[] = [1];
        let ongoingSeason: number | undefined;
        let nextEpisodeToAir: string | undefined;
        let nextEpisodeInfo: NextEpisodeAirInfo | undefined;
        let epDuration: string | undefined;

        if (isTv) {
          const tvData = tvDetailsMap.get(item.id);
          if (tvData) {
            tvStatus = tvData.status || 'Ended';
            const tvAirOpts = extractAirTimeOptions(tvData);
            const isNextEpFuture = Boolean(
              tvData.next_episode_to_air?.air_date &&
                isAirDateUnreleased(tvData.next_episode_to_air.air_date, tvAirOpts)
            );
            nextEpisodeToAir = isNextEpFuture ? tvData.next_episode_to_air?.air_date : undefined;
            if (isNextEpFuture && tvData.next_episode_to_air?.air_date) {
              const nEp = tvData.next_episode_to_air;
              nextEpisodeInfo = {
                airDate: nEp.air_date,
                episodeNumber: nEp.episode_number,
                seasonNumber: nEp.season_number,
                title: nEp.name || undefined,
                overview: nEp.overview || undefined,
                stillPath: nEp.still_path ? `${IMAGE_BASE_W500}${nEp.still_path}` : undefined,
              };
            }

            const statusCalc = calculateSeriesStatusFromTmdb(tvData);
            isOngoing = statusCalc.isOngoing;
            totalSeasons = statusCalc.totalSeasons;
            totalEpisodes = statusCalc.totalEpisodes;
            completedSeasons = statusCalc.completedSeasons;
            ongoingSeason = statusCalc.ongoingSeason;
            seasonBreakdown = statusCalc.seasonBreakdown;
            currentSeasonTotalEpisodes = statusCalc.currentSeasonTotalEpisodes;
            currentSeasonReleasedEpisodes = statusCalc.currentSeasonReleasedEpisodes;
            releasedEpisodes = statusCalc.releasedEpisodes;

            const runtimes = tvData.episode_run_time;
            let epMins = 0;
            if (Array.isArray(runtimes) && runtimes.length > 0 && runtimes[0] > 0) {
              epMins = runtimes[0];
            } else if (tvData.last_episode_to_air?.runtime > 0) {
              epMins = tvData.last_episode_to_air.runtime;
            }
            if (epMins > 0) {
              const h = Math.floor(epMins / 60);
              const m = epMins % 60;
              epDuration = `${h > 0 ? `${h}j ` : ''}${m}m / ep`;
            }
          } else {
            isOngoing = itemYear >= currentYear;
            tvStatus = isOngoing ? 'Returning Series' : 'Ended';
            totalSeasons = 1;
          }

          if (!epDuration) {
            epDuration = detectedType === 'anime' ? '24m / ep' : detectedType === 'drama' ? '1j 05m / ep' : '50m / ep';
          }
        }

        const enOverview = (item.overview || '').trim();
        const idOverview = (idItem?.overview || '').trim();
        const finalSynopsis =
          language === 'en'
            ? enOverview || idOverview || 'Official synopsis not available yet.'
            : idOverview || enOverview || 'Sinopsis resmi belum tersedia untuk karya ini.';

        const isItemHentai = isHentaiMedia({
          genres,
          title,
          originalTitle: origTitle,
          type: detectedType,
          tmdbId: item.id,
        });
        const isItemEcchi =
          !isItemHentai &&
          isEcchiMedia({
            genres,
            title,
            originalTitle: origTitle,
            type: detectedType,
            tmdbId: item.id,
            synopsis: finalSynopsis,
          });

        const itemGenres = isItemHentai
          ? ['Hentai', ...genres.filter((g) => g.toLowerCase() !== 'hentai')]
          : isItemEcchi
          ? ['Ecchi', ...genres.filter((g) => g.toLowerCase() !== 'ecchi')]
          : genres.length > 0
          ? genres
          : ['Cinema'];

        const aniListId = isItemHentai ? getCachedAniListId(item.id, title) : undefined;
        const servers: Server[] = isItemHentai
          ? createHentaiServers(
              {
                id: `tmdb-${isTv ? 'tv' : 'movie'}-${item.id}`,
                tmdbId: item.id,
                aniListId,
                title,
                originalTitle: origTitle,
                type: 'anime',
                isHentai: true,
                genres: itemGenres,
              },
              1,
              1
            )
          : isTv
          ? createTvServers(item.id, 1, 1)
          : createMovieServers(item.id);

        const posterUrl = `${IMAGE_BASE_W500}${item.poster_path}`;

        seenIds.add(uniqueKey);
        mappedItems.push({
          id: `tmdb-${uniqueKey}`,
          tmdbId: item.id,
          aniListId,
          title,
          titleId,
          titleEn,
          originalTitle: origTitle,
          type: detectedType,
          isHentai: isItemHentai ? true : undefined,
          isEcchi: isItemEcchi ? true : undefined,
          poster: posterUrl,
          posterId: posterUrl,
          posterEn: posterUrl,
          backdrop: item.backdrop_path ? `${IMAGE_BASE_ORIGINAL}${item.backdrop_path}` : posterUrl,
          synopsis: finalSynopsis,
          synopsisEn: enOverview || undefined,
          synopsisId: idOverview || undefined,
          rating: Math.round((item.vote_average || 7.0) * 10) / 10,
          year: itemYear,
          releaseDate: dateStr || `${itemYear}`,
          duration: isTv ? (totalEpisodes ? `${totalEpisodes} Episode` : epDuration || '50m / ep') : '1j 50m',
          episodeDuration: isTv ? epDuration : undefined,
          quality: '1080p FHD',
          ageRating: isItemHentai ? '21+' : '13+',
          genres: itemGenres,
          country: isIndo
            ? 'Indonesia'
            : item.origin_country?.[0] ||
              (item.original_language === 'ko'
                ? 'Korea Selatan'
                : item.original_language === 'ja'
                ? 'Jepang'
                : 'Internasional'),
          originCountry: item.origin_country || [],
          originalLanguage: item.original_language || undefined,
          networks: [network.name],
          director: network.name,
          cast: [],
          servers,
          audioTracks: ['Original Audio (Dolby Atmos)', 'English 5.1'],
          subtitles: ['Bahasa Indonesia (Lengkap)', 'English VIP'],
          status: isTv ? tvStatus : undefined,
          isOngoing: isTv ? isOngoing : false,
          totalSeasons: isTv ? totalSeasons : undefined,
          totalEpisodes: isTv ? totalEpisodes : undefined,
          currentSeasonTotalEpisodes: isTv ? currentSeasonTotalEpisodes : undefined,
          currentSeasonReleasedEpisodes: isTv ? currentSeasonReleasedEpisodes : undefined,
          releasedEpisodes: isTv ? releasedEpisodes : undefined,
          completedSeasons: isTv ? completedSeasons : undefined,
          ongoingSeason: isTv ? ongoingSeason : undefined,
          seasonBreakdown: isTv ? seasonBreakdown : undefined,
          nextEpisodeToAir: isTv ? nextEpisodeToAir : undefined,
          nextEpisodeInfo: isTv ? nextEpisodeInfo : undefined,
          _popularity: item.popularity || 0,
        });
      }
    }

    // Unified sorting across merged Movie + TV responses
    mappedItems.sort((a, b) => {
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      if (sortBy === 'release_date') {
        const da = a.releaseDate ? new Date(a.releaseDate).getTime() : 0;
        const db = b.releaseDate ? new Date(b.releaseDate).getTime() : 0;
        return db - da;
      }
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return (b._popularity || 0) - (a._popularity || 0);
    });

    const cleanItems: MediaItem[] = mappedItems.map(({ _popularity, ...rest }) => rest);

    return {
      items: cleanItems,
      page,
      hasMore: page < maxPages && cleanItems.length > 0,
      totalResults,
    };
  } catch (err) {
    console.warn('[Networks] Failed to fetch network catalog:', err);
    return { items: [], page, hasMore: false, totalResults: 0 };
  }
}
