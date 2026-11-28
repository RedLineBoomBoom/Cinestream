export interface DirectStreamInfo {
  success: boolean;
  provider?: string;
  proxyStreamUrl?: string;
  rawStreamUrl?: string;
  playlistContent?: string;
  quality?: string;
  fileName?: string;
  imdbId?: string;
  subtitles?: Array<{ file: string; label: string; kind: string; default?: boolean }>;
  error?: string;
}

const streamCache = new Map<string, { data: DirectStreamInfo; timestamp: number; ttl: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes cache
const FALLBACK_CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes cache when local proxy fallback is active
const inFlightRequests = new Map<string, Promise<DirectStreamInfo>>();

export async function fetchDirectStream(
  tmdbId: number | string,
  type: string = 'movie',
  season: number = 1,
  episode: number = 1
): Promise<DirectStreamInfo> {
  const normalizedType = type === 'movie' ? 'movie' : 'tv';
  const cacheKey = `${normalizedType}-${tmdbId}-${season}-${episode}`;
  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < cached.ttl && cached.data.success) {
    return cached.data;
  }

  // Deduplicate concurrent in-flight requests for the same media/episode
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const reqPromise = (async () => {
    try {
      const params = new URLSearchParams({
        tmdbId: String(tmdbId),
        type: normalizedType,
        season: String(season),
        episode: String(episode),
      });

      const res = await fetch(`/api/stream/resolve?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(25000),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const failureResult: DirectStreamInfo = {
          success: false,
          error: errJson.error || `Stream resolver returned status ${res.status}`,
        };
        return failureResult;
      }

      const data: DirectStreamInfo = await res.json();
      if (data.success) {
        const ttl = (data as any).proxyFallbackActive ? FALLBACK_CACHE_TTL_MS : CACHE_TTL_MS;
        streamCache.set(cacheKey, { data, timestamp: Date.now(), ttl });
      }
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to reach stream resolver backend',
      };
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, reqPromise);
  return reqPromise;
}
