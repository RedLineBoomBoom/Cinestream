// @ts-nocheck
import { Buffer } from 'node:buffer';
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';

function b64ToUint8(s: string): Uint8Array {
  const buf = Buffer.from(s, 'base64');
  return new Uint8Array(buf);
}

// In-memory cache for compiled WASM modules and decrypted streams (2 hours TTL)
const wasmModuleCache = new Map<string, Promise<WebAssembly.Module>>();
const streamCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

// Global and host-level token cache (2 hours TTL, matching upstream JWT validity)
const hostTokenCache = new Map<string, { token: string; exp: number }>();
let globalToken = '';
let globalTokenExp = 0;
const TOKEN_CACHE_TTL = 1000 * 60 * 60 * 2; // 2 hours

function getCompiledWasmModule(w: number | string, wasmUrl: string): Promise<WebAssembly.Module> {
  const key = `w:${w}`;
  if (wasmModuleCache.has(key)) {
    return wasmModuleCache.get(key)!;
  }

  const p = fetch(wasmUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://cloudorchestranova.com/'
    },
    signal: AbortSignal.timeout(10000)
  })
    .then((r) => {
      if (!r.ok) throw new Error(`WASM fetch failed with status ${r.status}`);
      return r.arrayBuffer();
    })
    .then((bytes) => WebAssembly.compile(bytes));

  wasmModuleCache.set(key, p);
  return p;
}

async function decryptStreamUrls(streamUrlsEnc: string, vsInfo: { w: number; wasm_url: string }): Promise<string[]> {
  const mod = await getCompiledWasmModule(vsInfo.w, vsInfo.wasm_url);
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

// Resilient token retrieval with cache and rate-limit backoff protection
async function getHostTokenWithRetry(origin: string): Promise<string> {
  const cachedHost = hostTokenCache.get(origin);
  if (cachedHost && Date.now() < cachedHost.exp) {
    return cachedHost.token;
  }
  if (globalToken && Date.now() < globalTokenExp) {
    return globalToken;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const tokenRes = await fetch(`${origin}/generate.php`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': 'https://cloudorchestranova.com/'
        },
        signal: AbortSignal.timeout(5000)
      });

      if (tokenRes.ok) {
        const text = (await tokenRes.text()).trim();
        if (text && text.length > 20 && !text.includes('<')) {
          const exp = Date.now() + TOKEN_CACHE_TTL;
          hostTokenCache.set(origin, { token: text, exp });
          globalToken = text;
          globalTokenExp = exp;
          return text;
        }
      }

      if (tokenRes.status === 429) {
        // Rate-limited: reuse previous cached token if available, or wait briefly and retry
        if (cachedHost?.token) return cachedHost.token;
        if (globalToken) return globalToken;
        await new Promise((r) => setTimeout(r, 1000 + attempt * 500));
      }
    } catch {
      await new Promise((r) => setTimeout(r, 600));
    }
  }

  return cachedHost?.token || globalToken || '';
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

async function extractPloyanDirectHls(mediaId: string, season: number = 1, episode: number = 1): Promise<any> {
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

  const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(rawMasterUrl)}&referer=${encodeURIComponent(`${playerOrigin}/`)}`;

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
  const cacheKey = `${normType}-${tmdbId}-${season}-${episode}`;

  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  // --- Tier 1: Native Vidsrc WebAssembly Engine ---
  try {
    const apiUrl = normType === 'tv'
      ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls`
      : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls`;

    const apiRes = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Referer': 'https://cloudorchestranova.com/'
      },
      signal: AbortSignal.timeout(10000)
    });

    if (apiRes.ok) {
      const json = await apiRes.json();
      if (json?.data?.stream_urls && json?.vs?.wasm_url) {
        const streamUrls = await decryptStreamUrls(json.data.stream_urls, json.vs);

        if (streamUrls && streamUrls.length > 0) {
          // Iterate through all candidate streams until one successfully loads
          for (const rawCandidateUrl of streamUrls) {
            try {
              const origin = new URL(rawCandidateUrl).origin;
              const token = await getHostTokenWithRetry(origin);

              const tokenizedStreamUrl = token
                ? rawCandidateUrl + (rawCandidateUrl.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token)
                : rawCandidateUrl;

              const masterRes = await fetch(tokenizedStreamUrl, {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                  'Referer': 'https://cloudorchestranova.com/'
                },
                signal: AbortSignal.timeout(8000)
              });

              if (!masterRes.ok) {
                if (masterRes.status === 401 || masterRes.status === 403) {
                  // Invalidate expired token so fresh one is generated next time
                  hostTokenCache.delete(origin);
                  globalToken = '';
                }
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

              // Extract subtitles if provided by upstream
              const parsedSubtitles = Array.isArray(json?.default_subs)
                ? json.default_subs.map((s: any) => ({
                    file: s.file,
                    label: s.label || s.lang || 'Subtitle',
                    kind: 'captions',
                    default: !!s.default
                  }))
                : [];

              const baseUrl = new URL(tokenizedStreamUrl);
              const rewrittenMaster = masterText
                .split('\n')
                .map((line) => {
                  const trimmed = line.trim();
                  if (!trimmed || trimmed.startsWith('#')) return line;
                  const absolute = new URL(trimmed, baseUrl).toString();
                  return `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent('https://cloudorchestranova.com/')}`;
                })
                .join('\n');

              const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(tokenizedStreamUrl)}&referer=${encodeURIComponent('https://cloudorchestranova.com/')}`;

              const result = {
                success: true,
                provider: 'Cinestream Direct HLS (Native 1080p)',
                playlistContent: rewrittenMaster,
                proxyStreamUrl: proxyUrl,
                rawStreamUrl: tokenizedStreamUrl,
                referer: 'https://cloudorchestranova.com/',
                quality: detectedQuality,
                subtitles: parsedSubtitles
              };

              streamCache.set(cacheKey, { data: result, timestamp: Date.now() });
              return result;
            } catch {
              // Try next stream in the list
              continue;
            }
          }
        }
      }
    }
  } catch (tier1Err) {
    console.warn('[Cinestream] Tier 1 Vidsrc failed, attempting fallback...', tier1Err);
  }

  // --- Tier 2: Ployan Fallback Engine ---
  try {
    // MediaId can be derived directly from tmdbId or media hash for common Ployan providers
    const ployanResult = await extractPloyanDirectHls(String(tmdbId), season, episode);
    streamCache.set(cacheKey, { data: ployanResult, timestamp: Date.now() });
    return ployanResult;
  } catch (ployanErr) {
    console.warn('[Cinestream] Tier 2 Ployan fallback failed:', ployanErr);
  }

  throw new Error('Semua mirror Direct HLS Server 0 sedang tidak dapat dijangkau. Coba lagi dalam beberapa saat.');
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
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Cinestream Resolve Handler Error]:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to extract direct HLS stream'
    });
  }
}
