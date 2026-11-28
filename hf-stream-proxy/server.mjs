import http from 'node:http';
import { Readable, pipeline } from 'node:stream';

const PORT = Number(process.env.PORT || 7860);
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_REFERER = 'https://stellarconductornexus.com/';

// Persistent per-host JWT cache (90 minutes TTL — safely below upstream 4-hour JWT exp)
const tokenCache = new Map();
const tokenPromiseCache = new Map();
const TOKEN_TTL_MS = 1000 * 60 * 90;

function isBlockedHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return (
    !h ||
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '[::1]' ||
    h === '::1' ||
    h.endsWith('.internal') ||
    h.endsWith('.local') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

function buildCorsHeaders(req) {
  const allowedCfg = String(process.env.ALLOWED_ORIGINS || '').trim();
  let allowOrigin = '*';

  if (allowedCfg && allowedCfg !== '*') {
    const reqOrigin = String(req.headers.origin || '');
    const allowedList = allowedCfg
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    allowOrigin = allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0] || '*';
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
  };
}

function getPublicOrigin(req) {
  const xfHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = xfHost || String(req.headers.host || `localhost:${PORT}`).trim();
  const xfProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isLocal =
    host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('0.0.0.0');
  const proto = xfProto || (isLocal ? 'http' : 'https');
  return `${proto}://${host}`;
}

/**
 * Mints a single-use VidSrc api_token bound to THIS server's egress IP,
 * then exchanges it at /generate.php for a reusable IP-matched upstream JWT.
 */
async function mintInstanceApiToken() {
  const seedIds = [550, 27205, 157336, 603];
  for (let attempt = 0; attempt < 2; attempt++) {
    const seedId = seedIds[(attempt + Math.floor(Math.random() * seedIds.length)) % seedIds.length];
    try {
      const vsRes = await fetch(`https://vidsrc.sh/vs_src.php?type=movie&id=${seedId}`, {
        headers: {
          'User-Agent': USER_AGENT,
          Referer: `https://vidsrc.sh/embed/movie/${seedId}`,
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!vsRes.ok) continue;
      const vsJson = await vsRes.json();
      if (!vsJson?.src) continue;

      const playerSrcUrl = vsJson.src;
      const playerOrigin = new URL(playerSrcUrl).origin;

      const innerRes = await fetch(playerSrcUrl, {
        headers: { 'User-Agent': USER_AGENT, Referer: 'https://vidsrc.sh/' },
        signal: AbortSignal.timeout(6000),
      });
      if (!innerRes.ok) continue;
      const innerHtml = await innerRes.text();
      const cfgMatch = innerHtml.match(/window\.CFG\s*=\s*(\{.*?\});/);
      if (!cfgMatch) continue;
      const cfg = JSON.parse(cfgMatch[1]);
      if (!cfg?.playerUrl) continue;

      const playerRes = await fetch(playerOrigin + cfg.playerUrl, {
        headers: { 'User-Agent': USER_AGENT, Referer: playerSrcUrl },
        signal: AbortSignal.timeout(6000),
      });
      if (!playerRes.ok) continue;
      const playerHtml = await playerRes.text();
      const tokenMatch = playerHtml.match(/"apiToken"\s*:\s*"([^"]+)"/);
      if (tokenMatch && tokenMatch[1]) {
        return { apiToken: tokenMatch[1], playerReferer: `${playerOrigin}/` };
      }

      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 2200));
      }
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }
  }
  return null;
}

