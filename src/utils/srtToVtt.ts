/**
 * Converts SRT subtitle format text to standard WebVTT format
 */
export function convertSrtToVtt(srtContent: string): string {
  if (!srtContent) return 'WEBVTT\n\n';

  // If already WebVTT, return directly
  if (srtContent.trim().startsWith('WEBVTT')) {
    return srtContent;
  }

  // Normalize line endings
  let normalized = srtContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Convert SRT comma millisecond separators (00:00:00,000) to WebVTT period (00:00:00.000)
  normalized = normalized.replace(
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
