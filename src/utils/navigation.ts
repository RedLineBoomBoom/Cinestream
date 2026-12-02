export type RouteInfo =
  | { type: 'watch'; mediaId: string; episodeId?: string }
  | { type: 'party'; code: string }
  | { type: 'legal'; tab: 'privacy' | 'terms' }
  | { type: 'profile'; username: string }
  | { type: 'tab'; tab: string };

export const VALID_TABS = [
  'home',
  'advanced-search',
  'networks',
  'movie',
  'series',
  'anime',
  'drama',
  'watchlist',
  'history',
  'watched',
  'watch-party',
  'schedule',
  'releases',
  'admin',
  'app',
] as const;

export type ValidTab = (typeof VALID_TABS)[number];

const TAB_ALIASES: Record<string, ValidTab> = {
  movies: 'movie',
  film: 'movie',
  films: 'movie',
  cinema: 'movie',
  tv: 'series',
  show: 'series',
  shows: 'series',
  'direct-hls': 'home',
  direct: 'home',
  hls: 'home',
  server0: 'home',
  'server-0': 'home',
  search: 'advanced-search',
  filter: 'advanced-search',
  filters: 'advanced-search',
  riwayat: 'history',
  dashboard: 'admin',
  party: 'watch-party',
  lobby: 'watch-party',
  nobar: 'watch-party',
  watchparty: 'watch-party',
  release: 'releases',
  'release-history': 'releases',
  changelog: 'releases',
  updates: 'releases',
  update: 'releases',
  pembaruan: 'releases',
  network: 'networks',
  platform: 'networks',
  platforms: 'networks',
  streaming: 'networks',
  apk: 'app',
  application: 'app',
  download: 'app',
  apps: 'app',
  android: 'app',
};

/**
 * Returns a clean relative watch URL (e.g. /watch/dune-part-2?ep=s1e1)
 */
export function getMediaWatchUrl(mediaId: string, episodeId?: string): string {
  const cleanId = encodeURIComponent(mediaId.trim());
  return `/watch/${cleanId}${episodeId ? `?ep=${encodeURIComponent(episodeId.trim())}` : ''}`;
}

/**
 * Returns a clean relative tab URL (e.g. /movie, /series, /)
 */
export function getTabUrl(tabId: string): string {
  if (!tabId || tabId === 'home') return '/';
  return `/${tabId.trim()}`;
}

/**
 * Returns the full absolute URL for sharing or opening in new browser tabs
 */
export function getAbsoluteWatchUrl(mediaId: string, episodeId?: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${getMediaWatchUrl(mediaId, episodeId)}`;
}

/**
 * Returns the full absolute URL for a tab
 */
export function getAbsoluteTabUrl(tabId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${getTabUrl(tabId)}`;
}

/**
 * Parses the current browser URL (both clean pathname and legacy hash)
 */
