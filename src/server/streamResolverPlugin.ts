import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'http';
import { URL } from 'url';
import { extractDirectHls } from '../../api/stream/resolve.ts';

function unpackDeanEdwards(packedStr: string): string | null {
  const match = packedStr.match(/}\s*\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
  if (!match) return null;
  let [, p, aStr, cStr, kStr] = match;
  const a = parseInt(aStr, 10);
  let c = parseInt(cStr, 10);
  const dict = kStr.split('|');

  while (c--) {
    if (dict[c]) {
      const regex = new RegExp('\\b' + c.toString(a) + '\\b', 'g');
      p = p.replace(regex, dict[c]);
    }
  }
  return p;
}

export async function extractM3u8From2Embed(
  tmdbId: string | number,
  type: string = 'movie',
  season: number = 1,
  episode: number = 1
): Promise<{
  success: boolean;
  streamUrl?: string;
  referer?: string;
  mediaId?: string;
  provider?: string;
  subtitles?: Array<{ file: string; label: string; kind: string; default?: boolean }>;
  error?: string;
}> {
  try {
    const isTv = ['tv', 'series', 'anime', 'drama', 'asian-drama'].includes(String(type).toLowerCase());
    const embedUrl = isTv
      ? `https://www.2embed.cc/embedtv/${tmdbId}&s=${season}&e=${episode}`
      : `https://www.2embed.cc/embed/${tmdbId}`;

    const res1 = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.google.com/'
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!res1.ok) throw new Error(`2embed HTTP ${res1.status}`);
    const html1 = await res1.text();

    const swishMatch = html1.match(/data-src="([^"]+swish[^"]+)"/i);
    if (!swishMatch) throw new Error('Source provider not found in 2embed');
    const swishUrl = swishMatch[1];

    const res2 = await fetch(swishUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': embedUrl
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!res2.ok) throw new Error(`Swish HTTP ${res2.status}`);
    const html2 = await res2.text();

    const frameMatch = html2.match(/<iframe[^>]+id="framesrc"[^>]*src="([^"]+)"/i) || html2.match(/src="([a-zA-Z0-9_-]{8,})"[^>]*id="framesrc"/i);
    const mediaId = frameMatch ? frameMatch[1] : null;
    if (!mediaId) throw new Error('Media ID not found in player frame');

    // Multi-mirror fallback list — swishsrv.com is fast & highly reliable when 2vcdn.skin is down/rate-limited
    const mirrors = ['https://swishsrv.com', 'https://embedwish.com', 'https://2vcdn.skin', 'https://streamwish.to'];
    let unpacked: string | null = null;
    let activeMirror = 'https://swishsrv.com';
    let vcdnUrl = `${activeMirror}/e/${mediaId}`;

    for (const mirror of mirrors) {
      try {
        const testUrl = `${mirror}/e/${mediaId}`;
        const res3 = await fetch(testUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': swishUrl
          },
          signal: AbortSignal.timeout(6000)
        });
        if (!res3.ok) continue;
        const html3 = await res3.text();
        const packedMatch = html3.match(/eval\(function\(p,a,c,k,e,d\)[\s\S]*?\.split\('\|'\)\)\)/);
        if (packedMatch) {
          const result = unpackDeanEdwards(packedMatch[0]);
          if (result && (result.includes('"hls4"') || result.includes('"hls2"') || result.includes('.m3u8'))) {
            unpacked = result;
            activeMirror = mirror;
            vcdnUrl = testUrl;
            break;
          }
        }
      } catch {}
    }

    if (!unpacked) throw new Error('Packed script not found on CDN mirrors (hosts temporarily busy)');

    const hlsMatch = unpacked.match(/"hls4"\s*:\s*"([^"]+)"/) || unpacked.match(/"hls2"\s*:\s*"([^"]+)"/);
    if (!hlsMatch) throw new Error('HLS playlist link not found in unpacked source');

    let streamUrl = hlsMatch[1];
    if (streamUrl.startsWith('/')) {
      streamUrl = `${activeMirror}${streamUrl}`;
    }

    // Extract embedded subtitle tracks if provided by upstream player script
    let subtitleTracks: Array<{ file: string; label: string; kind: string; default?: boolean }> = [];
    try {
      const tracksMatch = unpacked.match(/tracks\s*:\s*(\[[^\]]+\])/);
      if (tracksMatch) {
        const rawJson = tracksMatch[1]
          .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
          .replace(/'/g, '"');
        const parsed = JSON.parse(rawJson);
        subtitleTracks = parsed
          .filter((t: any) => (t.kind === 'captions' || t.kind === 'subtitles') && !t.file.includes('premilkyway.com'))
          .map((t: any) => ({
            file: t.file.startsWith('/') ? `${activeMirror}${t.file}` : t.file,
            label: t.label || 'Subtitle',
            kind: 'subtitles',
            default: Boolean(t.default),
          }));
      }
    } catch {}

    return {
      success: true,
      streamUrl,
      referer: vcdnUrl,
      mediaId,
      provider: `Cinestream Direct HLS (${activeMirror.replace('https://', '')})`,
      subtitles: subtitleTracks,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unknown extraction error'
    };
  }
}

