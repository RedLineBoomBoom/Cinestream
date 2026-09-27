// @ts-nocheck
import { Buffer } from 'node:buffer';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const { url: targetUrl, referer } = req.query || {};

    if (!targetUrl || typeof targetUrl !== 'string') {
      return res.status(400).end('Missing url parameter');
    }

    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        ...(referer ? { Referer: String(referer) } : { Referer: 'https://cloudorchestranova.com/' })
      },
      signal: AbortSignal.timeout(20000)
    });

    if (!upstream.ok) {
      return res.status(upstream.status).end(`Upstream returned HTTP ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || '';
    const isM3u8 = contentType.includes('mpegurl') || targetUrl.includes('.m3u8');
    const isVideoChunk = targetUrl.includes('/content/') || targetUrl.includes('page-') || targetUrl.includes('.ts') || targetUrl.includes('.m4s');
    const isSubtitle = !isVideoChunk && (targetUrl.includes('.vtt') || targetUrl.includes('.srt'));

    if (isM3u8) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        return res.status(502).end('Upstream stream playlist invalid or returned error page');
      }
      const baseUrl = new URL(targetUrl);
      const lines = text.split('\n');

      const rewritten = lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            if (trimmed.includes('URI="')) {
              return line.replace(/URI="([^"]+)"/, (_match, uri) => {
                const absolute = new URL(uri, baseUrl).toString();
                return `URI="/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(String(referer || 'https://cloudorchestranova.com/'))}"`;
              });
            }
            return line;
          }
          const absolute = new URL(trimmed, baseUrl).toString();
          return `/api/stream/proxy?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(String(referer || 'https://cloudorchestranova.com/'))}`;
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-cache');
      return res.status(upstream.status).send(rewritten);
    } else if (isSubtitle) {
      const text = await upstream.text();
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(upstream.status).send(text);
    } else {
      // Binary video chunk (.ts, page-*.html, audio, video/mp2t)
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      const ab = await upstream.arrayBuffer();
      return res.status(upstream.status).send(Buffer.from(ab));
    }
  } catch (err: any) {
    return res.status(502).end(`Proxy error: ${err?.message}`);
  }
}
