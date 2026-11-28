import { parseSubtitles, type SubtitleCue } from './subtitleParser';

function formatVttTimestamp(seconds: number): string {
  const clamped = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalMs = Math.round(clamped * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;

  return (
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0') +
    '.' +
    String(ms).padStart(3, '0')
  );
}

/**
 * Serializes parsed SubtitleCue[] into a clean standard WebVTT document
 */
export function serializeCuesToVtt(cues: SubtitleCue[]): string {
  if (!cues || cues.length === 0) return 'WEBVTT\n\n';
  const blocks = cues.map(
    (c, idx) =>
      `${idx + 1}\n${formatVttTimestamp(c.start)} --> ${formatVttTimestamp(Math.max(c.start + 0.1, c.end))}\n${c.text}`
  );
  return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}

/**
 * Converts SRT or raw VTT subtitle text into clean, normalized WebVTT format
 */
export function convertSrtToVtt(srtContent: string): string {
  if (!srtContent) return 'WEBVTT\n\n';

  const parsed = parseSubtitles(srtContent);
  if (parsed.length > 0) {
    return serializeCuesToVtt(parsed);
  }

  if (srtContent.trim().startsWith('WEBVTT')) {
    return srtContent;
  }

  const normalized = srtContent
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(
      /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
      '$1.$2 --> $3.$4'
    );

  return `WEBVTT\n\n${normalized.trim()}\n`;
}

/**
 * Creates a blob object URL for a given subtitle content (SRT or VTT)
 */
export function createSubtitleBlobUrl(content: string): string {
  const vtt = convertSrtToVtt(content);
  const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
  return URL.createObjectURL(blob);
}
