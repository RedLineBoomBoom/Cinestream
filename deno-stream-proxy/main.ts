/**
 * Cinestream Media Adapter — Deno Deploy (100% Gratis, Tanpa Kartu Kredit, Jaringan GCP Non-Cloudflare)
 *
 * Cara Deploy di Deno Deploy (Hanya 1 File, Copy-Paste di Browser):
 * 1. Buka https://console.deno.com (login gratis pakai akun GitHub atau Google)
 * 2. Klik tombol "New Playground"
 * 3. Hapus seluruh kode bawaan di file main.ts, lalu paste seluruh isi file ini
 * 4. Klik tombol "Save & Deploy" di kanan atas
 * 5. Salin URL yang muncul (contoh: https://nama-project.deno.dev) dan kirimkan ke chat!
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_REFERER = 'https://stellarconductornexus.com/';

interface CachedToken {
  token: string;
  referer: string;
  timestamp: number;
}

interface MintedToken {
  apiToken: string;
  playerReferer: string;
}

// Per-isolate IP-bound JWT cache (90 minutes TTL — safely below upstream 4-hour JWT exp)
const tokenCache = new Map<string, CachedToken>();
const tokenPromiseCache = new Map<string, Promise<{ token: string; referer: string }>>();
const TOKEN_TTL_MS = 1000 * 60 * 90;

function getAllowedOriginsEnv(): string {
  try {
    const denoGlobal = (globalThis as { Deno?: { env?: { get(key: string): string | undefined } } }).Deno;
    return (denoGlobal?.env?.get('ALLOWED_ORIGINS') || '').trim();
  } catch {
    return '';
  }
}

function buildCorsHeaders(request: Request): Record<string, string> {
  const allowedCfg = getAllowedOriginsEnv();
  let allowOrigin = '*';

  if (allowedCfg && allowedCfg !== '*') {
    const reqOrigin = request.headers.get('Origin') || '';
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

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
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

async function mintInstanceApiToken(): Promise<MintedToken | null> {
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
      const vsJson = (await vsRes.json()) as { src?: string };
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
      const cfg = JSON.parse(cfgMatch[1]) as { playerUrl?: string };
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

async function getHostToken(
  origin: string,
  fallbackReferer: string
): Promise<{ token: string; referer: string }> {
  const cached = tokenCache.get(origin);
  if (cached && Date.now() - cached.timestamp < TOKEN_TTL_MS) {
    return { token: cached.token, referer: cached.referer };
  }

  const inFlight = tokenPromiseCache.get(origin);
  if (inFlight) {
    return inFlight;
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
    } catch {
      // Ignore transient network timeout
    }
    return { token: '', referer: fallbackReferer || DEFAULT_REFERER };
  })().finally(() => {
    tokenPromiseCache.delete(origin);
  });

  tokenPromiseCache.set(origin, p);
  return p;
}

function applyFreshToken(rawUrl: string, token: string): string {
  if (!token) return rawUrl;
  const encoded = encodeURIComponent(token);
  if (rawUrl.includes('token=')) {
    return rawUrl.replace(/token=[^&#]+/, `token=${encoded}`);
  }
  return rawUrl + (rawUrl.includes('?') ? '&' : '?') + `token=${encoded}`;
}

function resolveFastUrl(rel: string, baseOrigin: string, baseDir: string): string {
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

async function handleRequest(request: Request): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const xfProto = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const isLocal =
    reqUrl.hostname === 'localhost' ||
    reqUrl.hostname === '127.0.0.1' ||
    reqUrl.hostname === '0.0.0.0';
  const publicProto = xfProto || (isLocal ? reqUrl.protocol.replace(':', '') : 'https');
  const publicOrigin = `${publicProto}://${reqUrl.host}`;

  const rawTargetUrl = reqUrl.searchParams.get('url');
  const refererParam = reqUrl.searchParams.get('referer');

  // Health check endpoint (compatible with Cinestream resolveActiveStreamProxyConfig)
  if (!rawTargetUrl) {
    return new Response(
      JSON.stringify({
        ok: true,
        service: 'Cinestream Media Adapter (Deno Edge)',
        status: 'ready',
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  let parsedTarget: URL;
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
    let activeReferer = refererParam || DEFAULT_REFERER;

    // Stamp this edge node's IP-bound JWT onto upstream URL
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

    const buildUpstreamHeaders = (ref: string): Record<string, string> => {
      const h: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Referer: ref,
      };
      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) {
        h['Range'] = rangeHeader;
      }
      return h;
    };

    let upstream = await fetch(targetUrl, {
      method: request.method,
      headers: buildUpstreamHeaders(activeReferer),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });

    // Auto-heal on 401/403 (e.g. token expired or isolate IP rotated)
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
          method: request.method,
          headers: buildUpstreamHeaders(activeReferer),
          redirect: 'follow',
          signal: AbortSignal.timeout(25000),
        });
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
    const isVideoChunk =
      targetUrl.includes('/content/') ||
      targetUrl.includes('page-') ||
      targetUrl.includes('.ts') ||
      targetUrl.includes('.m4s');
    const isSubtitle = !isVideoChunk && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

    if (isM3u8) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        return new Response('Upstream stream playlist invalid', {
          status: 502,
          headers: corsHeaders,
        });
      }

      const finalUrl = new URL(targetUrl);
      const baseOrigin = finalUrl.origin;
      const lastSlash = finalUrl.pathname.lastIndexOf('/');
      const baseDir = baseOrigin + (lastSlash >= 0 ? finalUrl.pathname.slice(0, lastSlash + 1) : '/');
      const inheritedToken = finalUrl.searchParams.get('token') || '';
      const proxyPrefix = `${publicOrigin}/api/stream/proxy?url=`;
      const refererSuffix = `&referer=${encodeURIComponent(activeReferer)}`;

      const propagateChildUrl = (rawChild: string): string => {
        let abs = resolveFastUrl(rawChild, baseOrigin, baseDir);
        if (inheritedToken && !abs.includes('token=')) {
          abs = applyFreshToken(abs, inheritedToken);
        }
        return `${proxyPrefix}${encodeURIComponent(abs)}${refererSuffix}`;
      };

      const lines = text.split('\n');
      const out = new Array<string>(lines.length);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) {
          out[i] = line;
          continue;
        }
        if (trimmed.charCodeAt(0) === 35 /* '#' */) {
          if (trimmed.includes('URI="')) {
            out[i] = line.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${propagateChildUrl(uri)}"`);
          } else {
            out[i] = line;
          }
          continue;
        }
        out[i] = propagateChildUrl(trimmed);
      }

      return new Response(request.method === 'HEAD' ? null : out.join('\n'), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (isSubtitle) {
      return new Response(request.method === 'HEAD' ? null : upstream.body, {
        status: upstream.status,
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/vtt; charset=utf-8',
          'Cache-Control': 'public, max-age=86400, immutable',
        },
      });
    }

    // Zero-copy binary streaming for video segments (.ts, page-*.html, .m4s, audio, subtitles)
    const forceMpegTs = targetUrl.includes('page-') || targetUrl.includes('.ts');
    const respHeaders = new Headers(corsHeaders);
    respHeaders.set('Content-Type', forceMpegTs ? 'video/mp2t' : contentType || 'video/mp2t');
    respHeaders.set('Cache-Control', 'public, max-age=86400, immutable');
    respHeaders.set('Accept-Ranges', 'bytes');

    const cl = upstream.headers.get('content-length');
    if (cl) respHeaders.set('Content-Length', cl);

    const cr = upstream.headers.get('content-range');
    if (cr) respHeaders.set('Content-Range', cr);

    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return new Response(`Edge Adapter error: ${msg}`, {
      status: 502,
      headers: corsHeaders,
    });
  }
}

Deno.serve(handleRequest);
