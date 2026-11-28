// @ts-nocheck
import { Buffer } from 'node:buffer';
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';

export const maxDuration = 30;

function b64ToUint8(s: string): Uint8Array {
  const buf = Buffer.from(s, 'base64');
  return new Uint8Array(buf);
}

// In-memory cache for compiled WASM modules and decrypted streams (2 hours TTL)
const wasmModuleCache = new Map<string, Promise<WebAssembly.Module>>();
const streamCache = new Map<string, { data: any; timestamp: number; ttl?: number }>();
const inFlightResolveCache = new Map<string, Promise<any>>();
const CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutes fresh cache to prevent stale tokens
const FALLBACK_CACHE_TTL_MS = 1000 * 60 * 20; // 20 minutes when local proxy fallback is active

// Host-level token cache strictly isolated per storage origin (2 hours TTL, matching upstream JWT validity)
const hostTokenCache = new Map<string, { token: string; exp: number }>();
const TOKEN_CACHE_TTL = 1000 * 60 * 60 * 2; // 2 hours

const externalWorkerReadyCache = new Map<string, { ready: boolean; checkedAt: number }>();
const externalUpstreamReachCache = new Map<string, { ok: boolean; checkedAt: number }>();

function getStreamProxyConfig(): { endpoint: string; isExternal: boolean } {
  const raw = (process.env.STREAM_PROXY_URL || process.env.VITE_STREAM_PROXY_URL || '').trim();
  if (!raw) {
    return { endpoint: '/api/stream/proxy', isExternal: false };
  }
  const cleaned = raw.replace(/\/+$/, '');
  const endpoint = cleaned.endsWith('/api/stream/proxy')
    ? cleaned
    : `${cleaned}/api/stream/proxy`;
  return { endpoint, isExternal: /^https?:\/\//i.test(endpoint) };
}

async function canExternalProxyReachHost(
  proxyEndpoint: string,
  targetUrl: string,
  referer: string
): Promise<boolean> {
  const targetOrigin = new URL(targetUrl).origin;
  const key = `${proxyEndpoint}|${targetOrigin}`;
  const cached = externalUpstreamReachCache.get(key);
  const ttl = cached?.ok ? 1000 * 60 * 60 : 1000 * 60 * 2;
  if (cached && Date.now() - cached.checkedAt < ttl) {
    return cached.ok;
  }

  try {
    const testProxyUrl = buildProxyUrlWithEndpoint(proxyEndpoint, targetUrl, referer);
    const res = await fetch(testProxyUrl, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const text = await res.text();
      if (text.includes('#EXTM3U')) {
        externalUpstreamReachCache.set(key, { ok: true, checkedAt: Date.now() });
        return true;
      }
    }
  } catch {}

  externalUpstreamReachCache.set(key, { ok: false, checkedAt: Date.now() });
  return false;
}

async function resolveActiveStreamProxyConfig(): Promise<{
  endpoint: string;
  isExternal: boolean;
  fallbackActive: boolean;
}> {
  const cfg = getStreamProxyConfig();
  if (!cfg.isExternal) {
    return { ...cfg, fallbackActive: false };
  }

  const origin = new URL(cfg.endpoint).origin;
  const cached = externalWorkerReadyCache.get(origin);
  const ttl = cached?.ready ? 1000 * 60 * 60 : 1000 * 10;
  if (cached && Date.now() - cached.checkedAt < ttl) {
    return cached.ready
      ? { ...cfg, fallbackActive: false }
      : { endpoint: '/api/stream/proxy', isExternal: false, fallbackActive: true };
  }

  try {
    const check = await fetch(`${origin}/`, { signal: AbortSignal.timeout(5000) });
    if (check.ok) {
      const json = await check.json().catch(() => null);
      if (json && json.ok === true && json.status === 'ready') {
        externalWorkerReadyCache.set(origin, { ready: true, checkedAt: Date.now() });
        return { ...cfg, fallbackActive: false };
      }
    }
  } catch {}

  externalWorkerReadyCache.set(origin, { ready: false, checkedAt: Date.now() });
  return { endpoint: '/api/stream/proxy', isExternal: false, fallbackActive: true };
}

function buildProxyUrlWithEndpoint(endpoint: string, targetUrl: string, referer: string, apiToken?: string): string {
  let u = `${endpoint}?url=${encodeURIComponent(targetUrl)}&referer=${encodeURIComponent(referer)}`;
  if (apiToken) {
    u += `&api_token=${encodeURIComponent(apiToken)}`;
  }
  return u;
}

function getCompiledWasmModule(
  w: number | string,
  wasmUrl: string,
  referer: string = 'https://stellarconductornexus.com/'
): Promise<WebAssembly.Module> {
  const key = `w:${w}`;
  if (wasmModuleCache.has(key)) {
    return wasmModuleCache.get(key)!;
  }

  const p = fetch(wasmUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': referer
    },
    signal: AbortSignal.timeout(10000)
  })
    .then((r) => {
      if (!r.ok) throw new Error(`WASM fetch failed with status ${r.status}`);
      return r.arrayBuffer();
    })
    .then((bytes) => WebAssembly.compile(bytes))
    .catch((err) => {
      wasmModuleCache.delete(key);
      throw err;
    });

  wasmModuleCache.set(key, p);
  return p;
}

