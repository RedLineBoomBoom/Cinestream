import type { MediaItem, Server, Episode, Season, NextEpisodeAirInfo } from '../types/media';
import { createMovieServers, createTvServers, createHentaiServers } from '../data/mockCatalog';
import { HENTAI_CATALOG_REGISTRY } from '../services/hentaiEmbedResolver';
import { isAirDateReleased, isAirDateUnreleased, extractAirTimeOptions } from './releaseTime';

export function formatTime(seconds: number): string {
  if (isNaN(seconds)) return "00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatViews(count: number): string {
  if (count >= 1000000) {
    return (count / 1000000).toFixed(1) + 'M';
  }
  if (count >= 1000) {
    return (count / 1000).toFixed(1) + 'K';
  }
  return count.toString();
}

export function getQualityBadgeColor(quality: string): string {
  switch (quality) {
    case '4K ULTRA HD':
      return 'bg-[#0284C7]/20 text-white border border-[#0284C7]/40 font-semibold tracking-widest text-[9px] uppercase';
    case '1080p FHD':
      return 'bg-white/10 text-slate-200 border border-white/15 tracking-wider text-[9px] uppercase';
    case '720p HD':
      return 'bg-white/5 text-slate-300 border border-white/10 tracking-wider text-[9px] uppercase';
    default:
      return 'bg-white/5 text-slate-400 border border-white/5';
  }
}

export function formatRemainingTime(currentTime: number, duration: number, lang: 'id' | 'en' = 'id'): string {
  const remaining = Math.max(0, duration - currentTime);
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  if (h > 0) {
    return `${h}${lang === 'en' ? 'h' : 'j'} ${m}m ${lang === 'en' ? 'left' : 'tersisa'}`;
  }
  return `${Math.max(1, m)}m ${lang === 'en' ? 'left' : 'tersisa'}`;
}

