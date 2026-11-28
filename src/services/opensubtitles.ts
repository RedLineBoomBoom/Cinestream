import { createSubtitleBlobUrl } from '../utils/srtToVtt';
import { buildStreamProxyUrl } from '../utils/streamProxy';
import {
  inferStreamFpsFromCandidates,
  scoreSubtitleRelease,
  syncSubtitleTextToReference,
  type CueAlignmentResult,
  type SubtitleScoreContext,
} from '../utils/subtitleSync';

export interface OpenSubtitleItem {
  id: string;
  fileId: number | string;
  language: string;
  languageName: string;
  release: string;
  fileName?: string;
  movieReleaseName?: string;
  fps?: number;
  bad?: boolean;
  matchScore?: number;
  downloads: number;
  rating: number;
  hearingImpaired: boolean;
  foreignPartsOnly?: boolean;
  downloadUrl?: string; // Direct download URL (Keyless Public Mirror)
  referenceDownloadUrl?: string; // Verified stream-matched reference track for auto-sync
  source?: 'public' | 'opensubtitles_api';
}

export interface SearchSubtitlesParams {
  tmdbId: number | string;
  type?: 'movie' | 'tv' | 'series';
  season?: number;
  episode?: number;
  languages?: string[];
  imdbId?: string;
  streamFileName?: string;
  episodeTitle?: string;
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
  zht: 'zh',
  jpn: 'ja',
  kor: 'ko',
  spa: 'es',
  spl: 'es',
  spn: 'es',
  fre: 'fr',
  fra: 'fr',
  ger: 'de',
  deu: 'de',
  ara: 'ar',
  tha: 'th',
  vie: 'vi',
  rus: 'ru',
  por: 'pt',
  pob: 'pt',
  ita: 'it',
  tur: 'tr',
};

// In-memory caches
const imdbIdCache = new Map<string, string>();
const imdbEpisodeMapCache = new Map<string, Map<string, { season: number; episode: number }> | null>();
const subtitleSearchCache = new Map<
  string,
  { subtitles: OpenSubtitleItem[]; timestamp: number }
>();
const rawSubtitleTextCache = new Map<string, string>();
const SEARCH_CACHE_TTL_MS = 1000 * 60 * 15;

function cacheRawSubtitleText(url: string, text: string): void {
  if (!url || !text) return;
  if (rawSubtitleTextCache.size >= 16) {
    const oldest = rawSubtitleTextCache.keys().next().value;
    if (oldest) rawSubtitleTextCache.delete(oldest);
  }
  rawSubtitleTextCache.set(url, text);
}

function pickInformativeReleaseLabel(
  fileName?: string,
  movieReleaseName?: string,
  fallbackLang = 'SUB'
): string {
  const cleanFn = (fileName || '').replace(/\.(srt|vtt|ass|sub)$/i, '').trim();
  const cleanRel = (movieReleaseName || '').replace(/\.(srt|vtt|ass|sub)$/i, '').trim();

  if (cleanFn && cleanRel) {
    // Prefer whichever string carries richer technical release tokens (WEB-DL, BluRay, group, resolution)
    const techRe = /\b(1080p|2160p|720p|blu-?ray|bdrip|brrip|web-?dl|webrip|amzn|nf|yts|yify|rarbg|flux|x264|x265|h264|hevc)\b/i;
    const fnTech = techRe.test(cleanFn);
    const relTech = techRe.test(cleanRel);
    if (relTech && !fnTech) return cleanRel;
    if (fnTech && !relTech) return cleanFn;
    return cleanFn.length >= cleanRel.length ? cleanFn : cleanRel;
  }

  return cleanFn || cleanRel || `Subtitle (${fallbackLang.toUpperCase()})`;
}

/**
 * Resolves IMDb (season, episode) coordinates when TMDB combines multiple Netflix/broadcast Parts
 * into Season 1 while IMDb/OpenSubtitles indexes each Part as its own Season (e.g. Lupin, Money Heist).
 */
