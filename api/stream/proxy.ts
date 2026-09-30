// @ts-nocheck
import { Buffer } from 'node:buffer';

// Per-instance token cache (2 hours TTL, matching upstream JWT exp) to avoid hitting generate.php on every segment
const tokenCache = new Map<string, { token: string; timestamp: number }>();
const tokenPromiseCache = new Map<string, Promise<string>>();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

async function getHostToken(origin: string): Promise<string> {
  const cached = tokenCache.get(origin);
  if (cached && Date.now() - cached.timestamp < TOKEN_TTL_MS) {
    return cached.token;
  }

  if (tokenPromiseCache.has(origin)) {
    return tokenPromiseCache.get(origin)!;
  }

  const p = (async () => {
    try {
      const res = await fetch(`${origin}/generate.php`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': 'https://cloudorchestranova.com/'
        },
        signal: AbortSignal.timeout(5000)
      });
      if (res.ok) {
        const token = (await res.text()).trim();
        if (token && token.length > 20) {
          tokenCache.set(origin, { token, timestamp: Date.now() });
          return token;
        }
      }
    } catch {}
    return '';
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
    if (rawUrl.includes('token=')) {
      return rawUrl.replace(/token=[^&]+/, `token=${token}`);
    }
    return rawUrl + (rawUrl.includes('?') ? '&' : '?') + 'token=' + token;
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const { url: rawTargetUrl, referer } = req.query || {};

    if (!rawTargetUrl || typeof rawTargetUrl !== 'string') {
      return res.status(400).end('Missing url parameter');
    }

    let targetUrl = rawTargetUrl;
    const lowerUrl = targetUrl.toLowerCase();
    const AD_DOMAINS = [
      'adkeeper', 'popcash', 'exoclick', 'propellerads', 'onclickads',
      'bet365', 'casino', 'slot', 'gacor', 'adnxs', 'doubleclick',
      'syndication', 'adsterra', 'monetag', 'hilltopads', 'trafficjunky',
      'histats', 'whos.amung.us'
    ];
    if (AD_DOMAINS.some((ad) => lowerUrl.includes(ad))) {
      return res.status(204).end();
    }

    const origin = new URL(targetUrl).origin;

    // Refresh token with this Lambda instance's exact IP if target uses tokens
    if (targetUrl.includes('token=') || targetUrl.includes('/pl/') || targetUrl.includes('/content/')) {
      const freshToken = await getHostToken(origin);
      if (freshToken) {
        targetUrl = applyFreshToken(targetUrl, freshToken);
      }
    }

    let upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Referer: String(referer || 'https://cloudorchestranova.com/')
      },
      signal: AbortSignal.timeout(20000)
    });

    // Auto-heal on 403 Forbidden: force refresh token and retry once
    if (upstream.status === 403 && (targetUrl.includes('/pl/') || targetUrl.includes('/content/') || targetUrl.includes('token='))) {
      tokenCache.delete(origin);
      const forcedToken = await getHostToken(origin);
      if (forcedToken) {
        targetUrl = applyFreshToken(targetUrl, forcedToken);
        upstream = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Referer: String(referer || 'https://cloudorchestranova.com/')
          },
          signal: AbortSignal.timeout(20000)
        });
      }
    }

    if (!upstream.ok) {
      return res.status(upstream.status).end(`Upstream returned HTTP ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || '';
    const isM3u8 = contentType.includes('mpegurl') || targetUrl.includes('.m3u8');
    const isVideoChunk = targetUrl.includes('/content/') || targetUrl.includes('page-') || targetUrl.includes('.ts') || targetUrl.includes('.m4s');
    const isSubtitle = !isVideoChunk && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

    if (isM3u8) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        return res.status(502).end('Upstream stream playlist invalid or returned error page');
      }
      const baseUrl = new URL(targetUrl);
      const lines = text.split('\n');

      const rewritten = lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            if (trimmed.includes('URI="')) {
              return line.replace(/URI="([^"]+)"/, (_match, uri) => {
                const absolute = new URL(uri, baseUrl).toString();
                return `URI="/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(String(referer || 'https://cloudorchestranova.com/'))}"`;
              });
            }
            return line;
          }
          const absolute = new URL(trimmed, baseUrl).toString();
          return `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(String(referer || 'https://cloudorchestranova.com/'))}`;
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-cache');
      return res.status(upstream.status).send(rewritten);
    } else if (isSubtitle) {
      const text = await upstream.text();
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(upstream.status).send(text);
    } else {
      // Binary video chunk (.ts, page-*.html, audio, video/mp2t)
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.setHeader('Accept-Ranges', 'bytes');
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const ab = await upstream.arrayBuffer();
      return res.status(upstream.status).send(Buffer.from(ab));
    }
  } catch (err: any) {
    return res.status(502).end(`Proxy error: ${err?.message}`);
  }
}
