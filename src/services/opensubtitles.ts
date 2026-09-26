import { createSubtitleBlobUrl } from '../utils/srtToVtt';

export interface OpenSubtitleItem {
  id: string;
  fileId: number | string;
  language: string;
  languageName: string;
  release: string;
  downloads: number;
  rating: number;
  hearingImpaired: boolean;
  downloadUrl?: string; // Direct download URL (Keyless Public Mirror)
  source?: 'public' | 'opensubtitles_api';
}

export interface SearchSubtitlesParams {
  tmdbId: number | string;
  type?: 'movie' | 'tv' | 'series';
  season?: number;
  episode?: number;
  languages?: string[];
  imdbId?: string;
}

const DEFAULT_TMDB_API_KEY = '4e44d9029b1270a757cddc766a1bcb63';

export function getStoredOpenSubtitlesApiKey(): string {
  try {
    const fromStorage = localStorage.getItem('cinestream_opensubtitles_api_key');
    if (fromStorage && fromStorage.trim()) {
      return fromStorage.trim();
    }
  } catch {}
  return (import.meta.env.VITE_OPENSUBTITLES_API_KEY || '').trim();
}

export function setStoredOpenSubtitlesApiKey(key: string): void {
  try {
    if (!key || !key.trim()) {
      localStorage.removeItem('cinestream_opensubtitles_api_key');
    } else {
      localStorage.setItem('cinestream_opensubtitles_api_key', key.trim());
    }
  } catch {}
}

const LANGUAGE_LABELS: Record<string, string> = {
  id: 'Indonesian (Bahasa Indonesia)',
  en: 'English',
  ms: 'Malay (Bahasa Melayu)',
  ja: 'Japanese (日本語)',
  ko: 'Korean (한국어)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  de: 'German (Deutsch)',
  zh: 'Chinese (中文)',
  ar: 'Arabic (العربية)',
  pt: 'Portuguese (Português)',
  it: 'Italian (Italiano)',
  th: 'Thai (ไทย)',
  vi: 'Vietnamese (Tiếng Việt)',
  ru: 'Russian (Русский)',
  tr: 'Turkish (Türkçe)',
};

const ISO_639_2_MAP: Record<string, string> = {
  ind: 'id',
  eng: 'en',
  may: 'ms',
  msa: 'ms',
  zho: 'zh',
  chi: 'zh',
  jpn: 'ja',
  kor: 'ko',
  spa: 'es',
  fre: 'fr',
  fra: 'fr',
  ger: 'de',
  deu: 'de',
  ara: 'ar',
  tha: 'th',
  vie: 'vi',
  rus: 'ru',
  por: 'pt',
  ita: 'it',
  tur: 'tr',
};

// In-memory cache for TMDB ID -> IMDb ID mapping
const imdbIdCache = new Map<string, string>();

/**
 * Resolves IMDb ID (tt...) from TMDB ID using TMDB external_ids API
 */