async function decryptStreamUrls(
  streamUrlsEnc: string,
  vsInfo: { w: number; wasm_url: string },
  referer: string = 'https://stellarconductornexus.com/'
): Promise<string[]> {
  const mod = await getCompiledWasmModule(vsInfo.w, vsInfo.wasm_url, referer);
  const inst = await WebAssembly.instantiate(mod, {});
  const ex = inst.exports as any;

  const enc = b64ToUint8(streamUrlsEnc);
  const ptr = ex.alloc(enc.length);
  new Uint8Array(ex.memory.buffer, ptr, enc.length).set(enc);
  const outLen = ex.decrypt(ptr, enc.length);

  const decryptedText = new TextDecoder().decode(
    new Uint8Array(ex.memory.buffer, ptr + 12, outLen)
  );

  return decryptedText.split('\n').map((s) => s.trim()).filter(Boolean);
}

// Resilient token retrieval with cache strictly isolated per origin and rate-limit backoff protection
async function getHostTokenWithRetry(
  origin: string,
  apiToken?: string,
  referer: string = 'https://stellarconductornexus.com/'
): Promise<string> {
  const cachedHost = hostTokenCache.get(origin);
  if (cachedHost && Date.now() < cachedHost.exp) {
    return cachedHost.token;
  }

  const generateUrl = apiToken
    ? `${origin}/generate.php?api_token=${encodeURIComponent(apiToken)}`
    : `${origin}/generate.php`;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const tokenRes = await fetch(generateUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': referer
        },
        signal: AbortSignal.timeout(5000)
      });

      if (tokenRes.ok) {
        const text = (await tokenRes.text()).trim();
        if (text && text.length > 20 && !text.includes('<')) {
          const exp = Date.now() + TOKEN_CACHE_TTL;
          hostTokenCache.set(origin, { token: text, exp });
          return text;
        }
      }

      if (tokenRes.status === 429) {
        // Rate-limited: reuse previous cached token if available, or wait briefly and retry
        if (cachedHost?.token) return cachedHost.token;
        await new Promise((r) => setTimeout(r, 1000 + attempt * 500));
      }
    } catch {
      await new Promise((r) => setTimeout(r, 600));
    }
  }

  return cachedHost?.token || '';
}

// Ep-specific VidSrc apiToken cache (1 hour TTL)
const vidsrcApiTokenCache = new Map<string, { apiToken: string; playerOrigin: string; exp: number }>();