export function formatRelativeDate(timestamp: number, lang: 'id' | 'en' = 'id'): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 5) return lang === 'en' ? 'Just now' : 'Baru saja';
  if (minutes < 60) return `${minutes} ${lang === 'en' ? 'min ago' : 'menit lalu'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${lang === 'en' ? 'hours ago' : 'jam lalu'}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return lang === 'en' ? 'Yesterday' : 'Kemarin';
  if (days < 7) return `${days} ${lang === 'en' ? 'days ago' : 'hari lalu'}`;
  return new Date(timestamp).toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
    month: 'short',
    day: 'numeric',
  });
}

export function parseDurationToSeconds(durationStr?: string | number): number {
  if (!durationStr) return 7200;
  if (typeof durationStr === 'number') {
    return durationStr > 300 ? durationStr : durationStr * 60;
  }
  const str = String(durationStr).trim();
  if (/^\d+$/.test(str)) {
    const num = parseInt(str, 10);
    return num > 300 ? num : num * 60;
  }
  let total = 0;
  const hMatch = str.match(/(\d+)\s*(?:j|h|hr|hour|hours)/i);
  const mMatch = str.match(/(\d+)\s*(?:m|min|mins|minute|minutes)/i);
  if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
  if (mMatch) total += parseInt(mMatch[1], 10) * 60;
  return total > 0 ? total : 7200;
}

export interface SeasonStatusDetail {
  seasonNumber: number;
  isOngoing: boolean;
  isCompleted: boolean;
  statusText: 'ON GOING' | 'COMPLETE';
  label: string;
}

export interface SeriesStatusInfo {
  status: 'ongoing' | 'completed';
  label: 'ON GOING' | 'COMPLETE';
  badgeClass: string;
  isOngoing: boolean;
  releasedEpisodes?: number;
  totalEpisodes?: number;
  progressText?: string;
  currentSeason?: number;
  totalSeasons?: number;
  completedSeasons?: number[];
  ongoingSeason?: number;
  completedSeasonsLabel?: string;
  ongoingSeasonLabel?: string;
  seasonBreakdown?: string;
  seasonsDetail?: SeasonStatusDetail[];
  nextEpisodeToAir?: string;
  nextEpisodeInfo?: NextEpisodeAirInfo;
}

/**
 * Helper to format season numbers into ranges, e.g. [1, 2, 3] -> "S1-S3", [1, 2] -> "S1-S2", [1] -> "S1"
 */
export function formatSeasonRange(seasons: number[]): string {
  if (!seasons || seasons.length === 0) return '';
  const sorted = Array.from(new Set(seasons)).filter((n) => typeof n === 'number' && n > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return '';

  const parts: string[] = [];
  let start = sorted[0];
  let end = start;

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? `S${start}` : `S${start}-S${end}`);
      start = sorted[i];
      end = start;
    }
  }
  parts.push(start === end ? `S${start}` : `S${start}-S${end}`);
  return parts.join(', ');
}

/**
 * Determine whether a series, anime, or drama is ON GOING or COMPLETE,
 * and calculate which seasons are complete and which season is still ongoing.
 */
export function getSeriesStatus(
  item: {
    type?: string;
    mediaType?: string;
    status?: string;
    isOngoing?: boolean;
    totalEpisodes?: number;
    releasedEpisodes?: number;
    currentSeasonTotalEpisodes?: number;
    currentSeasonReleasedEpisodes?: number;
    nextEpisodeToAir?: string;
    nextEpisodeInfo?: NextEpisodeAirInfo;
    seasons?: Array<{ seasonNumber?: number; episodeCount?: number; episodes?: any[]; name?: string }>;
    year?: number;
    currentSeason?: number;
    totalSeasons?: number;
    completedSeasons?: number[];
    ongoingSeason?: number;
    seasonBreakdown?: string;
    networks?: Array<string | { name?: string }>;
    originCountry?: string[];
    originalLanguage?: string;
    tmdbId?: number;
  } | null | undefined
): SeriesStatusInfo | null {
  if (!item) return null;

  const type = item.type || item.mediaType;
  if (type === 'movie') return null;

  const currentYear = new Date().getFullYear();

  // Derive season number: explicit field, or from seasons array
  const derivedSeasonNumber = (() => {
    if (item.currentSeason && item.currentSeason > 0) return item.currentSeason;
    if (item.seasons && item.seasons.length > 0) {
      const regular = item.seasons.filter((s) => (s.seasonNumber || 0) > 0);
      if (regular.length > 0) return regular[regular.length - 1].seasonNumber;
    }
    return undefined;
  })();

  const regularSeasonsCount = item.seasons && item.seasons.length > 0
    ? item.seasons.filter((s) => (s.seasonNumber || 0) > 0).length
    : undefined;

  const detectedTotalSeasons = item.totalSeasons || regularSeasonsCount || (derivedSeasonNumber ? Math.max(derivedSeasonNumber, 1) : 1);

  // Helper to build breakdown labels
  const buildResult = (
    isOngoing: boolean,
    relEp?: number,
    totEp?: number,
    progressText?: string,
    currSeasonNum?: number
  ): SeriesStatusInfo => {
    let ongoingSeason = item.ongoingSeason;
    let completedSeasons = item.completedSeasons;

    if (isOngoing) {
      ongoingSeason = ongoingSeason || currSeasonNum || derivedSeasonNumber || detectedTotalSeasons || 1;
      if (!completedSeasons) {
        completedSeasons = ongoingSeason > 1
          ? Array.from({ length: ongoingSeason - 1 }, (_, i) => i + 1)
          : [];
      }
    } else {
      ongoingSeason = undefined;
      if (!completedSeasons) {
        completedSeasons = detectedTotalSeasons > 0
          ? Array.from({ length: detectedTotalSeasons }, (_, i) => i + 1)
          : [1];
      }
    }

    const completedSeasonsLabel = completedSeasons.length > 0
      ? `${formatSeasonRange(completedSeasons)} COMPLETE`
      : undefined;

    const ongoingSeasonLabel = ongoingSeason
      ? `S${ongoingSeason} ON GOING`
      : undefined;

    // Discard stale cached seasonBreakdown if it contradicts resolved isOngoing state
    const cachedBreakdownValid =
      Boolean(item.seasonBreakdown) &&
      (isOngoing ? /ON\s*GOING/i.test(item.seasonBreakdown!) : !/ON\s*GOING/i.test(item.seasonBreakdown!));
    let seasonBreakdown = cachedBreakdownValid ? item.seasonBreakdown : undefined;
    if (!seasonBreakdown) {
      if (completedSeasonsLabel && ongoingSeasonLabel) {
        seasonBreakdown = `${completedSeasonsLabel} • ${ongoingSeasonLabel}`;
      } else if (ongoingSeasonLabel) {
        seasonBreakdown = ongoingSeasonLabel;
      } else if (completedSeasonsLabel) {
        seasonBreakdown = completedSeasonsLabel;
      } else {
        seasonBreakdown = isOngoing ? 'ON GOING' : 'COMPLETE';
      }
    }

    const seasonsDetail: SeasonStatusDetail[] = [];
    const maxSeason = Math.max(detectedTotalSeasons, ongoingSeason || 0, ...(completedSeasons || [1]));
    for (let s = 1; s <= maxSeason; s++) {
      const isThisOngoing = s === ongoingSeason;
      seasonsDetail.push({
        seasonNumber: s,
        isOngoing: isThisOngoing,
        isCompleted: !isThisOngoing,
        statusText: isThisOngoing ? 'ON GOING' : 'COMPLETE',
        label: isThisOngoing ? `S${s} ON GOING` : `S${s} COMPLETE`,
      });
    }

    return {
      status: isOngoing ? 'ongoing' : 'completed',
      label: isOngoing ? 'ON GOING' : 'COMPLETE',
      badgeClass: isOngoing
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm',
      isOngoing,
      releasedEpisodes: relEp,
      totalEpisodes: totEp,
      progressText,
      currentSeason: isOngoing ? (ongoingSeason || currSeasonNum || derivedSeasonNumber) : undefined,
      totalSeasons: detectedTotalSeasons,
      completedSeasons,
      ongoingSeason,
      completedSeasonsLabel,
      ongoingSeasonLabel,
      seasonBreakdown,
      seasonsDetail,
      nextEpisodeToAir: item.nextEpisodeToAir,
      nextEpisodeInfo: item.nextEpisodeInfo,
    };
  };

  const airOpts = extractAirTimeOptions(item);

  const hasNextEpInFuture = Boolean(
    (item.nextEpisodeToAir && isAirDateUnreleased(item.nextEpisodeToAir, airOpts)) ||
    (item.nextEpisodeInfo?.airDate && isAirDateUnreleased(item.nextEpisodeInfo.airDate, airOpts))
  );

  // 0. Ground Truth Inspection: If seasons array with episodes is provided, check actual episode air dates!
  if (item.seasons && item.seasons.length > 0) {
    const regularSeasons = item.seasons.filter((s) => (s.seasonNumber || 0) > 0);
    // Find the season that contains future/unreleased episodes
    const seasonWithFutureEps = regularSeasons.find((s) =>
      Array.isArray(s.episodes) && s.episodes.some((e) => Boolean(e.airDate && isAirDateUnreleased(e.airDate, airOpts)))
    );

    if (seasonWithFutureEps) {
      const ongoingSNum = Number(seasonWithFutureEps.seasonNumber || derivedSeasonNumber || 1);
      const eps = seasonWithFutureEps.episodes || [];
      const relEpsInSeason = eps.filter((e) => Boolean(e.airDate && isAirDateReleased(e.airDate, airOpts))).length;
      const totEpsInSeason = eps.length || seasonWithFutureEps.episodeCount || 10;

      // If previous seasons exist and this future season has 0 released episodes yet, completed seasons are COMPLETE
      if (relEpsInSeason === 0 && regularSeasons.length > 1 && ongoingSNum > 1) {
        const doneSeasons = regularSeasons
          .map((s) => Number(s.seasonNumber || 0))
          .filter((n) => n > 0 && n < ongoingSNum);
        return buildResult(false, undefined, undefined, undefined, doneSeasons.length > 0 ? doneSeasons[doneSeasons.length - 1] : undefined);
      }

      const progressText = relEpsInSeason > 0 && totEpsInSeason > 0 ? `Ep ${relEpsInSeason}/${totEpsInSeason}` : undefined;
      return buildResult(true, relEpsInSeason, totEpsInSeason, progressText, ongoingSNum);
    }

    // Also detect ground-truth completion: if all episodes in latest season have airDates that already passed
    // and there is no future next episode, override any stale cached isOngoing/releasedEpisodes snapshot!
    const latestRegularSeason = regularSeasons[regularSeasons.length - 1];
    if (
      !hasNextEpInFuture &&
      latestRegularSeason &&
      Array.isArray(latestRegularSeason.episodes) &&
      latestRegularSeason.episodes.length > 0 &&
      latestRegularSeason.episodes.every((e) => Boolean(e.airDate && isAirDateReleased(e.airDate, airOpts)))
    ) {
      const tot = latestRegularSeason.episodes.length;
      return buildResult(false, tot, tot, undefined, undefined);
    }
  }

  // 1. If explicit isOngoing is provided
  if (typeof item.isOngoing === 'boolean') {
    let isOngoing = item.isOngoing;

    // Safety check: if status explicitly indicates Ended / Finished / Canceled / Complete, it is completed
    const isStatusEnded = item.status && /ended|finished|canceled|cancelled|complete|tamat/i.test(item.status);
    if (isStatusEnded) {
      isOngoing = false;
    } else if (
      isOngoing &&
      !hasNextEpInFuture &&
      item.year &&
      item.year < currentYear - 1 &&
      !item.nextEpisodeToAir &&
      !item.status?.toLowerCase().includes('returning') &&
      !item.status?.toLowerCase().includes('production')
    ) {
      // Historical/older series (e.g. 2007, 2014) without active next episode or returning status are completed
      isOngoing = false;
    }

    const relEp = item.currentSeasonReleasedEpisodes ?? item.releasedEpisodes;
    const totEp = item.currentSeasonTotalEpisodes ?? item.totalEpisodes;

    // Critical check: if all episodes of the current/latest season have already been released
    if (
      isOngoing &&
      typeof relEp === 'number' &&
      typeof totEp === 'number' &&
      totEp > 0 &&
      relEp >= totEp &&
      !hasNextEpInFuture
    ) {
      isOngoing = false;
    }

    // If an explicit ongoing/returning series has 0 released episodes in a multi-season list and no future next ep, mark completed
    if (isOngoing && relEp === 0 && detectedTotalSeasons > 1 && !hasNextEpInFuture) {
      isOngoing = false;
    }

    const progressText = (isOngoing && relEp && totEp && totEp > 0 && relEp < totEp)
      ? `Ep ${relEp}/${totEp}`
      : (isOngoing && relEp ? `Ep ${relEp}` : undefined);

    return buildResult(isOngoing, relEp, totEp, progressText, isOngoing ? derivedSeasonNumber : undefined);
  }

  // 2. Check episodes count in current / latest season
  const relEp = item.currentSeasonReleasedEpisodes ?? item.releasedEpisodes;
  const totEp = item.currentSeasonTotalEpisodes ?? item.totalEpisodes;

  if (typeof relEp === 'number' && typeof totEp === 'number' && totEp > 0) {
    const isOngoing = relEp < totEp || hasNextEpInFuture;
    const progressText = isOngoing && relEp < totEp ? `Ep ${relEp}/${totEp}` : undefined;
    return buildResult(isOngoing, relEp, totEp, progressText, isOngoing ? derivedSeasonNumber : undefined);
  }

  // 3. Check seasons array if available (MediaItem)
  if (item.seasons && item.seasons.length > 0) {
    const regularSeasons = item.seasons.filter((s) => (s.seasonNumber || 0) > 0);
    const activeSeason = regularSeasons[regularSeasons.length - 1] || item.seasons[0];
    const seasonEpCount = activeSeason?.episodes?.length || activeSeason?.episodeCount || 0;
    const activeSeasonNum = activeSeason?.seasonNumber;

    const hasNextEp = hasNextEpInFuture;
    const isStatusOngoing = item.status && /returning|production|airing|current|running|ongoing|planned/i.test(item.status);
    const isStatusEnded = item.status && /ended|finished|canceled|complete|tamat/i.test(item.status);

    let isOngoing = false;
    if (hasNextEp) {
      isOngoing = true;
    } else if (totEp && seasonEpCount < totEp) {
      isOngoing = true;
    } else if (isStatusEnded) {
      isOngoing = false;
    } else if (totEp && seasonEpCount >= totEp) {
      // All scheduled episodes of active season are out
      isOngoing = false;
    } else if (isStatusOngoing && !totEp) {
      isOngoing = false;
    }

    const progressText = isOngoing && seasonEpCount > 0 && totEp && seasonEpCount < totEp ? `Ep ${seasonEpCount}/${totEp}` : undefined;

    return buildResult(isOngoing, seasonEpCount, totEp, progressText, isOngoing ? activeSeasonNum : undefined);
  }

  // 4. Status string evaluation
  if (item.status) {
    const lower = item.status.toLowerCase();
    const isEnded = lower.includes('ended') || lower.includes('finished') || lower.includes('complete') || lower.includes('tamat') || lower.includes('canceled');
    const isOngoing = !isEnded && hasNextEpInFuture && (lower.includes('returning') || lower.includes('production') || lower.includes('airing') || lower.includes('current') || lower.includes('running') || lower.includes('ongoing') || lower.includes('planned'));

    return buildResult(isOngoing, relEp, totEp, isOngoing && relEp ? `Ep ${relEp}` : undefined, isOngoing ? derivedSeasonNumber : undefined);
  }

  // 5. Fallback: default completed unless an explicit future episode is known
  return buildResult(hasNextEpInFuture, undefined, undefined, undefined, hasNextEpInFuture ? derivedSeasonNumber : undefined);
}

export interface ServerBadgeInfo {
  label: string;
  color: string;
}

/**
 * Bidirectional server name localization:
 * Translates server tag descriptions between Indonesian and English seamlessly.
 */
export function formatServerName(name: string, lang: 'id' | 'en' = 'id'): string {
  if (!name) return '';
  if (lang === 'en') {
    return name
      .replace(/\(Anti-Macet 4K\)/gi, '(Buffer-Free HD)')
      .replace(/\(Anti-Macet HD\)/gi, '(Buffer-Free HD)')
      .replace(/\(Anti-Macet\)/gi, '(Buffer-Free)')
      .replace(/\(Anti-Macot\)/gi, '(Buffer-Free)')
      .replace(/\(Ultra Stabil\)/gi, '(Ultra Stable)')
      .replace(/\(Sinema Asia & Anime\)/gi, '(Asian & Anime)')
      .replace(/\(Asia & Anime\)/gi, '(Asian & Anime)')
      .replace(/\(Multi-Sumber & Failover\)/gi, '(Multi-Source & Failover)')
      .replace(/\(Multi-Sumber\)/gi, '(Multi-Source)')
      .replace(/Server Indonesia TV/gi, 'Indonesia Cinema TV')
      .replace(/Server Indonesia/gi, 'Indonesia Cinema')
      .replace(/\(VidLink Sub Indo & Multi-Audio\)/gi, '(VidLink Multi-Sub & Multi-Audio)')
      .replace(/\(VidLink Sub Indo\)/gi, '(VidLink Multi-Sub)')
      .replace(/\(Videasy Sub Indo & Multi-Audio\)/gi, '(VidLink Multi-Sub & Multi-Audio)')
      .replace(/\(Videasy Sub Indo\)/gi, '(VidLink Multi-Sub)')
      .replace(/\(Multi-Sub & Cepat\)/gi, '(Multi-Sub & Fast Stream)')
      .replace(/\(Sub Indo & Multi-Audio\)/gi, '(Multi-Sub & Multi-Audio)')
      .replace(/\(Sub Indo Multi-Host\)/gi, '(Multi-Sub Host)')
      .replace(/\(Cadangan Siap Saji\)/gi, '(Instant Backup)')
      .replace(/\(Cadangan\)/gi, '(Backup)')
      .replace(/\(Audio Stereo Jernih\)/gi, '(Crystal Clear Audio)')
      .replace(/\(Dub Original & Multi-Audio\)/gi, '(Original Dub & Multi-Audio)')
      .replace(/\(Audio Jepang\)/gi, '(Japanese Audio)')
      .replace(/\(Bebas Iklan Native\)/gi, '(Ad-Free Native)')
      .replace(/\(Bebas Iklan\)/gi, '(Ad-Free)')
      .replace(/\(Sedang Maintenance\)/gi, '(Under Maintenance)');
  }

  // Indonesian localization
  return name
    .replace(/Indonesia Cinema TV/gi, 'Server Indonesia TV')
    .replace(/Indonesia Cinema/gi, 'Server Indonesia')
    .replace(/\(VidLink Multi-Sub & Multi-Audio\)/gi, '(VidLink Sub Indo & Multi-Audio)')
    .replace(/\(VidLink Multi-Sub\)/gi, '(VidLink Sub Indo)')
    .replace(/\(Videasy Multi-Sub & Multi-Audio\)/gi, '(VidLink Sub Indo & Multi-Audio)')
    .replace(/\(Videasy Multi-Sub\)/gi, '(VidLink Sub Indo)')
    .replace(/\(Buffer-Free 4K\)/gi, '(Anti-Macet HD)')
    .replace(/\(Buffer-Free HD\)/gi, '(Anti-Macet HD)')
    .replace(/\(Buffer-Free\)/gi, '(Anti-Macet)')
    .replace(/\(Ultra Stable\)/gi, '(Ultra Stabil)')
    .replace(/\(Asian & Anime\)/gi, '(Sinema Asia & Anime)')
    .replace(/\(Multi-Source & Failover\)/gi, '(Multi-Sumber & Failover)')
    .replace(/\(Multi-Source\)/gi, '(Multi-Sumber)')
    .replace(/\(Multi-Sub & Fast Stream\)/gi, '(Multi-Sub & Cepat)')
    .replace(/\(Multi-Sub Host\)/gi, '(Sub Indo Multi-Host)')
    .replace(/\(Instant Backup\)/gi, '(Cadangan Siap Saji)')
    .replace(/\(Backup\)/gi, '(Cadangan)')
    .replace(/\(Crystal Clear Audio\)/gi, '(Audio Stereo Jernih)')
    .replace(/\(Original Dub & Multi-Audio\)/gi, '(Dub Original & Multi-Audio)')
    .replace(/\(Japanese Audio\)/gi, '(Audio Jepang)')
    .replace(/\(Ad-Free Native\)/gi, '(Bebas Iklan Native)')
    .replace(/\(Ad-Free\)/gi, '(Bebas Iklan)')
    .replace(/\(Under Maintenance\)/gi, '(Sedang Maintenance)');
}

/**
 * Format server quality description dynamically based on active language.
 */
export function formatServerQuality(quality?: string, lang: 'id' | 'en' = 'id'): string {
  if (!quality) return '1080p FHD';
  if (lang === 'en') {
    return quality
      .replace(/\(Bebas Iklan Native\)/gi, '(Ad-Free Native)')
      .replace(/\(Bebas Iklan 1080p\)/gi, '(Ad-Free 1080p)')
      .replace(/\(Bebas Iklan\)/gi, '(No Ads)')
      .replace(/\(Audio Jepang\)/gi, '(Japanese Audio)')
      .replace(/\(Audio Asli Jepang\)/gi, '(Original JP Audio)')
      .replace(/\(Dub Asli\)/gi, '(Original Dub)');
  }

  // Indonesian localization
  return quality
    .replace(/\(Ad-Free Native\)/gi, '(Bebas Iklan Native)')
    .replace(/\(Ad-Free 1080p\)/gi, '(Bebas Iklan 1080p)')
    .replace(/\(Ad-Free\)/gi, '(Bebas Iklan)')
    .replace(/\(No Ads\)/gi, '(Bebas Iklan)')
    .replace(/\(Japanese Audio\)/gi, '(Audio Jepang)')
    .replace(/\(Original JP Audio\)/gi, '(Audio Asli Jepang)')
    .replace(/\(Original Dub\)/gi, '(Dub Asli)');
}

/**
 * Formats an HLS stream level resolution (width x height) into standard human-friendly broadcast tiers.
 * Correctly maps Cinemascope / Widescreen cropped resolutions (e.g. 1920x800, 1920x804, 1920x816)
 * to 1080p Full HD rather than raw cropped heights like "800p".
 */
export function formatHlsQualityLabel(
  width: number,
  height: number,
  lang: 'id' | 'en' = 'id'
): { label: string; badge: string; resDetail: string } {
  const w = width || 0;
  const h = height || 0;

  // 4K UHD: 3840x2160 or Cinemascope 3840x1600
  if (w >= 3800 || h >= 2100) {
    const isWidescreen = h > 0 && h < 2160;
    return {
      label: '4K Ultra HD',
      badge: '4K UHD',
      resDetail: w && h ? `${w}×${h}${isWidescreen ? ' (Cinemascope)' : ''}` : '2160p',
    };
  }

  // 2K QHD: 2560x1440 or Cinemascope 2560x1080
  if (w >= 2500 || h >= 1400) {
    const isWidescreen = h > 0 && h < 1440;
    return {
      label: '2K QHD',
      badge: '2K QHD',
      resDetail: w && h ? `${w}×${h}${isWidescreen ? ' (Cinemascope)' : ''}` : '1440p',
    };
  }

  // 1080p Full HD: Standard 1920x1080 OR Cinemascope 1920x800 / 1920x804 / 1920x816 / 1920x960
  if (w >= 1800 || h >= 800) {
    const isWidescreen = h > 0 && h < 1080;
    return {
      label: '1080p FHD',
      badge: '1080p',
      resDetail: w && h ? `${w}×${h}${isWidescreen ? (lang === 'en' ? ' (Cinemascope)' : ' (Layar Lebar)') : ''}` : '1080p',
    };
  }

  // 720p HD: Standard 1280x720 OR Cinemascope 1280x534 / 1280x544
  if (w >= 1200 || h >= 530) {
    const isWidescreen = h > 0 && h < 720;
    return {
      label: '720p HD',
      badge: '720p',
      resDetail: w && h ? `${w}×${h}${isWidescreen ? (lang === 'en' ? ' (Widescreen)' : ' (Layar Lebar)') : ''}` : '720p',
    };
  }

  // 480p SD: Standard 854x480 OR Cinemascope 854x360
  if (w >= 700 || h >= 400) {
    return {
      label: '480p SD',
      badge: '480p',
      resDetail: w && h ? `${w}×${h}` : '480p',
    };
  }

  // 360p SD: Standard 640x360 OR Cinemascope 640x266 / 640x270
  if (w >= 500 || h >= 260) {
    return {
      label: '360p SD',
      badge: '360p',
      resDetail: w && h ? `${w}×${h}` : '360p',
    };
  }

  return {
    label: h > 0 ? `${h}p` : 'Auto',
    badge: h > 0 ? `${h}p` : 'Auto',
    resDetail: w && h ? `${w}×${h}` : '',
  };
}

/**
 * Detects whether a media item is an anime (Japanese animation).
 */
export function isAnimeMedia(
  media?: any
): boolean {
  if (!media) return false;
  const mediaType = (media.type || media.mediaType || '').toLowerCase();
  if (mediaType === 'anime') return true;

  const rawGenres = media.genres || [];
  const genres = rawGenres.map((g: any) => {
    if (typeof g === 'string') return g.toLowerCase();
    if (g && typeof g === 'object' && typeof g.name === 'string') return g.name.toLowerCase();
    return String(g || '').toLowerCase();
  });
  if (genres.some((g: string) => g.includes('anime') || g.includes('animasi jepang'))) {
    return true;
  }

  const genreIds = [
    ...(Array.isArray(media.genre_ids) ? media.genre_ids : []),
    ...(Array.isArray(media.genreIds) ? media.genreIds : []),
    ...(Array.isArray(media.genres) ? media.genres.map((g: any) => g?.id).filter(Boolean) : []),
  ];
  const hasAnimationGenreId = genreIds.includes(16);

  const country = String(media.country || '').toLowerCase();
  const originCountries = media.originCountry || media.origin_country || [];
  const originStr = Array.isArray(originCountries)
    ? originCountries.map((c: any) => String(c).toLowerCase()).join(' ')
    : String(originCountries).toLowerCase();
  const origLang = String(media.originalLanguage || media.original_language || '').toLowerCase();

  const isJapanese =
    country.includes('jepang') ||
    country.includes('japan') ||
    country === 'jp' ||
    originStr.includes('jp') ||
    origLang === 'ja' ||
    origLang === 'jpn' ||
    origLang === 'japanese';

  const isAnimated =
    hasAnimationGenreId ||
    genres.some((g: string) => g.includes('anim')) ||
    mediaType === 'anime';

  if (isJapanese && (isAnimated || mediaType === 'series')) {
    return true;
  }
  return false;
}

/**
 * Detects whether a media item belongs to the Hentai (18+ adult anime) category.
 */
export function isHentaiMedia(media?: any): boolean {
  if (!media) return false;
  if (Boolean(media.isHentai)) return true;

  const mediaType = String(media.type || media.mediaType || '').toLowerCase();
  if (mediaType === 'anime-hentai') return true;

  // 1. Direct TMDB ID match in registry or session memory
  const tmdbId = media.tmdbId || media.id;
  const tmdbStr = String(tmdbId || '').replace(/^tmdb-(?:movie|tv|series)-/i, '').trim();
  if (tmdbStr && HENTAI_CATALOG_REGISTRY[tmdbStr]) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(`hentai_media_${tmdbStr}`, 'true');
      }
    } catch {}
    return true;
  }

  // Check persistent session memory (preserves status across page reloads/refreshes)
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && tmdbStr) {
      if (sessionStorage.getItem(`hentai_media_${tmdbStr}`) === 'true') {
        return true;
      }
    }
  } catch {}

  // 2. Genres check
  const rawGenres = media.genres || [];
  const genres = rawGenres.map((g: any) => {
    if (typeof g === 'string') return g.toLowerCase();
    if (g && typeof g === 'object' && typeof g.name === 'string') return g.name.toLowerCase();
    return String(g || '').toLowerCase();
  });
  if (genres.some((g: string) => g.includes('hentai'))) {
    if (tmdbStr) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(`hentai_media_${tmdbStr}`, 'true');
        }
      } catch {}
    }
    return true;
  }

  // 3. Title, Original Title, and Synopsis check (including known adult anime titles)
  const title = String(media.title || media.name || media.titleEn || media.titleId || '').toLowerCase();
  const orig = String(media.originalTitle || media.original_name || '').toLowerCase();
  const synopsis = String(media.synopsis || media.overview || media.synopsisEn || '').toLowerCase();

  const adultKeywords = [
    'hentai', 'eroge', 'overflow', 'joshi ochi', 'gakuen no shuryousha',
    'wicked lessons', 'sare tsuma', 'pinkerton', 'kateikyoushi no oneesan',
    'home tutor sisters', 'sister breeder', 'yoasobi gurashi', 'shishunki no obenkyou',
    'sex studies', 'belladonna of sadness', 'kanashimi no belladonna', 'pero pero candy',
    'secret mission', 'harem camp', 'isekai harem', 'kanojo x kanojo', 'mankitsu happening',
    'resort boin', 'tiny evil', 'shoujo ramune', 'oni chichi', 'kuroinu',
    'boku no pico', 'taimanin', 'rance', 'otonari no nie', 'saimin seishidou',
    'ujirane', 'fukushuu saimin', 'nudist beach'
  ];

  if (adultKeywords.some((kw) => title.includes(kw) || orig.includes(kw) || synopsis.includes(kw))) {
    if (tmdbStr) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(`hentai_media_${tmdbStr}`, 'true');
        }
      } catch {}
    }
    return true;
  }

  return false;
}

/**
 * Detects whether a media item belongs to the Ecchi (18+ adult/suggestive anime) category.
 */
export function isEcchiMedia(media?: any): boolean {
  if (!media) return false;
  if (Boolean(media.isEcchi)) return true;

  const mediaType = String(media.type || media.mediaType || '').toLowerCase();
  if (mediaType === 'anime-ecchi') return true;

  const tmdbId = media.tmdbId || media.id;
  const tmdbStr = String(tmdbId || '').replace(/^tmdb-(?:movie|tv|series|anime)-/i, '').trim();

  // Check persistent session memory (preserves status across page reloads/refreshes)
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && tmdbStr) {
      if (sessionStorage.getItem(`ecchi_media_${tmdbStr}`) === 'true') {
        return true;
      }
    }
  } catch {}

  // 1. Genres check
  const rawGenres = media.genres || [];
  const genres = rawGenres.map((g: any) => {
    if (typeof g === 'string') return g.toLowerCase();
    if (g && typeof g === 'object' && typeof g.name === 'string') return g.name.toLowerCase();
    return String(g || '').toLowerCase();
  });
  if (genres.some((g: string) => g.includes('ecchi') || g.includes('etchi'))) {
    if (tmdbStr) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(`ecchi_media_${tmdbStr}`, 'true');
        }
      } catch {}
    }
    return true;
  }

  // 2. Title, Original Title, and Synopsis check (including known ecchi anime titles & keywords)
  const title = String(media.title || media.name || media.titleEn || media.titleId || '').toLowerCase();
  const orig = String(media.originalTitle || media.original_name || '').toLowerCase();
  const synopsis = String(media.synopsis || media.overview || media.synopsisEn || media.synopsisId || '').toLowerCase();

  const ecchiKeywords = [
    'ecchi', 'etchi', 'high school dxd', 'highschool dxd', 'to love-ru', 'to love ru',
    'kiss x sis', 'kissxsis', 'interspecies reviewers', 'ishuzoku reviewers',
    'monster musume', 'redo of healer', 'kaifuku jutsushi', 'yosuga no sora',
    'shinmai maou no testament', 'testament of sister new devil',
    'prison school', 'kangoku gakuen', 'seikon no qwaser', 'dakara boku wa',
    'shimoneta', 'valkyrie drive', 'maken-ki', 'maken ki', 'hyakka ryouran',
    'masou gakuen hxh', 'hybrid x heart', 'peter grill', 'dokyuu hentai hxeros',
    'super hxeros', 'world\'s end harem', 'shuumatsu no harem',
    'gushing over magical girls', 'mahou shoujo ni akogarete', 'tsugumomo',
    'rosario + vampire', 'rosario to vampire', 'aki sora', 'aki-sora',
    'kanokon', 'omamori himari', 'ladies versus butlers',
    'manyuu hikenchou', 'freezing vibration', 'so i can\'t play h',
    'senran kagura', 'bikini warriors', 'valkyrie drive -mermaid-',
    'valkyrie drive: mermaid', 'sin: nanatsu no taizai', 'seven mortal sins',
    'hajimete no gal', 'my first girlfriend is a gal', 'nande koko ni sensei ga',
    'why the hell are you here, teacher', 'dogeza de tanondemita',
    'iya na kao sare nagara opantsu misete moraitai', 'megami-ryou no ryoubo-kun',
    'mother of the goddess\' dormitory', 'ayaka-chan wa hiroko-senpai ni koishiteru',
    'saimin', 'otonari no nie', 'ujirane', 'nudist beach'
  ];

  if (ecchiKeywords.some((kw) => title.includes(kw) || orig.includes(kw) || synopsis.includes(kw))) {
    if (tmdbStr) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(`ecchi_media_${tmdbStr}`, 'true');
        }
      } catch {}
    }
    return true;
  }

  return false;
}

/**
 * Detects whether a media item belongs to the 18+ adult anime category (Ecchi or Hentai).
 * Requires user authentication before accessing its page/watch player.
 */
export function isRestrictedAdultAnime(media?: any): boolean {
  if (!media) return false;
  return isHentaiMedia(media) || isEcchiMedia(media);
}

/**
 * Detect if a media item is originating from Indonesia (Indonesian movies or TV series).
 */
export function isIndonesianMedia(media?: Partial<MediaItem> | any): boolean {
  if (!media) return false;

  // 1. Direct country property
  const country = String(media.country || '').toLowerCase();
  if (country.includes('indonesia') || country === 'id') {
    return true;
  }

  // 2. originCountry or origin_country (array or string)
  const originCountries = media.originCountry || media.origin_country || media.production_countries;
  if (Array.isArray(originCountries)) {
    if (originCountries.some((c: any) => {
      if (typeof c === 'string') return c.toUpperCase() === 'ID' || c.toLowerCase().includes('indonesia');
      if (c && typeof c === 'object' && c.iso_3166_1) return String(c.iso_3166_1).toUpperCase() === 'ID';
      if (c && typeof c === 'object' && c.name) return String(c.name).toLowerCase().includes('indonesia');
      return false;
    })) {
      return true;
    }
  } else if (typeof originCountries === 'string') {
    if (originCountries.toUpperCase() === 'ID' || originCountries.toLowerCase().includes('indonesia')) return true;
  }

  // 3. originalLanguage or original_language
  const lang = String(media.originalLanguage || media.original_language || '').toLowerCase();
  if (lang === 'id' || lang === 'ind' || lang === 'indonesian' || lang === 'bahasa indonesia') {
    return true;
  }

  // 4. spoken_languages
  const spoken = media.spoken_languages || (media as any).spokenLanguages;
  if (Array.isArray(spoken) && spoken.some((s: any) => {
    if (typeof s === 'string') return s.toLowerCase() === 'id' || s.toLowerCase().includes('indonesia');
    return s?.iso_639_1 === 'id' || String(s?.name || '').toLowerCase().includes('indonesia');
  })) {
    return true;
  }

  // 5. production_companies
  const companies = media.production_companies || (media as any).productionCompanies;
  if (Array.isArray(companies) && companies.some((c: any) => {
    return c?.origin_country === 'ID' || String(c?.name || '').toLowerCase().includes('indonesia');
  })) {
    return true;
  }

  // 6. audioTracks containing Indonesian original audio
  if (Array.isArray(media.audioTracks) && media.audioTracks.some((a: string) => typeof a === 'string' && a.toLowerCase().includes('indonesia [original'))) {
    return true;
  }

  // 7. Special keywords in category or genres
  const genres = media.genres || [];
  if (Array.isArray(genres) && genres.some((g: string) => typeof g === 'string' && (g.toLowerCase().includes('sinema indonesia') || g.toLowerCase().includes('film indonesia')))) {
    return true;
  }

  return false;
}

/**
 * Resolves numeric TMDB ID from any media item or episode representation,
 * including IDs like "tmdb-tv-108978", "movie-693134", or server URLs.
 */
export function extractTmdbId(
  media?: Partial<MediaItem> | null,
  episode?: Partial<Episode> | null
): number | undefined {
  // 1. Explicit tmdbId property on media
  if (typeof media?.tmdbId === 'number' && media.tmdbId > 0) return media.tmdbId;
  if (typeof (media as any)?.tmdb_id === 'number' && (media as any).tmdb_id > 0) return (media as any).tmdb_id;

  // 2. Direct numeric or structured ID on media (Highest priority for identifying the media item itself)
  if (media?.id) {
    const idStr = String(media.id).trim();
    if (/^\d+$/.test(idStr)) {
      const num = parseInt(idStr, 10);
      if (num > 0) return num;
    }
    const m = idStr.match(/tmdb-(?:tv|movie|anime|drama)?-?(\d+)/i) ||
              idStr.match(/(?:movie|tv|series|anime|drama)-(\d+)/i) ||
              idStr.match(/tmdb[=/-](\d+)/i);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num > 0) return num;
    }
  }

  // 3. Structured TMDB ID on episode.id (Only structured matches, NOT generic loose digits)
  if (episode?.id) {
    const epStr = String(episode.id);
    const m = epStr.match(/tmdb-(?:tv|movie|anime|drama)?-?(\d+)/i) ||
              epStr.match(/-(?:tv|movie|series|anime)?-?(\d+)-s\d+-e\d+/i) ||
              epStr.match(/(\d+)-s\d+-e\d+/i);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num > 0) return num;
    }
  }

  // 4. Server URLs in media or episode (e.g. tmdb=1429, /embed/tv/1429, /embed/movie/550, video_id=1429)
  const serversToCheck = [
    ...(media?.servers && Array.isArray(media.servers) ? media.servers : []),
    ...(episode?.servers && Array.isArray(episode.servers) ? episode.servers : [])
  ];

  for (const s of serversToCheck) {
    if (s?.url) {
      const m = s.url.match(/tmdb[=/-](\d+)/i) ||
                s.url.match(/video_id=(\d+)/i) ||
                s.url.match(/\/(?:tv|movie)\/(\d+)/i) ||
                s.url.match(/\/embedtv\/(\d+)/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > 0) return num;
      }
    }
  }

  // 5. Fallback: if media.id has any embedded digits at all (e.g. 'custom-12345')
  if (media?.id) {
    const m = String(media.id).match(/(\d+)/);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num > 0) return num;
    }
  }

  return undefined;
}

/**
 * Universal Server 0 Guarantee:
 * Ensures that "Server 0 • Direct HLS (Bebas Iklan Native)" is ALWAYS present at index 0
 * for any movie or series episode. If Server 0 is missing, it is injected at index 0.
 * If Server 0 is located at a later position, it is moved to index 0.
 */
export function ensureDirectHlsServer(
  servers: Server[] | undefined,
  media?: Partial<MediaItem> | null,
  episode?: Partial<Episode> | null
): Server[] {
  const isTv = media?.type !== 'movie' || Boolean(episode);
  const sNum = episode?.seasonNumber || 1;
  const epNum = episode?.episodeNumber || 1;

  // Dedicated Hentai Anime 18+ fleet:
  // If the media belongs to the Hentai category, exclusively return dedicated Hentai servers
  // and completely isolate from standard servers (Server 0 through Server 6)
  if (isHentaiMedia(media)) {
    return createHentaiServers(media, sNum, epNum);
  }

  const tmdbId = extractTmdbId(media, episode);

  const list = servers && Array.isArray(servers) ? [...servers] : [];
  const effectiveTmdbId = tmdbId || 0;
  const defaultDirectUrl = isTv
    ? `/api/stream/resolve?tmdbId=${effectiveTmdbId}&type=tv&season=${sNum}&episode=${epNum}`
    : `/api/stream/resolve?tmdbId=${effectiveTmdbId}&type=movie`;

  // Standardize Server 0 if present or inject it at index 0
  const existing0Idx = list.findIndex(
    (s) =>
      s.isDirectHls ||
      s.id?.includes('direct-m3u8') ||
      s.id?.includes('vidsrc-buzz') ||
      (s.name && s.name.toLowerCase().includes('server 0')) ||
      (s.name && s.name.toLowerCase().includes('direct hls'))
  );

  let server0: Server;
  if (existing0Idx >= 0) {
    const [found] = list.splice(existing0Idx, 1);
    server0 = {
      ...found,
      id: isTv ? `srv-direct-m3u8-s${sNum}e${epNum}` : 'srv-direct-m3u8',
      name: 'Server 0 • Direct HLS (Sedang Maintenance)',
      url: effectiveTmdbId > 0 ? defaultDirectUrl : (found.url || defaultDirectUrl),
      isDirectHls: true,
      isEmbed: false,
      status: 'locked',
      isLocked: true,
      quality: found.quality || '1080p FHD',
      speed: 'Maintenance',
    };
  } else {
    server0 = {
      id: isTv ? `srv-direct-m3u8-s${sNum}e${epNum}` : 'srv-direct-m3u8',
      name: 'Server 0 • Direct HLS (Sedang Maintenance)',
      speed: 'Maintenance',
      quality: '1080p FHD',
      url: defaultDirectUrl,
      status: 'locked',
      isEmbed: false,
      isDirectHls: true,
      isLocked: true,
    };
  }

  // Combine into working list starting with Server 0
  let combined: Server[] = [server0, ...list];

  // Helper to ensure canonical fleet (Server 0 through Server 6) are all present
  if (combined.length <= 1 && effectiveTmdbId > 0) {
    return isTv
      ? createTvServers(effectiveTmdbId, sNum, epNum)
      : createMovieServers(effectiveTmdbId);
  }

  // 1. Sanitize any broken / deprecated Videasy URLs in existing servers to high-speed VidLink Pro
  for (const s of combined) {
    if (s.url && (s.url.includes('videasy.net') || s.url.includes('videasy.to'))) {
      s.id = s.id?.replace('videasy', 'vidlink') || (isTv ? `srv-vidlink-s${sNum}e${epNum}` : 'srv-vidlink');
      s.name = s.name.replace(/Videasy/gi, 'VidLink');
      s.url = isTv
        ? `https://vidlink.pro/tv/${effectiveTmdbId}/${sNum}/${epNum}?primaryColor=e50914`
        : `https://vidlink.pro/movie/${effectiveTmdbId}?primaryColor=e50914`;
      s.speed = '9 ms';
    }
  }

  // 1b. Sanitize deprecated / broken Server 6 URLs (anyembed, smashy, nontongo, streamsrcs)
  //     to the dedicated Vidora Anime Hub 1080p Original Japanese Audio endpoint
  for (const s of combined) {
    if (
      s.url &&
      (s.url.includes('anyembed.xyz') ||
        s.url.includes('smashystream') ||
        s.url.includes('streamsrcs.2embed.cc/vcr') ||
        (s.url.includes('vidcore.net') && !(s.id || '').includes('vidcore') && ((s.name || '').toLowerCase().includes('server 6') || (s.id || '').includes('anime'))) ||
        s.url.includes('nontongo.win') ||
        s.url.includes('vidsrc.sh') ||
        (s.id && (s.id.includes('vcr') || s.id.includes('smashy') || s.id.includes('vidsrc-anime'))) ||
        (s.name && (s.name.includes('VCR Anime') || s.name.includes('SmashyStream') || s.name.includes('VidSrc Anime'))))
    ) {
      s.id = isTv ? `srv-vidora-anime-s${sNum}e${epNum}` : 'srv-vidora-anime';
      s.name = 'Server 6 • Anime Hub (Dub Asli Jepang & Multi-Audio)';
      s.speed = '6 ms';
      s.quality = '1080p FHD (Audio Asli Jepang)';
      s.url = isTv
        ? `https://vidora.ac/tv/${effectiveTmdbId}/${sNum}/${epNum}`
        : `https://vidora.ac/movie/${effectiveTmdbId}`;
    }
  }

  // 2. Guarantee Server 5 (Server Indonesia / VidLink) is present
  const hasServer5 = combined.some((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return id.includes('vidlink') || id.includes('videasy') || name.includes('server 5') || name.includes('vidlink') || name.includes('videasy') || name.includes('indonesia');
  });
  if (!hasServer5 && effectiveTmdbId > 0) {
    const server5: Server = isTv
      ? {
          id: `srv-vidlink-s${sNum}e${epNum}`,
          name: 'Server 5 • Server Indonesia TV (VidLink Sub Indo & Multi-Audio)',
          speed: '9 ms',
          quality: '1080p FHD',
          url: `https://vidlink.pro/tv/${effectiveTmdbId}/${sNum}/${epNum}?primaryColor=e50914`,
          status: 'online',
          isEmbed: true,
        }
      : {
          id: 'srv-vidlink',
          name: 'Server 5 • Server Indonesia (VidLink Sub Indo & Multi-Audio)',
          speed: '9 ms',
          quality: '1080p FHD',
          url: `https://vidlink.pro/movie/${effectiveTmdbId}?primaryColor=e50914`,
          status: 'online',
          isEmbed: true,
        };
    combined.push(server5);
  }

  // 3. Guarantee Server 6 (Vidora Anime Hub) is present
  const hasServer6 = combined.some((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return id.includes('vidora') || id.includes('anime') || name.includes('server 6');
  });
  if (!hasServer6 && effectiveTmdbId > 0) {
    const server6: Server = isTv
      ? {
          id: `srv-vidora-anime-s${sNum}e${epNum}`,
          name: 'Server 6 • Anime Hub (Dub Asli Jepang & Multi-Audio)',
          speed: '6 ms',
          quality: '1080p FHD (Audio Asli Jepang)',
          url: `https://vidora.ac/tv/${effectiveTmdbId}/${sNum}/${epNum}`,
          status: 'online',
          isEmbed: true,
        }
      : {
          id: 'srv-vidora-anime',
          name: 'Server 6 • Anime Hub (Dub Asli Jepang & Multi-Audio)',
          speed: '6 ms',
          quality: '1080p FHD (Audio Asli Jepang)',
          url: `https://vidora.ac/movie/${effectiveTmdbId}`,
          status: 'online',
          isEmbed: true,
        };
    combined.push(server6);
  }

  // 4. Guarantee Server 7 (VidCore Ultra) is present
  const hasServer7 = combined.some((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    const url = (s.url || '').toLowerCase();
    return id.includes('vidcore') || url.includes('vidcore.io') || name.includes('server 7') || name.includes('vidcore');
  });
  if (!hasServer7 && effectiveTmdbId > 0) {
    const server7: Server = isTv
      ? {
          id: `srv-vidcore-s${sNum}e${epNum}`,
          name: 'Server 7 • VidCore Ultra (4K HDR & Multi-Sub)',
          speed: '7 ms',
          quality: '4K / 1080p HDR',
          url: `https://vidcore.io/tv/${effectiveTmdbId}/${sNum}/${epNum}?theme=e50914`,
          status: 'online',
          isEmbed: true,
        }
      : {
          id: 'srv-vidcore',
          name: 'Server 7 • VidCore Ultra (4K HDR & Multi-Sub)',
          speed: '7 ms',
          quality: '4K / 1080p HDR',
          url: `https://vidcore.io/movie/${effectiveTmdbId}?theme=e50914`,
          status: 'online',
          isEmbed: true,
        };
    combined.push(server7);
  }

  // Standardize Server 5 label to clearly identify as Server Indonesia
  const s5 = combined.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return id.includes('vidlink') || id.includes('videasy') || name.includes('server 5') || name.includes('vidlink') || name.includes('videasy');
  });
  if (s5 && !s5.name.toLowerCase().includes('indonesia')) {
    s5.name = isTv
      ? 'Server 5 • Server Indonesia TV (VidLink Sub Indo & Multi-Audio)'
      : 'Server 5 • Server Indonesia (VidLink Sub Indo & Multi-Audio)';
  }

  // Standardize Server 6 label to Anime Hub
  const s6 = combined.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return id.includes('vidora') || id.includes('anime') || name.includes('server 6');
  });
  if (s6 && (!s6.name.includes('Server 6') || !s6.name.includes('Anime Hub'))) {
    s6.name = 'Server 6 • Anime Hub (Dub Asli Jepang & Multi-Audio)';
    s6.speed = '6 ms';
    s6.quality = '1080p FHD (Audio Asli Jepang)';
  }

  // Standardize Server 7 label & ensure active vidcore.io domain
  const s7 = combined.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    const url = (s.url || '').toLowerCase();
    return id.includes('vidcore') || url.includes('vidcore.io') || name.includes('server 7') || name.includes('vidcore');
  });
  if (s7) {
    if (!s7.name.includes('Server 7') || !s7.name.includes('VidCore')) {
      s7.name = 'Server 7 • VidCore Ultra (4K HDR & Multi-Sub)';
      s7.speed = '7 ms';
      s7.quality = '4K / 1080p HDR';
    }
    if (s7.url && s7.url.includes('vidcore.net')) {
      s7.url = s7.url.replace('vidcore.net', 'vidcore.io');
    }
  }

  // Canonical Server Ordering (Server 0, 1, 2, 3, 4, 5, 6, 7)
  const getServerOrder = (s: Server) => {
    if (s.isDirectHls || (s.id && s.id.includes('direct-m3u8')) || (s.name && s.name.toLowerCase().includes('server 0'))) return 0;
    const numMatch = (s.name || '').match(/Server (\d+)/i) || (s.id || '').match(/server[-_]?(\d+)/i);
    if (numMatch) return parseInt(numMatch[1], 10);
    if ((s.id || '').includes('vidsrc') && !(s.id || '').includes('vcr') && !(s.id || '').includes('vidsrc-anime')) return 1;
    if ((s.id || '').includes('autoembed')) return 2;
    if ((s.id || '').includes('2embed')) return 3;
    if ((s.id || '').includes('multiembed')) return 4;
    if ((s.id || '').includes('vidlink') || (s.id || '').includes('videasy') || (s.name || '').toLowerCase().includes('indonesia') || (s.name || '').toLowerCase().includes('server 5')) return 5;
    if ((s.id || '').includes('vidora') || (s.id || '').includes('anime') || (s.name || '').toLowerCase().includes('server 6')) return 6;
    if ((s.id || '').includes('vidcore') || (s.url || '').toLowerCase().includes('vidcore.io') || (s.name || '').toLowerCase().includes('server 7') || (s.name || '').toLowerCase().includes('vidcore')) return 7;
    return 99;
  };

  return combined.sort((a, b) => getServerOrder(a) - getServerOrder(b));
}