export function parseCurrentRoute(): RouteInfo {
  if (typeof window === 'undefined') {
    return { type: 'tab', tab: 'home' };
  }

  const pathname = window.location.pathname || '/';
  const hash = window.location.hash || '';
  const search = window.location.search || '';

  // 1. Check Watch route in pathname (e.g. /watch/dune-part-2)
  const watchPathMatch = pathname.match(/^\/watch\/([^/?#]+)/i);
  if (watchPathMatch) {
    const rawId = decodeURIComponent(watchPathMatch[1]);
    const urlParams = new URLSearchParams(search);
    const episodeId = urlParams.get('ep') || undefined;
    return { type: 'watch', mediaId: rawId, episodeId };
  }

  // 2. Check Watch route in hash (e.g. #/watch/dune-part-2) for backwards compatibility
  const watchHashMatch = hash.match(/^#\/watch\/([^/?#]+)(?:\?(.*))?/i);
  if (watchHashMatch) {
    const rawId = decodeURIComponent(watchHashMatch[1]);
    const query = watchHashMatch[2] || '';
    const hashParams = new URLSearchParams(query);
    const episodeId = hashParams.get('ep') || undefined;
    return { type: 'watch', mediaId: rawId, episodeId };
  }

  // 3. Check Watch Party route in pathname or hash (/party/CODE or #/party/CODE)
  const partyPathMatch = pathname.match(/^\/party\/([A-Z0-9]{4,8})/i);
  if (partyPathMatch) {
    return { type: 'party', code: partyPathMatch[1].toUpperCase() };
  }
  const partyHashMatch = hash.match(/^#\/party\/([A-Z0-9]{4,8})/i);
  if (partyHashMatch) {
    return { type: 'party', code: partyHashMatch[1].toUpperCase() };
  }

  // 3b. Check Legal routes in pathname or hash (/privacy, /terms, #privacy, etc.)
  if (/^\/(?:privacy(?:\.html)?|kebijakan-privasi)/i.test(pathname) || /^#\/?(?:privacy|kebijakan-privasi)/i.test(hash)) {
    return { type: 'legal', tab: 'privacy' };
  }
  if (/^\/(?:terms(?:\.html)?|ketentuan-layanan|tos)/i.test(pathname) || /^#\/?(?:terms|ketentuan-layanan|tos)/i.test(hash)) {
    return { type: 'legal', tab: 'terms' };
  }

  // 3c. Check Public Profile route in pathname, hash, or query (/u/username, #/u/username, or ?profile=username)
  const profilePathMatch = pathname.match(/^\/u\/([^/?#]+)/i);
  if (profilePathMatch) {
    return { type: 'profile', username: decodeURIComponent(profilePathMatch[1]) };
  }
  const profileHashMatch = hash.match(/^#\/u\/([^/?#]+)/i);
  if (profileHashMatch) {
    return { type: 'profile', username: decodeURIComponent(profileHashMatch[1]) };
  }
  const searchParams = new URLSearchParams(search);
  const profileQuery = searchParams.get('profile');
  if (profileQuery) {
    return { type: 'profile', username: decodeURIComponent(profileQuery) };
  }

  // 4. Check clean section tabs in pathname (e.g. /movie, /series, /watchlist)
  const cleanPath = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (cleanPath) {
    if ((VALID_TABS as readonly string[]).includes(cleanPath)) {
      return { type: 'tab', tab: cleanPath };
    }
    if (TAB_ALIASES[cleanPath]) {
      return { type: 'tab', tab: TAB_ALIASES[cleanPath] };
    }
  }

  // 5. Check tabs in legacy hash (e.g. #/series, #watchlist)
  const cleanHash = hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (cleanHash) {
    if ((VALID_TABS as readonly string[]).includes(cleanHash)) {
      return { type: 'tab', tab: cleanHash };
    }
    if (TAB_ALIASES[cleanHash]) {
      return { type: 'tab', tab: TAB_ALIASES[cleanHash] };
    }
    if (cleanHash.includes('advanced') || cleanHash.includes('filter')) return { type: 'tab', tab: 'advanced-search' };
    if (cleanHash.includes('network') || cleanHash.includes('platform')) return { type: 'tab', tab: 'networks' };
    if (cleanHash.includes('movie') || cleanHash.includes('film')) return { type: 'tab', tab: 'movie' };
    if (cleanHash.includes('series') || cleanHash.includes('tv')) return { type: 'tab', tab: 'series' };
    if (cleanHash.includes('anime')) return { type: 'tab', tab: 'anime' };
    if (cleanHash.includes('drama')) return { type: 'tab', tab: 'drama' };
    if (cleanHash.includes('watchlist')) return { type: 'tab', tab: 'watchlist' };
    if (cleanHash.includes('watched')) return { type: 'tab', tab: 'watched' };
    if (cleanHash.includes('history') || cleanHash.includes('riwayat')) return { type: 'tab', tab: 'history' };
  }

  // 6. Default to home
  return { type: 'tab', tab: 'home' };
}
