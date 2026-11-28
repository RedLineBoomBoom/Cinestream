/**
 * Cinestream Edge Video & HLS Proxy — Cloudflare Workers
 * Gratis & Unlimited Bandwidth (0 GB Vercel Fast Origin Transfer)
 *
 * Cara Deploy via Cloudflare Dashboard:
 * 1. Buka https://dash.cloudflare.com -> Compute (Workers) -> Workers & Pages -> Create -> Create Worker
 * 2. Beri nama (misal: cinestream-proxy) -> Klik Deploy -> Klik "Edit code"
 * 3. Hapus semua kode bawaan di worker.js, lalu paste seluruh isi file ini -> Klik "Deploy"
 * 4. Salin URL Worker Anda (contoh: https://cinestream-proxy.username.workers.dev)
 * 5. Masukkan ke Vercel -> Settings -> Environment Variables:
 *    Name : VITE_STREAM_PROXY_URL
 *    Value: https://cinestream-proxy.username.workers.dev
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_REFERER = 'https://stellarconductornexus.com/';

// Isolate-level token cache (90 minutes TTL — safely below upstream 4-hour JWT exp)
const tokenCache = new Map();
const tokenPromiseCache = new Map();
const TOKEN_TTL_MS = 1000 * 60 * 90;

async function mintWorkerApiToken() {
  const seedIds = [550, 27205, 157336, 603];
  for (let attempt = 0; attempt < 2; attempt++) {
    const seedId = seedIds[(attempt + Math.floor(Math.random() * seedIds.length)) % seedIds.length];
    try {
      const vsRes = await fetch(`https://vidsrc.sh/vs_src.php?type=movie&id=${seedId}`, {
        headers: {
          'User-Agent': USER_AGENT,
          Referer: `https://vidsrc.sh/embed/movie/${seedId}`,
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!vsRes.ok) continue;
      const vsJson = await vsRes.json();
      if (!vsJson || !vsJson.src) continue;

      const playerSrcUrl = vsJson.src;
      const playerOrigin = new URL(playerSrcUrl).origin;

      const innerRes = await fetch(playerSrcUrl, {
        headers: { 'User-Agent': USER_AGENT, Referer: 'https://vidsrc.sh/' },
        signal: AbortSignal.timeout(5500),
      });
      if (!innerRes.ok) continue;
      const innerHtml = await innerRes.text();
      const cfgMatch = innerHtml.match(/window\.CFG\s*=\s*(\{.*?\});/);
      if (!cfgMatch) continue;
      const cfg = JSON.parse(cfgMatch[1]);
      if (!cfg || !cfg.playerUrl) continue;

      const playerRes = await fetch(playerOrigin + cfg.playerUrl, {
        headers: { 'User-Agent': USER_AGENT, Referer: playerSrcUrl },
        signal: AbortSignal.timeout(5500),
      });
      if (!playerRes.ok) continue;
      const playerHtml = await playerRes.text();
      const tokenMatch = playerHtml.match(/"apiToken"\s*:\s*"([^"]+)"/);
      if (tokenMatch && tokenMatch[1]) {
        return { apiToken: tokenMatch[1], playerReferer: `${playerOrigin}/` };
      }
    } catch {}
  }
  return null;
}

function buildCorsHeaders(request, env) {
  const allowedCfg = (env && env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS) : '').trim();
  let allowOrigin = '*';

  if (allowedCfg && allowedCfg !== '*') {
    const reqOrigin = request.headers.get('Origin') || '';
    const allowedList = allowedCfg.split(',').map((s) => s.trim()).filter(Boolean);
    allowOrigin = allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0] || '*';
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
  };
}

function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '[::1]' ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

async function getHostToken(origin) {
  const cached = tokenCache.get(origin);
  if (cached && Date.now() - cached.timestamp < TOKEN_TTL_MS) {
    return cached.token;
  }

  if (tokenPromiseCache.has(origin)) {
    return tokenPromiseCache.get(origin);
  }

  const p = (async () => {
    try {
      const minted = await mintWorkerApiToken();
      const activeReferer = (minted && minted.playerReferer) || DEFAULT_REFERER;
      const generateUrl =
        minted && minted.apiToken
          ? `${origin}/generate.php?api_token=${encodeURIComponent(minted.apiToken)}`
          : `${origin}/generate.php`;
      const res = await fetch(generateUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          Referer: activeReferer,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const token = (await res.text()).trim();
        if (token && token.length > 20 && !token.includes('<')) {
          tokenCache.set(origin, { token, timestamp: Date.now() });
          return token;
        }
      }
    } catch {
      // Ignore network timeout and allow request to proceed
    }
    return '';
  })().finally(() => {
    tokenPromiseCache.delete(origin);
  });

  tokenPromiseCache.set(origin, p);
  return p;
}

function applyFreshToken(rawUrl, token) {
  if (!token) return rawUrl;
  const encoded = encodeURIComponent(token);
  if (rawUrl.includes('token=')) {
    return rawUrl.replace(/token=[^&#]+/, `token=${encoded}`);
  }
  return rawUrl + (rawUrl.includes('?') ? '&' : '?') + `token=${encoded}`;
}

// Ultra-fast URL resolution (<0.5ms for 2,500+ playlist lines, safely under Cloudflare Free 10ms CPU limit)
function resolveFastUrl(rel, baseOrigin, baseDir) {
  if (rel.startsWith('https://') || rel.startsWith('http://')) return rel;
  if (rel.startsWith('//')) return 'https:' + rel;
  if (rel.startsWith('/')) return baseOrigin + rel;
  if (rel.includes('..')) {
    try {
      return new URL(rel, baseDir).toString();
    } catch {
      return baseDir + rel;
    }
  }
  if (rel.startsWith('./')) return baseDir + rel.slice(2);
  return baseDir + rel;
}

export default {
  async fetch(request, env) {
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    const reqUrl = new URL(request.url);
    const rawTargetUrl = reqUrl.searchParams.get('url');
    const referer = reqUrl.searchParams.get('referer') || DEFAULT_REFERER;

    // Health check endpoint when opened directly in browser
    if (!rawTargetUrl) {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'Cinestream Edge Stream Proxy (Cloudflare Workers)',
          status: 'ready',
          usage: `${reqUrl.origin}/api/stream/proxy?url=<encoded_stream_url>`,
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
          },
        }
      );
    }

    let parsedTarget;
    try {
      parsedTarget = new URL(rawTargetUrl);
    } catch {
      return new Response('Invalid target URL', { status: 400, headers: corsHeaders });
    }

    if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
      return new Response('Unsupported protocol', { status: 400, headers: corsHeaders });
    }

    if (isBlockedHost(parsedTarget.hostname)) {
      return new Response('Blocked host', { status: 403, headers: corsHeaders });
    }

    try {
      let targetUrl = rawTargetUrl;
      const origin = parsedTarget.origin;
      const needsHostToken = targetUrl.includes('/pl/') || targetUrl.includes('/content/');

      // Upstream JWT tokens are bound to the requester's IP CIDR (`ip_cidr`).
      // Always ensure the URL carries a token generated by THIS Cloudflare Worker's IP,
      // replacing any token that may have been generated by Vercel's resolver IP.
      if (needsHostToken) {
        const workerToken = await getHostToken(origin);
        if (workerToken && !targetUrl.includes(encodeURIComponent(workerToken)) && !targetUrl.includes(workerToken)) {
          targetUrl = applyFreshToken(targetUrl, workerToken);
        }
      }

      const isVideoChunk =
        targetUrl.includes('/content/') ||
        targetUrl.includes('page-') ||
        targetUrl.includes('.ts') ||
        targetUrl.includes('.m4s');

      // Strip browser Origin header so upstream CDN never triggers 403 anti-hotlink
      const upstreamReqHeaders = {
        'User-Agent': USER_AGENT,
        Referer: referer,
      };
      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) {
        upstreamReqHeaders['Range'] = rangeHeader;
      }

      const isCfWorkers = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
      const fetchOptions = {
        method: request.method,
        headers: upstreamReqHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
        ...(isCfWorkers && isVideoChunk
          ? {
              cf: {
                cacheEverything: true,
                cacheTtlByStatus: { '200-299': 3600, '400-599': 0 },
              },
            }
          : {}),
      };

      let upstream = await fetch(targetUrl, fetchOptions);

      // Auto-heal on 403 Forbidden (e.g. token expired or PoP IP rotated): force refresh token & retry once
      if (upstream.status === 403 && (needsHostToken || targetUrl.includes('token='))) {
        tokenCache.delete(origin);
        const forcedToken = await getHostToken(origin);
        if (forcedToken) {
          targetUrl = applyFreshToken(targetUrl, forcedToken);
          upstream = await fetch(targetUrl, fetchOptions);
        }
      }

      if (!upstream.ok && upstream.status !== 206) {
        return new Response(`Upstream returned HTTP ${upstream.status}`, {
          status: upstream.status,
          headers: corsHeaders,
        });
      }

      const contentType = upstream.headers.get('content-type') || '';
      const isM3u8 = contentType.includes('mpegurl') || targetUrl.includes('.m3u8');
      const isSubtitle = !isVideoChunk && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

      if (isM3u8) {
        const text = await upstream.text();
        if (!text.includes('#EXTM3U')) {
          return new Response('Upstream stream playlist invalid or returned error page', {
            status: 502,
            headers: corsHeaders,
          });
        }

        // Pre-compute base paths once outside the loop for <1ms CPU execution
        const finalUrl = new URL(targetUrl);
        const baseOrigin = finalUrl.origin;
        const lastSlash = finalUrl.pathname.lastIndexOf('/');
        const baseDir = baseOrigin + (lastSlash >= 0 ? finalUrl.pathname.slice(0, lastSlash + 1) : '/');
        const proxyPrefix = `${reqUrl.origin}/api/stream/proxy?url=`;
        const refererSuffix = `&referer=${encodeURIComponent(referer)}`;

        const lines = text.split('\n');
        const out = new Array(lines.length);

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const trimmed = line.trim();
          if (!trimmed) {
            out[i] = line;
            continue;
          }
          if (trimmed.charCodeAt(0) === 35 /* '#' */) {
            if (trimmed.includes('URI="')) {
              out[i] = line.replace(/URI="([^"]+)"/g, (_m, uri) => {
                const abs = resolveFastUrl(uri, baseOrigin, baseDir);
                return `URI="${proxyPrefix}${encodeURIComponent(abs)}${refererSuffix}"`;
              });
            } else {
              out[i] = line;
            }
            continue;
          }
          const abs = resolveFastUrl(trimmed, baseOrigin, baseDir);
          out[i] = `${proxyPrefix}${encodeURIComponent(abs)}${refererSuffix}`;
        }

        return new Response(out.join('\n'), {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Cache-Control': 'public, max-age=120, s-maxage=600',
          },
        });
      }

      if (isSubtitle) {
        return new Response(upstream.body, {
          status: upstream.status,
          headers: {
            ...corsHeaders,
            'Content-Type': 'text/vtt; charset=utf-8',
            'Cache-Control': 'public, max-age=86400, s-maxage=86400, immutable',
          },
        });
      }

      // Zero-copy binary streaming for video chunks (.ts, page-*.html, .m4s, init.mp4, audio)
      const forceMpegTs = targetUrl.includes('page-') || targetUrl.includes('.ts');
      const resolvedContentType = forceMpegTs ? 'video/mp2t' : contentType || 'video/mp2t';

      const respHeaders = new Headers(corsHeaders);
      respHeaders.set('Content-Type', resolvedContentType);
      respHeaders.set('Cache-Control', 'public, max-age=86400, s-maxage=86400, immutable');
      respHeaders.set('Accept-Ranges', 'bytes');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) respHeaders.set('Content-Length', contentLength);

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) respHeaders.set('Content-Range', contentRange);

      return new Response(upstream.body, {
        status: upstream.status,
        headers: respHeaders,
      });
    } catch (err) {
      return new Response(`Edge Proxy error: ${err && err.message ? err.message : 'Unknown error'}`, {
        status: 502,
        headers: corsHeaders,
      });
    }
  },
};