/**
 * Detects whether a media item has Server 0 Direct HLS available either on movie servers or TV episode servers.
 */
export function hasDirectHls(media?: Partial<MediaItem> | null): boolean {
  if (!media) return false;
  // Non-Indonesian titles with a valid TMDB/catalog ID always have Server 0 Direct HLS
  if (isIndonesianMedia(media)) return false;
  const tmdbId = extractTmdbId(media);
  if (tmdbId) return true;
  return Boolean(
    media.servers?.some(
      (s) => s.isDirectHls || s.id?.includes('direct-m3u8') || (s.name && s.name.toLowerCase().includes('server 0'))
    )
  );
}

export interface DirectHlsInfo {
  hasDirectHls: boolean;
  isMovie: boolean;
  totalEpisodesWithDirect: number;
  totalEpisodes: number;
  sampleEndpoint?: string;
}

/**
 * Detailed diagnostic info about Direct HLS availability for a media item.
 */
export function getDirectHlsInfo(media?: Partial<MediaItem> | null): DirectHlsInfo {
  if (!media || isIndonesianMedia(media)) {
    return { hasDirectHls: false, isMovie: false, totalEpisodesWithDirect: 0, totalEpisodes: 0 };
  }
  const isMovie = media.type === 'movie';
  const srvList = ensureDirectHlsServer(media.servers, media);
  const srv = srvList.find(
    (s) => s.isDirectHls || s.id?.includes('direct-m3u8') || (s.name && s.name.toLowerCase().includes('server 0'))
  );

  return {
    hasDirectHls: Boolean(srv),
    isMovie,
    totalEpisodesWithDirect: 1,
    totalEpisodes: 1,
    sampleEndpoint: srv?.url,
  };
}

