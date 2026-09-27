// Vercel serverless handler — Direct HLS extractor via Playwright headless browser

// ─── Playwright + Sparticuz Chromium for serverless ───────────────────────
// We intercept the actual .m3u8 network request made by the player's JS
// instead of trying to scrape/unpack obfuscated JavaScript.
// This is the only reliable method after all major providers added JS encryption.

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

async function extractM3u8WithPlaywright(
  tmdbId: string | number,
  type: 'movie' | 'tv' | 'series',
  season: number,
  episode: number
): Promise<ExtractResult> {
  const isTv = type === 'tv' || type === 'series';
  const targetUrl = isTv
    ? `https://vidsrc.sh/embed/tv/id/${tmdbId}/${season}/${episode}`
    : `https://vidsrc.sh/embed/movie/id/${tmdbId}`;

  let browser: any = null;

  try {
    // Dynamically import to avoid issues when running locally without chromium
    const { chromium: playwrightChromium } = await import('playwright-core');
    const chromium = await import('@sparticuz/chromium');

    const executablePath = await (chromium as any).default.executablePath();

    browser = await playwrightChromium.launch({
      args: (chromium as any).default.args,
      executablePath,
      headless: true,
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const page = await context.newPage();

    // Collect intercepted m3u8 URLs from network traffic
    const capturedM3u8: string[] = [];
    const capturedReferer = { value: targetUrl };

    page.on('request', (request: any) => {
      const url = request.url();
      // Capture m3u8 playlist requests — these are the real stream URLs
      if (url.includes('.m3u8') && !url.includes('thumbnail') && !url.includes('preview')) {
        capturedM3u8.push(url);
        // The referer header used for this request
        const headers = request.headers();
        if (headers['referer']) capturedReferer.value = headers['referer'];
      }
    });

    // Navigate to the embed player
    await page.goto(targetUrl, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });

    // Wait up to 15 seconds for an m3u8 to be captured
    // Some players need a user interaction to start, so we also click the play area
    if (capturedM3u8.length === 0) {
      try {
        await page.click('body', { timeout: 3000 });
      } catch {}
      await page.waitForTimeout(8000);
    }

    // If still nothing, wait a bit more
    if (capturedM3u8.length === 0) {
      await page.waitForTimeout(5000);
    }

    await browser.close();
    browser = null;

    if (capturedM3u8.length === 0) {
      return {
        success: false,
        error: 'No HLS stream intercepted from vidsrc.sh — player may require additional interaction or the title is unavailable',
      };
    }

    // Prefer master playlists (no resolution segment in URL), then any m3u8
    // Master playlists typically don't have "seg" or "index" in their path
    const masterCandidates = capturedM3u8.filter(
      u => !u.includes('/seg') && !u.includes('index-') && !u.includes('chunk')
    );
    const streamUrl = masterCandidates.length > 0 ? masterCandidates[0] : capturedM3u8[0];

    // Fetch the playlist content to rewrite relative URLs to absolute
    let playlistContent: string | undefined;
    let detectedQuality = 'Direct Native Stream (vidsrc.sh)';

    try {
      const resMaster = await fetch(streamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Referer': capturedReferer.value,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (resMaster.ok) {
        const masterText = await resMaster.text();

        // Detect quality from RESOLUTION tags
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

        if (subLine) {
          const subUrl = new URL(subLine.trim(), streamUrl).toString();
          try {
            const resSub = await fetch(subUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Referer': capturedReferer.value,
              },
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
            }
          } catch {}
        } else {
          // Master contains direct segments — rewrite relative URLs
          const baseMasterUrl = new URL(streamUrl);
          playlistContent = masterText.split('\n').map(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            return new URL(trimmed, baseMasterUrl).toString();
          }).join('\n');
        }
      }
    } catch {}

    return {
      success: true,
      streamUrl,
      playlistContent,
      quality: detectedQuality,
      referer: capturedReferer.value,
      provider: 'Cinestream Direct HLS (vidsrc.sh via Playwright)',
      subtitles: [],
    };
  } catch (err: any) {
    if (browser) {
      try { await browser.close(); } catch {}
    }
    return {
      success: false,
      error: `Playwright extraction failed: ${err?.message || 'Unknown error'}`,
    };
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

    const extracted = await extractM3u8WithPlaywright(String(tmdbId), normType, seasonNum, epNum);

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
