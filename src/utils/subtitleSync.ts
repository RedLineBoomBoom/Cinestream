import { parseSubtitles, type SubtitleCue } from './subtitleParser';
import { serializeCuesToVtt } from './srtToVtt';

export type ReleaseSourceTier = 'bluray' | 'web' | 'hdtv' | 'dvd' | 'cam' | null;

export interface ParsedReleaseInfo {
  sourceTier: ReleaseSourceTier;
  streamingService: string | null;
  resolution: string | null;
  releaseGroup: string | null;
  editions: {
    extended: boolean;
    directorsCut: boolean;
    unrated: boolean;
    imax: boolean;
  };
  seasonEpisode: { season: number; episode: number } | null;
  isMultiEpisode: boolean;
  chapterNumber: number | null;
}

const GROUP_ALIASES: Record<string, string> = {
  yify: 'yts',
  yts: 'yts',
  'yts.mx': 'yts',
  'yts.lt': 'yts',
  'yts.ag': 'yts',
  'yts.am': 'yts',
};

const KNOWN_GROUPS = [
  'yts.mx',
  'yts.lt',
  'yts.ag',
  'yify',
  'yts',
  'rarbg',
  'flux',
  'ntb',
  'cakes',
  'ethel',
  'bonsaihd',
  '3ctweb',
  'strontium',
  'wiki',
  'evo',
  'pahe',
  'psa',
  'galaxyrg265',
  'galaxyrg',
  'ctrlhd',
  'sparks',
  'amiable',
  'tigole',
  'qxr',
  'edith',
  'ggwp',
  'gloriousmongoose',
  'ngp',
  'rovers',
  'dimension',
  'lol',
  'sva',
  'avs',
  'killers',
  'fleet',
  'ion10',
  'cmrg',
  'peculate',
  'successfulcrab',
];

export function parseReleaseMetadata(rawName: string): ParsedReleaseInfo {
  const text = (rawName || '').trim();
  const lower = text.toLowerCase();

  let sourceTier: ReleaseSourceTier = null;
  if (
    /\b(cam|hdcam|hdcamrip|camrip|telesync|hdts|hd-ts|tsrip|\bts\b|\bscr\b|screener|dvdscr|workprint|telecine|\bhdc\b)\b/i.test(
      lower
    )
  ) {
    sourceTier = 'cam';
  } else if (/\b(blu-?ray|bdrip|brrip|bdremux|bdr)\b/i.test(lower)) {
    sourceTier = 'bluray';
  } else if (
    /\b(web-?dl|webrip|web\.dl|webr|\bweb\b|amzn|nf|netflix|dsnp|hmax|atvp|pcok|crav|hulu)\b/i.test(
      lower
    )
  ) {
    sourceTier = 'web';
  } else if (/\b(hdtv|pdtv|dsr)\b/i.test(lower)) {
    sourceTier = 'hdtv';
  } else if (/\b(dvdrip|dvd-?r|dvd)\b/i.test(lower)) {
    sourceTier = 'dvd';
  }

  let streamingService: string | null = null;
  if (/\b(nf|netflix)\b/i.test(lower)) streamingService = 'nf';
  else if (/\b(amzn|amazon)\b/i.test(lower)) streamingService = 'amzn';
  else if (/\b(dsnp|disney)\b/i.test(lower)) streamingService = 'dsnp';
  else if (/\b(atvp|appletv)\b/i.test(lower)) streamingService = 'atvp';
  else if (/\b(hmax|max)\b/i.test(lower)) streamingService = 'hmax';
  else if (/\bcrav\b/i.test(lower)) streamingService = 'crav';
  else if (/\bhulu\b/i.test(lower)) streamingService = 'hulu';

  let resolution: string | null = null;
  if (/\b(2160p|4k|uhd)\b/i.test(lower)) resolution = '2160p';
  else if (/\b(1080p|1080i)\b/i.test(lower)) resolution = '1080p';
  else if (/\b720p\b/i.test(lower)) resolution = '720p';
  else if (/\b480p\b/i.test(lower)) resolution = '480p';

  let releaseGroup: string | null = null;
  for (const g of KNOWN_GROUPS) {
    const escaped = g.replace(/\./g, '\\.');
    if (new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, 'i').test(lower)) {
      releaseGroup = GROUP_ALIASES[g] || g;
      break;
    }
  }
  if (!releaseGroup) {
    const cleanNoExt = text.replace(/\.(mkv|mp4|avi|srt|vtt|ass|sub)$/i, '').replace(/[._](id|ind|eng|en|hi)$/i, '');
    const tailMatch = cleanNoExt.match(/[-\[]([A-Za-z0-9.]{2,18})\]?$/);
    if (tailMatch) {
      const cand = tailMatch[1].toLowerCase();
      if (!/^(1080p|720p|2160p|x264|x265|h264|hevc|bluray|webrip|web-dl|aac|ddp5|5\.1)$/i.test(cand)) {
        releaseGroup = GROUP_ALIASES[cand] || cand;
      }
    }
  }

  const editions = {
    extended: /\b(extended|more[.\s_-]+fun[.\s_-]+stuff)\b/i.test(lower),
    directorsCut: /\b(director'?s?[.\s_-]*cut)\b/i.test(lower),
    unrated: /\b(unrated|uncut)\b/i.test(lower),
    imax: /\bimax\b/i.test(lower),
  };

  const isMultiEpisode =
    /\bS\d{1,2}E\d{1,2}\s*[-~]\s*(?:S\d{1,2})?E?\d{1,2}\b/i.test(text) ||
    /\bE\d{1,2}\s*[-~]\s*E\d{1,2}\b/i.test(text);

  let seasonEpisode: { season: number; episode: number } | null = null;
  const seMatch = text.match(/\bS(\d{1,2})[.\s_-]*E(\d{1,3})\b/i) || text.match(/\b(\d{1,2})x(\d{2})\b/i);
  if (seMatch) {
    seasonEpisode = {
      season: parseInt(seMatch[1], 10),
      episode: parseInt(seMatch[2], 10),
    };
  }

  let chapterNumber: number | null = null;
  const chMatch = text.match(/\b(?:chapter|bab|bagian)[.\s_-]*(\d{1,3})\b/i);
  if (chMatch) {
    chapterNumber = parseInt(chMatch[1], 10);
  }

  return {
    sourceTier,
    streamingService,
    resolution,
    releaseGroup,
    editions,
    seasonEpisode,
    isMultiEpisode,
    chapterNumber,
  };
}