export async function resolveImdbId(
  tmdbId: number | string,
  type: 'movie' | 'tv' | 'series' = 'movie'
): Promise<string | null> {
  const cacheKey = `${type}-${tmdbId}`;
  if (imdbIdCache.has(cacheKey)) {
    return imdbIdCache.get(cacheKey) || null;
  }

  try {
    const isTv = type === 'tv' || type === 'series';
    const apiKey = import.meta.env?.VITE_TMDB_API_KEY || DEFAULT_TMDB_API_KEY;
    const url = `https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${tmdbId}/external_ids?api_key=${apiKey}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;

    const data = await res.json();
    if (data?.imdb_id) {
      imdbIdCache.set(cacheKey, data.imdb_id);
      return data.imdb_id;
    }
  } catch (err) {
    console.warn('[Cinestream] Failed to resolve IMDb ID for subtitles:', err);
  }
  return null;
}

/**
 * 🌟 Keyless Public Subtitle Search
 * Queries the official Stremio OpenSubtitles v3 public mirror (NO API KEY REQUIRED)
 */
export async function searchPublicSubtitles(
  params: SearchSubtitlesParams
): Promise<{ success: boolean; subtitles: OpenSubtitleItem[]; error?: string }> {
  try {
    const isTv = params.type === 'tv' || params.type === 'series';
    let imdbId = params.imdbId;

    if (!imdbId) {
      imdbId = (await resolveImdbId(params.tmdbId, isTv ? 'tv' : 'movie')) || undefined;
    }

    if (!imdbId) {
      return {
        success: false,
        subtitles: [],
        error: 'Tidak dapat menemukan IMDb ID untuk konten ini',
      };
    }

    const subUrl = isTv
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${params.season || 1}:${params.episode || 1}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;

    const res = await fetch(subUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Public subtitle mirror HTTP ${res.status}`);
    }

    const data = await res.json();
    const rawList = data?.subtitles || [];

    const mapped: OpenSubtitleItem[] = rawList.map((item: any) => {
      const rawLang = (item.lang || 'eng').toLowerCase();
      const stdCode = ISO_639_2_MAP[rawLang] || rawLang.slice(0, 2);
      const name = LANGUAGE_LABELS[stdCode] || rawLang.toUpperCase();
      const releaseName = item.subtitleFileName || item.movieReleaseName || `Subtitle (${rawLang.toUpperCase()})`;

      return {
        id: String(item.id || item.url),
        fileId: String(item.id || Math.random()),
        language: stdCode,
        languageName: name,
        release: releaseName,
        downloads: 500,
        rating: 5,
        hearingImpaired: Boolean(item.m === 'i' || item.subtitleFileName?.toLowerCase().includes('.hi.')),
        downloadUrl: item.url,
        source: 'public',
      };
    });

    // Sort by language (Indonesian first, then English, then others)
    mapped.sort((a, b) => {
      if (a.language === 'id' && b.language !== 'id') return -1;
      if (b.language === 'id' && a.language !== 'id') return 1;
      if (a.language === 'en' && b.language !== 'en') return -1;
      if (b.language === 'en' && a.language !== 'en') return 1;
      return 0;
    });

    return {
      success: true,
      subtitles: mapped,
    };
  } catch (err: any) {
    return {
      success: false,
      subtitles: [],
      error: err?.message || 'Gagal mencari subtitle publik',
    };
  }
}

/**
 * Downloads a public subtitle file from direct URL and returns a WebVTT blob URL
 */
