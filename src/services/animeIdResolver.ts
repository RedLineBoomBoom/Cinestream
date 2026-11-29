/**
 * Anime ID Resolver
 * Resolves AniList and MyAnimeList IDs for anime (including 18+ adult anime / hentai)
 * to enable direct embedded playback via AnimeEmbed, MegaPlay, and multi-embed engines.
 */

// Pre-cached verified dictionary for instant synchronous lookup without network latency
const KNOWN_ANILIST_MAP: Record<string, number> = {
  // By TMDB ID
  'tmdb-73129': 10779, // Eroge! Sex and Gamedev
  'tmdb-209772': 113417, // Overflow
  'tmdb-81044': 101981, // What She Fell on Was the Tip of My Dick (Joshi Ochi)
  'tmdb-2266': 2266, // Wicked Lessons (Gakuen no Shuryousha)
  'tmdb-212575': 212575, // Sare Tsuma wa Ubawaretai
  'tmdb-21805': 21805, // Pinkerton
  'tmdb-196750': 196750, // Sister Breeder
  'tmdb-134469': 134469, // Shishunki no Obenkyou (Sex Studies)
  'tmdb-3220': 3220, // Belladonna of Sadness
  'tmdb-4157': 4157, // Pero Pero Candy
  'tmdb-249891': 178550, // Yoasobi Gurashi
  'tmdb-233643': 168694, // Secret Mission
  'tmdb-207840': 153406, // Harem Camp
  'tmdb-118588': 137834, // Seduced by My Best Friend (Kuro Gyaru)

  // By Clean Lowercase Title
  'eroge sex and gamedev': 10779,
  'eroge': 10779,
  'eroge h mo game mo kaihatsu zanmai': 10779,
  'overflow': 113417,
  'what she fell on was the tip of my dick': 101981,
  'joshi ochi': 101981,
  'joshi ochi 2-kai kara onna no ko ga futte kita': 101981,
  'wicked lessons': 2266,
  'gakuen no shuryousha': 2266,
  'gakuen no syuryousya': 2266,
  'sare tsuma wa ubawaretai': 212575,
  'pinkerton': 21805,
  'sister breeder': 196750,
  'shishunki no obenkyou': 134469,
  'sex studies': 134469,
  'belladonna of sadness': 3220,
  'kanashimi no belladonna': 3220,
  'pero pero candy': 4157,
  'yoasobi gurashi': 178550,
  'secret mission': 168694,
  'harem camp': 153406,
  'seduced by my best friend': 137834,
};

// In-memory runtime cache
const memoryCache = new Map<string, number>();

/**
 * Clean title for key lookup
 */
export function cleanAnimeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Synchronously retrieves cached AniList ID
 */
export function getCachedAniListId(tmdbId?: number | string, title?: string): number | undefined {
  if (tmdbId) {
    const key = `tmdb-${tmdbId}`;
    if (KNOWN_ANILIST_MAP[key]) return KNOWN_ANILIST_MAP[key];
    if (memoryCache.has(key)) return memoryCache.get(key);
  }

  if (title) {
    const cleanKey = cleanAnimeTitleKey(title);
    if (KNOWN_ANILIST_MAP[cleanKey]) return KNOWN_ANILIST_MAP[cleanKey];
    if (memoryCache.has(cleanKey)) return memoryCache.get(cleanKey);

    // Partial prefix match in known dictionary
    for (const [k, v] of Object.entries(KNOWN_ANILIST_MAP)) {
      if (!k.startsWith('tmdb-') && (cleanKey.includes(k) || k.includes(cleanKey))) {
        return v;
      }
    }
  }

  // Check persistent storage
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (tmdbId) {
        const saved = localStorage.getItem(`cinestream_anilist_tmdb_${tmdbId}`);
        if (saved) {
          const num = parseInt(saved, 10);
          if (!isNaN(num) && num > 0) return num;
        }
      }
      if (title) {
        const cleanKey = cleanAnimeTitleKey(title);
        const saved = localStorage.getItem(`cinestream_anilist_title_${cleanKey}`);
        if (saved) {
          const num = parseInt(saved, 10);
          if (!isNaN(num) && num > 0) return num;
        }
      }
    }
  } catch {}

  return undefined;
}

/**
 * Asynchronously resolves AniList ID from AniList GraphQL API
 */
export async function resolveAniListIdOnline(title: string, tmdbId?: number | string): Promise<number | undefined> {
  const cached = getCachedAniListId(tmdbId, title);
  if (cached) return cached;

  const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
  if (!cleanTitle) return undefined;

  const query = `
    query ($search: String) {
      Media(search: $search, type: ANIME) {
        id
        idMal
      }
    }
  `;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ query, variables: { search: cleanTitle } }),
    });

    if (!res.ok) return undefined;
    const data = await res.json();
    const id = data?.data?.Media?.id;

    if (typeof id === 'number' && id > 0) {
      const cleanKey = cleanAnimeTitleKey(title);
      memoryCache.set(cleanKey, id);
      if (tmdbId) memoryCache.set(`tmdb-${tmdbId}`, id);

      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          localStorage.setItem(`cinestream_anilist_title_${cleanKey}`, String(id));
          if (tmdbId) localStorage.setItem(`cinestream_anilist_tmdb_${tmdbId}`, String(id));
        }
      } catch {}

      return id;
    }
  } catch {}

  return undefined;
}