export interface SubtitleScoreContext {
  streamFileName?: string;
  inferredStreamFps?: number;
  isTv?: boolean;
  season?: number;
  episode?: number;
  altSeason?: number;
  altEpisode?: number;
  episodeTitle?: string;
}

export interface RankableSubtitle {
  release?: string;
  fileName?: string;
  movieReleaseName?: string;
  fps?: number;
  downloads?: number;
  rating?: number;
  hearingImpaired?: boolean;
  foreignPartsOnly?: boolean;
  bad?: boolean;
}

/**
 * Scores a subtitle candidate against the active Server 0 video stream metadata.
 */
export function scoreSubtitleRelease(
  sub: RankableSubtitle,
  ctx: SubtitleScoreContext = {}
): number {
  const combined = `${sub.fileName || ''} ${sub.movieReleaseName || ''} ${sub.release || ''}`.trim();
  const subMeta = parseReleaseMetadata(combined);
  const streamMeta = ctx.streamFileName ? parseReleaseMetadata(ctx.streamFileName) : null;

  let score = 100;

  if (sub.bad) score -= 450;

  // Penalize Forced / Foreign-Parts-Only tracks so full dialogue subtitles are always preferred
  if (
    sub.foreignPartsOnly ||
    /\b(forced|foreign[._\s-]*parts|non[._\s-]*english)\b/i.test(combined)
  ) {
    score -= 500;
  }

  // 1. Multi-episode combined SRT packs (e.g. S01E01-E04) break single episode timing
  if (ctx.isTv && subMeta.isMultiEpisode) {
    score -= 550;
  }

  // 2. CAM / TS / Screener theater recordings have wildly drifted FPS & missing scenes
  const streamIsCam = streamMeta?.sourceTier === 'cam';
  if (!streamIsCam && subMeta.sourceTier === 'cam') {
    score -= 600;
  }
  if (!ctx.isTv && !streamIsCam && sub.fps && sub.fps >= 29.5) {
    // 29.97 / 30.000 fps on theatrical movies is almost always a phone/HDCAM rip
    score -= 350;
  }

  // 3. Edition / Cut mismatch (Extended vs Theatrical, Director's Cut, Unrated)
  const streamExtended = Boolean(streamMeta?.editions.extended);
  const streamDc = Boolean(streamMeta?.editions.directorsCut);
  const streamUnrated = Boolean(streamMeta?.editions.unrated);

  if (subMeta.editions.extended !== streamExtended) score -= 350;
  if (subMeta.editions.directorsCut !== streamDc) score -= 320;
  if (subMeta.editions.unrated !== streamUnrated) score -= 260;

  // 4. TV Episode / Chapter verification
  if (ctx.isTv) {
    if (subMeta.seasonEpisode) {
      const { season: ss, episode: se } = subMeta.seasonEpisode;
      const matchesStreamSe =
        streamMeta?.seasonEpisode &&
        streamMeta.seasonEpisode.season === ss &&
        streamMeta.seasonEpisode.episode === se;
      const matchesPrimary = ctx.season === ss && ctx.episode === se;
      const matchesAlt = ctx.altSeason === ss && ctx.altEpisode === se;

      if (matchesStreamSe) {
        score += 150;
      } else if (streamMeta?.seasonEpisode) {
        // Stream explicitly specifies a different SxxEyy than this subtitle
        if (matchesPrimary || matchesAlt) {
          score += 20;
        } else {
          score -= 450;
        }
      } else if (matchesPrimary || matchesAlt) {
        score += 90;
      } else {
        score -= 450;
      }
    }

    if (streamMeta?.chapterNumber && subMeta.chapterNumber) {
      if (streamMeta.chapterNumber === subMeta.chapterNumber) {
        score += 120;
      } else {
        score -= 300;
      }
    }

    if (ctx.episodeTitle) {
      const cleanEpTitle = ctx.episodeTitle
        .toLowerCase()
        .replace(/^(episode|chapter|bab|part|bagian)\s*\d+\s*[:.-]?\s*/i, '')
        .trim();
      if (cleanEpTitle.length >= 4) {
        const words = cleanEpTitle.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
        const lowerCombined = combined.toLowerCase();
        if (words.length > 0 && words.every((w) => lowerCombined.includes(w))) {
          score += 130;
        } else if (words.length >= 2 && words.filter((w) => lowerCombined.includes(w)).length >= 2) {
          score += 80;
        }
      }
    }
  }

  // 5. Source Tier & Release Group Matching against Stream Filename
  if (streamMeta) {
    if (streamMeta.releaseGroup && subMeta.releaseGroup) {
      if (streamMeta.releaseGroup === subMeta.releaseGroup) {
        score += 220;
      }
    }

    if (streamMeta.streamingService && subMeta.streamingService) {
      if (streamMeta.streamingService === subMeta.streamingService) {
        score += 140;
      } else {
        score -= 40;
      }
    }

    if (streamMeta.sourceTier && subMeta.sourceTier) {
      if (streamMeta.sourceTier === subMeta.sourceTier) {
        score += 180;
      } else if (
        (streamMeta.sourceTier === 'bluray' || streamMeta.sourceTier === 'web') &&
        (subMeta.sourceTier === 'bluray' || subMeta.sourceTier === 'web')
      ) {
        score += 35;
      } else if (subMeta.sourceTier === 'dvd') {
        score -= 65;
      }
    } else if (!streamMeta.sourceTier) {
      if (subMeta.sourceTier === 'web' || subMeta.sourceTier === 'bluray') score += 95;
      else if (subMeta.sourceTier === 'dvd') score -= 30;
    }

    if (streamMeta.resolution && subMeta.resolution && streamMeta.resolution === subMeta.resolution) {
      score += 45;
    }
  } else {
    // Generic high-definition digital preference when streamFileName is unavailable
    if (subMeta.sourceTier === 'web') score += 105;
    else if (subMeta.sourceTier === 'bluray') score += 95;
    else if (subMeta.sourceTier === 'dvd') score -= 35;

    if (subMeta.resolution === '1080p') score += 55;
    else if (subMeta.resolution === '2160p') score += 45;
    else if (subMeta.resolution === '720p') score += 30;
  }

  // 6. Frame Rate (FPS) Match
  const targetFps =
    ctx.inferredStreamFps && ctx.inferredStreamFps > 0
      ? ctx.inferredStreamFps
      : streamMeta?.sourceTier === 'bluray' || streamMeta?.releaseGroup === 'yts'
      ? 23.976
      : 0;

  if (targetFps > 0 && sub.fps && sub.fps > 0) {
    const fpsDiff = Math.abs(sub.fps - targetFps);
    if (fpsDiff <= 0.06) {
      score += 95;
    } else if (
      (Math.abs(targetFps - 23.976) < 0.1 && Math.abs(sub.fps - 25.0) < 0.1) ||
      (Math.abs(targetFps - 25.0) < 0.1 && Math.abs(sub.fps - 23.976) < 0.1)
    ) {
      score -= 125;
    } else if (fpsDiff > 1.0) {
      score -= 90;
    }
  }

  // 7. Slight preference for clean dialogue tracks over Hearing Impaired [SOUND] tags
  if (!sub.hearingImpaired) {
    score += 15;
  }

  // 8. Community downloads & rating (capped so old DVDRip/HDCAM downloads never beat exact BluRay/WEB-DL match)
  if (sub.downloads && sub.downloads > 0) {
    score += Math.min(Math.log10(sub.downloads + 1) * 14, 65);
  }
  if (sub.rating && sub.rating > 0) {
    score += Math.min(sub.rating * 4, 30);
  }

  return Math.round(score);
}

