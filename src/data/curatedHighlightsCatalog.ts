import type { MediaItem } from '../types/media';
import { createMovieServers, createTvServers } from './mockCatalog';
import {
  getCuratedGenresForWeek,
  ARCHIVE_INITIAL_GENRES,
  type ShowcaseMediaDef,
} from './weeklyHighlights';

function convertShowcaseToMediaItem(def: ShowcaseMediaDef): MediaItem {
  const isMovie = def.type === 'movie';
  const genres = def.genreEn ? def.genreEn.split(',').map((g) => g.trim()) : ['Sinema Pilihan'];

  return {
    id: isMovie ? `curated-movie-${def.tmdbId}` : `curated-tv-${def.tmdbId}`,
    tmdbId: def.tmdbId,
    type: isMovie ? 'movie' : 'series',
    title: def.title,
    originalTitle: def.title,
    synopsis: def.synopsisId || def.synopsisEn,
    poster: def.poster,
    backdrop: def.backdrop,
    year: def.year,
    releaseDate: `${def.year}-01-01`,
    rating: def.rating,
    duration: isMovie ? '2j 05m' : 'Serial TV',
    quality: '1080p FHD',
    ageRating: '13+',
    genres,
    country: 'Internasional',
    director: 'Kreator Sinematik',
    cast: [],
    servers: isMovie ? createMovieServers(def.tmdbId) : createTvServers(def.tmdbId, 1, 1),
    seasons: isMovie
      ? undefined
      : [
          {
            seasonNumber: 1,
            title: 'Musim ke-1',
            episodes: [
              {
                id: `curated-tv-${def.tmdbId}-s1-e1`,
                episodeNumber: 1,
                title: 'Episode 1',
                duration: '50 Menit',
                thumbnail: def.backdrop || def.poster,
                synopsis: def.synopsisId || def.synopsisEn,
                videoUrl: `/api/stream/resolve?tmdbId=${def.tmdbId}&type=tv&season=1&episode=1`,
                servers: createTvServers(def.tmdbId, 1, 1),
              },
            ],
          },
        ],
    audioTracks: ['Bahasa Asli (Dolby 5.1)', 'Bahasa Inggris'],
    subtitles: ['Indonesia (Otomatis)', 'English (CC)', 'Off'],
    featured: false,
  };
}

export function getCuratedHighlightsCatalog(): MediaItem[] {
  const seenIds = new Set<number>();
  const items: MediaItem[] = [];

  const addItemsFromGenres = (genresList: any[]) => {
    for (const g of genresList) {
      for (const it of g.items || []) {
        if (!it.tmdbId || seenIds.has(it.tmdbId)) continue;
        seenIds.add(it.tmdbId);
        items.push(convertShowcaseToMediaItem(it));
      }
    }
  };

  try {
    // Add items from week 0, week 1, and week 2
    addItemsFromGenres(ARCHIVE_INITIAL_GENRES);
    const w1 = getCuratedGenresForWeek(0);
    if (w1?.genres) addItemsFromGenres(w1.genres);
    const w2 = getCuratedGenresForWeek(1);
    if (w2?.genres) addItemsFromGenres(w2.genres);
  } catch (err) {
    console.warn('Failed to load curated highlights catalog:', err);
  }

  return items;
}

export const CURATED_HIGHLIGHTS_CATALOG: MediaItem[] = getCuratedHighlightsCatalog();