// Fetch dynamic api_token from VidSrc player gate with automatic rate-limit retry & caching
async function fetchVidsrcApiToken(
  tmdbId: string | number,
  normType: string = 'movie',
  season: number = 1,
  episode: number = 1
): Promise<{ apiToken: string; playerOrigin: string }> {
  const isTv = normType === 'tv';
  const cacheKey = `${normType}:${tmdbId}:${season}:${episode}`;
  const cached = vidsrcApiTokenCache.get(cacheKey);
  if (cached && Date.now() < cached.exp) {
    return { apiToken: cached.apiToken, playerOrigin: cached.playerOrigin };
  }

  const refererEmbed = isTv
    ? `https://vidsrc.sh/embed/tv/${tmdbId}/${season}/${episode}`
    : `https://vidsrc.sh/embed/movie/${tmdbId}`;

  const vsSrcUrl = isTv
    ? `https://vidsrc.sh/vs_src.php?type=tv&id=${tmdbId}&season=${season}&episode=${episode}`
    : `https://vidsrc.sh/vs_src.php?type=movie&id=${tmdbId}`;

  let lastErr: any = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const vsSrcRes = await fetch(vsSrcUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': refererEmbed
        },
        signal: AbortSignal.timeout(9000)
      });

      if (!vsSrcRes.ok) throw new Error(`vidsrc.sh vs_src.php HTTP ${vsSrcRes.status}`);
      const vsSrcJson = await vsSrcRes.json();
      if (!vsSrcJson?.src) throw new Error('vidsrc.sh did not return player gate URL');

      const playerSrcUrl = vsSrcJson.src;
      const playerOrigin = new URL(playerSrcUrl).origin;

      const innerRes = await fetch(playerSrcUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': 'https://vidsrc.sh/'
        },
        signal: AbortSignal.timeout(9000)
      });

      if (!innerRes.ok) throw new Error(`Player gate HTTP ${innerRes.status}`);
      const innerHtml = await innerRes.text();
      const cfgMatch = innerHtml.match(/window\.CFG\s*=\s*(\{.*?\});/);
      if (!cfgMatch) throw new Error('Player gate CFG not found');
      const cfg = JSON.parse(cfgMatch[1]);
      if (!cfg?.playerUrl) throw new Error('Player gate playerUrl not found');

      const playerFullUrl = playerOrigin + cfg.playerUrl;
      const playerPageRes = await fetch(playerFullUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': playerSrcUrl
        },
        signal: AbortSignal.timeout(9000)
      });

      if (!playerPageRes.ok) throw new Error(`Player page HTTP ${playerPageRes.status}`);
      const playerHtml = await playerPageRes.text();
      let tokenMatch =
        playerHtml.match(/["']apiToken["']\s*:\s*["']([^"']+)["']/) ||
        playerHtml.match(/apiToken\s*=\s*["']([^"']+)["']/);

      if (!tokenMatch) {
        const jsMatch = playerHtml.match(/src=['"](\/embed\/[a-zA-Z0-9_-]+\.js(?:\?_[^'"]*)?)['"]/);
        if (jsMatch && jsMatch[1]) {
          try {
            const jsUrl = playerOrigin + jsMatch[1];
            const jsRes = await fetch(jsUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                Referer: playerFullUrl,
              },
              signal: AbortSignal.timeout(4000),
            });
            if (jsRes.ok) {
              const jsText = await jsRes.text();
              tokenMatch =
                jsText.match(/["']apiToken["']\s*:\s*["']([^"']+)["']/) ||
                jsText.match(/apiToken\s*=\s*["']([^"']+)["']/);
            }
          } catch {}
        }
      }

      if (tokenMatch && tokenMatch[1]) {
        const res = { apiToken: tokenMatch[1], playerOrigin };
        vidsrcApiTokenCache.set(cacheKey, { ...res, exp: Date.now() + 1000 * 60 * 60 });
        return res;
      }

      lastErr = new Error('apiToken temporarily rate-limited in player page');
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1800 + attempt * 1000));
      }
    } catch (e) {
      lastErr = e;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 + attempt * 800));
      }
    }
  }

  throw lastErr || new Error('apiToken not found in player page');
}

const DEFAULT_TMDB_API_KEY = '4e44d9029b1270a757cddc766a1bcb63';
const tmdbMetaAndPartMapCache = new Map<
  string,
  { originalLanguage: string; partMap: Map<string, { season: number; episode: number }> | null }
>();