/**
 * Infers the true frame rate (e.g. 23.976 vs 25.000) of the stream from the highest-matching English tracks.
 */
export function inferStreamFpsFromCandidates(
  streamFileName: string | undefined,
  englishSubs: RankableSubtitle[],
  ctx: Omit<SubtitleScoreContext, 'inferredStreamFps'> = {}
): number | undefined {
  const validWithFps = englishSubs.filter(
    (s) => s.fps && s.fps >= 23 && s.fps <= 26 && !s.bad
  );
  if (validWithFps.length === 0) {
    const meta = streamFileName ? parseReleaseMetadata(streamFileName) : null;
    if (meta?.sourceTier === 'bluray' || meta?.releaseGroup === 'yts') return 23.976;
    return undefined;
  }

  const ranked = validWithFps
    .map((s) => ({
      sub: s,
      sc: scoreSubtitleRelease(s, { ...ctx, streamFileName }),
    }))
    .filter((x) => x.sc > 80)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 5);

  if (ranked.length === 0) return undefined;

  let weight23976 = 0;
  let weight24 = 0;
  let weight25 = 0;

  for (const item of ranked) {
    const fps = item.sub.fps!;
    const w = Math.max(1, item.sc);
    if (Math.abs(fps - 23.976) <= 0.03) weight23976 += w;
    else if (Math.abs(fps - 24.0) <= 0.03) weight24 += w;
    else if (Math.abs(fps - 25.0) <= 0.05) weight25 += w;
  }

  if (weight25 > weight23976 * 1.25 && weight25 > weight24 * 1.25) return 25.0;
  if (weight23976 >= weight24 && weight23976 > 0) return 23.976;
  if (weight24 > 0) return 24.0;
  return undefined;
}

