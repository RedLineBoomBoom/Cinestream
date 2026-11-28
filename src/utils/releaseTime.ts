/**
 * Global and Regional Network Air Schedule Mapping (WIB - UTC+7)
 * Defines official premiering hours AND calendar day offset relative to TMDB's local `air_date` (YYYY-MM-DD).
 *
 * Why `dayOffset` matters:
 * - TMDB stores `air_date` in the origin network's local calendar date (e.g. Tuesday 2026-10-27 in the US).
 * - US Midnight PT drops (Netflix, Paramount+, Hulu) air at 00:00 PT = 14:00 WIB on the SAME calendar day (`dayOffset: 0`).
 * - US Evening Prime-Time drops (Disney+ 21:00 ET, HBO/Max 21:00 ET, CBS/NBC/ABC/FX/AMC 20:00-22:00 ET)
 *   air on the NEXT calendar morning in Indonesia (`dayOffset: 1`, 08:00-10:00 WIB).
 * - Asian networks (Japan JST UTC+9, Korea KST UTC+9, China CST UTC+8) share the SAME calendar day as WIB (`dayOffset: 0`).
 */

export interface NetworkScheduleRule {
  timeWIB: string; // 'HH:mm' in WIB (UTC+7)
  dayOffset: number; // 0 = same date as TMDB air_date, 1 = H+1 morning in WIB
}

export const NETWORK_SCHEDULE_MAP: Record<string, NetworkScheduleRule> = {
  // Global Streaming Services — Same-Day Midnight PT / Global VOD Drops (dayOffset: 0)
  'netflix': { timeWIB: '14:00', dayOffset: 0 },
  'paramount+': { timeWIB: '14:00', dayOffset: 0 },
  'hulu': { timeWIB: '14:00', dayOffset: 0 },
  'peacock': { timeWIB: '16:00', dayOffset: 0 },
  'prime video': { timeWIB: '14:00', dayOffset: 0 },
  'amazon': { timeWIB: '14:00', dayOffset: 0 },
  'apple tv+': { timeWIB: '08:00', dayOffset: 0 },
  'apple tv': { timeWIB: '08:00', dayOffset: 0 },
  'crunchyroll': { timeWIB: '21:00', dayOffset: 0 },

  // US Prime-Time Streaming Originals (18:00 PT / 21:00 ET = H+1 08:00 WIB)
  'disney+': { timeWIB: '08:00', dayOffset: 1 },
  'max': { timeWIB: '08:00', dayOffset: 1 },
  'hbo max': { timeWIB: '08:00', dayOffset: 1 },
  'hbo': { timeWIB: '08:00', dayOffset: 1 },

  // Japanese networks (Anime & Tokusatsu) - JST UTC+9 (same calendar day in WIB)
  'tv asahi': { timeWIB: '07:00', dayOffset: 0 },
  'toei channel': { timeWIB: '07:30', dayOffset: 0 },
  'fuji tv': { timeWIB: '07:30', dayOffset: 0 },
  'tokyo mx': { timeWIB: '22:00', dayOffset: 0 },
  'bs11': { timeWIB: '22:30', dayOffset: 0 },
  'mbs': { timeWIB: '15:00', dayOffset: 0 },
  'tbs': { timeWIB: '23:00', dayOffset: 0 },
  'tv tokyo': { timeWIB: '16:30', dayOffset: 0 },
  'at-x': { timeWIB: '20:30', dayOffset: 0 },
  'nhk': { timeWIB: '17:00', dayOffset: 0 },
  'nhk g': { timeWIB: '17:00', dayOffset: 0 },
  'nhk e': { timeWIB: '16:30', dayOffset: 0 },

  // Korean networks (KST UTC+9 - same calendar day in WIB)
  'sbs': { timeWIB: '20:00', dayOffset: 0 },
  'kbs2': { timeWIB: '19:50', dayOffset: 0 },
  'kbs': { timeWIB: '20:00', dayOffset: 0 },
  'mbc': { timeWIB: '20:00', dayOffset: 0 },
  'tvn': { timeWIB: '20:30', dayOffset: 0 },
  'jtbc': { timeWIB: '21:00', dayOffset: 0 },
  'ena': { timeWIB: '20:00', dayOffset: 0 },
  'tving': { timeWIB: '14:00', dayOffset: 0 },
  'coupang play': { timeWIB: '18:00', dayOffset: 0 },
  'wavve': { timeWIB: '18:00', dayOffset: 0 },

  // Chinese networks (CST UTC+8 - same calendar day in WIB)
  'tencent video': { timeWIB: '11:00', dayOffset: 0 },
  'wetv': { timeWIB: '11:00', dayOffset: 0 },
  'bilibili': { timeWIB: '10:00', dayOffset: 0 },
  'youku': { timeWIB: '11:00', dayOffset: 0 },
  'iqiyi': { timeWIB: '11:00', dayOffset: 0 },
  'mango tv': { timeWIB: '19:10', dayOffset: 0 },
  'hunan television': { timeWIB: '19:10', dayOffset: 0 },
  'cctv': { timeWIB: '19:00', dayOffset: 0 },
  'zhejiang television': { timeWIB: '19:20', dayOffset: 0 },

  // US Evening Broadcast & Cable Networks (20:00-23:00 ET = H+1 08:00-10:00 WIB)
  'cbs': { timeWIB: '08:00', dayOffset: 1 },
  'nbc': { timeWIB: '08:00', dayOffset: 1 },
  'abc': { timeWIB: '08:00', dayOffset: 1 },
  'fox': { timeWIB: '08:00', dayOffset: 1 },
  'the cw': { timeWIB: '08:00', dayOffset: 1 },
  'bravo': { timeWIB: '09:00', dayOffset: 1 },
  'amc': { timeWIB: '08:00', dayOffset: 1 },
  'amc+': { timeWIB: '08:00', dayOffset: 1 },
  'adult swim': { timeWIB: '10:00', dayOffset: 1 },
  'cartoon network': { timeWIB: '08:00', dayOffset: 1 },
  'showtime': { timeWIB: '08:00', dayOffset: 1 },
  'starz': { timeWIB: '08:00', dayOffset: 1 },
  'mgm+': { timeWIB: '08:00', dayOffset: 1 },
  'comedy central': { timeWIB: '09:30', dayOffset: 1 },
  'fx': { timeWIB: '09:00', dayOffset: 1 },
  'fxx': { timeWIB: '09:00', dayOffset: 1 },
  'syfy': { timeWIB: '09:00', dayOffset: 1 },
  'usa network': { timeWIB: '09:00', dayOffset: 1 },
  'tnt': { timeWIB: '09:00', dayOffset: 1 },

  // UK & European Evening Networks (20:00-21:00 GMT/CET = H+1 03:00-04:30 WIB)
  'bbc one': { timeWIB: '04:30', dayOffset: 1 },
  'bbc two': { timeWIB: '04:30', dayOffset: 1 },
  'bbc': { timeWIB: '04:00', dayOffset: 1 },
  'itv': { timeWIB: '04:00', dayOffset: 1 },
  'channel 4': { timeWIB: '04:00', dayOffset: 1 },
  'sky atlantic': { timeWIB: '04:00', dayOffset: 1 },
  'das erste': { timeWIB: '02:15', dayOffset: 1 },
  'zdf': { timeWIB: '02:15', dayOffset: 1 },
  'orf 1': { timeWIB: '02:15', dayOffset: 1 },
  'orf 2': { timeWIB: '02:15', dayOffset: 1 },
  'srf 1': { timeWIB: '02:15', dayOffset: 1 },
};

