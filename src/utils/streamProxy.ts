/**
 * Resolves the active video/subtitle stream proxy endpoint.
 * When `VITE_STREAM_PROXY_URL` is set (e.g. to a Cloudflare Worker URL like
 * `https://cinestream-proxy.username.workers.dev`), all HLS playlists, `.ts` video
 * chunks, and proxied subtitles bypass Vercel completely (0 GB Fast Origin Transfer).
 * Falls back seamlessly to `/api/stream/proxy` when unset.
 */
export function getStreamProxyEndpoint(): string {
  const raw = (import.meta.env.VITE_STREAM_PROXY_URL || '').trim();
  if (!raw) {
    return '/api/stream/proxy';
  }
  const cleaned = raw.replace(/\/+$/, '');
  return cleaned.endsWith('/api/stream/proxy') ? cleaned : `${cleaned}/api/stream/proxy`;
}

/**
 * Builds a proxied URL for an upstream HLS playlist, segment, or subtitle file.
 */
export function buildStreamProxyUrl(targetUrl: string, referer?: string): string {
  const endpoint = getStreamProxyEndpoint();
  const base = `${endpoint}?url=${encodeURIComponent(targetUrl)}`;
  return referer ? `${base}&referer=${encodeURIComponent(referer)}` : base;
}

/**
 * Normalizes a `proxyStreamUrl` returned by `/api/stream/resolve` into a full HTTP(S) URL
 * for Hls.js, preserving external Cloudflare Worker URLs or resolving relative paths.
 */
export function normalizeProxyStreamUrl(proxyStreamUrl: string): string {
  if (/^https?:\/\//i.test(proxyStreamUrl)) {
    return proxyStreamUrl;
  }
  return typeof window !== 'undefined'
    ? `${window.location.origin}${proxyStreamUrl}`
    : proxyStreamUrl;
}