const CREDIT_CUE_REGEX =
  /\b(penerjemah|terjemahan|diterjemahkan|sub\s*by|subs?\s*indo|synch?(?:ed)?\s*by|resync|translated\s*by|subscene|opensubtitles|blogspot|wordpress|pay\s*per\s*request|subtitle\s*oleh|follow\s*@|ripped\s*by)\b/i;

function filterDialogueCues(cues: SubtitleCue[]): SubtitleCue[] {
  return cues.filter((c) => {
    const t = c.text.trim();
    if (!t || t.length < 2) return false;
    if (CREDIT_CUE_REGEX.test(t)) return false;
    const stripped = t.replace(/\[[^\]]*\]|\([^)]*\)|[♪♫♬#\-\s]+/g, '').trim();
    if (!stripped) return false;
    const dur = c.end - c.start;
    if (dur < 0.15 || dur > 12) return false;
    return true;
  });
}

export interface CueAlignmentResult {
  applied: boolean;
  scale: number;
  offsetSeconds: number;
  inlierRatio: number;
  tightInlierRatio: number;
  isLikelyWrongContent: boolean;
  reason: string;
}

/**
 * Fast (<15ms) mathematical cue cross-correlation & linear FPS drift solver.
 * Aligns target (e.g. Indonesian) cues to a verified reference (e.g. English BluRay/WEB-DL) cue timeline,
 * eliminating both studio/Netflix intro offsets (+/- 120s) AND 23.976 <-> 25.000 fps PAL drift.
 */
