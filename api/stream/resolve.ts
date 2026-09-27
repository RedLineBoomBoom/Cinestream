function safeUnpack(packedStr: string): string | null {
  try {
    const withoutEval = packedStr.trim().replace(/^eval\s*\(/, '').replace(/\)\s*;?$/, '');
    const fn = new Function('return ' + withoutEval);
    const result = fn();
    if (typeof result === 'string') return result;
  } catch {}

  try {
    const match = packedStr.match(/}\s*\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
    if (match) {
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
  } catch {}

  return null;
}

export async function extractM3u8From2Embed(
  tmdbId: string | number,
  type: 'movie' | 'tv' | 'series' = 'movie',
  season: number = 1,
  episode: number = 1
): Promise<{
  success: boolean;
  streamUrl?: string;
  playlistContent?: string;
  quality?: string;
  referer?: string;
  mediaId?: string;
  provider?: string;
  subtitles?: Array<{ file: string; label: string; kind: string; default?: boolean }>;
  error?: string;
}> {
  try {
    const isTv = type === 'tv' || type === 'series';
    const embedUrl = isTv
      ? `https://www.2embed.cc/embedtv/${tmdbId}&s=${season}&e=${episode}`
      : `https://www.2embed.cc/embed/${tmdbId}`;

    const res1 = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.google.com/'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!res1.ok) throw new Error(`2embed HTTP ${res1.status}`);
    const html1 = await res1.text();

    const swishMatch = html1.match(/data-src="([^"]+swish[^"]+)"/i);
    if (!swishMatch) throw new Error('Direct stream source not available on 2embed for this title');
    const swishUrl = swishMatch[1];

    const res2 = await fetch(swishUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': embedUrl
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!res2.ok) throw new Error(`Swish HTTP ${res2.status}`);
    const html2 = await res2.text();

    const frameMatch = html2.match(/<iframe[^>]+id="framesrc"[^>]*src="([^"]+)"/i) || html2.match(/src="([a-zA-Z0-9_-]{8,})"[^>]*id="framesrc"/i);
    const mediaId = frameMatch ? frameMatch[1] : null;
    if (!mediaId) throw new Error('Media ID not found in player frame');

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
          const result = safeUnpack(packedMatch[0]);
          if (result && (result.includes('"hls4"') || result.includes('"hls2"') || result.includes('.m3u8') || result.includes('"file"'))) {
            unpacked = result;
            activeMirror = mirror;
            vcdnUrl = testUrl;
            break;
          }
        }
      } catch {}
    }

    if (!unpacked) throw new Error('Packed script not found on CDN mirrors');

    const hlsMatch = unpacked.match(/"hls4"\s*:\s*"([^"]+)"/) ||
                     unpacked.match(/"hls2"\s*:\s*"([^"]+)"/) ||
                     unpacked.match(/"file"\s*:\s*"([^"]+\.m3u8[^"]*)"/);
    if (!hlsMatch) throw new Error('HLS playlist link not found in unpacked source');

    let streamUrl = hlsMatch[1];
    if (streamUrl.startsWith('/')) {
      streamUrl = `${activeMirror}${streamUrl}`;
    }

    // Fetch master playlist in the SAME request to guarantee matching IP token
    const resMaster = await fetch(streamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': vcdnUrl
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!resMaster.ok) throw new Error(`Master playlist HTTP ${resMaster.status}`);
    const masterText = await resMaster.text();

    let finalPlaylistContent = masterText;
    let detectedQuality = 'Direct Native Stream';

    // Parse resolution from master playlist
    const resolutions = [...masterText.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map(m => ({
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

    // Check if master playlist points to a sub-playlist (e.g. index-v1-a1.m3u8)
    const masterLines = masterText.split('\n');
    const subPlaylistLine = masterLines.find(l => {
      const t = l.trim();
      return t && !t.startsWith('#') && (t.endsWith('.m3u8') || t.includes('.m3u8'));
    });

    if (subPlaylistLine) {
      const subUrl = new URL(subPlaylistLine.trim(), streamUrl).toString();
      const resSub = await fetch(subUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': vcdnUrl
        },
        signal: AbortSignal.timeout(8000)
      });
      if (resSub.ok) {
        const subText = await resSub.text();
        const baseSubUrl = new URL(subUrl);
        // Ensure all relative segment paths are converted to absolute URLs
        finalPlaylistContent = subText
          .split('\n')
          .map(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            return new URL(trimmed, baseSubUrl).toString();
          })
          .join('\n');
      }
    } else {
      // Master playlist already contains direct segments, resolve any relative paths
      const baseMasterUrl = new URL(streamUrl);
      finalPlaylistContent = masterText
        .split('\n')
        .map(line => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return line;
          return new URL(trimmed, baseMasterUrl).toString();
        })
        .join('\n');
    }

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
      playlistContent: finalPlaylistContent,
      quality: detectedQuality,
      referer: vcdnUrl,
      mediaId,
      provider: `Cinestream Direct HLS (${activeMirror.replace('https://', '')})`,
      subtitles: subtitleTracks,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to extract direct HLS stream',
    };
  }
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
      return res.status(400).json({ success: false, error: 'Missing tmdbId' });
    }

    const seasonNum = parseInt(String(season), 10) || 1;
    const epNum = parseInt(String(episode), 10) || 1;
    const normType = String(type) === 'tv' || String(type) === 'series' ? 'tv' : 'movie';

    const extracted = await extractM3u8From2Embed(String(tmdbId), normType, seasonNum, epNum);

    if (!extracted.success || (!extracted.streamUrl && !extracted.playlistContent)) {
      return res.status(404).json(extracted);
    }

    const proxyUrl = extracted.streamUrl
      ? `/api/stream/proxy?url=${encodeURIComponent(extracted.streamUrl)}&referer=${encodeURIComponent(extracted.referer || '')}`
      : undefined;

    return res.status(200).json({
      success: true,
      provider: extracted.provider,
      playlistContent: extracted.playlistContent,
      proxyStreamUrl: proxyUrl,
      rawStreamUrl: extracted.streamUrl,
      referer: extracted.referer,
      mediaId: extracted.mediaId,
      quality: extracted.quality || 'Direct Native Stream',
      subtitles: extracted.subtitles || []
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Resolver serverless error' });
  }
}
