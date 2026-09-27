// Vercel serverless handler — Direct HLS extractor (lightweight fetch-based)
// Strategy: fetch vidsrc.sh embed page, find internal API/source endpoints,
// then extract the real m3u8 URL without needing a full headless browser.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface ExtractResult {
  success: boolean;
  streamUrl?: string;
  playlistContent?: string;
  quality?: string;
  referer?: string;
  provider?: string;
  subtitles?: Array<{ file: string; label: string; kind: string; default?: boolean }>;
  error?: string;
}

// Try to extract m3u8 from a provider page by fetching and scanning for known patterns
async function tryFetchM3u8(
  embedUrl: string,
  referer: string,
  timeout = 10000
): Promise<string | null> {
  try {
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': UA,
        'Referer': referer,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) return null;
    const html = await res.text();

    // Look for m3u8 URLs directly in page source
    const m3u8Match = html.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)/);
    if (m3u8Match) return m3u8Match[1];

    // Look for encoded/obfuscated source patterns
    const sourceMatch = html.match(/["']file["']\s*:\s*["'](https?:\/\/[^"']+)["']/);
    if (sourceMatch && (sourceMatch[1].includes('.m3u8') || sourceMatch[1].includes('manifest'))) {
      return sourceMatch[1];
    }

    return null;
  } catch {
    return null;
  }
}

// Try vidsrc.sh internal API paths to get source
async function tryVidsrcShAPI(
  tmdbId: string | number,
  type: 'movie' | 'tv',
  season: number,
  episode: number
): Promise<ExtractResult> {
  const isTv = type === 'tv';
  const baseReferer = isTv
    ? `https://vidsrc.sh/embed/tv/id/${tmdbId}/${season}/${episode}`
    : `https://vidsrc.sh/embed/movie/id/${tmdbId}`;

  // Try multiple known API patterns for vidsrc.sh and mirror sites
  const apiCandidates = [
    // vidsrc.sh source API
    isTv
      ? `https://vidsrc.sh/api/9/${tmdbId}/${season}/${episode}`
      : `https://vidsrc.sh/api/9/${tmdbId}`,
    // Alternative TMDB-based endpoints
    isTv
      ? `https://vidsrc.sh/embed/tv/tmdb/${tmdbId}/${season}/${episode}`
      : `https://vidsrc.sh/embed/movie/tmdb/${tmdbId}`,
    // vidsrc.in mirrors
    isTv
      ? `https://vidsrc.in/embed/tv/id/${tmdbId}/${season}/${episode}`
      : `https://vidsrc.in/embed/movie/id/${tmdbId}`,
    // vidsrc.pm
    isTv
      ? `https://vidsrc.pm/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`
      : `https://vidsrc.pm/embed/movie?tmdb=${tmdbId}`,
  ];

  for (const url of apiCandidates) {
    try {
      const m3u8Url = await tryFetchM3u8(url, baseReferer);
      if (m3u8Url) {
        return {
          success: true,
          streamUrl: m3u8Url,
          quality: 'Direct Native Stream',
          referer: url,
          provider: `Cinestream Direct HLS (${new URL(url).hostname})`,
          subtitles: [],
        };
      }
    } catch {}
  }

  return { success: false, error: 'No m3u8 found in any vidsrc endpoint' };
}

// Try embed.su which sometimes exposes m3u8 directly
async function tryEmbedSu(
  tmdbId: string | number,
  type: 'movie' | 'tv',
  season: number,
  episode: number
): Promise<ExtractResult> {
  const isTv = type === 'tv';
  const embedUrl = isTv
    ? `https://embed.su/embed/tv/${tmdbId}/${season}/${episode}`
    : `https://embed.su/embed/movie/${tmdbId}`;

  try {
    const res = await fetch(embedUrl, {
      headers: { 'User-Agent': UA, 'Referer': 'https://google.com/' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return { success: false, error: `embed.su HTTP ${res.status}` };
    const html = await res.text();

    // embed.su uses a JSON config object in script tag
    const configMatch = html.match(/window\.__config\s*=\s*({[^<]+})/);
    if (configMatch) {
      try {
        const config = JSON.parse(configMatch[1]);
        const sources = config?.sources || config?.playlist?.[0]?.sources;
        if (Array.isArray(sources)) {
          const hls = sources.find((s: any) => s.file?.includes('.m3u8') || s.type === 'hls');
          if (hls?.file) {
            return {
              success: true,
              streamUrl: hls.file,
              quality: 'Direct Native Stream (embed.su)',
              referer: embedUrl,
              provider: 'Cinestream Direct HLS (embed.su)',
              subtitles: [],
            };
          }
        }
      } catch {}
    }

    // Fallback: scan for m3u8 URLs in HTML
    const m3u8Match = html.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)/);
    if (m3u8Match) {
      return {
        success: true,
        streamUrl: m3u8Match[1],
        quality: 'Direct Native Stream (embed.su)',
        referer: embedUrl,
        provider: 'Cinestream Direct HLS (embed.su)',
        subtitles: [],
      };
    }
  } catch {}

  return { success: false, error: 'embed.su: no m3u8 found' };
}

// Main extraction function — tries multiple lightweight sources in order
async function extractDirectHls(
  tmdbId: string | number,
  type: 'movie' | 'tv',
  season: number,
  episode: number
): Promise<ExtractResult> {
  // Try vidsrc.sh variants first
  const vsResult = await tryVidsrcShAPI(tmdbId, type, season, episode);
  if (vsResult.success && vsResult.streamUrl) {
    // Fetch playlist content for blob URL creation
    return await enrichWithPlaylist(vsResult);
  }

  // Try embed.su
  const suResult = await tryEmbedSu(tmdbId, type, season, episode);
  if (suResult.success && suResult.streamUrl) {
    return await enrichWithPlaylist(suResult);
  }

  return {
    success: false,
    error: 'All direct HLS extraction methods failed for this title',
  };
}

// Fetch and rewrite playlist content to absolute URLs
async function enrichWithPlaylist(result: ExtractResult): Promise<ExtractResult> {
  if (!result.streamUrl) return result;

  try {
    const resMaster = await fetch(result.streamUrl, {
      headers: {
        'User-Agent': UA,
        'Referer': result.referer || '',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!resMaster.ok) return result;
    const masterText = await resMaster.text();

    // Detect quality from RESOLUTION tags
    let detectedQuality = result.quality || 'Direct Native Stream';
    const resolutions = [...masterText.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map(m => ({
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

    // Resolve sub-playlist if master points to another m3u8
    const masterLines = masterText.split('\n');
    const subLine = masterLines.find(l => {
      const t = l.trim();
      return t && !t.startsWith('#') && t.includes('.m3u8');
    });

    let playlistContent: string;
    if (subLine) {
      const subUrl = new URL(subLine.trim(), result.streamUrl).toString();
      try {
        const resSub = await fetch(subUrl, {
          headers: { 'User-Agent': UA, 'Referer': result.referer || '' },
          signal: AbortSignal.timeout(8000),
        });
        if (resSub.ok) {
          const subText = await resSub.text();
          const baseSubUrl = new URL(subUrl);
          playlistContent = subText.split('\n').map(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            return new URL(trimmed, baseSubUrl).toString();
          }).join('\n');
        } else {
          playlistContent = masterText;
        }
      } catch {
        playlistContent = masterText;
      }
    } else {
      const baseMasterUrl = new URL(result.streamUrl);
      playlistContent = masterText.split('\n').map(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return line;
        return new URL(trimmed, baseMasterUrl).toString();
      }).join('\n');
    }

    return { ...result, playlistContent, quality: detectedQuality };
  } catch {
    // Return without playlist content — use proxy URL instead
    return result;
  }
}

// ─── Handler ───────────────────────────────────────────────────────────────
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

    const extracted = await extractDirectHls(String(tmdbId), normType, seasonNum, epNum);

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
      quality: extracted.quality || 'Direct Native Stream',
      subtitles: extracted.subtitles || [],
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Resolver serverless error' });
  }
}
