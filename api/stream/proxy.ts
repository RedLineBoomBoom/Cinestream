// @ts-nocheck
import { Buffer } from 'node:buffer';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_REFERER = 'https://stellarconductornexus.com/';

// Per-instance token cache (90 minutes TTL, safely within upstream 4-hour JWT exp)
const tokenCache = new Map<string, { token: string; referer: string; timestamp: number }>();
const tokenPromiseCache = new Map<string, Promise<{ token: string; referer: string }>>();
const TOKEN_TTL_MS = 1000 * 60 * 90;

let instanceApiToken: { token: string; exp: number } | null = null;
let instanceApiTokenPromise: Promise<string> | null = null;

async function getOrMintInstanceApiToken(): Promise<string> {
  if (instanceApiToken && Date.now() < instanceApiToken.exp) {
    return instanceApiToken.token;
  }
  if (instanceApiTokenPromise) return instanceApiTokenPromise;

  instanceApiTokenPromise = (async () => {
    try {
      const vsRes = await fetch('https://vidsrc.sh/vs_src.php?type=movie&id=693134', {
        headers: { 'User-Agent': USER_AGENT, Referer: 'https://vidsrc.sh/embed/movie/693134' },
        signal: AbortSignal.timeout(6000),
      });
      if (!vsRes.ok) return '';
      const vsJson = await vsRes.json();
      if (!vsJson?.src) return '';

      const gateRes = await fetch(vsJson.src, {
        headers: { 'User-Agent': USER_AGENT, Referer: 'https://vidsrc.sh/' },
        signal: AbortSignal.timeout(6000),
      });
      if (!gateRes.ok) return '';
      const gateHtml = await gateRes.text();
      const cfgMatch = gateHtml.match(/window\.CFG\s*=\s*(\{.*?\});/);
      if (!cfgMatch) return '';
      const cfg = JSON.parse(cfgMatch[1]);
      const playerFullUrl = new URL(vsJson.src).origin + cfg.playerUrl;

      const playerRes = await fetch(playerFullUrl, {
        headers: { 'User-Agent': USER_AGENT, Referer: vsJson.src },
        signal: AbortSignal.timeout(6000),
      });
      if (!playerRes.ok) return '';
      const playerHtml = await playerRes.text();
      const match = playerHtml.match(/["']apiToken["']\s*:\s*["']([^"']+)["']/);
      if (match && match[1]) {
        instanceApiToken = { token: match[1], exp: Date.now() + 50000 };
        return match[1];
      }
    } catch {}
    return '';
  })().finally(() => {
    instanceApiTokenPromise = null;
  });

  return instanceApiTokenPromise;
}

async function getHostToken(
  origin: string,
  fallbackReferer: string,
  apiToken?: string
): Promise<{ token: string; referer: string }> {
  const cached = tokenCache.get(origin);
  if (cached && Date.now() - cached.timestamp < TOKEN_TTL_MS) {
    return { token: cached.token, referer: cached.referer };
  }

  if (tokenPromiseCache.has(origin)) {
    return tokenPromiseCache.get(origin)!;
  }

  const p = (async () => {
    try {
      const activeReferer = fallbackReferer || DEFAULT_REFERER;
      let activeApiToken = apiToken;

      let res = activeApiToken ? await fetch(`${origin}/generate.php?api_token=${encodeURIComponent(activeApiToken)}`, {
        headers: { 'User-Agent': USER_AGENT, Referer: activeReferer },
        signal: AbortSignal.timeout(5000),
      }).catch(() => null) : null;

      // If the incoming apiToken failed or was missing, mint one for THIS Lambda's specific outbound IP!
      if (!res || !res.ok) {
        const localTok = await getOrMintInstanceApiToken();
        if (localTok) {
          activeApiToken = localTok;
          res = await fetch(`${origin}/generate.php?api_token=${encodeURIComponent(activeApiToken)}`, {
            headers: { 'User-Agent': USER_AGENT, Referer: activeReferer },
            signal: AbortSignal.timeout(5000),
          }).catch(() => null);
        }
      }

      if (res && res.ok) {
        const token = (await res.text()).trim();
        if (token && token.length > 20 && !token.includes('<')) {
          tokenCache.set(origin, { token, referer: activeReferer, timestamp: Date.now() });
          return { token, referer: activeReferer };
        }
      }
    } catch {}
    return { token: '', referer: fallbackReferer || DEFAULT_REFERER };
  })().finally(() => {
    tokenPromiseCache.delete(origin);
  });

  tokenPromiseCache.set(origin, p);
  return p;
}

function applyFreshToken(rawUrl: string, token: string): string {
  if (!token) return rawUrl;
  try {
    const u = new URL(rawUrl);
    u.searchParams.set('token', token);
    return u.toString();
  } catch {
    const encoded = encodeURIComponent(token);
    if (rawUrl.includes('token=')) {
      return rawUrl.replace(/token=[^&#]+/, `token=${encoded}`);
    }
    return rawUrl + (rawUrl.includes('?') ? '&' : '?') + 'token=' + encoded;
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const { url: rawTargetUrl, referer, api_token: rawApiToken } = req.query || {};
    const apiToken = typeof rawApiToken === 'string' ? rawApiToken : undefined;

    if (!rawTargetUrl || typeof rawTargetUrl !== 'string') {
      return res.status(400).end('Missing url parameter');
    }

    let targetUrl = rawTargetUrl;
    const origin = new URL(targetUrl).origin;
    const needsHostToken = targetUrl.includes('/pl/') || targetUrl.includes('/content/');
    let activeReferer = targetUrl.includes('opensubtitles.org')
      ? 'https://www.opensubtitles.org/'
      : String(referer || DEFAULT_REFERER);

    // Preemptively stamp this instance's cached IP-bound token if available (avoids 403 round-trip)
    const cachedInstanceTok = tokenCache.get(origin);
    if (needsHostToken && cachedInstanceTok && Date.now() - cachedInstanceTok.timestamp < TOKEN_TTL_MS) {
      targetUrl = applyFreshToken(targetUrl, cachedInstanceTok.token);
      activeReferer = cachedInstanceTok.referer || activeReferer;
    } else if (needsHostToken && !targetUrl.includes('token=')) {
      const fresh = await getHostToken(origin, activeReferer, apiToken);
      if (fresh.token) {
        targetUrl = applyFreshToken(targetUrl, fresh.token);
        activeReferer = fresh.referer || activeReferer;
      }
    }

    const buildUpstreamHeaders = (ref: string) => {
      const h: Record<string, string> = {
        'User-Agent': targetUrl.includes('opensubtitles.org') ? 'Cinestream v1.6.2' : USER_AGENT,
        Referer: ref,
      };
      if (ref.includes('vixsrc.to')) {
        h['Origin'] = 'https://vixsrc.to';
      }
      if (req.headers?.range) {
        h['Range'] = String(req.headers.range);
      }
      return h;
    };

    let upstream = await fetch(targetUrl, {
      headers: buildUpstreamHeaders(activeReferer),
      signal: AbortSignal.timeout(20000),
    });

    // Auto-heal on 401/403 Forbidden (e.g. token belonged to a different Lambda NAT IP or expired)
    if ((upstream.status === 403 || upstream.status === 401) && (needsHostToken || targetUrl.includes('token='))) {
      tokenCache.delete(origin);
      const forced = await getHostToken(origin, activeReferer, apiToken);
      if (forced.token) {
        targetUrl = applyFreshToken(targetUrl, forced.token);
        activeReferer = forced.referer || activeReferer;
        upstream = await fetch(targetUrl, {
          headers: buildUpstreamHeaders(activeReferer),
          signal: AbortSignal.timeout(20000),
        });
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end(`Upstream returned HTTP ${upstream.status}`);
    }

    // If upstream succeeded with an incoming token when cache was cold, remember it for this instance
    if (needsHostToken && !tokenCache.has(origin)) {
      try {
        const validTok = new URL(targetUrl).searchParams.get('token');
        if (validTok && validTok.length > 20) {
          tokenCache.set(origin, { token: validTok, referer: activeReferer, timestamp: Date.now() });
        }
      } catch {}
    }

    const contentType = upstream.headers.get('content-type') || '';
    const lowerCt = contentType.toLowerCase();
    const isM3u8 =
      lowerCt.includes('mpegurl') ||
      targetUrl.includes('.m3u8') ||
      targetUrl.includes('vixsrc.to/playlist/');
    const isEncryptionKey = targetUrl.includes('.key');
    const isVideoChunk =
      !isEncryptionKey &&
      (targetUrl.includes('/content/') ||
        targetUrl.includes('page-') ||
        targetUrl.includes('.ts') ||
        targetUrl.includes('.m4s'));
    const isSubtitle = !isVideoChunk && !isEncryptionKey && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

    if (isM3u8) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        return res.status(502).end('Upstream stream playlist invalid or returned error page');
      }
      const baseUrl = new URL(targetUrl);
      const isVixsrc = baseUrl.hostname.endsWith('vixsrc.to');
      const inheritedToken = baseUrl.searchParams.get('token') || '';
      const propagateChildUrl = (rawChild: string) => {
        let absolute = new URL(rawChild, baseUrl).toString();
        if (isVixsrc) {
          const childHost = new URL(absolute).hostname;
          // Browser-Direct Zero-Proxy Segments: CORS-enabled segment CDNs stream straight to Hls.js (0 GB proxy usage!)
          if (!childHost.endsWith('vixsrc.to')) {
            return absolute;
          }
          let u = `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(activeReferer)}`;
          if (apiToken) u += `&api_token=${encodeURIComponent(apiToken)}`;
          return u;
        }
        if (inheritedToken && !absolute.includes('token=')) {
          absolute = applyFreshToken(absolute, inheritedToken);
        }
        let u = `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(activeReferer)}`;
        if (apiToken) u += `&api_token=${encodeURIComponent(apiToken)}`;
        return u;
      };
      const lines = text.split('\n');

      const rewritten = lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            if (trimmed.includes('URI="')) {
              return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
                return `URI="${propagateChildUrl(uri)}"`;
              });
            }
            return line;
          }
          return propagateChildUrl(trimmed);
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(upstream.status).send(rewritten);
    } else if (isSubtitle) {
      const text = await upstream.text();
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400, immutable');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=86400, immutable');
      res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=86400, immutable');
      return res.status(upstream.status).send(text);
    } else {
      // Binary key or video chunk (.key, .ts, page-*.html, audio, video/mp2t)
      const forceMpegTs = !isEncryptionKey && (targetUrl.includes('page-') || targetUrl.includes('.ts'));
      res.setHeader(
        'Content-Type',
        isEncryptionKey ? 'application/octet-stream' : forceMpegTs ? 'video/mp2t' : contentType || 'video/mp2t'
      );
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400, immutable');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=86400, immutable');
      res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=86400, immutable');
      res.setHeader('Accept-Ranges', 'bytes');
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);

      const ab = await upstream.arrayBuffer();
      return res.status(upstream.status).send(Buffer.from(ab));
    }
  } catch (err: any) {
    return res.status(502).end(`Proxy error: ${err?.message}`);
  }
}