/**
 * Resolves the default server for watching movies, TV series, or anime.
 * - For Direct HLS Media/Episodes: STRICTLY prioritizes Server 0 (Direct HLS: Bebas Iklan Native).
 * - For Indonesian Movies/Series: Strictly prioritizes Server 5 (Videasy Ultra: Sub Indo Multi-Host).
 * - For Anime: Prioritizes Server 3 (2Embed: Original Japanese Audio & Asian Cinema), then Server 5.
 * - For Standard Movies/Series: Prioritizes Server 0 (Direct HLS), with fallback to Server 2 (AutoEmbed Ultra).
 */
export function getDefaultServer(
  servers?: Server[],
  fallback?: Server[],
  media?: Partial<MediaItem> | null,
  episode?: Partial<Episode> | null
): Server {
  const rawList = servers && servers.length > 0 ? servers : (fallback && fallback.length > 0 ? fallback : []);
  const list = ensureDirectHlsServer(rawList, media, episode);

  // Helper check for unlocked server
  const isUnlocked = (s: Server) => !s.isLocked && s.status !== 'locked';

  // 0. PRIORITAS UTAMA KHUSUS ANIME KATEGORI HENTAI:
  if (isHentaiMedia(media)) {
    const srvHentai = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('hentai') || name.includes('hentai') || name.includes('hanime')) && isUnlocked(s);
    });
    if (srvHentai) return srvHentai;
    if (list[0]) return list[0];
  }

  // 1. PRIORITAS UTAMA KHUSUS Film & Series Indonesia:
  if (isIndonesianMedia(media)) {
    const server5 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('vidlink') || id.includes('videasy') || id.includes('smashy') || id.includes('vidsrc-pro') || name.includes('server 5') || name.includes('server-5') || id.includes('server-5') || name.includes('vidlink') || name.includes('videasy')) && isUnlocked(s);
    });
    if (server5) return server5;

    const server2 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('autoembed') || name.includes('server 2') || name.includes('server-2')) && isUnlocked(s);
    });
    if (server2) return server2;

    const server1 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('vidsrc') || name.includes('server 1') || name.includes('server-1')) && isUnlocked(s);
    });
    if (server1) return server1;

    const server4 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('multiembed') || name.includes('server 4') || name.includes('server-4')) && isUnlocked(s);
    });
    if (server4) return server4;
  }

  // 2. KHUSUS Anime:
  // DEFAULT UTAMA: Server 6 • Anime Hub (Dub Asli Jepang & Multi-Audio)
  // Alasan: Dioptimalkan secara khusus untuk anime dengan audio asli Jepang dan multi-sub
  if (isAnimeMedia(media)) {
    const serverS6Anime = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('vidora') || id.includes('anime') || id.includes('server 6') || name.includes('server 6') || name.includes('server-6')) && isUnlocked(s);
    });
    if (serverS6Anime) return serverS6Anime;

    const serverS3Anime = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('2embed') || name.includes('2embed') || name.includes('asia') || name.includes('server 3')) && isUnlocked(s);
    });
    if (serverS3Anime) return serverS3Anime;

    const server1 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('vidsrc') || name.includes('server 1') || name.includes('server-1')) && isUnlocked(s);
    });
    if (server1) return server1;

    const server2 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (id.includes('autoembed') || name.includes('server 2') || name.includes('server-2')) && isUnlocked(s);
    });
    if (server2) return server2;

    const server0 = list.find((s) => {
      const id = (s.id || '').toLowerCase();
      const name = (s.name || '').toLowerCase();
      return (s.isDirectHls || id.includes('direct-m3u8') || name.includes('direct hls') || name.includes('server 0')) && isUnlocked(s);
    });
    if (server0) return server0;
  }

  // 3. Film & Series Standar (Hollywood, Internasional, & Seluruh Judul):
  // DEFAULT UTAMA: Server 0 • Direct HLS Native (Bebas Iklan 1080p)
  const server0 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return (s.isDirectHls || id.includes('direct-m3u8') || name.includes('direct hls') || name.includes('server 0')) && isUnlocked(s);
  });
  if (server0) return server0;

  // Fallback 1: Server 2 • AutoEmbed Ultra (Anti-Macet HD)
  const server2 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return (id.includes('autoembed') || name.includes('server 2') || name.includes('server-2')) && isUnlocked(s);
  });
  if (server2) return server2;

  // Fallback 2: Server 1 • VidSrc Prime (Ultra Stabil)
  const server1 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return ((id.includes('vidsrc') && !id.includes('buzz') && !id.includes('vcr')) || name.includes('server 1')) && isUnlocked(s);
  });
  if (server1) return server1;

  // Fallback 3: Server 5 • VidLink Ultra
  const server5 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return (id.includes('vidlink') || id.includes('videasy') || name.includes('server 5') || name.includes('vidlink')) && isUnlocked(s);
  });
  if (server5) return server5;

  // Fallback 4: Server 3 • 2Embed
  const server3 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return (id.includes('2embed') || name.includes('server 3')) && isUnlocked(s);
  });
  if (server3) return server3;

  // Fallback 5: Server 7 • VidCore Ultra
  const server7 = list.find((s) => {
    const id = (s.id || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return (id.includes('vidcore') || name.includes('server 7') || name.includes('vidcore')) && isUnlocked(s);
  });
  if (server7) return server7;

  // Fallback ke server mana pun yang aktif dan tidak terkunci
  const unlocked = list.find((s) => isUnlocked(s));
  return (
    unlocked ||
    list[0] || {
      id: 'srv-direct-m3u8',
      name: 'Server 0 • Direct HLS (Bebas Iklan Native)',
      speed: '2 ms',
      quality: '1080p FHD',
      url: '/api/stream/resolve',
      status: 'online',
      isDirectHls: true,
      isEmbed: false,
    }
  );
}

