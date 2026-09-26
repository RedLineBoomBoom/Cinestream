import { extractM3u8From2Embed } from '../../src/server/streamResolverPlugin.js';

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

    if (!extracted.success || !extracted.streamUrl) {
      return res.status(404).json(extracted);
    }

    const proxyUrl = `/api/stream/proxy?url=${encodeURIComponent(extracted.streamUrl)}&referer=${encodeURIComponent(extracted.referer || '')}`;

    let detectedQuality = 'Direct Native Stream';
    try {
      const m3u8Check = await fetch(extracted.streamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          ...(extracted.referer ? { Referer: extracted.referer } : {})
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

    return res.status(200).json({
      success: true,
      provider: extracted.provider,
      proxyStreamUrl: proxyUrl,
      rawStreamUrl: extracted.streamUrl,
      referer: extracted.referer,
      mediaId: extracted.mediaId,
      quality: detectedQuality,
      subtitles: extracted.subtitles || []
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Resolver serverless error' });
  }
}