// Backwards-compatible map of 'HH:mm' strings
export const NETWORK_TIME_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(NETWORK_SCHEDULE_MAP).map(([k, v]) => [k, v.timeWIB])
);

export interface AirTimeOptions {
  networks?: Array<string | { name?: string }>;
  genreIds?: number[];
  originalLanguage?: string;
  originCountry?: string[];
  showId?: number;
  useBroadcastTime?: boolean;
}

/**
 * Extracts normalized AirTimeOptions from either a MediaItem, TmdbSearchResult, or raw TMDB TV payload.
 */
export function extractAirTimeOptions(source?: any): AirTimeOptions | undefined {
  if (!source) return undefined;
  const networks = source.networks;
  const originCountry = source.originCountry || source.origin_country;
  const originalLanguage = source.originalLanguage || source.original_language;
  const genreIds = source.genreIds || source.genre_ids;
  const rawId = source.tmdbId ?? source.showId ?? (typeof source.id === 'number' ? source.id : undefined);

  return {
    networks: Array.isArray(networks) ? networks : undefined,
    originCountry: Array.isArray(originCountry) ? originCountry : undefined,
    originalLanguage: typeof originalLanguage === 'string' ? originalLanguage : undefined,
    genreIds: Array.isArray(genreIds) ? genreIds : undefined,
    showId: typeof rawId === 'number' && !isNaN(rawId) ? rawId : undefined,
  };
}

/**
 * Resolves both the WIB hour ('HH:mm') and calendar day offset (0 or +1 day) relative to TMDB's air_date.
 */