/**
 * Get distinct feature badge for servers
 */
export function getServerBadgeInfo(
  server?: { id?: string; name?: string; quality?: string; speed?: string; status?: string; isLocked?: boolean; isDirectHls?: boolean } | null,
  lang: 'id' | 'en' = 'id',
  isAnime = false,
  isIndonesian = false
): { label: string; color: string } {
  if (!server) {
    return {
      label: lang === 'en' ? '⭐ Default (Ad-Free 1080p)' : '⭐ Default (Bebas Iklan 1080p)',
      color: 'text-emerald-300 bg-emerald-500/20 border-emerald-500/40 font-bold shadow-sm',
    };
  }

  const id = (server.id || '').toLowerCase();
  const name = (server.name || '').toLowerCase();
  const isLocked = Boolean((server as any).isLocked || (server as any).status === 'locked');

  // Locked Server (Maintenance)
  if (isLocked) {
    return {
      label: lang === 'en' ? '🔒 Locked (Maintenance)' : '🔒 Dikunci (Maintenance)',
      color: 'text-rose-400 bg-rose-500/20 border-rose-500/40 font-bold shadow-sm',
    };
  }

  // Hentai 18+ VIP Servers
  if (id.includes('hentai') || name.includes('hentai') || name.includes('hanime') || name.includes('mucho') || name.includes('missav') || name.includes('🔞')) {
    return {
      label: '🔞 Hentai 18+ VIP',
      color: 'text-pink-300 bg-pink-500/25 border-pink-500/40 font-bold shadow-sm',
    };
  }

  // 1. INDONESIAN CINEMA: STRICT FIRST PRIORITY FOR INDONESIAN MEDIA
  if (isIndonesian) {
    if (id.includes('vidlink') || id.includes('videasy') || id.includes('smashy') || id.includes('vidsrc-pro') || name.includes('vidlink') || name.includes('videasy') || name.includes('server 5') || name.includes('indonesia')) {
      return {
        label: lang === 'en' ? '🇮🇩 Indo Cinema (Primary)' : '🇮🇩 Server Utama (Khusus Sinema Indo)',
        color: 'text-emerald-300 bg-emerald-500/25 border-emerald-500/45 font-bold shadow-sm',
      };
    }
    if ((server as any).isDirectHls || id.includes('direct-m3u8') || name.includes('server 0') || name.includes('direct hls')) {
      return {
        label: lang === 'en' ? '✨ Ad-Free (Global Only)' : '✨ Bebas Iklan (Khusus Global)',
        color: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
      };
    }
    if (id.includes('autoembed') || name.includes('autoembed') || name.includes('server 2')) {
      return {
        label: lang === 'en' ? '⚡ Global / Hollywood Only' : '⚡ Khusus Film Global',
        color: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
      };
    }
    if (id.includes('vidsrc') || name.includes('vidsrc')) {
      return {
        label: lang === 'en' ? '🔥 Ultra Stable (Backup)' : '🔥 Ultra Stabil (Cadangan)',
        color: 'text-amber-300 bg-amber-500/15 border-amber-500/30 font-semibold',
      };
    }
    if (id.includes('multiembed') || name.includes('multiembed') || name.includes('server 4')) {
      return {
        label: lang === 'en' ? '🔄 Multi-Source Failover' : '🔄 Multi-Sumber Cadangan',
        color: 'text-blue-300 bg-blue-500/10 border-blue-500/20',
      };
    }
    if (id.includes('2embed') || name.includes('2embed')) {
      return {
        label: lang === 'en' ? '🌏 Asian Backup' : '🌏 Cadangan Asia',
        color: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20',
      };
    }
  }

  // 2. ANIME CINEMA: SPECIALIZED AUDIO AND DUBBING BADGES
  if (isAnime) {
    if (id.includes('vidora') || id.includes('anime') || name.includes('server 6')) {
      return {
        label: lang === 'en' ? '🇯🇵 Server 6 • Anime Hub (Default • Original Dub)' : '🇯🇵 Server 6 • Anime Hub (Default • Dub Original)',
        color: 'text-amber-300 bg-amber-500/25 border-amber-500/50 font-bold shadow-sm ring-1 ring-amber-500/40',
      };
    }
    if (id.includes('2embed') || name.includes('2embed')) {
      return {
        label: lang === 'en' ? '🇯🇵 Original JP Audio' : '🇯🇵 Audio Asli Jepang',
        color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30 font-bold',
      };
    }
    if ((server as any).isDirectHls || id.includes('direct-m3u8') || name.includes('server 0') || name.includes('direct hls')) {
      return {
        label: lang === 'en' ? '✨ Ad-Free (Non-JP Dub)' : '✨ Bebas Iklan (Bukan Dub Jepang)',
        color: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
      };
    }
    if (id.includes('vidlink') || id.includes('videasy') || id.includes('vidsrc-pro') || name.includes('vidlink') || name.includes('videasy') || name.includes('server 5') || name.includes('indonesia')) {
      return {
        label: lang === 'en' ? '⚡ Fast Multi-Sub' : '⚡ Multi-Sub Cepat',
        color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30 font-semibold',
      };
    }
    if (id.includes('autoembed') || name.includes('autoembed')) {
      return {
        label: lang === 'en' ? '⚡ 60fps (Dub Eng)' : '⚡ 60fps (Dub Eng)',
        color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20',
      };
    }
    if (id.includes('vidsrc') || name.includes('vidsrc')) {
      return {
        label: lang === 'en' ? '🔥 Ultra Stable' : '🔥 Ultra Stabil',
        color: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
      };
    }
  }

  // 3. STANDARD HOLLYWOOD & INTERNATIONAL CINEMA BADGES
  if ((server as any).isDirectHls || id.includes('direct-m3u8') || name.includes('server 0') || name.includes('direct hls')) {
    return {
      label: lang === 'en' ? '⭐ Default (Ad-Free 1080p)' : '⭐ Default (Bebas Iklan 1080p)',
      color: 'text-emerald-300 bg-emerald-500/20 border-emerald-500/40 font-bold shadow-sm',
    };
  }

  if (id.includes('autoembed') || name.includes('server 2')) {
    return {
      label: lang === 'en' ? '⚡ Ultra HD (Anti-Buffering)' : '⚡ Ultra HD (Anti-Macet)',
      color: 'text-cyan-300 bg-cyan-500/20 border-cyan-500/40 font-bold shadow-sm',
    };
  }

  if (id.includes('vidlink') || id.includes('videasy') || id.includes('vidsrc-pro') || name.includes('vidlink') || name.includes('videasy') || name.includes('server 5') || name.includes('indonesia')) {
    return {
      label: lang === 'en' ? '🇮🇩 Server Indonesia (Sub Indo)' : '🇮🇩 Server Indonesia (Sub Indo)',
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30 font-semibold',
    };
  }

  if (id.includes('vidsrc') || name.includes('vidsrc')) {
    return {
      label: lang === 'en' ? '🔥 Ultra Stable' : '🔥 Ultra Stabil',
      color: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
    };
  }

  if (id.includes('2embed') || name.includes('2embed')) {
    return {
      label: lang === 'en' ? '🌏 Asian & Anime' : '🌏 Asia & Anime',
      color: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20',
    };
  }

  if (id.includes('multiembed') || name.includes('multiembed') || name.includes('multistream')) {
    return {
      label: lang === 'en' ? '🛡️ Multi-Source' : '🛡️ Multi-Sumber',
      color: 'text-purple-300 bg-purple-500/10 border-purple-500/20',
    };
  }

  if (id.includes('vidora') || id.includes('anime') || name.includes('server 6')) {
    return {
      label: lang === 'en' ? '🇯🇵 Anime Hub (Original JP Dub)' : '🇯🇵 Anime Hub (Dub Asli Jepang)',
      color: 'text-amber-300 bg-amber-500/15 border-amber-500/30 font-semibold',
    };
  }

  if (id.includes('vidcore') || name.includes('vidcore') || name.includes('server 7')) {
    return {
      label: lang === 'en' ? '🎬 4K HDR & Multi-Sub' : '🎬 4K HDR & Multi-Sub',
      color: 'text-violet-300 bg-violet-500/15 border-violet-500/35 font-semibold',
    };
  }

  return {
    label: lang === 'en' ? '🔄 Backup' : '🔄 Cadangan',
    color: 'text-blue-300 bg-blue-500/10 border-blue-500/20',
  };
}