export async function downloadPublicSubtitleAsVtt(
  downloadUrl: string
): Promise<{ success: boolean; blobUrl?: string; error?: string }> {
  try {
    // Try direct fetch first (supported by Stremio OpenSubtitles v3 CORS)
    let res = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);

    // If direct fetch fails (e.g. CORS or network restriction), fallback to stream proxy
    if (!res || !res.ok) {
      const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(downloadUrl)}`;
      res = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(10000),
      });
    }

    if (!res.ok) {
      return { success: false, error: `Gagal mengunduh subtitle (${res.status})` };
    }

    const rawText = await res.text();
    const blobUrl = createSubtitleBlobUrl(rawText);

    return {
      success: true,
      blobUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Gagal memproses file subtitle',
    };
  }
}

/**
 * ⚡ Auto-Fetch Best Subtitle:
 * Automatically searches and downloads the best matching subtitle (Indonesian or English)
 * with ZERO API key required and ZERO manual interaction!
 */
export async function autoFetchBestSubtitle(
  params: SearchSubtitlesParams,
  preferredLang: 'id' | 'en' = 'id'
): Promise<{ label: string; language: string; blobUrl: string; release: string } | null> {
  try {
    const searchRes = await searchPublicSubtitles(params);
    if (!searchRes.success || searchRes.subtitles.length === 0) {
      return null;
    }

    // Try finding preferred language first
    const preferred = searchRes.subtitles.find((s) => s.language === preferredLang);
    // Fallback to English if preferred was Indonesian and not found, or vice-versa
    const fallback = searchRes.subtitles.find((s) => s.language === (preferredLang === 'id' ? 'en' : 'id'));
    const target = preferred || fallback || searchRes.subtitles[0];

    if (!target || !target.downloadUrl) return null;

    const dlRes = await downloadPublicSubtitleAsVtt(target.downloadUrl);
    if (!dlRes.success || !dlRes.blobUrl) return null;

    return {
      label: target.languageName.split(' ')[0], // e.g. "Indonesian" or "English"
      language: target.language,
      blobUrl: dlRes.blobUrl,
      release: target.release,
    };
  } catch {
    return null;
  }
}

/**
 * Unified Subtitle Search:
 * Prioritizes Keyless Public Subtitles (99.9% of users).
 * If user stored a custom OpenSubtitles API key, uses the official API.
 */
export async function searchUnifiedSubtitles(
  params: SearchSubtitlesParams
): Promise<{ success: boolean; subtitles: OpenSubtitleItem[]; error?: string }> {
  const apiKey = getStoredOpenSubtitlesApiKey();
  if (apiKey) {
    const directRes = await searchOpenSubtitles(params);
    if (directRes.success && directRes.subtitles.length > 0) {
      return directRes;
    }
  }

  // Default keyless public search
  return searchPublicSubtitles(params);
}

/**
 * Searches official OpenSubtitles.com REST API (Requires API Key)
 */
export async function searchOpenSubtitles(
  params: SearchSubtitlesParams
): Promise<{ success: boolean; subtitles: OpenSubtitleItem[]; error?: string }> {
  const apiKey = getStoredOpenSubtitlesApiKey();
  if (!apiKey) {
    return {
      success: false,
      subtitles: [],
      error: 'NO_API_KEY',
    };
  }

  try {
    const isTv = params.type === 'tv' || params.type === 'series';
    const query = new URLSearchParams({
      tmdb_id: String(params.tmdbId),
      languages: (params.languages || ['id', 'en']).join(','),
      type: isTv ? 'episode' : 'movie',
    });

    if (isTv) {
      if (params.season) query.set('season_number', String(params.season));
      if (params.episode) query.set('episode_number', String(params.episode));
    }

    const res = await fetch(`/api/opensubtitles/subtitles?${query.toString()}`, {
      headers: {
        'Api-Key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        subtitles: [],
        error: errJson.message || `OpenSubtitles API error (${res.status})`,
      };
    }

    const data = await res.json();
    const list: OpenSubtitleItem[] = (data.data || []).map((item: any) => {
      const attrs = item.attributes || {};
      const file = attrs.files?.[0] || {};
      const langCode = (attrs.language || 'en').toLowerCase();
      return {
        id: item.id || String(attrs.subtitle_id || file.file_id),
        fileId: file.file_id || attrs.subtitle_id,
        language: langCode,
        languageName: LANGUAGE_LABELS[langCode] || attrs.language || langCode.toUpperCase(),
        release: attrs.release || file.file_name || 'Standard Release',
        downloads: attrs.download_count || 0,
        rating: attrs.ratings || 0,
        hearingImpaired: Boolean(attrs.hearing_impaired),
        source: 'opensubtitles_api' as const,
      };
    });

    list.sort((a, b) => {
      if (a.language === 'id' && b.language !== 'id') return -1;
      if (b.language === 'id' && a.language !== 'id') return 1;
      if (a.language === 'en' && b.language !== 'en') return -1;
      if (b.language === 'en' && a.language !== 'en') return 1;
      return b.downloads - a.downloads;
    });

    return {
      success: true,
      subtitles: list,
    };
  } catch (err: any) {
    return {
      success: false,
      subtitles: [],
      error: err?.message || 'Failed to search OpenSubtitles',
    };
  }
}

/**
 * Downloads a subtitle file by file_id from official OpenSubtitles.com API
 */
export async function downloadOpenSubtitleAsVtt(
  fileId: number | string
): Promise<{ success: boolean; blobUrl?: string; error?: string }> {
  const apiKey = getStoredOpenSubtitlesApiKey();
  if (!apiKey) {
    return { success: false, error: 'NO_API_KEY' };
  }

  try {
    const res = await fetch('/api/opensubtitles/download', {
      method: 'POST',
      headers: {
        'Api-Key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ file_id: Number(fileId) }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errJson.message || `Download error (${res.status})`,
      };
    }

    const data = await res.json();
    if (!data.link) {
      return { success: false, error: 'No download link returned by OpenSubtitles' };
    }

    const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(data.link)}`;
    const subRes = await fetch(proxyUrl, {
      signal: AbortSignal.timeout(12000),
    });

    if (!subRes.ok) {
      return { success: false, error: `Failed to fetch subtitle file (${subRes.status})` };
    }

    const rawText = await subRes.text();
    const blobUrl = createSubtitleBlobUrl(rawText);

    return {
      success: true,
      blobUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Error downloading subtitle',
    };
  }
}