async function getTmdbMetaAndPartCoords(
  tmdbId: string | number,
  normType: string,
  season: number,
  episode: number
): Promise<{ originalLanguage: string; season: number; episode: number; isPartMapped: boolean }> {
  const key = `${normType}:${tmdbId}`;
  const apiKey = process.env.VITE_TMDB_API_KEY || DEFAULT_TMDB_API_KEY;

  if (!tmdbMetaAndPartMapCache.has(key)) {
    try {
      const url =
        normType === 'tv'
          ? `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${apiKey}&language=en-US`
          : `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${apiKey}&language=en-US`;
      const metaRes = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (metaRes.ok) {
        const meta = await metaRes.json();
        const originalLanguage = String(meta?.original_language || 'en').toLowerCase();
        let partMap: Map<string, { season: number; episode: number }> | null = null;

        if (normType === 'tv' && Array.isArray(meta?.seasons)) {
          const hasOffsetParts = meta.seasons.some((s: any) => {
            if (!s || s.season_number <= 0 || typeof s.name !== 'string') return false;
            const m = s.name.trim().match(/^(?:part|bagian)\s*(\d+)/i);
            return Boolean(m && parseInt(m[1], 10) > s.season_number);
          });

          if (hasOffsetParts) {
            const grpRes = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}/episode_groups?api_key=${apiKey}`, {
              signal: AbortSignal.timeout(8000),
            });
            if (grpRes.ok) {
              const grpJson = await grpRes.json();
              const partGroups = (grpJson?.results || []).filter((g: any) => g && g.type === 4);
              if (partGroups.length > 0) {
                const totalEps = Number(meta?.number_of_episodes || 0);
                partGroups.sort((a: any, b: any) => {
                  const score = (g: any) =>
                    (totalEps > 0 && Number(g.episode_count) === totalEps ? 100 : 0) +
                    (g.network ? 50 : 0) +
                    (/^parts$/i.test((g.name || '').trim()) ? 40 : 0) +
                    (!/italian/i.test(g.name || '') ? 20 : 0);
                  return score(b) - score(a);
                });
                const detailRes = await fetch(
                  `https://api.themoviedb.org/3/tv/episode_group/${partGroups[0].id}?api_key=${apiKey}`,
                  { signal: AbortSignal.timeout(8000) }
                );
                if (detailRes.ok) {
                  const detail = await detailRes.json();
                  partMap = new Map();
                  for (const grp of detail?.groups || []) {
                    const partSeason = Number(grp?.order);
                    if (!partSeason || !Array.isArray(grp?.episodes)) continue;
                    const sorted = [...grp.episodes].sort((x: any, y: any) => Number(x.order ?? 0) - Number(y.order ?? 0));
                    sorted.forEach((ep: any, idx: number) => {
                      if (typeof ep?.season_number === 'number' && typeof ep?.episode_number === 'number') {
                        partMap!.set(`${ep.season_number}:${ep.episode_number}`, {
                          season: partSeason,
                          episode: idx + 1,
                        });
                      }
                    });
                  }
                }
              }
            }
          }
        }
        tmdbMetaAndPartMapCache.set(key, { originalLanguage, partMap });
      }
    } catch {}
  }

  const entry = tmdbMetaAndPartMapCache.get(key);
  const mapped = entry?.partMap?.get(`${season}:${episode}`);
  return {
    originalLanguage: entry?.originalLanguage || 'en',
    season: mapped?.season ?? season,
    episode: mapped?.episode ?? episode,
    isPartMapped: Boolean(mapped),
  };
}

/**
 * Tier 0: Browser-Direct Zero-Proxy 1080p HLS Engine (Vixsrc)
 * Video & audio chunks stream 100% directly from upstream CORS-enabled CDN (`Access-Control-Allow-Origin: *`)
 * straight into the user's browser — consuming 0.00 GB of video streaming bandwidth on Vercel or external proxies!
 */