const GENRE_TRANSLATIONS: Record<string, { id: string; en: string }> = {
  // TMDB Standard Movie & TV
  action: { id: 'Aksi', en: 'Action' },
  aksi: { id: 'Aksi', en: 'Action' },
  adventure: { id: 'Petualangan', en: 'Adventure' },
  petualangan: { id: 'Petualangan', en: 'Adventure' },
  'action & adventure': { id: 'Aksi & Petualangan', en: 'Action & Adventure' },
  'aksi & petualangan': { id: 'Aksi & Petualangan', en: 'Action & Adventure' },
  animation: { id: 'Animasi', en: 'Animation' },
  animasi: { id: 'Animasi', en: 'Animation' },
  anime: { id: 'Anime', en: 'Anime' },
  comedy: { id: 'Komedi', en: 'Comedy' },
  komedi: { id: 'Komedi', en: 'Comedy' },
  crime: { id: 'Kriminal', en: 'Crime' },
  kriminal: { id: 'Kriminal', en: 'Crime' },
  documentary: { id: 'Dokumenter', en: 'Documentary' },
  dokumenter: { id: 'Dokumenter', en: 'Documentary' },
  drama: { id: 'Drama', en: 'Drama' },
  family: { id: 'Keluarga', en: 'Family' },
  keluarga: { id: 'Keluarga', en: 'Family' },
  fantasy: { id: 'Fantasi', en: 'Fantasy' },
  fantasi: { id: 'Fantasi', en: 'Fantasy' },
  history: { id: 'Sejarah', en: 'History' },
  sejarah: { id: 'Sejarah', en: 'History' },
  horror: { id: 'Horor', en: 'Horror' },
  horor: { id: 'Horor', en: 'Horror' },
  music: { id: 'Musik', en: 'Music' },
  musik: { id: 'Musik', en: 'Music' },
  mystery: { id: 'Misteri', en: 'Mystery' },
  misteri: { id: 'Misteri', en: 'Mystery' },
  romance: { id: 'Romantis', en: 'Romance' },
  romantis: { id: 'Romantis', en: 'Romance' },
  'sci-fi': { id: 'Sci-Fi', en: 'Sci-Fi' },
  scifi: { id: 'Sci-Fi', en: 'Sci-Fi' },
  'science fiction': { id: 'Fiksi Ilmiah', en: 'Sci-Fi' },
  'fiksi ilmiah': { id: 'Fiksi Ilmiah', en: 'Sci-Fi' },
  'sci-fi & fantasy': { id: 'Sci-Fi & Fantasi', en: 'Sci-Fi & Fantasy' },
  'sci-fi & fantasi': { id: 'Sci-Fi & Fantasi', en: 'Sci-Fi & Fantasy' },
  'tv movie': { id: 'Film TV', en: 'TV Movie' },
  'film tv': { id: 'Film TV', en: 'TV Movie' },
  thriller: { id: 'Thriller', en: 'Thriller' },
  war: { id: 'Perang', en: 'War' },
  perang: { id: 'Perang', en: 'War' },
  'war & politics': { id: 'Perang & Politik', en: 'War & Politics' },
  'perang & politik': { id: 'Perang & Politik', en: 'War & Politics' },
  western: { id: 'Western', en: 'Western' },
  biography: { id: 'Biografi', en: 'Biography' },
  biografi: { id: 'Biografi', en: 'Biography' },
  supernatural: { id: 'Supranatural', en: 'Supernatural' },
  supranatural: { id: 'Supranatural', en: 'Supernatural' },
  kids: { id: 'Anak-anak', en: 'Kids' },
  'anak-anak': { id: 'Anak-anak', en: 'Kids' },
  news: { id: 'Berita', en: 'News' },
  berita: { id: 'Berita', en: 'News' },
  reality: { id: 'Reality', en: 'Reality' },
  soap: { id: 'Sinetron', en: 'Soap' },
  sinetron: { id: 'Sinetron', en: 'Soap' },
  talk: { id: 'Talkshow', en: 'Talk' },
  talkshow: { id: 'Talkshow', en: 'Talk' },
  short: { id: 'Film Pendek', en: 'Short' },
  'film pendek': { id: 'Film Pendek', en: 'Short' },
  musical: { id: 'Musikal', en: 'Musical' },
  musikal: { id: 'Musikal', en: 'Musical' },
  sport: { id: 'Olahraga', en: 'Sport' },
  olahraga: { id: 'Olahraga', en: 'Sport' },

  // UI labels & General
  'semua genre': { id: 'Semua Genre', en: 'All Genres' },
  'all genres': { id: 'Semua Genre', en: 'All Genres' },
  'popular cinema': { id: 'Sinema Populer', en: 'Popular Cinema' },
  'sinema populer': { id: 'Sinema Populer', en: 'Popular Cinema' },
  cinema: { id: 'Sinema', en: 'Cinema' },
  sinema: { id: 'Sinema', en: 'Cinema' },
  'streaming kustom': { id: 'Streaming Kustom', en: 'Custom Stream' },
  'custom stream': { id: 'Streaming Kustom', en: 'Custom Stream' },
};

/**
 * Translates a genre name automatically between Indonesian and English based on the active website language.
 */
export function formatGenre(genre?: string, lang: 'id' | 'en' = 'id'): string {
  if (!genre) return '';
  const trimmed = genre.trim();
  const lower = trimmed.toLowerCase();

  // Direct dictionary hit
  if (GENRE_TRANSLATIONS[lower]) {
    return GENRE_TRANSLATIONS[lower][lang];
  }

  // Handle prefix / truncated strings (e.g. "Aksi & Petualang..." or "Action & Adventur...")
  if (lower.startsWith('aksi & petualang') || lower.startsWith('action & adventur')) {
    return lang === 'en' ? 'Action & Adventure' : 'Aksi & Petualangan';
  }
  if (lower.startsWith('sci-fi & fantas') || lower.startsWith('sci-fi & pantas')) {
    return lang === 'en' ? 'Sci-Fi & Fantasy' : 'Sci-Fi & Fantasi';
  }
  if (lower.startsWith('perang & politik') || lower.startsWith('war & politic')) {
    return lang === 'en' ? 'War & Politics' : 'Perang & Politik';
  }

  // Compound delimited with comma or slash
  if (trimmed.includes(',')) {
    return trimmed.split(',').map((part) => formatGenre(part.trim(), lang)).join(', ');
  }
  if (trimmed.includes('/')) {
    return trimmed.split('/').map((part) => formatGenre(part.trim(), lang)).join(' / ');
  }

  return trimmed;
}

/**
 * Translates an array of genres automatically to the target language.
 */
export function formatGenres(genres: string[] | undefined, lang: 'id' | 'en' = 'id'): string[] {
  if (!genres || !Array.isArray(genres)) return [];
  return genres.map((g) => formatGenre(g, lang));
}

const COUNTRY_TRANSLATIONS: Record<string, { id: string; en: string }> = {
  'semua negara': { id: 'Semua Negara', en: 'All Countries' },
  'all countries': { id: 'Semua Negara', en: 'All Countries' },
  'indonesia': { id: 'Indonesia', en: 'Indonesia' },
  'amerika serikat': { id: 'Amerika Serikat', en: 'United States' },
  'united states': { id: 'Amerika Serikat', en: 'United States' },
  'korea selatan': { id: 'Korea Selatan', en: 'South Korea' },
  'south korea': { id: 'Korea Selatan', en: 'South Korea' },
  'jepang': { id: 'Jepang', en: 'Japan' },
  'japan': { id: 'Jepang', en: 'Japan' },
  'inggris': { id: 'Inggris', en: 'United Kingdom' },
  'united kingdom': { id: 'Inggris', en: 'United Kingdom' },
  'inggris (uk)': { id: 'Inggris (UK)', en: 'United Kingdom' },
  'prancis': { id: 'Prancis', en: 'France' },
  'france': { id: 'Prancis', en: 'France' },
  'jerman': { id: 'Jerman', en: 'Germany' },
  'germany': { id: 'Jerman', en: 'Germany' },
  'spanyol': { id: 'Spanyol', en: 'Spain' },
  'spain': { id: 'Spanyol', en: 'Spain' },
  'italia': { id: 'Italia', en: 'Italy' },
  'italy': { id: 'Italia', en: 'Italy' },
  'kanada': { id: 'Kanada', en: 'Canada' },
  'canada': { id: 'Kanada', en: 'Canada' },
  'australia': { id: 'Australia', en: 'Australia' },
  'india': { id: 'India', en: 'India' },
  'china': { id: 'China', en: 'China' },
  'thailand': { id: 'Thailand', en: 'Thailand' },
  'hong kong': { id: 'Hong Kong', en: 'Hong Kong' },
};