export async function resolveImdbSeasonEpisode(
  tmdbId: number | string,
  season: number,
  episode: number
): Promise<{ season: number; episode: number }> {
  const key = String(tmdbId);
  if (!key || Number(key) <= 0) {
    return { season, episode };
  }

  if (imdbEpisodeMapCache.has(key)) {
    const cachedMap = imdbEpisodeMapCache.get(key);
    return cachedMap?.get(`${season}:${episode}`) || { season, episode };
  }

  try {
    const apiKey = import.meta.env?.VITE_TMDB_API_KEY || DEFAULT_TMDB_API_KEY;
    const tvRes = await fetch(`https://api.themoviedb.org/3/tv/${key}?api_key=${apiKey}&language=en-US`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!tvRes.ok) {
      imdbEpisodeMapCache.set(key, null);
      return { season, episode };
    }

    const tvData = await tvRes.json();
    const seasons: any[] = Array.isArray(tvData?.seasons) ? tvData.seasons : [];

    // Only activate split-part remapping when TMDB season titles exhibit a Part offset (Part N where N > season_number)
    const hasOffsetParts = seasons.some((s: any) => {
      if (!s || s.season_number <= 0 || typeof s.name !== 'string') return false;
      const m = s.name.trim().match(/^(?:part|bagian)\s*(\d+)/i);
      return Boolean(m && parseInt(m[1], 10) > s.season_number);
    });

    if (!hasOffsetParts) {
      imdbEpisodeMapCache.set(key, null);
      return { season, episode };
    }

    const groupsRes = await fetch(`https://api.themoviedb.org/3/tv/${key}/episode_groups?api_key=${apiKey}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!groupsRes.ok) {
      imdbEpisodeMapCache.set(key, null);
      return { season, episode };
    }

    const groupsJson = await groupsRes.json();
    const partGroups = (groupsJson?.results || []).filter((g: any) => g && g.type === 4);
    if (partGroups.length === 0) {
      imdbEpisodeMapCache.set(key, null);
      return { season, episode };
    }

    const totalTmdbEps = Number(tvData?.number_of_episodes || 0);
    partGroups.sort((a: any, b: any) => {
      const score = (g: any) => {
        let sc = 0;
        if (totalTmdbEps > 0 && Number(g.episode_count) === totalTmdbEps) sc += 100;
        if (g.network) sc += 50;
        if (/^parts$/i.test((g.name || '').trim())) sc += 40;
        if (!/italian/i.test(g.name || '')) sc += 20;
        return sc;
      };
      return score(b) - score(a);
    });

    const bestGroup = partGroups[0];
    const detailRes = await fetch(`https://api.themoviedb.org/3/tv/episode_group/${bestGroup.id}?api_key=${apiKey}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!detailRes.ok) {
      imdbEpisodeMapCache.set(key, null);
      return { season, episode };
    }

    const detailJson = await detailRes.json();
    const coordMap = new Map<string, { season: number; episode: number }>();

    for (const grp of detailJson?.groups || []) {
      const imdbSeason = Number(grp?.order);
      if (!imdbSeason || !Array.isArray(grp?.episodes)) continue;
      const sortedEps = [...grp.episodes].sort((x: any, y: any) => Number(x.order ?? 0) - Number(y.order ?? 0));
      sortedEps.forEach((ep: any, idx: number) => {
        if (typeof ep?.season_number === 'number' && typeof ep?.episode_number === 'number') {
          coordMap.set(`${ep.season_number}:${ep.episode_number}`, {
            season: imdbSeason,
            episode: idx + 1,
          });
        }
      });
    }

    imdbEpisodeMapCache.set(key, coordMap.size > 0 ? coordMap : null);
    return coordMap.get(`${season}:${episode}`) || { season, episode };
  } catch {
    imdbEpisodeMapCache.set(key, null);
    return { season, episode };
  }
}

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
 * Queries OpenSubtitles legacy REST catalog via Cloudflare Worker proxy (bypasses ISP blocks, 100% keyless)
 * returning full release names, FPS, and community download counts that Stremio's summary JSON truncates.
 */