async function extractZeroProxyDirectHls(
  tmdbId: string | number,
  normType: string = 'movie',
  season: number = 1,
  episode: number = 1
): Promise<any> {
  const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const meta = await getTmdbMetaAndPartCoords(tmdbId, normType, season, episode);
  const sNum = meta.season;
  const eNum = meta.episode;

  const pageRef =
    normType === 'tv'
      ? `https://vixsrc.to/tv/${tmdbId}/${sNum}/${eNum}`
      : `https://vixsrc.to/movie/${tmdbId}`;
  const apiUrl =
    normType === 'tv'
      ? `https://vixsrc.to/api/tv/${tmdbId}/${sNum}/${eNum}`
      : `https://vixsrc.to/api/movie/${tmdbId}`;

  const apiRes = await fetch(apiUrl, {
    headers: { 'User-Agent': UA, Referer: pageRef, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!apiRes.ok) throw new Error(`Vixsrc API HTTP ${apiRes.status}`);

  const apiJson = await apiRes.json();
  if (!apiJson?.src) throw new Error('Vixsrc stream src unavailable');

  const embedUrl = `https://vixsrc.to${apiJson.src}`;
  const embedRes = await fetch(embedUrl, {
    headers: { 'User-Agent': UA, Referer: pageRef },
    signal: AbortSignal.timeout(8000),
  });
  if (!embedRes.ok) throw new Error(`Vixsrc embed HTTP ${embedRes.status}`);

  const html = await embedRes.text();
  const tokenMatch = html.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/);
  const expMatch = html.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/);
  const baseMatch = html.match(/url\s*:\s*['"](https:\/\/vixsrc\.to\/playlist\/\d+)['"]/);
  if (!tokenMatch || !expMatch || !baseMatch) {
    throw new Error('Vixsrc playlist params missing');
  }

  const masterPlaylistUrl = `${baseMatch[1]}?token=${encodeURIComponent(tokenMatch[1])}&expires=${encodeURIComponent(expMatch[1])}&h=1&lang=en`;
  const masterRes = await fetch(masterPlaylistUrl, {
    headers: { 'User-Agent': UA, Referer: embedUrl, Origin: 'https://vixsrc.to' },
    signal: AbortSignal.timeout(8000),
  });
  if (!masterRes.ok) throw new Error(`Vixsrc master playlist HTTP ${masterRes.status}`);

  const masterText = await masterRes.text();
  if (!masterText.includes('#EXTM3U')) throw new Error('Vixsrc master playlist invalid');

  // Verify international/original audio availability (skip if Italian-only dub for a non-Italian title)
  const audioLines = masterText.split('\n').filter((l) => l.includes('TYPE=AUDIO'));
  if (audioLines.length > 0 && meta.originalLanguage !== 'it') {
    const hasNonItalianAudio = audioLines.some((l) => {
      const lg = (l.match(/LANGUAGE="([^"]+)"/)?.[1] || '').toLowerCase();
      return lg && lg !== 'ita' && lg !== 'it';
    });
    if (!hasNonItalianAudio) {
      throw new Error('Vixsrc stream only has Italian dub for non-Italian media');
    }
  }

  let detectedQuality = '1080p FHD (Direct Native)';
  const resolutions = [...masterText.matchAll(/RESOLUTION=(\d+)x(\d+)/g)]
    .map((m) => ({ width: parseInt(m[1], 10), height: parseInt(m[2], 10) }))
    .sort((a, b) => b.height - a.height);
  if (resolutions.length > 0) {
    const top = resolutions[0];
    if (top.height >= 1000 || top.width >= 1900) detectedQuality = '1080p FHD (Direct Native)';
    else if (top.height >= 700 || top.width >= 1200) detectedQuality = '720p HD (Direct Native)';
    else if (top.height >= 450 || top.width >= 800) detectedQuality = '480p SD (Direct Native)';
    else detectedQuality = `${top.height}p (Direct Native)`;
  }

  const baseUrl = new URL(masterPlaylistUrl);
  const rewriteMasterChild = (rawChild: string) => {
    const abs = new URL(rawChild, baseUrl).toString();
    if (!new URL(abs).hostname.endsWith('vixsrc.to')) {
      return abs;
    }
    return `/api/stream/proxy?url=${encodeURIComponent(abs)}&referer=${encodeURIComponent(embedUrl)}`;
  };

  const rewrittenMaster = masterText
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        if (trimmed.includes('URI="')) {
          return line.replace(/URI="([^"]+)"/g, (_m, uri) => `URI="${rewriteMasterChild(uri)}"`);
        }
        return line;
      }
      return rewriteMasterChild(trimmed);
    })
    .join('\n');

  const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(masterPlaylistUrl)}&referer=${encodeURIComponent(embedUrl)}`;

  return {
    success: true,
    provider: 'Cinestream Direct HLS (Zero-Proxy 1080p)',
    playlistContent: rewrittenMaster,
    proxyStreamUrl: proxyUrl,
    rawStreamUrl: masterPlaylistUrl,
    referer: embedUrl,
    quality: detectedQuality,
    subtitles: [],
    proxyFallbackActive: false,
  };
}

// Tier 2 Fallback: Ployan PBKDF2 + AES-256-GCM Direct HLS Resolver
function sealPloyanToken(mediaId: string, season: number = 1, episode: number = 1): string {
  const salt = randomBytes(8);
  const key = pbkdf2Sync('player', salt, 1000, 32, 'sha256');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = `${mediaId}+${season}+${episode}+${Math.floor(Date.now() / 1000)}`;
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `${salt.toString('hex')}-${iv.toString('hex')}-${ciphertext.toString('hex')}${cipher.getAuthTag().toString('hex')}`;
}

async function extractPloyanDirectHls(
  mediaId: string,
  season: number = 1,
  episode: number = 1,
  proxyEndpoint: string = '/api/stream/proxy'
): Promise<any> {
  const playerOrigin = 'https://ployan.live';
  const token = sealPloyanToken(mediaId, season, episode);

  const res = await fetch(`${playerOrigin}/get/${token}`, {
    headers: {
      Referer: `${playerOrigin}/`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    signal: AbortSignal.timeout(7000)
  });

  if (!res.ok) throw new Error(`Ployan returned HTTP ${res.status}`);
  const payload = await res.json();
  if (payload.mode !== 'direct' || !payload.info) {
    throw new Error('Ployan rejected direct mode');
  }

  const rawMasterUrl = `${playerOrigin}/hls/${payload.info}/master.m3u8`;
  const m3u8Res = await fetch(rawMasterUrl, {
    headers: {
      Referer: `${playerOrigin}/`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    signal: AbortSignal.timeout(7000)
  });

  if (!m3u8Res.ok) throw new Error(`Ployan master playlist HTTP ${m3u8Res.status}`);
  const masterText = await m3u8Res.text();
  if (!masterText.includes('#EXTM3U')) throw new Error('Invalid Ployan playlist');

  const proxyUrl = buildProxyUrlWithEndpoint(proxyEndpoint, rawMasterUrl, `${playerOrigin}/`);

  return {
    success: true,
    provider: 'Cinestream Direct HLS (Ployan Ultra)',
    playlistContent: masterText,
    proxyStreamUrl: proxyUrl,
    rawStreamUrl: rawMasterUrl,
    referer: `${playerOrigin}/`,
    quality: '1080p FHD (Direct Native)',
    subtitles: []
  };
}

export async function extractDirectHls(
  tmdbId: string | number,
  type: string = 'movie',
  season: number = 1,
  episode: number = 1
) {
  const isTvType = ['tv', 'series', 'anime', 'drama', 'asian-drama'].includes(String(type).toLowerCase());
  const normType = isTvType ? 'tv' : 'movie';
  const {
    endpoint: proxyEndpoint,
    isExternal: isExternalProxy,
    fallbackActive: proxyFallbackActive
  } = await resolveActiveStreamProxyConfig();
  const cacheKey = `${normType}-${tmdbId}-${season}-${episode}-${proxyEndpoint}`;

  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < (cached.ttl || CACHE_TTL_MS)) {
    return cached.data;
  }

  if (inFlightResolveCache.has(cacheKey)) {
    return inFlightResolveCache.get(cacheKey)!;
  }

  const resolveWork = (async () => {
  let lastT0Err = '';
  let lastT1Err = '';
  let lastT2Err = '';

  // --- Tier 0: Zero-Proxy Browser-Direct 1080p Engine (0 GB Video Proxy Bandwidth!) ---
  try {
    const zeroProxyResult = await extractZeroProxyDirectHls(tmdbId, normType, season, episode);
    if (zeroProxyResult?.success) {
      streamCache.set(cacheKey, {
        data: zeroProxyResult,
        timestamp: Date.now(),
        ttl: CACHE_TTL_MS,
      });
      return zeroProxyResult;
    }
  } catch (tier0Err: any) {
    lastT0Err = tier0Err?.message || String(tier0Err);
    console.warn('[Cinestream] Tier 0 Zero-Proxy unavailable, falling back to Tier 1:', lastT0Err);
  }

  // --- Tier 1: Native Vidsrc WebAssembly Engine ---
  try {
    const metaCoords = await getTmdbMetaAndPartCoords(tmdbId, normType, season, episode).catch(() => ({
      originalLanguage: 'en',
      season,
      episode,
      isPartMapped: false,
    }));

    // Universal Coordinate Translation:
    // If show is released in Parts (like Lupin, Money Heist, etc.), query the real release coordinates
    const targetS = metaCoords.season;
    const targetE = metaCoords.episode;

    // Coordinate candidates: first the translated coordinates.
    // If not mapped from parts, we can fall back to original if different.
    // If it was explicitly mapped from a Part show (like Lupin), NEVER fall back to original season/episode
    // because that would mistakenly play a completely different season/part!
    const coordCandidates = [{ s: targetS, e: targetE }];
    if (!metaCoords.isPartMapped && normType === 'tv' && (targetS !== season || targetE !== episode)) {
      coordCandidates.push({ s: season, e: episode });
    }

    for (const coords of coordCandidates) {
      const curS = coords.s;
      const curE = coords.e;

      let tokenData = await fetchVidsrcApiToken(tmdbId, normType, curS, curE).catch((e) => {
        console.warn(`[Cinestream] Failed to fetch vidsrc apiToken for S${curS}E${curE}:`, e?.message);
        return null;
      });

      let apiToken = tokenData?.apiToken;
      let playerOrigin = tokenData?.playerOrigin || 'https://stellarconductornexus.com';
      let activeReferer = `${playerOrigin}/`;

      const buildVidsrcApiUrl = (tok?: string) => {
        let u = normType === 'tv'
          ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${curS}&episode=${curE}&stream_urls`
          : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls`;
        if (tok) u += `&api_token=${encodeURIComponent(tok)}`;
        return u;
      };

      let apiRes = await fetch(buildVidsrcApiUrl(apiToken), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': activeReferer
        },
        signal: AbortSignal.timeout(10000)
      }).catch((e) => {
        lastT1Err = `Vidsrc API fetch error: ${e?.message}`;
        return null;
      });

      // Self-healing token retry: if 401/403 occurs (due to container IP variation), invalidate cache and retry once
      if (apiRes && (apiRes.status === 401 || apiRes.status === 403)) {
        const epCacheKey = `${normType}:${tmdbId}:${curS}:${curE}`;
        vidsrcApiTokenCache.delete(epCacheKey);
        tokenData = await fetchVidsrcApiToken(tmdbId, normType, curS, curE).catch(() => null);
        apiToken = tokenData?.apiToken;
        if (tokenData?.playerOrigin) {
          playerOrigin = tokenData.playerOrigin;
          activeReferer = `${playerOrigin}/`;
        }
        apiRes = await fetch(buildVidsrcApiUrl(apiToken), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Referer': activeReferer
          },
          signal: AbortSignal.timeout(10000)
        }).catch((e) => {
          lastT1Err = `Vidsrc API retry error: ${e?.message}`;
          return null;
        });
      }

      if (!apiRes || !apiRes.ok) {
        lastT1Err = `Vidsrc API HTTP ${apiRes?.status || 'network error'} for S${curS}E${curE}`;
        continue;
      }

      const json = await apiRes.json().catch(() => null);
      if (!json?.data?.stream_urls || !json?.vs?.wasm_url) {
        lastT1Err = `No stream URLs in Vidsrc response for S${curS}E${curE} (status: ${json?.status_code || apiRes.status})`;
        continue;
      }

      const streamUrls = await decryptStreamUrls(json.data.stream_urls, json.vs, activeReferer).catch((e) => {
        lastT1Err = `WASM decryption error for S${curS}E${curE}: ${e?.message}`;
        return [];
      });
      if (!streamUrls || streamUrls.length === 0) {
        if (!lastT1Err) lastT1Err = `Zero candidate stream URLs decrypted for S${curS}E${curE}`;
        continue;
      }

      // Iterate through all candidate streams until one successfully loads
      for (const rawCandidateUrl of streamUrls) {
        try {
          const origin = new URL(rawCandidateUrl).origin;
          let token = await getHostTokenWithRetry(origin, apiToken, activeReferer);

          const attachHostToken = (u: string, tok: string) =>
            tok ? u + (u.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(tok) : u;

          let tokenizedStreamUrl = attachHostToken(rawCandidateUrl, token);

          let masterRes = await fetch(tokenizedStreamUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Referer': activeReferer
            },
            signal: AbortSignal.timeout(8000)
          });

          if (!masterRes.ok && (masterRes.status === 401 || masterRes.status === 403)) {
            // Invalidate stale cached token for this origin and retry once with a fresh token
            hostTokenCache.delete(origin);
            token = await getHostTokenWithRetry(origin, apiToken, activeReferer);
            if (token) {
              tokenizedStreamUrl = attachHostToken(rawCandidateUrl, token);
              masterRes = await fetch(tokenizedStreamUrl, {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                  'Referer': activeReferer
                },
                signal: AbortSignal.timeout(8000)
              });
            }
          }

          if (!masterRes.ok) {
            continue;
          }

          const masterText = await masterRes.text();
          if (!masterText.includes('#EXTM3U')) continue;

          // Detect maximum quality from master playlist
          let detectedQuality = '1080p FHD (Direct Native)';
          const resolutions = [...masterText.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map((m) => ({
            width: parseInt(m[1], 10),
            height: parseInt(m[2], 10),
          })).sort((a, b) => b.height - a.height);

          if (resolutions.length > 0) {
            const top = resolutions[0];
            if (top.height >= 1000 || top.width >= 1900) detectedQuality = '1080p FHD (Direct Native)';
            else if (top.height >= 700 || top.width >= 1200) detectedQuality = '720p HD (Direct Native)';
            else if (top.height >= 450 || top.width >= 800) detectedQuality = '480p SD (Direct Native)';
            else detectedQuality = `${top.height}p (Direct Native)`;
          }

          // Extract video-extracted subtitles if provided by upstream (valid URLs only)
          const rawDefaultSubs = Array.isArray(json?.default_subs)
            ? json.default_subs
            : Array.isArray(json?.data?.default_subs)
            ? json.data.default_subs
            : [];
          const parsedSubtitles = rawDefaultSubs
            .map((s: any) => ({
              file: s?.url || s?.file || '',
              label: s?.label || s?.lang || s?.code || 'Subtitle',
              kind: 'captions',
              default: !!s?.default,
            }))
            .filter((s: any) => typeof s.file === 'string' && /^https?:\/\//i.test(s.file));

          const externalReachable = isExternalProxy
            ? await canExternalProxyReachHost(proxyEndpoint, rawCandidateUrl, activeReferer)
            : false;
          const effectiveEndpoint = externalReachable ? proxyEndpoint : '/api/stream/proxy';
          const effectiveFallback = proxyFallbackActive || (isExternalProxy && !externalReachable);

          const baseUrl = new URL(externalReachable ? rawCandidateUrl : tokenizedStreamUrl);
          const finalizeChildUrl = (rawChild: string) => {
            let absolute = new URL(rawChild, baseUrl).toString();
            if (externalReachable && absolute.includes('token=')) {
              absolute = absolute.replace(/([?&])token=[^&#]+(&|$)/, (_m, sep, tail) =>
                tail ? sep : ''
              );
            } else if (!externalReachable && token && !absolute.includes('token=')) {
              absolute = attachHostToken(absolute, token);
            }
            return buildProxyUrlWithEndpoint(effectiveEndpoint, absolute, activeReferer, apiToken);
          };

          const rewrittenMaster = masterText
            .split('\n')
            .map((line) => {
              const trimmed = line.trim();
              if (!trimmed) return line;
              if (trimmed.startsWith('#')) {
                if (trimmed.includes('URI="')) {
                  return line.replace(/URI="([^"]+)"/g, (_m, uri) => `URI="${finalizeChildUrl(uri)}"`);
                }
                return line;
              }
              return finalizeChildUrl(trimmed);
            })
            .join('\n');

          const proxyUrl = buildProxyUrlWithEndpoint(
            effectiveEndpoint,
            externalReachable ? rawCandidateUrl : tokenizedStreamUrl,
            activeReferer,
            apiToken
          );

          const result = {
            success: true,
            provider: 'Cinestream Direct HLS (Native 1080p)',
            playlistContent: rewrittenMaster,
            proxyStreamUrl: proxyUrl,
            rawStreamUrl: tokenizedStreamUrl,
            referer: activeReferer,
            quality: detectedQuality,
            fileName: typeof json?.data?.file_name === 'string' ? json.data.file_name : '',
            imdbId: typeof json?.data?.imdb_id === 'string' ? json.data.imdb_id : '',
            subtitles: parsedSubtitles,
            proxyFallbackActive: effectiveFallback
          };

          streamCache.set(cacheKey, {
            data: result,
            timestamp: Date.now(),
            ttl: effectiveFallback ? FALLBACK_CACHE_TTL_MS : CACHE_TTL_MS,
          });
          return result;
        } catch {
          // Try next stream in the list
          continue;
        }
      }
    }
  } catch (tier1Err: any) {
    lastT1Err = tier1Err?.message || String(tier1Err);
    console.warn('[Cinestream] Tier 1 Vidsrc failed, attempting fallback...', lastT1Err);
  }

  // --- Tier 2: Ployan Fallback Engine ---
  try {
    const metaCoords = await getTmdbMetaAndPartCoords(tmdbId, normType, season, episode).catch(() => ({
      originalLanguage: 'en',
      season,
      episode,
      isPartMapped: false,
    }));
    const targetS = metaCoords.season;
    const targetE = metaCoords.episode;
    // MediaId can be derived directly from tmdbId or media hash for common Ployan providers
    const ployanResult = await extractPloyanDirectHls(String(tmdbId), targetS, targetE, proxyEndpoint);
    ployanResult.proxyFallbackActive = proxyFallbackActive;
    streamCache.set(cacheKey, {
      data: ployanResult,
      timestamp: Date.now(),
      ttl: proxyFallbackActive ? FALLBACK_CACHE_TTL_MS : CACHE_TTL_MS,
    });
    return ployanResult;
  } catch (ployanErr: any) {
    lastT2Err = ployanErr?.message || String(ployanErr);
    console.warn('[Cinestream] Tier 2 Ployan fallback failed:', lastT2Err);
  }

  throw new Error(`Semua mirror Direct HLS Server 0 sedang tidak dapat dijangkau. [T0: ${lastT0Err || 'none'}] [T1: ${lastT1Err || 'none'}] [T2: ${lastT2Err || 'none'}]`);
  })().finally(() => {
    inFlightResolveCache.delete(cacheKey);
  });

  inFlightResolveCache.set(cacheKey, resolveWork);
  return resolveWork;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const { tmdbId, type = 'movie', season = '1', episode = '1' } = req.query || {};

    if (!tmdbId) {
      return res.status(400).json({ success: false, error: 'Missing tmdbId parameter' });
    }

    const seasonNum = parseInt(String(season), 10) || 1;
    const epNum = parseInt(String(episode), 10) || 1;
    const isTvType = ['tv', 'series', 'anime', 'drama', 'asian-drama'].includes(String(type).toLowerCase());
    const normType = isTvType ? 'tv' : 'movie';

    const result = await extractDirectHls(String(tmdbId), normType, seasonNum, epNum);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Cinestream Resolve Handler Error]:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to extract direct HLS stream'
    });
  }
}