export function streamResolverPlugin(): Plugin {
  return {
    name: 'vite-plugin-cinestream-resolver',
    configureServer(server) {
      // 1. Stream Extraction Endpoint: GET /api/stream/resolve
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith('/api/stream/resolve')) {
          return next();
        }

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        try {
          const parsed = new URL(req.url, 'http://localhost');
          const tmdbId = parsed.searchParams.get('tmdbId');
          const rawType = parsed.searchParams.get('type') || 'movie';
          const isTvType = ['tv', 'series', 'anime', 'drama', 'asian-drama'].includes(rawType.toLowerCase());
          const type = isTvType ? 'tv' : 'movie';
          const season = parseInt(parsed.searchParams.get('season') || '1', 10);
          const episode = parseInt(parsed.searchParams.get('episode') || '1', 10);

          if (!tmdbId) {
            res.statusCode = 400;
            res.end(JSON.stringify({ success: false, error: 'Missing tmdbId parameter' }));
            return;
          }

          try {
            const directResult = await extractDirectHls(tmdbId, type, season, episode);
            if (directResult && directResult.success) {
              res.statusCode = 200;
              res.end(JSON.stringify(directResult));
              return;
            }
          } catch (directErr) {
            console.warn('[Vite Plugin] extractDirectHls warning:', directErr);
          }

          const extracted = await extractM3u8From2Embed(tmdbId, type, season, episode);

          if (!extracted.success || !extracted.streamUrl) {
            res.statusCode = 404;
            res.end(JSON.stringify({
              success: false,
              error: extracted.error || 'Failed to extract direct .m3u8 stream'
            }));
            return;
          }

          // Build proxy URL so that player connects via local proxy with zero CORS & Referer headers
          const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(extracted.streamUrl)}&referer=${encodeURIComponent(extracted.referer || '')}`;

          // Detect actual stream resolution from master playlist
          let detectedQuality = 'Direct Native Stream';
          try {
            const m3u8Check = await fetch(extracted.streamUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                ...(extracted.referer ? { 'Referer': extracted.referer } : {})
              },
              signal: AbortSignal.timeout(3000)
            });
            if (m3u8Check.ok) {
              const text = await m3u8Check.text();
              const resolutions = [...text.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map(m => ({
                width: parseInt(m[1], 10),
                height: parseInt(m[2], 10)
              })).sort((a, b) => b.height - a.height);
              if (resolutions.length > 0) {
                const top = resolutions[0];
                if (top.height >= 1000 || top.width >= 1900) detectedQuality = '1080p FHD (Direct Native)';
                else if (top.height >= 700 || top.width >= 1200) detectedQuality = '720p HD (Direct Native)';
                else if (top.height >= 450 || top.width >= 800) detectedQuality = '480p SD (Direct Native)';
                else detectedQuality = `${top.height}p (Direct Native)`;
              }
            }
          } catch {}

          res.statusCode = 200;
          res.end(JSON.stringify({
            success: true,
            provider: extracted.provider,
            proxyStreamUrl: proxyUrl,
            rawStreamUrl: extracted.streamUrl,
            referer: extracted.referer,
            mediaId: extracted.mediaId,
            quality: detectedQuality,
            subtitles: extracted.subtitles || []
          }));
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ success: false, error: err?.message || 'Internal resolver error' }));
        }
      });

      // 2. Stream Proxy Endpoint: GET /api/stream/proxy
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith('/api/stream/proxy')) {
          return next();
        }

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        try {
          const parsed = new URL(req.url, 'http://localhost');
          const targetUrl = parsed.searchParams.get('url');
          const referer = parsed.searchParams.get('referer');

          if (!targetUrl) {
            res.statusCode = 400;
            res.end('Missing url parameter');
            return;
          }

          const upstream = await fetch(targetUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              ...(referer ? { 'Referer': referer } : {}),
              ...(referer && referer.includes('vixsrc.to') ? { 'Origin': 'https://vixsrc.to' } : {})
            },
            signal: AbortSignal.timeout(15000)
          });

          const contentType = upstream.headers.get('content-type') || '';

          if (!upstream.ok) {
            res.statusCode = upstream.status;
            res.end(`Upstream returned HTTP ${upstream.status}`);
            return;
          }

          if (contentType.toLowerCase().includes('mpegurl') || targetUrl.includes('.m3u8') || targetUrl.includes('vixsrc.to/playlist/')) {
            const text = await upstream.text();
            if (!text.includes('#EXTM3U')) {
              res.statusCode = 502;
              res.end('Upstream stream playlist invalid or returned error page');
              return;
            }
            const baseUrl = new URL(targetUrl);
            const isVixsrc = baseUrl.hostname.endsWith('vixsrc.to');
            const lines = text.split('\n');

            // Rewrite playlist references to route through proxy
            const rewritten = lines
              .map((line) => {
                const trimmed = line.trim();
                if (!trimmed) return line;
                if (trimmed.startsWith('#')) {
                  if (trimmed.includes('URI="')) {
                    return line.replace(/URI="([^"]+)"/, (_match, uri) => {
                      const absolute = new URL(uri, baseUrl).toString();
                      if (isVixsrc && !new URL(absolute).hostname.endsWith('vixsrc.to')) return `URI="${absolute}"`;
                      return `URI="/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(referer || '')}"`;
                    });
                  }
                  return line;
                }
                const absolute = new URL(trimmed, baseUrl).toString();
                if (isVixsrc && !new URL(absolute).hostname.endsWith('vixsrc.to')) return absolute;
                return `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(referer || '')}`;
              })
              .join('\n');

            res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
            res.setHeader('Cache-Control', 'no-cache');
            res.statusCode = upstream.status;
            res.end(rewritten);
          } else if (!targetUrl.includes('.key') && (contentType.includes('text') || targetUrl.includes('.vtt') || targetUrl.includes('.srt'))) {
            const text = await upstream.text();
            res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.statusCode = upstream.status;
            res.end(text);
          } else {
            // Binary video chunk (.ts, audio, video/mp2t)
            res.setHeader('Content-Type', contentType || 'video/mp2t');
            res.setHeader('Cache-Control', 'public, max-age=3600, immutable');
            res.statusCode = upstream.status;
            const ab = await upstream.arrayBuffer();
            res.end(Buffer.from(ab));
          }
        } catch (err: any) {
          res.statusCode = 502;
          res.end(`Proxy fetch error: ${err?.message}`);
        }
      });
    }
  };
}