export function resolveAirSchedule(options?: AirTimeOptions): NetworkScheduleRule {
  if (!options) {
    // Safe conservative default: Western prime-time shows air next morning in WIB (H+1 08:00 WIB)
    return { timeWIB: '08:00', dayOffset: 1 };
  }

  const { networks, genreIds = [], originalLanguage, originCountry = [], showId = 0 } = options;

  // 1. Try matching network names (exact match first, then substring match)
  if (networks && networks.length > 0) {
    for (const netItem of networks) {
      const netName = typeof netItem === 'string' ? netItem : netItem?.name;
      if (!netName) continue;
      const key = netName.toLowerCase().trim();
      if (NETWORK_SCHEDULE_MAP[key]) {
        return NETWORK_SCHEDULE_MAP[key];
      }
      for (const [mapKey, schedule] of Object.entries(NETWORK_SCHEDULE_MAP)) {
        // Avoid matching US 'tbs' against Japanese 'tbs' unless country matches
        if (mapKey === 'tbs' && (originCountry.includes('US') || originalLanguage === 'en')) {
          return { timeWIB: '09:00', dayOffset: 1 };
        }
        if (key === mapKey || (mapKey.length >= 4 && key.includes(mapKey))) {
          return schedule;
        }
      }
    }
  }

  // 2. Asian Region / Genre slots (same calendar day in WIB, dayOffset: 0)
  const isAnime = genreIds.includes(16) && (originalLanguage === 'ja' || originCountry.includes('JP'));
  if (isAnime || originalLanguage === 'ja' || originCountry.includes('JP')) {
    const animeSlots = ['07:30', '09:00', '16:00', '21:30', '22:00', '22:30', '23:00', '23:30'];
    return { timeWIB: animeSlots[Math.abs(showId) % animeSlots.length], dayOffset: 0 };
  }

  const isKorean = originalLanguage === 'ko' || originCountry.includes('KR');
  if (isKorean) {
    const kSlots = ['18:00', '19:30', '20:00', '20:30', '21:00', '21:30'];
    return { timeWIB: kSlots[Math.abs(showId) % kSlots.length], dayOffset: 0 };
  }

  const isChinese = originalLanguage === 'zh' || originCountry.includes('CN') || originCountry.includes('TW');
  if (isChinese) {
    const cSlots = ['10:00', '11:00', '12:00', '17:00', '19:10', '20:00'];
    return { timeWIB: cSlots[Math.abs(showId) % cSlots.length], dayOffset: 0 };
  }

  const isAsianSameDay =
    originalLanguage === 'id' ||
    originalLanguage === 'th' ||
    originCountry.some((c) => ['ID', 'TH', 'PH', 'MY', 'SG', 'IN'].includes(c));
  if (isAsianSameDay) {
    return { timeWIB: '14:00', dayOffset: 0 };
  }

  // 3. Western / US / UK / Default TV & Streaming fallback:
  // US & European evening shows air on H+1 morning in WIB (08:00 WIB) so episodes never unlock prematurely.
  return { timeWIB: '08:00', dayOffset: 1 };
}

/**
 * Resolves the estimated/official air time in WIB (UTC+7) string 'HH:mm'.
 */
export function resolveAirTimeWIB(options?: AirTimeOptions): string {
  return resolveAirSchedule(options).timeWIB;
}

/**
 * Calculates absolute millisecond UTC timestamp of an episode release.
 * If airDate is YYYY-MM-DD, converts the resolved WIB schedule (dayOffset + HH:mm UTC+7) into exact UTC timestamp.
 * If airDate includes ISO or explicit time, uses direct timestamp.
 */
export function getAirDateTimestamp(airDate?: string | null, options?: AirTimeOptions): number | null {
  if (!airDate) return null;
  const trimmed = String(airDate).trim();
  if (!trimmed) return null;

  // 1. Explicit ISO string or string with time (e.g. 2026-09-25T14:00:00Z)
  if (trimmed.includes('T') || (trimmed.includes(':') && trimmed.includes(' '))) {
    const parsed = new Date(trimmed).getTime();
    return isNaN(parsed) ? null : parsed;
  }

  // 2. YYYY-MM-DD (TMDB local calendar date)
  const dateMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateMatch) {
    const year = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const day = parseInt(dateMatch[3], 10);

    const schedule = resolveAirSchedule(options);
    const [hWib, mWib] = schedule.timeWIB.split(':').map(Number);

    // WIB is UTC+7 -> UTC hour is hWib - 7; Date.UTC handles month/year rollover when day + dayOffset overflows
    return Date.UTC(year, month - 1, day + schedule.dayOffset, (hWib ?? 8) - 7, mWib || 0, 0, 0);
  }

  // Fallback to standard Date parse
  const fallback = new Date(trimmed).getTime();
  return isNaN(fallback) ? null : fallback;
}

/**
 * Checks whether the release time of an airDate has already passed (released).
 */
export function isAirDateReleased(airDate?: string | null, options?: AirTimeOptions): boolean {
  if (!airDate) return false;
  const targetTs = getAirDateTimestamp(airDate, options);
  if (targetTs === null) return false;
  return Date.now() >= targetTs;
}

/**
 * Checks whether an airDate is still unreleased (in the future).
 */
export function isAirDateUnreleased(airDate?: string | null, options?: AirTimeOptions): boolean {
  return !isAirDateReleased(airDate, options);
}