async function getHostToken(origin, fallbackReferer) {
  const cached = tokenCache.get(origin);
  if (cached && Date.now() - cached.timestamp < TOKEN_TTL_MS) {
    return { token: cached.token, referer: cached.referer };
  }

  if (tokenPromiseCache.has(origin)) {
    return tokenPromiseCache.get(origin);
  }

  const p = (async () => {
    try {
      const minted = await mintInstanceApiToken();
      const activeReferer = minted?.playerReferer || fallbackReferer || DEFAULT_REFERER;
      const generateUrl = minted?.apiToken
        ? `${origin}/generate.php?api_token=${encodeURIComponent(minted.apiToken)}`
        : `${origin}/generate.php`;

      const res = await fetch(generateUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          Referer: activeReferer,
        },
        signal: AbortSignal.timeout(6000),
      });

      if (res.ok) {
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

function applyFreshToken(rawUrl, token) {
  if (!token) return rawUrl;
  const encoded = encodeURIComponent(token);
  if (rawUrl.includes('token=')) {
    return rawUrl.replace(/token=[^&#]+/, `token=${encoded}`);
  }
  return rawUrl + (rawUrl.includes('?') ? '&' : '?') + `token=${encoded}`;
}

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

const server = http.createServer(async (req, res) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const publicOrigin = getPublicOrigin(req);
  let reqUrl;
  try {
    reqUrl = new URL(req.url || '/', publicOrigin);
  } catch {
    res.writeHead(400, corsHeaders);
    res.end('Bad Request');
    return;
  }

  const rawTargetUrl = reqUrl.searchParams.get('url');
  const refererParam = reqUrl.searchParams.get('referer');

  // Health check endpoint (compatible with Cinestream resolveActiveStreamProxyConfig)
  if (!rawTargetUrl) {
    res.writeHead(200, {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        ok: true,
        service: 'Cinestream Media Adapter',
        status: 'ready',
      })
    );
    return;
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(rawTargetUrl);
  } catch {
    res.writeHead(400, corsHeaders);
    res.end('Invalid target URL');
    return;
  }

  if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
    res.writeHead(400, corsHeaders);
    res.end('Unsupported protocol');
    return;
  }

  if (isBlockedHost(parsedTarget.hostname)) {
    res.writeHead(403, corsHeaders);
    res.end('Blocked host');
    return;
  }

  const clientAbort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientAbort.abort();
    }
  });

  try {
    let targetUrl = rawTargetUrl;
    const origin = parsedTarget.origin;
    const needsHostToken = targetUrl.includes('/pl/') || targetUrl.includes('/content/');
    let activeReferer = String(refererParam || DEFAULT_REFERER);

    // Preemptively stamp this server's cached IP-bound JWT
    const cachedTok = tokenCache.get(origin);
    if (needsHostToken && cachedTok && Date.now() - cachedTok.timestamp < TOKEN_TTL_MS) {
      targetUrl = applyFreshToken(targetUrl, cachedTok.token);
      activeReferer = cachedTok.referer || activeReferer;
    } else if (needsHostToken) {
      const fresh = await getHostToken(origin, activeReferer);
      if (fresh.token) {
        targetUrl = applyFreshToken(targetUrl, fresh.token);
        activeReferer = fresh.referer || activeReferer;
      }
    }

    const buildUpstreamHeaders = (ref) => {
      const h = {
        'User-Agent': USER_AGENT,
        Referer: ref,
      };
      if (req.headers.range) {
        h['Range'] = String(req.headers.range);
      }
      return h;
    };

    let upstream = await fetch(targetUrl, {
      method: req.method,
      headers: buildUpstreamHeaders(activeReferer),
      redirect: 'follow',
      signal: AbortSignal.any([clientAbort.signal, AbortSignal.timeout(25000)]),
    });

    // Auto-heal on 401/403 (e.g. token expired or container NAT IP changed)
    if (
      (upstream.status === 403 || upstream.status === 401) &&
      (needsHostToken || targetUrl.includes('token='))
    ) {
      tokenCache.delete(origin);
      const forced = await getHostToken(origin, activeReferer);
      if (forced.token) {
        targetUrl = applyFreshToken(targetUrl, forced.token);
        activeReferer = forced.referer || activeReferer;
        upstream = await fetch(targetUrl, {
          method: req.method,
          headers: buildUpstreamHeaders(activeReferer),
          redirect: 'follow',
          signal: AbortSignal.any([clientAbort.signal, AbortSignal.timeout(25000)]),
        });
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      res.writeHead(upstream.status, {
        ...corsHeaders,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end(`Upstream returned HTTP ${upstream.status}`);
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    const isM3u8 = contentType.includes('mpegurl') || targetUrl.includes('.m3u8');
    const isVideoChunk =
      targetUrl.includes('/content/') ||
      targetUrl.includes('page-') ||
      targetUrl.includes('.ts') ||
      targetUrl.includes('.m4s');
    const isSubtitle = !isVideoChunk && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

    if (isM3u8) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        res.writeHead(502, corsHeaders);
        res.end('Upstream stream playlist invalid');
        return;
      }

      const baseUrl = new URL(targetUrl);
      const baseOrigin = baseUrl.origin;
      const lastSlash = baseUrl.pathname.lastIndexOf('/');
      const baseDir = baseOrigin + (lastSlash >= 0 ? baseUrl.pathname.slice(0, lastSlash + 1) : '/');
      const inheritedToken = baseUrl.searchParams.get('token') || '';
      const proxyPrefix = `${publicOrigin}/api/stream/proxy?url=`;
      const refererSuffix = `&referer=${encodeURIComponent(activeReferer)}`;

      const propagateChildUrl = (rawChild) => {
        let absolute = resolveFastUrl(rawChild, baseOrigin, baseDir);
        if (inheritedToken && !absolute.includes('token=')) {
          absolute = applyFreshToken(absolute, inheritedToken);
        }
        return `${proxyPrefix}${encodeURIComponent(absolute)}${refererSuffix}`;
      };

      const rewritten = text
        .split('\n')
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            if (trimmed.includes('URI="')) {
              return line.replace(/URI="([^"]+)"/g, (_m, uri) => `URI="${propagateChildUrl(uri)}"`);
            }
            return line;
          }
          return propagateChildUrl(trimmed);
        })
        .join('\n');

      res.writeHead(200, {
        ...corsHeaders,
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : rewritten);
      return;
    }

    if (isSubtitle) {
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        ...corsHeaders,
        'Content-Type': 'text/vtt; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, immutable',
      });
      res.end(req.method === 'HEAD' ? undefined : text);
      return;
    }

    // Zero-copy binary streaming for video segments (.ts, page-*.html, .m4s, audio, subtitles)
    const forceMpegTs = targetUrl.includes('page-') || targetUrl.includes('.ts');
    const outHeaders = {
      ...corsHeaders,
      'Content-Type': forceMpegTs ? 'video/mp2t' : contentType || 'video/mp2t',
      'Cache-Control': 'public, max-age=86400, immutable',
      'Accept-Ranges': 'bytes',
    };

    const cl = upstream.headers.get('content-length');
    if (cl) outHeaders['Content-Length'] = cl;
    const cr = upstream.headers.get('content-range');
    if (cr) outHeaders['Content-Range'] = cr;

    res.writeHead(upstream.status, outHeaders);

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    pipeline(Readable.fromWeb(upstream.body), res, () => {});
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502, { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Adapter error: ${err?.message || 'Unknown error'}`);
    } else if (!res.writableEnded) {
      res.destroy();
    }
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Cinestream Media Adapter listening on 0.0.0.0:${PORT}`);
});