export function computeCueAlignment(
  targetCues: SubtitleCue[],
  refCues: SubtitleCue[]
): CueAlignmentResult {
  const sub = filterDialogueCues(targetCues);
  const ref = filterDialogueCues(refCues);

  if (sub.length < 20 || ref.length < 20) {
    return {
      applied: false,
      scale: 1.0,
      offsetSeconds: 0,
      inlierRatio: 1,
      tightInlierRatio: 1,
      isLikelyWrongContent: false,
      reason: 'insufficient_cues',
    };
  }

  const FPS_SCALES = [
    1.0,
    25000 / 23976, // 25.000 fps subtitle -> 23.976 fps video (1.042709x)
    23976 / 25000, // 23.976 fps subtitle -> 25.000 fps video (0.95904x)
    24000 / 23976, // 24.000 fps subtitle -> 23.976 fps video (1.001x)
    23976 / 24000, // 23.976 fps subtitle -> 24.000 fps video (0.999x)
  ];

  const MAX_SHIFT = 120; // +/- 120s covers studio logos, Netflix intros, and TV recaps
  const BIN_SIZE = 0.1;
  const NUM_BINS = Math.ceil((MAX_SHIFT * 2) / BIN_SIZE) + 1;
  const bins = new Float32Array(NUM_BINS);
  const midRefTime = ref[Math.floor(ref.length / 2)].start;

  let best = {
    score: -1,
    scale: 1.0,
    offsetSeconds: 0,
    tightInliers: 0,
    broadInliers: 0,
    earlyInliers: 0,
    lateInliers: 0,
  };

  for (const scale of FPS_SCALES) {
    bins.fill(0);
    let rIdx = 0;

    for (let i = 0; i < sub.length; i++) {
      const sStart = sub[i].start * scale;
      const sDur = (sub[i].end - sub[i].start) * scale;

      while (rIdx < ref.length && ref[rIdx].start < sStart - MAX_SHIFT) {
        rIdx++;
      }

      for (let j = rIdx; j < ref.length; j++) {
        const delta = ref[j].start - sStart;
        if (delta > MAX_SHIFT) break;

        const rDur = ref[j].end - ref[j].start;
        const durSim = Math.max(0.2, 1 - Math.abs(sDur - rDur) / Math.max(sDur, rDur, 1));
        const bin = Math.round((delta + MAX_SHIFT) / BIN_SIZE);

        if (bin >= 2 && bin < NUM_BINS - 2) {
          bins[bin - 2] += 0.25 * durSim;
          bins[bin - 1] += 0.65 * durSim;
          bins[bin] += 1.0 * durSim;
          bins[bin + 1] += 0.65 * durSim;
          bins[bin + 2] += 0.25 * durSim;
        }
      }
    }

    const peaks: Array<{ bin: number; val: number }> = [];
    for (let b = 2; b < NUM_BINS - 2; b++) {
      const v = bins[b];
      if (v > bins[b - 1] && v >= bins[b + 1] && v > 4) {
        peaks.push({ bin: b, val: v });
      }
    }
    peaks.sort((a, b) => b.val - a.val);

    for (const pk of peaks.slice(0, 3)) {
      const coarseOffset = pk.bin * BIN_SIZE - MAX_SHIFT;
      const residuals: number[] = [];
      let earlyInliers = 0;
      let lateInliers = 0;
      let totalOverlapSec = 0;
      let k = 0;

      for (let i = 0; i < sub.length; i++) {
        const st = sub[i].start * scale + coarseOffset;
        const en = sub[i].end * scale + coarseOffset;

        while (k < ref.length - 1 && ref[k + 1].start <= st + 0.65) {
          k++;
        }

        let bestRes = 999;
        const lo = Math.max(0, k - 2);
        const hi = Math.min(ref.length - 1, k + 2);
        for (let m = lo; m <= hi; m++) {
          const ov = Math.min(en, ref[m].end) - Math.max(st, ref[m].start);
          if (ov > 0) totalOverlapSec += ov;
          const res = ref[m].start - st;
          if (Math.abs(res) < Math.abs(bestRes)) bestRes = res;
        }

        if (Math.abs(bestRes) <= 0.55) {
          residuals.push(bestRes);
          if (st < midRefTime) earlyInliers++;
          else lateInliers++;
        }
      }

      if (residuals.length < 18) continue;
      residuals.sort((a, b) => a - b);
      const medianRes = residuals[Math.floor(residuals.length / 2)];
      const refinedOffset = coarseOffset + medianRes;

      let tightInliers = 0;
      k = 0;
      for (let i = 0; i < sub.length; i++) {
        const st = sub[i].start * scale + refinedOffset;
        while (
          k < ref.length - 1 &&
          Math.abs(ref[k + 1].start - st) <= Math.abs(ref[k].start - st)
        ) {
          k++;
        }
        if (Math.abs(ref[k].start - st) <= 0.35) {
          tightInliers++;
        }
      }

      // Slight 1.02x prior for scale === 1.0 so non-1.0 FPS scaling is only selected when genuinely superior
      const scalePrior = scale === 1.0 ? 1.02 : 1.0;
      const score = (tightInliers * 2.0 + residuals.length + totalOverlapSec * 0.15) * scalePrior;

      if (score > best.score) {
        best = {
          score,
          scale,
          offsetSeconds: Math.round(refinedOffset * 1000) / 1000,
          tightInliers,
          broadInliers: residuals.length,
          earlyInliers,
          lateInliers,
        };
      }
    }
  }

  const minLen = Math.min(sub.length, ref.length);
  const inlierRatio = best.broadInliers / minLen;
  const tightInlierRatio = best.tightInliers / minLen;

  // Detect mis-tagged wrong episode / completely different cut when both tracks have ample dialogue
  const isLikelyWrongContent =
    sub.length >= 60 &&
    ref.length >= 60 &&
    (tightInlierRatio < 0.32 || inlierRatio < 0.42);

  if (
    best.broadInliers < 20 ||
    inlierRatio < 0.45 ||
    tightInlierRatio < 0.36 ||
    best.earlyInliers < 5 ||
    best.lateInliers < 5
  ) {
    return {
      applied: false,
      scale: 1.0,
      offsetSeconds: 0,
      inlierRatio,
      tightInlierRatio,
      isLikelyWrongContent,
      reason: 'low_confidence',
    };
  }

  const needsAdjustment = best.scale !== 1.0 || Math.abs(best.offsetSeconds) >= 0.3;
  return {
    applied: needsAdjustment,
    scale: needsAdjustment ? best.scale : 1.0,
    offsetSeconds: needsAdjustment ? best.offsetSeconds : 0,
    inlierRatio,
    tightInlierRatio,
    isLikelyWrongContent: false,
    reason: needsAdjustment ? 'synced' : 'already_in_sync',
  };
}

