export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export function parseSubtitles(content: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const timeRegex = /(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{3})/;

  function parseSeconds(h?: string, m?: string, s?: string, ms?: string): number {
    const hours = h ? parseInt(h, 10) : 0;
    const minutes = m ? parseInt(m, 10) : 0;
    const seconds = s ? parseInt(s, 10) : 0;
    const milliseconds = ms ? parseInt(ms, 10) : 0;
    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
  }

  let currentCue: SubtitleCue | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (currentCue && currentCue.text) {
        cues.push(currentCue);
        currentCue = null;
      }
      continue;
    }

    const match = line.match(timeRegex);
    if (match) {
      if (currentCue && currentCue.text) {
        cues.push(currentCue);
      }
      const start = parseSeconds(match[1], match[2], match[3], match[4]);
      const end = parseSeconds(match[5], match[6], match[7], match[8]);
      currentCue = { start, end, text: '' };
      continue;
    }

    if (currentCue) {
      const cleanLine = line.replace(/<[^>]+>/g, '').trim();
      if (cleanLine) {
        currentCue.text = currentCue.text ? `${currentCue.text}\n${cleanLine}` : cleanLine;
      }
    }
  }

  if (currentCue && currentCue.text) {
    cues.push(currentCue);
  }

  return cues;
}