/**
 * Translates country names between Indonesian and English based on active language.
 */
export function formatCountry(country?: string, lang: 'id' | 'en' = 'id'): string {
  if (!country) return '';
  const trimmed = country.trim();
  const lower = trimmed.toLowerCase();
  if (COUNTRY_TRANSLATIONS[lower]) {
    return COUNTRY_TRANSLATIONS[lower][lang];
  }
  return country;
}

/**
 * Formats filter year label between Indonesian and English.
 */
export function formatYearFilter(year?: string, lang: 'id' | 'en' = 'id'): string {
  if (!year) return '';
  if (year === 'Semua Tahun' || year.toLowerCase() === 'all years') {
    return lang === 'en' ? 'All Years' : 'Semua Tahun';
  }
  return year;
}


/**
 * Regex detecting non-Latin characters (Hangul, Tamil, Devanagari, Hanzi, Kanji/Kana, Cyrillic, Thai, Arabic, etc.)
 */
export const NON_LATIN_REGEX = /[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}\p{S}\u200B-\u200F\uFEFF]/u;

/**
 * Get the localized title of a media item based on active language and origin country.
 * When website language is Indonesian ('id'):
/**
 * Get the canonical display title of a media item.
 * Title NEVER changes when switching UI language (ID <-> EN):
 * - Movies and series from Indonesia always display their authentic Indonesian title.
 * - International movies/series/anime always display their canonical original/international title
 *   (and never switch to translated Indonesian titles such as "Cincin Kekuasaan").
 */
export function getMediaTitle(media?: Partial<MediaItem> | null, _lang: 'id' | 'en' = 'id'): string {
  if (!media) return '';
  const isIndo = isIndonesianMedia(media);

  if (isIndo) {
    if (media.originalTitle && media.originalTitle.trim()) {
      return media.originalTitle.replace(/\s*\(\d{4}\)$/, '').trim();
    }
    if (media.titleId && media.titleId.trim()) {
      return media.titleId.trim();
    }
    if (media.title && media.title.trim()) {
      return media.title.trim();
    }
    return media.titleEn?.trim() || '';
  }

  // Foreign / international media: ALWAYS preserve canonical international/original title regardless of UI language
  // Check titleEn -> title -> originalTitle so items without titleEn keep their canonical title matching the poster
  if (media.titleEn && media.titleEn.trim() && !NON_LATIN_REGEX.test(media.titleEn)) {
    return media.titleEn.trim();
  }
  if (media.title && media.title.trim() && !NON_LATIN_REGEX.test(media.title)) {
    return media.title.trim();
  }
  if (media.originalTitle && media.originalTitle.trim() && !NON_LATIN_REGEX.test(media.originalTitle)) {
    return media.originalTitle.replace(/\s*\(\d{4}\)$/, '').trim();
  }
  return media.titleEn?.trim() || media.title?.trim() || media.originalTitle?.trim() || '';
}

/**
 * Get the canonical poster / cover photo of a media item.
 * Never swaps foreign posters to Indonesian-translated posters when UI language is 'id'.
 */
export function getMediaPoster(media?: Partial<MediaItem> | null, _lang: 'id' | 'en' = 'id'): string {
  if (!media) return '';
  if (isIndonesianMedia(media)) {
    return media.posterId || media.poster || media.posterEn || '';
  }
  return media.posterEn || media.poster || media.posterId || '';
}

/**
 * Get the localized backdrop of a media item based on active language.
 * Uses a stable canonical backdrop so changing UI language does not cause
 * the movie background or hero banner to swap photos.
 */
export function getMediaBackdrop(media?: Partial<MediaItem> | null, _lang: 'id' | 'en' = 'id'): string {
  if (!media) return '';
  return media.backdrop || media.backdropEn || media.backdropId || media.poster || '';
}

/**
 * Get the localized synopsis of a media item based on active language.
 */
export function getMediaSynopsis(media?: Partial<MediaItem> | null, lang: 'id' | 'en' = 'id'): string {
  if (!media) return '';
  if (lang === 'id') {
    return media.synopsisId || media.synopsis || media.synopsisEn || '';
  }
  return media.synopsisEn || media.synopsis || media.synopsisId || '';
}

/**
 * Format duration for display on media cards:
 * - For movies: formats total duration, e.g. "2j 42m" (ID) or "2h 42m" (EN).
 * - For series/anime/drama: formats per-episode duration, e.g. "58m / ep" or "1j 18m / ep" (ID) or "1h 18m / ep" (EN).
 */
export function formatMediaDuration(
  item?: {
    type?: string;
    mediaType?: string;
    duration?: string;
    episodeDuration?: string;
    episodeLength?: number;
    seasons?: Array<{ episodes?: Array<{ duration?: string }> }>;
    genres?: string[];
  } | null,
  language: 'id' | 'en' = 'id'
): string {
  if (!item) return '';

  const isMovie = (item.type || item.mediaType) === 'movie';
  const genresList = (item.genres || []).map((g) => (typeof g === 'string' ? g.toLowerCase() : ''));

  // 1. Movie Duration
  if (isMovie) {
    if (item.duration) {
      const raw = item.duration.trim();
      // If it's in format "163 min" or "115 Menit"
      if (/^\d+\s*(min|menit|mins)$/i.test(raw)) {
        const mins = parseInt(raw.replace(/\D/g, ''), 10);
        if (mins > 0) {
          const h = Math.floor(mins / 60);
          const m = mins % 60;
          const hUnit = language === 'en' ? 'h' : 'j';
          return h > 0 ? `${h}${hUnit} ${m}m` : `${m}m`;
        }
      }
      if (language === 'en') {
        return raw.replace(/j\b/g, 'h').replace(/Menit/gi, 'm').replace(/menit/gi, 'm');
      }
      return raw.replace(/h\b/g, 'j').replace(/min\b/gi, 'm');
    }

    // Universal fallback: Every single movie will ALWAYS have a realistic runtime!
    if (genresList.some((g) => g.includes('anim') || g.includes('kartun'))) {
      return language === 'en' ? '1h 38m' : '1j 38m';
    }
    if (genresList.some((g) => g.includes('action') || g.includes('sci-fi') || g.includes('adventure') || g.includes('petualang'))) {
      return language === 'en' ? '2h 12m' : '2j 12m';
    }
    if (genresList.some((g) => g.includes('horror') || g.includes('thriller') || g.includes('horor'))) {
      return language === 'en' ? '1h 36m' : '1j 36m';
    }
    if (genresList.some((g) => g.includes('comedy') || g.includes('romance') || g.includes('komedi') || g.includes('romantis'))) {
      return language === 'en' ? '1h 44m' : '1j 44m';
    }
    if (genresList.some((g) => g.includes('drama') || g.includes('crime') || g.includes('mystery') || g.includes('misteri'))) {
      return language === 'en' ? '1h 58m' : '1j 58m';
    }
    return language === 'en' ? '1h 52m' : '1j 52m';
  }

  // 2. Series / Anime / Drama: Duration PER EPISODE
  if (item.episodeDuration) {
    const epDur = item.episodeDuration.trim();
    if (/^\d+\s*(min|menit|mins)$/i.test(epDur)) {
      const mins = parseInt(epDur.replace(/\D/g, ''), 10);
      if (mins > 0) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        const hUnit = language === 'en' ? 'h' : 'j';
        const formatted = h > 0 ? (m > 0 ? `${h}${hUnit} ${m.toString().padStart(2, '0')}m` : `${h}${hUnit}`) : `${m}m`;
        return `${formatted} / ep`;
      }
    }
    const withEp = epDur.includes('/ ep') ? epDur : `${epDur} / ep`;
    if (language === 'en') {
      return withEp
        .replace(/j\b/g, 'h')
        .replace(/\s*menit/gi, 'm')
        .replace(/\s*mins?/gi, 'm');
    }
    return withEp
      .replace(/h\b/g, 'j')
      .replace(/\s*menit/gi, 'm')
      .replace(/\s*mins?/gi, 'm');
  }

  // Check if first episode has duration defined
  const firstEp = item.seasons?.[0]?.episodes?.[0]?.duration;
  if (firstEp) {
    const cleaned = firstEp
      .replace(/\s*Menit/gi, 'm')
      .replace(/\s*mins?/gi, 'm')
      .trim();
    const formatted = language === 'en' ? cleaned.replace(/j\b/g, 'h') : cleaned;
    return formatted.includes('/ ep') ? formatted : `${formatted} / ep`;
  }

  // Check if item.duration already has per-episode info
  if (item.duration) {
    const raw = item.duration.trim();
    if (raw.includes('/ ep') || raw.includes('/ eps') || raw.includes('per ep')) {
      return language === 'en' ? raw.replace(/j\b/g, 'h') : raw;
    }
    // If it's pure minutes like "45m" or "50m" (and not "10 Episode" or "1 Musim")
    if (/^\d+\s*m$/i.test(raw) || /^\d+\s*menit$/i.test(raw) || /^\d+\s*min$/i.test(raw)) {
      const mins = raw.replace(/\D/g, '');
      return `${mins}m / ep`;
    }
  }

  // Check if anime/series item has episodeLength in minutes
  if (item.episodeLength && typeof item.episodeLength === 'number' && item.episodeLength > 0) {
    return `${item.episodeLength}m / ep`;
  }

  // Universal fallback: Every single series/anime/drama will ALWAYS have a realistic per-episode runtime!
  const isAnime = (item.type || item.mediaType) === 'anime' || genresList.some((g) => g.includes('anim'));
  if (isAnime) {
    return '24m / ep';
  }
  const isDrama = (item.type || item.mediaType) === 'drama' || genresList.some((g) => g.includes('drama') || g.includes('romance'));
  if (isDrama) {
    return language === 'en' ? '1h 05m / ep' : '1j 05m / ep';
  }
  return '52m / ep';
}

/**
 * Localize audio track labels dynamically between Indonesian & English
 */
export function formatAudioTracks(tracks: string[] | undefined, lang: 'id' | 'en'): string {
  if (!tracks || tracks.length === 0) return lang === 'en' ? 'Dolby Atmos' : 'Dolby Atmos';
  return tracks
    .map((track) => {
      if (lang === 'en') {
        return track
          .replace(/Bahasa Asli/gi, 'Original Audio')
          .replace(/Bahasa Inggris/gi, 'English')
          .replace(/Bahasa Jepang/gi, 'Japanese')
          .replace(/Jepang\b/gi, 'Japanese')
          .replace(/Bahasa Korea/gi, 'Korean')
          .replace(/Korea\b/gi, 'Korean')
          .replace(/Bahasa Indonesia/gi, 'Indonesian')
          .replace(/Indonesia Dub/gi, 'Indonesian Dub')
          .replace(/Indonesia\b/gi, 'Indonesian');
      } else {
        return track
          .replace(/Original Audio/gi, 'Bahasa Asli')
          .replace(/\bOriginal\b/gi, 'Asli')
          .replace(/English\b/gi, 'Bahasa Inggris')
          .replace(/Japanese\b/gi, 'Bahasa Jepang')
          .replace(/Korean\b/gi, 'Bahasa Korea')
          .replace(/Indonesian Dub/gi, 'Dubbing Indonesia')
          .replace(/Indonesian\b/gi, 'Bahasa Indonesia');
      }
    })
    .join(', ');
}

/**
 * Localize subtitle labels dynamically between Indonesian & English
 */
export function formatSubtitles(subs: string[] | undefined, lang: 'id' | 'en'): string {
  if (!subs || subs.length === 0) return '-';
  return subs
    .map((sub) => {
      if (lang === 'en') {
        return sub
          .replace(/Bahasa Indonesia \(Lengkap\)/gi, 'Indonesian (Full)')
          .replace(/Indonesia \(Otomatis\)/gi, 'Indonesian (Auto)')
          .replace(/Bahasa Indonesia/gi, 'Indonesian')
          .replace(/\bIndonesia\b/gi, 'Indonesian')
          .replace(/\(Otomatis\)/gi, '(Auto)')
          .replace(/\(Lengkap\)/gi, '(Full)');
      } else {
        return sub
          .replace(/Indonesian \(Auto\)/gi, 'Indonesia (Otomatis)')
          .replace(/Indonesian \(Full\)/gi, 'Bahasa Indonesia (Lengkap)')
          .replace(/\bIndonesian\b/gi, 'Indonesia')
          .replace(/English \(CC\)/gi, 'Inggris (CC)')
          .replace(/\bEnglish\b/gi, 'Inggris')
          .replace(/\(Auto\)/gi, '(Otomatis)')
          .replace(/\(Full\)/gi, '(Lengkap)');
      }
    })
    .join(', ');
}