async function fetchOpenSubtitlesRestCatalog(
  imdbNumeric: string,
  lang3: 'ind' | 'eng',
  isTv: boolean,
  season?: number,
  episode?: number
): Promise<OpenSubtitleItem[]> {
  try {
    let osUrl = 'https://rest.opensubtitles.org/search';
    if (isTv && season && episode) {
      osUrl += `/episode-${episode}/imdbid-${imdbNumeric}/season-${season}`;
    } else {
      osUrl += `/imdbid-${imdbNumeric}`;
    }
    osUrl += `/sublanguageid-${lang3}`;

    const proxiedUrl = buildStreamProxyUrl(osUrl);
    const res = await fetch(proxiedUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const stdCode = ISO_639_2_MAP[lang3] || lang3.slice(0, 2);
    const langName = LANGUAGE_LABELS[stdCode] || lang3.toUpperCase();

    const items: OpenSubtitleItem[] = [];
    for (const raw of data) {
      const fileId = String(raw?.IDSubtitleFile || '').trim();
      if (!fileId || fileId === '0') continue;

      const fileName = String(raw?.SubFileName || '').trim();
      const movieReleaseName = String(raw?.MovieReleaseName || '').trim();
      const fps = parseFloat(raw?.MovieFPS) || 0;
      const downloads = parseInt(raw?.SubDownloadsCnt, 10) || 0;
      const rating = parseFloat(raw?.SubRating) || 0;
      const bad = String(raw?.SubBad || '0') !== '0';
      const foreignPartsOnly = String(raw?.SubForeignPartsOnly || '0') === '1';
      const hearingImpaired =
        String(raw?.SubHearingImpaired || '0') === '1' ||
        /\b(hi|sdh)\b/i.test(fileName.replace(/\.(srt|vtt)$/i, ''));

      items.push({
        id: String(raw?.IDSubtitle || fileId),
        fileId,
        language: stdCode,
        languageName: langName,
        release: pickInformativeReleaseLabel(fileName, movieReleaseName, lang3),
        fileName,
        movieReleaseName,
        fps: fps > 0 ? fps : undefined,
        bad,
        foreignPartsOnly,
        downloads,
        rating,
        hearingImpaired,
        // Stremio's UTF-8 transcoder CDN serves any OpenSubtitles IDSubtitleFile directly with CORS: *
        downloadUrl: `https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/${fileId}`,
        source: 'public',
      });
    }

    return items;
  } catch {
    return [];
  }
}

async function fetchStremioMirrorCatalog(
  fullImdbId: string,
  isTv: boolean,
  season?: number,
  episode?: number
): Promise<OpenSubtitleItem[]> {
  try {
    const subUrl = isTv
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${fullImdbId}:${season || 1}:${episode || 1}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${fullImdbId}.json`;

    const res = await fetch(subUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const rawList: any[] = Array.isArray(data?.subtitles) ? data.subtitles : [];

    return rawList
      .map((item: any): OpenSubtitleItem | null => {
        if (!item?.url) return null;
        const rawLang = String(item.lang || 'eng').toLowerCase();
        const stdCode = ISO_639_2_MAP[rawLang] || rawLang.slice(0, 2);
        const name = LANGUAGE_LABELS[stdCode] || rawLang.toUpperCase();
        const fileIdMatch = String(item.url).match(/\/file\/(\d+)/);
        const fileId = fileIdMatch ? fileIdMatch[1] : String(item.id || item.url);
        const fileName = String(item.subtitleFileName || '').trim();
        const movieReleaseName = [item.movieReleaseName, item.releaseFormat, item.releaseOther, item.releaseGroup]
          .filter(Boolean)
          .join(' ')
          .trim();
        const fps = item.fpsMilli ? Number(item.fpsMilli) / 1000 : 0;

        return {
          id: String(item.id || fileId),
          fileId,
          language: stdCode,
          languageName: name,
          release: pickInformativeReleaseLabel(fileName, item.movieReleaseName || movieReleaseName, rawLang),
          fileName: fileName || undefined,
          movieReleaseName: movieReleaseName || undefined,
          fps: fps > 0 ? fps : undefined,
          downloads: 500,
          rating: 5,
          hearingImpaired: Boolean(
            /\b(hi|sdh)\b/i.test(fileName.replace(/\.(srt|vtt)$/i, ''))
          ),
          downloadUrl: item.url,
          source: 'public',
        };
      })
      .filter((x): x is OpenSubtitleItem => x !== null);
  } catch {
    return [];
  }
}

/**
 * 🌟 Keyless Public Subtitle Search (Multi-Source Release-Aware + FPS-Aware)
 * Combines OpenSubtitles full per-language catalog (via CF Worker) + Stremio OpenSubtitles v3 mirror,
 * then ranks every candidate against the active Server 0 stream filename & inferred FPS.
 */
export async function searchPublicSubtitles(
  params: SearchSubtitlesParams
): Promise<{ success: boolean; subtitles: OpenSubtitleItem[]; error?: string }> {
  try {
    const isTv = params.type === 'tv' || params.type === 'series';
    const rawSeason = params.season || 1;
    const rawEpisode = params.episode || 1;
    const cacheKey = `${isTv ? 'tv' : 'movie'}-${params.tmdbId}-${rawSeason}-${rawEpisode}-${params.streamFileName || ''}-${params.episodeTitle || ''}`;

    const cached = subtitleSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL_MS && cached.subtitles.length > 0) {
      return { success: true, subtitles: cached.subtitles };
    }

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

    const fullImdbId = imdbId.startsWith('tt') ? imdbId : `tt${imdbId}`;
    const imdbNumeric = fullImdbId.replace(/^tt/i, '');

    const resolvedCoord = isTv
      ? await resolveImdbSeasonEpisode(params.tmdbId, rawSeason, rawEpisode)
      : { season: rawSeason, episode: rawEpisode };

    const coordsToQuery: Array<{ season: number; episode: number }> = [resolvedCoord];
    if (
      isTv &&
      (resolvedCoord.season !== rawSeason || resolvedCoord.episode !== rawEpisode)
    ) {
      coordsToQuery.push({ season: rawSeason, episode: rawEpisode });
    }

    // Fetch full Indonesian + English catalogs from OpenSubtitles REST AND multi-lang Stremio mirror in parallel
    const fetchTasks: Array<Promise<OpenSubtitleItem[]>> = [];
    for (const c of coordsToQuery) {
      fetchTasks.push(fetchOpenSubtitlesRestCatalog(imdbNumeric, 'ind', isTv, c.season, c.episode));
      fetchTasks.push(fetchOpenSubtitlesRestCatalog(imdbNumeric, 'eng', isTv, c.season, c.episode));
      fetchTasks.push(fetchStremioMirrorCatalog(fullImdbId, isTv, c.season, c.episode));
    }

    const batches = await Promise.all(fetchTasks);

    // Merge & deduplicate by fileId, preferring rich OpenSubtitles REST metadata (real download counts & FPS)
    const byFileId = new Map<string, OpenSubtitleItem>();
    for (const batch of batches) {
      for (const item of batch) {
        const key = String(item.fileId);
        const existing = byFileId.get(key);
        if (!existing) {
          byFileId.set(key, { ...item });
        } else {
          byFileId.set(key, {
            ...existing,
            release:
              existing.release.length >= item.release.length ? existing.release : item.release,
            fileName: existing.fileName || item.fileName,
            movieReleaseName: existing.movieReleaseName || item.movieReleaseName,
            fps: existing.fps || item.fps,
            bad: existing.bad ?? item.bad,
            foreignPartsOnly: existing.foreignPartsOnly ?? item.foreignPartsOnly,
            downloads: Math.max(existing.downloads || 0, item.downloads || 0),
            rating: Math.max(existing.rating || 0, item.rating || 0),
            downloadUrl: existing.downloadUrl || item.downloadUrl,
          });
        }
      }
    }

    const merged = Array.from(byFileId.values());
    if (merged.length === 0) {
      return {
        success: false,
        subtitles: [],
        error: 'Subtitle belum tersedia untuk konten ini',
      };
    }

    const baseCtx: Omit<SubtitleScoreContext, 'inferredStreamFps'> = {
      streamFileName: params.streamFileName,
      isTv,
      season: resolvedCoord.season,
      episode: resolvedCoord.episode,
      altSeason: rawSeason,
      altEpisode: rawEpisode,
      episodeTitle: params.episodeTitle,
    };

    const englishItems = merged.filter((s) => s.language === 'en');
    const inferredStreamFps = inferStreamFpsFromCandidates(
      params.streamFileName,
      englishItems,
      baseCtx
    );

    const fullCtx: SubtitleScoreContext = {
      ...baseCtx,
      inferredStreamFps,
    };

    for (const item of merged) {
      item.matchScore = scoreSubtitleRelease(item, fullCtx);
    }

    // Identify the cleanest, highest-scoring English reference track for mathematical cue auto-sync
    const refBonus = (s: OpenSubtitleItem) => {
      let b = s.matchScore ?? 0;
      if (s.downloads >= 25000 && !s.fps) b += 105;
      else if (s.downloads >= 5000) b += 40;
      return b;
    };
    const sortedEnglishRefs = englishItems
      .filter((s) => !s.bad && !s.foreignPartsOnly && s.downloadUrl && (s.matchScore ?? 0) >= 90)
      .sort((a, b) => refBonus(b) - refBonus(a) || b.downloads - a.downloads);

    const bestReferenceUrl = sortedEnglishRefs[0]?.downloadUrl;
    if (bestReferenceUrl) {
      for (const item of merged) {
        if (item.language !== 'en') {
          item.referenceDownloadUrl = bestReferenceUrl;
        }
      }
    }

    // Sort: language priority (id -> en -> others), and within each language strictly by matchScore DESC, downloads DESC
    merged.sort((a, b) => {
      if (a.language !== b.language) {
        if (a.language === 'id') return -1;
        if (b.language === 'id') return 1;
        if (a.language === 'en') return -1;
        if (b.language === 'en') return 1;
      }
      const scoreDiff = (b.matchScore ?? 0) - (a.matchScore ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.downloads || 0) - (a.downloads || 0);
    });

    subtitleSearchCache.set(cacheKey, {
      subtitles: merged,
      timestamp: Date.now(),
    });

    return {
      success: true,
      subtitles: merged,
    };
  } catch (err: any) {
    return {
      success: false,
      subtitles: [],
      error: err?.message || 'Gagal mencari subtitle publik',
    };
  }
}

async function fetchRawSubtitleText(downloadUrl: string): Promise<string | null> {
  if (!downloadUrl) return null;
  const cached = rawSubtitleTextCache.get(downloadUrl);
  if (cached) return cached;

  try {
    let res = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);

    if (!res || !res.ok) {
      const proxyUrl = buildStreamProxyUrl(downloadUrl);
      res = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
    }

    if (!res || !res.ok) return null;
    const text = await res.text();
    if (!text || !text.includes('-->')) return null;

    cacheRawSubtitleText(downloadUrl, text);
    return text;
  } catch {
    return null;
  }
}

export interface DownloadSubtitleSyncOptions {
  referenceDownloadUrl?: string;
  language?: string;
}

/**
 * Downloads a public subtitle file, automatically aligns cues against the stream's reference track
 * (fixing intro offsets & 25fps/23.976fps progressive drift in <15ms), and returns a WebVTT blob URL.
 */
export async function downloadPublicSubtitleAsVtt(
  downloadUrl: string,
  syncOptions?: DownloadSubtitleSyncOptions
): Promise<{
  success: boolean;
  blobUrl?: string;
  alignment?: CueAlignmentResult;
  error?: string;
}> {
  try {
    const shouldSync =
      Boolean(syncOptions?.referenceDownloadUrl) &&
      syncOptions?.referenceDownloadUrl !== downloadUrl &&
      syncOptions?.language !== 'en';

    const [rawTargetText, rawRefText] = await Promise.all([
      fetchRawSubtitleText(downloadUrl),
      shouldSync && syncOptions?.referenceDownloadUrl
        ? fetchRawSubtitleText(syncOptions.referenceDownloadUrl)
        : Promise.resolve(null),
    ]);

    if (!rawTargetText) {
      return { success: false, error: 'Gagal mengunduh file subtitle' };
    }

    if (rawRefText) {
      const { vttText, alignment } = syncSubtitleTextToReference(rawTargetText, rawRefText);
      const blob = new Blob([vttText], { type: 'text/vtt;charset=utf-8' });
      return {
        success: true,
        blobUrl: URL.createObjectURL(blob),
        alignment,
      };
    }

    const blobUrl = createSubtitleBlobUrl(rawTargetText);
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
 * Automatically searches, release-matches, verifies episode/cut integrity, and mathematically
 * auto-syncs the best Indonesian/English subtitle with ZERO API key and ZERO manual delay adjustment!
 */
export async function autoFetchBestSubtitle(
  params: SearchSubtitlesParams,
  preferredLang: 'id' | 'en' = 'id'
): Promise<{
  label: string;
  language: string;
  blobUrl: string;
  release: string;
  autoSynced?: boolean;
} | null> {
  try {
    const searchRes = await searchPublicSubtitles(params);
    if (!searchRes.success || searchRes.subtitles.length === 0) {
      return null;
    }

    const preferredCandidates = searchRes.subtitles.filter(
      (s) => s.language === preferredLang && Boolean(s.downloadUrl)
    );
    const fallbackLang = preferredLang === 'id' ? 'en' : 'id';
    const fallbackCandidates = searchRes.subtitles.filter(
      (s) => s.language === fallbackLang && Boolean(s.downloadUrl)
    );

    const candidatePool =
      preferredCandidates.length > 0
        ? preferredCandidates.slice(0, 3)
        : fallbackCandidates.length > 0
        ? fallbackCandidates.slice(0, 2)
        : searchRes.subtitles.filter((s) => Boolean(s.downloadUrl)).slice(0, 1);

    if (candidatePool.length === 0) return null;

    let fallbackLoaded: {
      item: OpenSubtitleItem;
      blobUrl: string;
      autoSynced: boolean;
    } | null = null;

    // Verify top candidates: if candidate #1 is a mis-tagged wrong episode/cut (low dialogue correlation),
    // automatically test candidate #2/#3 so the viewer always gets a genuinely synced track!
    for (const candidate of candidatePool) {
      if (!candidate.downloadUrl) continue;
      const dlRes = await downloadPublicSubtitleAsVtt(candidate.downloadUrl, {
        referenceDownloadUrl: candidate.referenceDownloadUrl,
        language: candidate.language,
      });

      if (!dlRes.success || !dlRes.blobUrl) continue;

      const autoSynced = Boolean(dlRes.alignment?.applied);
      if (!fallbackLoaded) {
        fallbackLoaded = { item: candidate, blobUrl: dlRes.blobUrl, autoSynced };
      }

      if (dlRes.alignment?.isLikelyWrongContent && candidatePool.length > 1) {
        // Skip mis-tagged episode/cut and try next ranked candidate
        continue;
      }

      if (fallbackLoaded && fallbackLoaded.blobUrl !== dlRes.blobUrl) {
        URL.revokeObjectURL(fallbackLoaded.blobUrl);
      }

      return {
        label: candidate.languageName.split(' ')[0],
        language: candidate.language,
        blobUrl: dlRes.blobUrl,
        release: candidate.release,
        autoSynced,
      };
    }

    if (fallbackLoaded) {
      return {
        label: fallbackLoaded.item.languageName.split(' ')[0],
        language: fallbackLoaded.item.language,
        blobUrl: fallbackLoaded.blobUrl,
        release: fallbackLoaded.item.release,
        autoSynced: fallbackLoaded.autoSynced,
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Unified Subtitle Search:
 * Prioritizes Keyless Public Subtitles (99.9% of users).
 * If user stored a custom OpenSubtitles API key, merges/uses the official API.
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
      const release = attrs.release || file.file_name || 'Standard Release';
      return {
        id: item.id || String(attrs.subtitle_id || file.file_id),
        fileId: file.file_id || attrs.subtitle_id,
        language: langCode,
        languageName: LANGUAGE_LABELS[langCode] || attrs.language || langCode.toUpperCase(),
        release,
        fileName: file.file_name || undefined,
        movieReleaseName: attrs.release || undefined,
        fps: attrs.fps ? Number(attrs.fps) : undefined,
        downloads: attrs.download_count || 0,
        rating: attrs.ratings || 0,
        hearingImpaired: Boolean(attrs.hearing_impaired),
        matchScore: scoreSubtitleRelease(
          {
            release,
            fileName: file.file_name,
            movieReleaseName: attrs.release,
            fps: attrs.fps ? Number(attrs.fps) : undefined,
            downloads: attrs.download_count || 0,
            rating: attrs.ratings || 0,
            hearingImpaired: Boolean(attrs.hearing_impaired),
          },
          {
            streamFileName: params.streamFileName,
            isTv,
            season: params.season,
            episode: params.episode,
            episodeTitle: params.episodeTitle,
          }
        ),
        source: 'opensubtitles_api' as const,
      };
    });

    list.sort((a, b) => {
      if (a.language !== b.language) {
        if (a.language === 'id') return -1;
        if (b.language === 'id') return 1;
        if (a.language === 'en') return -1;
        if (b.language === 'en') return 1;
      }
      return (b.matchScore ?? 0) - (a.matchScore ?? 0) || b.downloads - a.downloads;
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

    const proxyUrl = buildStreamProxyUrl(data.link);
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
