// @ts-nocheck
import { Buffer } from 'node:buffer';

function b64ToUint8(s: string): Uint8Array {
  const buf = Buffer.from(s, 'base64');
  return new Uint8Array(buf);
}

// In-memory cache for compiled WASM modules and decrypted streams (2 hours TTL)
const wasmModuleCache = new Map<string, Promise<WebAssembly.Module>>();
const streamCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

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

export async function extractDirectHls(
  tmdbId: string | number,
  type: 'movie' | 'tv' | 'series' = 'movie',
  season: number = 1,
  episode: number = 1
) {
  const normType = type === 'tv' || type === 'series' ? 'tv' : 'movie';
  const cacheKey = `${normType}-${tmdbId}-${season}-${episode}`;

  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  // 1. Fetch encrypted stream metadata from data.vidsrc.sh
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

  if (!apiRes.ok) {
    throw new Error(`Stream data API returned HTTP ${apiRes.status}`);
  }

  const json = await apiRes.json();
  if (!json?.data?.stream_urls || !json?.vs?.wasm_url) {
    throw new Error('No encrypted stream URLs returned from metadata provider');
  }

  // 2. Decrypt stream URLs using native WebAssembly
  const streamUrls = await decryptStreamUrls(json.data.stream_urls, json.vs);
  if (!streamUrls || streamUrls.length === 0) {
    throw new Error('Failed to decrypt stream URLs from payload');
  }

  const firstStream = streamUrls[0];
  const origin = new URL(firstStream).origin;

  // 3. Fetch token from stream host
  let token = '';
  try {
    const tokenRes = await fetch(`${origin}/generate.php`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Referer': 'https://cloudorchestranova.com/'
      },
      signal: AbortSignal.timeout(6000)
    });
    if (tokenRes.ok) {
      token = (await tokenRes.text()).trim();
    }
  } catch (tErr) {
    console.warn('[Cinestream] Token fetch warning:', tErr);
  }

  const tokenizedStreamUrl = token
    ? firstStream + (firstStream.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token)
    : firstStream;

  // 4. Fetch the master playlist to parse resolution and rewrite sub-playlists for zero CORS
  const masterRes = await fetch(tokenizedStreamUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://cloudorchestranova.com/'
    },
    signal: AbortSignal.timeout(8000)
  });

  if (!masterRes.ok) {
    throw new Error(`Master playlist returned HTTP ${masterRes.status}`);
  }

  const masterText = await masterRes.text();
  if (!masterText.includes('#EXTM3U')) {
    throw new Error('Master playlist is invalid or returned an error page');
  }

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

  // Rewrite sub-playlist references in master playlist to route through /api/stream/proxy with referer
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
    subtitles: []
  };

  streamCache.set(cacheKey, { data: result, timestamp: Date.now() });
  return result;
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
    const normType = String(type) === 'tv' || String(type) === 'series' ? 'tv' : 'movie';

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