/**
 * Aligns raw target subtitle text (SRT/VTT) against raw reference subtitle text,
 * returning clean WebVTT content and alignment diagnostics.
 */
export function syncSubtitleTextToReference(
  rawTargetText: string,
  rawRefText?: string | null
): {
  vttText: string;
  alignment: CueAlignmentResult;
} {
  const targetCues = parseSubtitles(rawTargetText);
  if (targetCues.length === 0) {
    return {
      vttText: 'WEBVTT\n\n',
      alignment: {
        applied: false,
        scale: 1.0,
        offsetSeconds: 0,
        inlierRatio: 0,
        tightInlierRatio: 0,
        isLikelyWrongContent: true,
        reason: 'empty_target',
      },
    };
  }

  // Strip obvious translator spam/watermark cues only when they sit outside real dialogue? No, keep normal text intact,
  // only adjust timestamps when reference track is available.
  if (!rawRefText) {
    return {
      vttText: serializeCuesToVtt(targetCues),
      alignment: {
        applied: false,
        scale: 1.0,
        offsetSeconds: 0,
        inlierRatio: 1,
        tightInlierRatio: 1,
        isLikelyWrongContent: false,
        reason: 'no_reference',
      },
    };
  }

  const refCues = parseSubtitles(rawRefText);
  const alignment = computeCueAlignment(targetCues, refCues);

  if (!alignment.applied) {
    return {
      vttText: serializeCuesToVtt(targetCues),
      alignment,
    };
  }

  const syncedCues: SubtitleCue[] = targetCues
    .map((c) => {
      const start = c.start * alignment.scale + alignment.offsetSeconds;
      const end = c.end * alignment.scale + alignment.offsetSeconds;
      if (end <= 0.05) return null;
      const clampedStart = Math.max(0, start);
      const clampedEnd = Math.max(clampedStart + 0.12, end);
      return {
        start: clampedStart,
        end: clampedEnd,
        text: c.text,
      };
    })
    .filter((c): c is SubtitleCue => c !== null);

  return {
    vttText: serializeCuesToVtt(syncedCues),
    alignment,
  };
}