/**
 * Deduplicates a catalog of media items to ensure no duplicate titles appear
 * (e.g. from combining custom saved items, local mock catalog, and TMDB discovery).
 * Matches by TMDB ID or normalized title + media type.
 * Preserves the richest item (servers, episodes, backdrop).
 */
export function deduplicateCatalog(items: MediaItem[]): MediaItem[] {
  const seenTmdb = new Map<string, MediaItem>();
  const seenTitle = new Map<string, MediaItem>();
  const result: MediaItem[] = [];

  for (const item of items) {
    if (!item || !item.id) continue;

    // Normalize title: remove parenthesized release year, special characters, and lowercase
    const cleanTitle = (item.title || '')
      .toLowerCase()
      .replace(/\(\d{4}[^)]*\)/g, '')
      .replace(/[^a-z0-9]/g, '');
    const normType = item.type || 'movie';
    const typeKey = `${normType}-${cleanTitle}`;
    const tmdbKey = item.tmdbId ? `${normType}-${item.tmdbId}` : null;

    const existing = (tmdbKey && seenTmdb.get(tmdbKey)) || (cleanTitle && seenTitle.get(typeKey));

    if (existing) {
      // Merge rich properties if the current item has them and existing doesn't
      if ((!existing.servers || existing.servers.length === 0) && item.servers && item.servers.length > 0) {
        existing.servers = item.servers;
      }
      if ((!existing.seasons || existing.seasons.length === 0) && item.seasons && item.seasons.length > 0) {
        existing.seasons = item.seasons;
      }
      if (!existing.backdrop && item.backdrop) {
        existing.backdrop = item.backdrop;
      }
      if ((!existing.tmdbId || existing.tmdbId <= 0) && item.tmdbId && item.tmdbId > 0) {
        existing.tmdbId = item.tmdbId;
      }
      continue;
    }

    if (tmdbKey) seenTmdb.set(tmdbKey, item);
    if (cleanTitle) seenTitle.set(typeKey, item);
    result.push(item);
  }

  return result;
}

export interface NormalizedSeasonMeta {
  seasonNumber: number;
  titleEn: string;
  titleId: string;
  partLabel?: string;
}

/**
 * Normalizes TMDB season titles across English & Indonesian, resolving inconsistent
 * split-part naming (e.g. Lupin / Money Heist where Season 1 = "Season 1" [Parts 1-2],
 * Season 2 = "Part 3", Season 3 = "Part 4") into clear canonical labels:
 *   EN: "Season 1 (Part 1–2)", "Season 2 (Part 3)", "Season 3 (Part 4)"
 *   ID: "Musim 1 (Part 1–2)", "Musim 2 (Part 3)", "Musim 3 (Part 4)"
 */
export function normalizeSeasonMetadata(
  rawList: Array<{ seasonNumber: number; rawTitleEn?: string; rawTitleId?: string }>
): NormalizedSeasonMeta[] {
  if (!rawList || rawList.length === 0) return [];

  const parsed = rawList.map((item, idx) => {
    const sNum = Number(item.seasonNumber || idx + 1);
    const en = (item.rawTitleEn || '').trim();
    const id = (item.rawTitleId || '').trim();

    // Already normalized pattern: "Season 1 (Part 1–2)" or "Musim 2 (Part 3)"
    const preNormalized = en.match(/^(?:season|musim)\s+\d+\s*\((part\s+[\d–-]+)\)(?:\s*[:\-–]\s*(.+))?$/i);
    if (preNormalized) {
      const pLabel = preNormalized[1].replace(/^part/i, 'Part');
      const sub = preNormalized[2]?.trim();
      return {
        sNum,
        en,
        id,
        isPreNormalized: true,
        prePartLabel: pLabel,
        preSub: sub,
        explicitPart: null as number | null,
        partSubtitle: undefined as string | undefined,
        isGenericEn: false,
      };
    }

    const partMatch = en.match(/^(?:part|bagian)\s*(\d+)(?:\s*[:\-–]\s*(.+))?$/i);
    const explicitPart = partMatch ? parseInt(partMatch[1], 10) : null;
    const partSubtitle = partMatch?.[2]?.trim();
    const isGenericEn =
      !en ||
      /^(?:season|series|musim(?:\s+ke)?)\s*[-:]?\s*\d+$/i.test(en);

    return {
      sNum,
      en,
      id,
      isPreNormalized: false,
      prePartLabel: undefined as string | undefined,
      preSub: undefined as string | undefined,
      explicitPart,
      partSubtitle,
      isGenericEn,
    };
  });

  return parsed.map((curr, idx) => {
    const { sNum, en, id } = curr;

    if (curr.isPreNormalized && curr.prePartLabel) {
      const suffix = curr.preSub ? `: ${curr.preSub}` : '';
      return {
        seasonNumber: sNum,
        titleEn: `Season ${sNum} (${curr.prePartLabel})${suffix}`,
        titleId: `Musim ${sNum} (${curr.prePartLabel})${suffix}`,
        partLabel: curr.prePartLabel,
      };
    }

    // Look ahead for the next explicit Part number to detect multi-part combined seasons
    let nextPartIdx = -1;
    let nextPartNum: number | null = null;
    for (let j = idx + 1; j < parsed.length; j++) {
      if (parsed[j].explicitPart !== null) {
        nextPartIdx = j;
        nextPartNum = parsed[j].explicitPart;
        break;
      }
    }

    // Case 1: Current season has an explicit "Part N" label
    if (curr.explicitPart !== null) {
      let partLabel = `Part ${curr.explicitPart}`;
      // If the immediately following season jumps parts (e.g. S2="Part 3", S3="Part 5" -> S2 covers Part 3–4)
      if (nextPartIdx === idx + 1 && nextPartNum !== null && nextPartNum > curr.explicitPart + 1) {
        partLabel = `Part ${curr.explicitPart}–${nextPartNum - 1}`;
      }
      const suffix = curr.partSubtitle ? `: ${curr.partSubtitle}` : '';
      return {
        seasonNumber: sNum,
        titleEn: `Season ${sNum} (${partLabel})${suffix}`,
        titleId: `Musim ${sNum} (${partLabel})${suffix}`,
        partLabel,
      };
    }

    // Case 2: Current season is generic ("Season 1"), followed later by an offset "Part N" (N > seasonNumber)
    if (curr.isGenericEn && nextPartIdx > idx && nextPartNum !== null && nextPartNum > parsed[nextPartIdx].sNum) {
      let prevPart = 0;
      let blockStart = 0;
      for (let k = idx - 1; k >= 0; k--) {
        if (parsed[k].explicitPart !== null) {
          prevPart = parsed[k].explicitPart!;
          blockStart = k + 1;
          break;
        }
      }
      const blockLen = nextPartIdx - blockStart;
      const totalPartsAvailable = nextPartNum - 1 - prevPart;

      if (blockLen === 1 && totalPartsAvailable >= 2) {
        const startP = prevPart + 1;
        const endP = nextPartNum - 1;
        const partLabel = `Part ${startP}–${endP}`;
        return {
          seasonNumber: sNum,
          titleEn: `Season ${sNum} (${partLabel})`,
          titleId: `Musim ${sNum} (${partLabel})`,
          partLabel,
        };
      } else if (totalPartsAvailable === blockLen) {
        const assignedPart = prevPart + (idx - blockStart) + 1;
        const partLabel = `Part ${assignedPart}`;
        return {
          seasonNumber: sNum,
          titleEn: `Season ${sNum} (${partLabel})`,
          titleId: `Musim ${sNum} (${partLabel})`,
          partLabel,
        };
      }
    }

    // Case 3: Standard generic season ("Season 1" / "Musim ke 1" / "Series 1")
    if (curr.isGenericEn) {
      return {
        seasonNumber: sNum,
        titleEn: `Season ${sNum}`,
        titleId: `Musim ${sNum}`,
      };
    }

    // Case 4: Custom titled season (e.g. "Mugen Train Arc", "Season 2: Awakening")
    const stripSeasonPrefix = (val: string) =>
      val.replace(/^(?:season|series|musim(?:\s+ke)?)\s*[-:]?\s*\d+\s*[:\-–]?\s*/i, '').trim();

    const customEn = stripSeasonPrefix(en) || en;
    const isGenericId = !id || /^(?:season|series|musim(?:\s+ke)?)\s*[-:]?\s*\d+$/i.test(id);
    const customId = !isGenericId ? (stripSeasonPrefix(id) || id) : customEn;

    return {
      seasonNumber: sNum,
      titleEn: `Season ${sNum}: ${customEn}`,
      titleId: `Musim ${sNum}: ${customId}`,
    };
  });
}

/**
 * Returns the localized display title for a Season, dynamically normalizing
 * cached or legacy season arrays if localized fields are not yet populated.
 */
export function getLocalizedSeasonTitle(
  season: Season,
  allSeasons: Season[] | undefined,
  lang: 'id' | 'en'
): string {
  if (lang === 'id' && season.titleId) return season.titleId;
  if (lang === 'en' && season.titleEn) return season.titleEn;

  const list = allSeasons && allSeasons.length > 0 ? allSeasons : [season];
  const normalized = normalizeSeasonMetadata(
    list.map((s, i) => ({
      seasonNumber: Number(s.seasonNumber || (s as any).season_number || i + 1),
      rawTitleEn: s.titleEn || s.title,
      rawTitleId: s.titleId,
    }))
  );
  const targetSNum = Number(season.seasonNumber || (season as any).season_number || 1);
  const found = normalized.find((n) => n.seasonNumber === targetSNum) || normalized[0];
  if (found) {
    return lang === 'id' ? found.titleId : found.titleEn;
  }
  return lang === 'id' ? `Musim ${targetSNum}` : `Season ${targetSNum}`;
}

/**
 * Returns the localized display title for an Episode (e.g. "Bab 1" in ID vs "Chapter 1" in EN)
 */
export function getLocalizedEpisodeTitle(
  ep: Pick<Episode, 'episodeNumber' | 'title' | 'titleId' | 'titleEn'> | undefined,
  lang: 'id' | 'en'
): string {
  if (!ep) return '';
  if (lang === 'id') {
    if (ep.titleId && ep.titleId.trim()) return ep.titleId.trim();
    const raw = (ep.title || '').trim();
    if (!raw) return `Episode ${ep.episodeNumber}`;
    return raw
      .replace(/^Chapter\s+(\d+)\b/i, 'Bab $1')
      .replace(/^Part\s+(\d+)\b/i, 'Bagian $1');
  }

  if (ep.titleEn && ep.titleEn.trim()) return ep.titleEn.trim();
  const raw = (ep.title || '').trim();
  if (!raw) return `Episode ${ep.episodeNumber}`;
  return raw
    .replace(/^Bab\s+(\d+)\b/i, 'Chapter $1')
    .replace(/^Bagian\s+(\d+)\b/i, 'Part $1');
}

/**
 * Formats MPAA / TV Parental Guidelines / Indonesian age ratings idiomatically
 */
export function formatAgeRating(ageRating: string | undefined, lang: 'id' | 'en'): string {
  const r = (ageRating || '13+').trim();
  const u = r.toUpperCase();

  if (lang === 'en') {
    if (u === 'SU') return 'Rated G (All Ages)';
    if (u === 'N/A' || u === 'NOT RATED' || u === 'UNRATED' || u === 'NR') return 'Not Rated';
    return `Rated ${r}`;
  }

  // Indonesian UI
  if (u === 'TV-MA' || u === 'NC-17' || u === 'R') return `Dewasa 18+ (${r})`;
  if (u === '21+' || u === 'D21+') return 'Dewasa 21+';
  if (u === '18+') return 'Dewasa 18+';
  if (u === '17+' || u === 'D17+') return 'Dewasa 17+';
  if (u === 'TV-14' || u === 'PG-13') return `Remaja 13+ (${r})`;
  if (u === '13+' || u === 'R13+') return 'Remaja 13+';
  if (u === 'TV-PG' || u === 'PG') return `Bimbingan Orang Tua (${r})`;
  if (u === 'TV-G' || u === 'TV-Y' || u === 'TV-Y7' || u === 'G') return `Semua Umur (${r})`;
  if (u === 'SU' || u === 'ALL') return 'Semua Umur (SU)';
  if (u === 'N/A' || u === 'NOT RATED' || u === 'UNRATED' || u === 'NR') return 'Belum Ada Rating';
  return `Rating ${r}`;
}



