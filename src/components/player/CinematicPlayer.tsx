import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Server as ServerIcon,
  Tv,
  Check,
  Sparkles,
  ChevronRight,
  RefreshCw,
  Loader2,
  PictureInPicture2,
  Move,
  X,
  Scaling,
  MoveDiagonal,
  MoveDiagonal2,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Flag,
  Moon,
  Sliders,
  Subtitles,
  Eye,
  EyeOff,
  MessageSquare,
  Zap,
} from 'lucide-react';
import type { MediaItem, Server, Episode } from '../../types/media';
import { Capacitor } from '@capacitor/core';
import { formatTime, parseDurationToSeconds, formatServerName, formatServerQuality, formatHlsQualityLabel, getDefaultServer, ensureDirectHlsServer, extractTmdbId, isIndonesianMedia, isAnimeMedia, isHentaiMedia, getLocalizedEpisodeTitle, getMediaTitle } from '../../utils/formatters';
import { HENTAI_CATALOG_REGISTRY, generateHentaiSlug } from '../../services/hentaiEmbedResolver';
import { useWatchlist } from '../../context/WatchlistContext';
import { useSound } from '../../context/SoundContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWatchParty } from '../../context/WatchPartyContext';
import { WatchPartyButton } from '../party/WatchPartyButton';
import { PartyReactionsOverlay } from '../party/PartyReactionsOverlay';
import { resolveBestServer } from '../../services/serverResolver';
import { ReportIssueModal } from './ReportIssueModal';
import { SleepTimerModal, type SleepTimerOption } from './SleepTimerModal';
import { SubtitleModal, type ActiveSubtitleTrack } from './SubtitleModal';
import { AudioBoosterModal } from './AudioBoosterModal';
import { parseSubtitles, type SubtitleCue } from '../../utils/subtitleParser';
import { createSubtitleBlobUrl } from '../../utils/srtToVtt';
import { autoFetchBestSubtitle } from '../../services/opensubtitles';
import {
  getStoredSubtitleStyle,
  setStoredSubtitleStyle,
  type SubtitleStyle,
  getSubtitleColorClass,
  getSubtitleFontFamilyClass,
  getSubtitleContainerBgClass,
  getSubtitleTextShadowClass,
  getSubtitleFontSizeStyle,
} from '../../utils/subtitleStyle';
import { DanmakuOverlay } from './DanmakuOverlay';
import Hls from 'hls.js';
import { fetchDirectStream } from '../../services/streamResolverClient';
import { buildStreamProxyUrl, normalizeProxyStreamUrl } from '../../utils/streamProxy';

export type SnapCorner = 'bottom-right' | 'bottom-left' | 'top-left' | 'top-right';

interface CinematicPlayerProps {
  media: MediaItem;
  currentEpisode?: Episode;
  activeServer: Server;
  servers?: Server[];
  onSelectServer?: (server: Server) => void;
  onOpenServerModal?: () => void;
  onOpenEpisodeDrawer?: () => void;
  autoPlay?: boolean;
  resumeTime?: number;
  isTheaterMode?: boolean;
  onToggleTheaterMode?: () => void;
  onOpenWatchParty?: () => void;
  isMiniPlayer?: boolean;
  isDocking?: boolean;
  onToggleMiniPlayer?: () => void;
  onCloseMiniPlayer?: () => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  onOpenVpnNotice?: () => void;
  onNextEpisode?: () => void;
  onPrevEpisode?: () => void;
  nextEpisode?: Episode;
  prevEpisode?: Episode;
  isAutoNext?: boolean;
  onToggleAutoNext?: () => void;
}

export function appendSubtitleParams(rawUrl: string, lang: 'id' | 'en', autoPlay = false): string {
  if (!rawUrl || !rawUrl.startsWith('http')) return rawUrl;

  // AutoEmbed strictly requires a clean path (/embed/movie/{id} or /embed/tv/{id}/{s}/{e}).
  // Query parameters cause its backend va_src.php to reject the request with HTTP 400 "bad path".
  // AutoEmbed communicates subtitle selection entirely via postMessage STORAGE_INIT / STORAGE_SET.
  if (rawUrl.includes('autoembed.co') || rawUrl.includes('nextgencloudfabric.com')) {
    try {
      const parsed = new URL(rawUrl);
      return parsed.origin + parsed.pathname;
    } catch {
      return rawUrl;
    }
  }

  // Dedicated adult anime engines: preserve clean search / stream URL without movie-embed param noise
  if (
    rawUrl.includes('hanime.tv') ||
    rawUrl.includes('hentaimama.io') ||
    rawUrl.includes('hentaihaven.xxx') ||
    rawUrl.includes('muchohentai.com') ||
    rawUrl.includes('missav.ws') ||
    rawUrl.includes('spankbang.com') ||
    rawUrl.includes('streamtape.com') ||
    rawUrl.includes('dood') ||
    rawUrl.includes('ds2play') ||
    rawUrl.includes('filemoon')
  ) {
    return rawUrl;
  }

  // VidSrc supports clean routing and native sub_lang / autoplay flags;
  // pass clean targeted params and prevent query noise.
  if (rawUrl.includes('vidsrc.sh') || rawUrl.includes('vidsrc.to')) {
    try {
      const base = typeof window !== 'undefined' ? window.location.origin : 'https://cinestream.vercel.app';
      const parsed = new URL(rawUrl, base);
      parsed.searchParams.set('sub_lang', lang);
      if (autoPlay) parsed.searchParams.set('autoplay', '1');
      return parsed.toString();
    } catch {
      return rawUrl;
    }
  }

  // VidCore officially expects 2-letter lowercase ISO code on `sub` (`id` / `en`), `theme`, and `autoPlay=true`
  if (rawUrl.includes('vidcore.io') || rawUrl.includes('vidcore.net')) {
    try {
      const base = typeof window !== 'undefined' ? window.location.origin : 'https://cinestream.vercel.app';
      const parsed = new URL(rawUrl, base);
      if (!parsed.searchParams.has('theme')) {
        parsed.searchParams.set('theme', 'e50914');
      }
      parsed.searchParams.set('sub', lang === 'id' ? 'id' : 'en');
      if (autoPlay) parsed.searchParams.set('autoPlay', 'true');
      return parsed.toString();
    } catch {
      return rawUrl;
    }
  }
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://cinestream.vercel.app';
    const parsed = new URL(rawUrl, base);
    const isId = lang === 'id';
    const subCode = isId ? 'id' : 'en';
    const subIso3 = isId ? 'ind' : 'eng';
    const subTitle = isId ? 'Indonesian' : 'English';
    const subLower = isId ? 'indonesian' : 'english';

    // AutoEmbed / NextGenCloudFabric / MultiEmbed / VidLink parameter matrix
    parsed.searchParams.set('subtitleLang', subTitle);
    parsed.searchParams.set('subtitle_lang', subTitle);
    parsed.searchParams.set('sub_lang', subCode);
    parsed.searchParams.set('subLang', subCode);
    parsed.searchParams.set('sub', subTitle);
    parsed.searchParams.set('lang', subCode);
    parsed.searchParams.set('sub.lang', subCode);
    parsed.searchParams.set('default_lang', subCode);
    parsed.searchParams.set('default_sub', subTitle);
    parsed.searchParams.set('sub_name', subLower);
    parsed.searchParams.set('subtitle', subTitle);
    parsed.searchParams.set('subtitles', subTitle);
    parsed.searchParams.set('subLabel', subTitle);
    parsed.searchParams.set('sublabel', subTitle);
    parsed.searchParams.set('srclang', subCode);
    parsed.searchParams.set('cclang', subCode);
    parsed.searchParams.set('cc', '1');
    parsed.searchParams.set('captions', '1');
    parsed.searchParams.set('cc_load_policy', '1');
    parsed.searchParams.set('sub_iso', subIso3);
    parsed.searchParams.set('caption_lang', subCode);

    // Explicit language preference key to ensure complete iframe unmount & fresh embed context
    parsed.searchParams.set('pref_lang', subCode);

    // Volume params — set volume without forcing unmuted state so browser autoplay policies
    // prevent rogue outstream/VAST background audio ads in third-party embed servers like AutoEmbed
    parsed.searchParams.set('volume', '100');
    parsed.searchParams.set('vol', '100');
    parsed.searchParams.delete('muted');
    parsed.searchParams.delete('autoMute');
    parsed.searchParams.set('primaryColor', 'E50914');

    if (autoPlay) {
      parsed.searchParams.set('autoplay', '1');
      parsed.searchParams.set('autoPlay', '1');
      parsed.searchParams.set('autostart', 'true');
      parsed.searchParams.set('auto_play', '1');
      parsed.searchParams.set('play', '1');
    }

    return parsed.toString();
  } catch {
    const sep = rawUrl.includes('?') ? '&' : '?';
    const isId = lang === 'id';
    const subCode = isId ? 'id' : 'en';
    const subTitle = isId ? 'Indonesian' : 'English';
    const autoFlags = autoPlay ? '&autoplay=1&autoPlay=1&autostart=true' : '';
    return `${rawUrl}${sep}subtitleLang=${subTitle}&sub_lang=${subCode}&subLabel=${subTitle}&default_sub=${subTitle}&sub=${subTitle}&lang=${subCode}&cc=1&pref_lang=${subCode}${autoFlags}`;
  }
}

export const getCreditLeadTime = (totalDur: number): number => {
  try {
    const saved = localStorage.getItem('cinestream_credit_lead_time');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (parsed >= 15 && parsed <= 180) {
        return Math.min(parsed, Math.floor(totalDur * 0.25));
      }
    }
  } catch {}

  // Khusus serial panjang (>= 30 menit / 1800s), aktif tepat pada 2 menit (120 detik) sebelum episode berakhir
  if (totalDur >= 1800) return 120; // 120s (2 menit) untuk serial panjang
  if (totalDur >= 900) return 45;   // 45s untuk 15-30m episodes (tetap seperti sebelumnya)
  if (totalDur >= 300) return 25;   // 25s untuk 5-15m episodes (tetap seperti sebelumnya)
  return Math.max(10, Math.min(20, Math.floor(totalDur * 0.08)));
};

export const isNearEndOrCredits = (time: number, totalDur: number): boolean => {
  if (!totalDur || totalDur <= 0) return false;
  if (totalDur <= 30) return time >= totalDur - 5;
  const leadTime = getCreditLeadTime(totalDur);
  return time >= totalDur - leadTime;
};

const broadcastIframePlay = (targetWin: Window) => {
  const cmds = [
    { type: 'play' },
    { type: 'PLAYER_PLAY' },
    { action: 'play' },
    { method: 'play' },
    { event: 'command', func: 'playVideo', args: '' },
    { context: 'player.js', version: '0.0.11', event: 'command', command: 'play' },
    { api: 'play' },
    'play',
    'api:play',
  ];
  cmds.forEach((cmd) => {
    try {
      targetWin.postMessage(cmd, '*');
      if (typeof cmd === 'object') targetWin.postMessage(JSON.stringify(cmd), '*');
    } catch {}
  });
};

const broadcastIframePause = (targetWin: Window) => {
  const cmds = [
    { type: 'pause' },
    { type: 'PLAYER_PAUSE' },
    { action: 'pause' },
    { method: 'pause' },
    { event: 'command', func: 'pauseVideo', args: '' },
    { context: 'player.js', version: '0.0.11', event: 'command', command: 'pause' },
    { api: 'pause' },
    'pause',
    'api:pause',
  ];
  cmds.forEach((cmd) => {
    try {
      targetWin.postMessage(cmd, '*');
      if (typeof cmd === 'object') targetWin.postMessage(JSON.stringify(cmd), '*');
    } catch {}
  });
};

// Broadcast max volume (1.0 = 100%) to all known embed player protocols
const broadcastIframeVolume = (targetWin: Window, volumeLevel = 1.0) => {
  const v = Math.min(1, Math.max(0, volumeLevel));
  const v100 = Math.round(v * 100);
  const cmds = [
    // Generic volume commands
    { type: 'setVolume', value: v },
    { type: 'volume', value: v },
    { type: 'setVolume', volume: v },
    { action: 'setVolume', value: v },
    { method: 'setVolume', value: v },
    // Playerjs protocol
    { context: 'player.js', version: '0.0.11', event: 'command', command: 'setVolume', value: v },
    // JWPlayer
    { event: 'command', func: 'setVolume', args: v100 },
    // Video.js
    { type: 'volume', data: v },
    // Plyr
    { method: 'volume', value: v },
    // Integer 0-100 scale
    { type: 'setVolume', value: v100 },
    { action: 'setVolume', volume: v100 },
    // Unmute commands
    { type: 'unmute' },
    { type: 'unMute' },
    { action: 'unmute' },
    { method: 'unmute' },
    { event: 'command', func: 'unMute', args: '' },
    { context: 'player.js', version: '0.0.11', event: 'command', command: 'unmute' },
    'unmute',
  ];
  cmds.forEach((cmd) => {
    try {
      targetWin.postMessage(cmd, '*');
      if (typeof cmd === 'object') targetWin.postMessage(JSON.stringify(cmd), '*');
    } catch {}
  });
};

export const CinematicPlayer: React.FC<CinematicPlayerProps> = ({
  media,
  currentEpisode,
  activeServer,
  servers,
  onSelectServer,
  onOpenServerModal,
  onOpenEpisodeDrawer,
  autoPlay = false,
  resumeTime,
  isTheaterMode: propIsTheaterMode,
  onToggleTheaterMode,
  onOpenWatchParty,
  isMiniPlayer = false,
  isDocking = false,
  onToggleMiniPlayer,
  onCloseMiniPlayer,
  onFullscreenChange,
  onOpenVpnNotice,
  onNextEpisode,
  onPrevEpisode,
  nextEpisode,
  prevEpisode,
  isAutoNext: propIsAutoNext,
  onToggleAutoNext: propOnToggleAutoNext,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { updateProgress, continueWatching, historyItems, recordWatch } = useWatchlist();
  const { playClick, playHover } = useSound();
  const { t, language } = useLanguage();

  // Stream Issue Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const sleepTimerOptionRef = useRef<SleepTimerOption>(null);
  const triggerSleepRef = useRef<() => void>(() => {});

  // Auto Next Episode Preference State (persisted in localStorage)
  const [localIsAutoNext, setLocalIsAutoNext] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cinestream_auto_next_episode');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true; // Default ON
  });

  const isAutoNext = propIsAutoNext !== undefined ? propIsAutoNext : localIsAutoNext;

  // Next Episode Auto-Prompt and Countdown State
  const [showNextPrompt, setShowNextPrompt] = useState(false);
  const [nextCountdown, setNextCountdown] = useState(8);
  const [nextThumbError, setNextThumbError] = useState(false);

  useEffect(() => {
    setNextThumbError(false);
  }, [nextEpisode?.id]);

  const cancelNextCountdown = useCallback(() => {
    setShowNextPrompt(false);
  }, []);

  const toggleAutoNext = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    playClick();
    if (propOnToggleAutoNext) {
      propOnToggleAutoNext();
    } else {
      setLocalIsAutoNext((prev) => {
        const nextVal = !prev;
        try {
          localStorage.setItem('cinestream_auto_next_episode', String(nextVal));
        } catch {}
        return nextVal;
      });
    }
  }, [propOnToggleAutoNext, playClick]);

  const isFullscreenRef = useRef(false);
  const preserveFullscreenOnTransitionRef = useRef(false);
  const preserveFullscreenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const beginEpisodeTransitionFullscreenGuard = useCallback(() => {
    const fsElem = (
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement
    );
    const container = containerRef.current;
    const wasFs =
      isFullscreenRef.current ||
      Boolean(fsElem && container && (fsElem === container || container.contains(fsElem)));
    if (!wasFs) return;

    preserveFullscreenOnTransitionRef.current = true;
    if (preserveFullscreenTimerRef.current) clearTimeout(preserveFullscreenTimerRef.current);
    preserveFullscreenTimerRef.current = setTimeout(() => {
      preserveFullscreenOnTransitionRef.current = false;
    }, 2200);

    // If native fullscreen was attached to the inner iframe or video element rather than the outer player container,
    // promote native fullscreen to containerRef.current so switching iframe src never drops fullscreen.
    if (container && fsElem && fsElem !== container && container.requestFullscreen) {
      container.requestFullscreen().catch(() => {});
    }
  }, []);

  const triggerNextEpisode = useCallback(() => {
    cancelNextCountdown();
    playClick();
    beginEpisodeTransitionFullscreenGuard();
    onNextEpisode?.();
  }, [cancelNextCountdown, onNextEpisode, playClick, beginEpisodeTransitionFullscreenGuard]);

  const triggerPrevEpisode = useCallback(() => {
    cancelNextCountdown();
    playClick();
    beginEpisodeTransitionFullscreenGuard();
    onPrevEpisode?.();
  }, [cancelNextCountdown, onPrevEpisode, playClick, beginEpisodeTransitionFullscreenGuard]);

  // Robust countdown effect: when showNextPrompt is active and isAutoNext is ON
  useEffect(() => {
    if (!showNextPrompt || !nextEpisode) return;

    if (!isAutoNext) {
      // Countdown is paused when auto-next is OFF: prompt card stays visible
      return;
    }

    if (nextCountdown <= 0) {
      setShowNextPrompt(false);
      if (sleepTimerOptionRef.current === 'end-of-episode') {
        triggerSleepRef.current();
        return;
      }
      beginEpisodeTransitionFullscreenGuard();
      onNextEpisode?.();
      return;
    }

    const timer = setTimeout(() => {
      setNextCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [showNextPrompt, isAutoNext, nextEpisode, nextCountdown, onNextEpisode, beginEpisodeTransitionFullscreenGuard]);

  const {
    status: partyStatus,
    sendSignal: sendPartySignal,
    latestSignal,
    isPartyOpen,
    isHost,
    hostTimeSync,
    sendTimeSync,
  } = useWatchParty();
  const isRemoteSyncRef = useRef(false);

  // Direct Native HLS Stream Resolution State
  const [directHlsUrl, setDirectHlsUrl] = useState<string | null>(null);
  const [isExtractingDirectHls, setIsExtractingDirectHls] = useState<boolean>(false);
  const [directHlsError, setDirectHlsError] = useState<string | null>(null);
  const [directStreamQuality, setDirectStreamQuality] = useState<string | null>(null);
  const [directStreamMeta, setDirectStreamMeta] = useState<{ fileName?: string; imdbId?: string } | null>(null);
  const [nativeResolution, setNativeResolution] = useState<{ width: number; height: number } | null>(null);
  const prevBlobUrlRef = useRef<string | null>(null);

  // HLS Video Quality Selection State
  const [qualityLevels, setQualityLevels] = useState<{
    index: number;
    label: string;
    badge: string;
    resDetail: string;
    height: number;
    width?: number;
    bitrate: number;
  }[]>([]);
  const [currentQualityIndex, setCurrentQualityIndex] = useState<number>(-1); // -1 = Auto
  const [activeLevelHeight, setActiveLevelHeight] = useState<number | null>(null);
  const [showQualityMenu, setShowQualityMenu] = useState<boolean>(false);

  // Subtitle / OpenSubtitles state for native video player
  const [isSubtitleModalOpen, setIsSubtitleModalOpen] = useState<boolean>(false);
  const [activeSubtitleTrack, setActiveSubtitleTrack] = useState<ActiveSubtitleTrack | null>(null);
  const [parsedSubtitleCues, setParsedSubtitleCues] = useState<SubtitleCue[]>([]);
  const [activeCueText, setActiveCueText] = useState<string | null>(null);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(getStoredSubtitleStyle);

  // Continue watching resume toast notification
  const [showResumeToast, setShowResumeToast] = useState<boolean>(false);
  const [resumeToastTime, setResumeToastTime] = useState<number>(0);
  const resumeToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);


  // Danmaku Floating Comments State
  const [isDanmakuEnabled, setIsDanmakuEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return localStorage.getItem('cinestream_danmaku_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [isDanmakuInputOpen, setIsDanmakuInputOpen] = useState(false);

  const toggleDanmaku = useCallback(() => {
    playClick();
    setIsDanmakuEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cinestream_danmaku_enabled', String(next));
      } catch {}
      if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
      setTheaterToast(
        next
          ? (language === 'en' ? 'Danmaku: ON' : 'Danmaku: Aktif')
          : (language === 'en' ? 'Danmaku: OFF' : 'Danmaku: Nonaktif')
      );
      theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 1800);
      return next;
    });
  }, [language, playClick]);

  const isIndo = isIndonesianMedia(media);
  const isAnime = isAnimeMedia(media);
  const isHentai = isHentaiMedia(media);
  const [hentaiIframeOverride, setHentaiIframeOverride] = useState<boolean>(false);

  // Reset iframe override when media or episode changes
  useEffect(() => {
    setHentaiIframeOverride(false);
  }, [media.id, currentEpisode?.id]);

  const hentaiTargetUrls = useMemo(() => {
    if (!isHentai) return null;
    const cleanT = (media.title || '').replace(/\([^)]*\)/g, '').trim();
    const fallbackSlug = generateHentaiSlug(cleanT);
    const tmdbNum = media.tmdbId ? String(media.tmdbId).replace(/^tmdb-(?:movie|tv|series)-/i, '') : '';
    const entry = tmdbNum ? HENTAI_CATALOG_REGISTRY[tmdbNum] : undefined;
    const slug = entry?.slug || fallbackSlug;
    const epNum = currentEpisode?.episodeNumber || 1;
    return {
      hentaiHavenUrl: `https://hentaihaven.xxx/watch/${slug}/episode-${epNum}/`,
      hentaiHavenMirrorUrl: `https://hentaihaven.red/watch/${slug}/episode-${epNum}/`,
      hanimeUrl: `https://hanime.tv/videos/hentai/${entry?.slug || slug}-${epNum}`,
      spankbangUrl: `https://spankbang.com/s/${encodeURIComponent(cleanT)}+episode+${epNum}/?o=all`,
    };
  }, [isHentai, media.title, media.tmdbId, currentEpisode?.episodeNumber]);

  // Available servers for failover and quick switching
  const rawAvailableServers = servers || currentEpisode?.servers || media.servers || [activeServer];
  const availableServers = React.useMemo(() => {
    return ensureDirectHlsServer(rawAvailableServers, media, currentEpisode);
  }, [rawAvailableServers, media, currentEpisode]);

  // Always prioritize the selected active server's URL with automatic subtitle language selection
  const isDirectHlsActive = Boolean(activeServer?.isDirectHls);
  const rawSource = isDirectHlsActive && directHlsUrl ? directHlsUrl : (activeServer?.url || (currentEpisode ? currentEpisode.videoUrl : getDefaultServer(media.servers, undefined, media)?.url));
  const videoSource = !isDirectHlsActive && activeServer?.isEmbed ? appendSubtitleParams(rawSource, language, autoPlay) : rawSource;
  const isEmbedStream =
    !isDirectHlsActive &&
    (Boolean(activeServer?.isEmbed) ||
    Boolean(activeServer?.isHentai) ||
    isHentai ||
    (typeof videoSource === 'string' &&
      (videoSource.includes('/embed') ||
        videoSource.includes('animeembed') ||
        videoSource.includes('autoembed') ||
        videoSource.includes('multiembed.mov') ||
        videoSource.includes('vidsrc') ||
        videoSource.includes('vidlink') ||
        videoSource.includes('2embed') ||
        videoSource.includes('player.') ||
        videoSource.includes('streamtape') ||
        videoSource.includes('dood') ||
        videoSource.includes('filemoon') ||
        videoSource.includes('spankbang'))));

  const initialDuration = (() => {
    const rawSec = currentEpisode?.duration
      ? parseDurationToSeconds(currentEpisode.duration)
      : (media.duration ? parseDurationToSeconds(media.duration) : 0);
    if (rawSec > 0 && rawSec !== 7200) return rawSec;
    return media.type !== 'movie' ? 45 * 60 : 120 * 60;
  })();

  const initialTime = (() => {
    if (resumeTime !== undefined && resumeTime > 0) return resumeTime;
    if (media.type !== 'movie' && currentEpisode?.id) {
      const savedCwEp = continueWatching.find((p) => p.mediaId === media.id && p.episodeId === currentEpisode.id)?.currentTime;
      if (savedCwEp && savedCwEp > 0) return savedCwEp;
      const savedHistoryEp = historyItems.find((h) => h.mediaId === media.id && h.episodeId === currentEpisode.id)?.currentTime;
      if (savedHistoryEp && savedHistoryEp > 0) return savedHistoryEp;
      return 0;
    }
    const savedCw = continueWatching.find((p) => p.mediaId === media.id)?.currentTime;
    if (savedCw && savedCw > 0) return savedCw;
    const savedHistory = historyItems.find((h) => h.mediaId === media.id)?.currentTime;
    if (savedHistory && savedHistory > 0) return savedHistory;
    return 0;
  })();

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [isActivelyWatching, setIsActivelyWatching] = useState(autoPlay);
  const isActivelyWatchingRef = useRef(autoPlay);
  isActivelyWatchingRef.current = isActivelyWatching;
  const isMouseOverPlayer = useRef(false);

  const [currentTime, setCurrentTime] = useState(initialTime);
  const [duration, setDuration] = useState(initialDuration);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1.0);   // Always max by default
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioBoosterOpen, setIsAudioBoosterOpen] = useState(false);
  const [audioBoost, setAudioBoost] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('cinestream_audio_boost');
      return saved ? parseFloat(saved) : 1.0;
    } catch {
      return 1.0;
    }
  });
  const [isDialogueBoost, setIsDialogueBoost] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cinestream_dialogue_boost') === 'true';
    } catch {
      return false;
    }
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaElementSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const compressorNodeRef = useRef<DynamicsCompressorNode | null>(null);
  const connectedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  isFullscreenRef.current = isFullscreen;
  useEffect(() => {
    return () => {
      if (preserveFullscreenTimerRef.current) clearTimeout(preserveFullscreenTimerRef.current);
    };
  }, []);
  const isPortraitFullscreen = false;
  const setIsPortraitFullscreen = (_val?: boolean) => {};
  const [showControls, setShowControls] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasVerifiedTime, setHasVerifiedTime] = useState(false);
  const hasVerifiedTimeRef = useRef(false);
  const hasNudgedInitialGapRef = useRef(false);

  // Double-tap gesture tracking for mobile touchscreens (PWA, mobile web, Android APK)
  const lastTouchTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const touchTapTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastDoubleTapTimeRef = useRef<number>(0);
  const lastTouchTimeRef = useRef<number>(0);


  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(duration);
  const hasPlayedThisSession = useRef(false);
  const updateProgressRef = useRef(updateProgress);
  updateProgressRef.current = updateProgress;
  const mediaRef = useRef(media);
  mediaRef.current = media;

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  // Buffering Watchdog: auto-clear stuck buffering spinner after 4 seconds and nudge playhead if stalled
  useEffect(() => {
    if (!isBuffering) return;
    const timer = setTimeout(() => {
      setIsBuffering(false);
      const v = videoRef.current;
      if (v && !v.paused) {
        try {
          if (v.currentTime < 1 && v.buffered.length > 0 && v.buffered.start(0) > v.currentTime) {
            v.currentTime = v.buffered.start(0) + 0.05;
          }
          v.play().catch(() => {});
        } catch {}
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, [isBuffering]);

  // Sleep Timer State, Refs & Drift-free Countdown
  const [isSleepTimerOpen, setIsSleepTimerOpen] = useState(false);
  const [sleepTimerOption, setSleepTimerOption] = useState<SleepTimerOption>(null);
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null);
  const [isSleeping, setIsSleeping] = useState(false);
  const sleepTargetTimeRef = useRef<number | null>(null);

  useEffect(() => {
    sleepTimerOptionRef.current = sleepTimerOption;
  }, [sleepTimerOption]);

  const triggerSleep = useCallback(() => {
    // 1. Native HTML5 Video Element
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {}
    }
    // 2. Embedded Iframe Players (Multi-protocol postMessage broadcast)
    if (iframeRef.current?.contentWindow) {
      try {
        broadcastIframePause(iframeRef.current.contentWindow);
        broadcastIframeVolume(iframeRef.current.contentWindow, 0);
      } catch {}
    }

    // Save exact progress before sleep
    if (currentTimeRef.current > 0) {
      const safeEpId = mediaRef.current.type === 'movie' ? undefined : currentEpisode?.id;
      updateProgressRef.current(
        {
          mediaId: mediaRef.current.id,
          episodeId: safeEpId,
          currentTime: currentTimeRef.current,
          duration: durationRef.current || initialDuration,
          lastWatched: Date.now(),
        },
        mediaRef.current
      );
    }

    setIsPlaying(false);
    setIsActivelyWatching(false);
    setShowNextPrompt(false);
    setIsSleeping(true);
    setSleepTimerOption(null);
    setSleepRemaining(null);
    sleepTargetTimeRef.current = null;
  }, [currentEpisode?.id, initialDuration]);

  useEffect(() => {
    triggerSleepRef.current = triggerSleep;
  }, [triggerSleep]);

  const handleSelectSleepTimer = useCallback((opt: SleepTimerOption) => {
    setSleepTimerOption(opt);
    if (!opt) {
      sleepTargetTimeRef.current = null;
      setSleepRemaining(null);
      return;
    }
    if (typeof opt === 'number') {
      sleepTargetTimeRef.current = Date.now() + opt * 60 * 1000;
      setSleepRemaining(opt * 60);
    } else if (opt === 'end-of-episode') {
      sleepTargetTimeRef.current = null;
      const curDur = durationRef.current || duration || initialDuration;
      const curTime = currentTimeRef.current;
      const rem = curDur > curTime ? Math.max(0, Math.round(curDur - curTime)) : null;
      setSleepRemaining(rem);
    }
  }, [duration, initialDuration]);

  // Robust, drift-free interval for Sleep Timer countdown
  useEffect(() => {
    if (!sleepTimerOption) {
      return;
    }

    const interval = setInterval(() => {
      if (sleepTimerOption === 'end-of-episode') {
        const curDur = durationRef.current || duration || initialDuration;
        const curTime = currentTimeRef.current;
        if (curDur > 0 && curTime > 0) {
          const rem = Math.max(0, Math.round(curDur - curTime));
          setSleepRemaining(rem);
        }
        return;
      }

      if (typeof sleepTimerOption === 'number' && sleepTargetTimeRef.current) {
        const diffSec = Math.round((sleepTargetTimeRef.current - Date.now()) / 1000);
        if (diffSec <= 0) {
          clearInterval(interval);
          triggerSleep();
        } else {
          setSleepRemaining(diffSec);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimerOption, triggerSleep, duration, initialDuration]);

  useEffect(() => {
    hasVerifiedTimeRef.current = false;
    setHasVerifiedTime(false);
  }, [media.id, currentEpisode?.id, activeServer?.id]);

  // Theater Mode State & HUD Toast
  const [internalTheaterMode, setInternalTheaterMode] = useState(false);
  const isTheaterMode = propIsTheaterMode !== undefined ? propIsTheaterMode : internalTheaterMode;
  const [theaterToast, setTheaterToast] = useState<string | null>(null);
  const theaterToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mini Player Floating Corner State & Cycle
  const [snapCorner, setSnapCorner] = useState<SnapCorner>(() => {
    try {
      const saved = localStorage.getItem('cinestream_miniplayer_corner');
      if (saved && ['bottom-right', 'bottom-left', 'top-left', 'top-right'].includes(saved)) {
        return saved as SnapCorner;
      }
    } catch {}
    return 'bottom-right';
  });

  const cycleCorner = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    playClick();
    setFreePosition(null);
    try {
      localStorage.removeItem('cinestream_miniplayer_freepos');
    } catch {}
    const order: SnapCorner[] = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
    const nextIdx = (order.indexOf(snapCorner) + 1) % order.length;
    const nextCorner = order[nextIdx];
    setSnapCorner(nextCorner);
    try {
      localStorage.setItem('cinestream_miniplayer_corner', nextCorner);
    } catch {}
  }, [snapCorner, playClick]);

  const cornerStyles: Record<SnapCorner, string> = {
    'bottom-right': 'bottom-20 sm:bottom-6 right-4 sm:right-6',
    'bottom-left': 'bottom-20 sm:bottom-6 left-4 sm:left-6',
    'top-left': 'top-20 left-4 sm:left-6',
    'top-right': 'top-20 right-4 sm:right-6',
  };

  // Mini Player Sizing & 16:9 Aspect Ratio Lock State
  const [miniPlayerWidth, setMiniPlayerWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('cinestream_miniplayer_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 260 && val <= 1000) {
          return val;
        }
      }
    } catch {}
    if (typeof window !== 'undefined') {
      if (window.innerWidth < 640) return 320;
      if (window.innerWidth < 1024) return 380;
      return 440;
    }
    return 420;
  });

  // Base desktop viewport dimensions for iframe scaling in mini player mode
  // Ensures embed video players (JWPlayer, Plyr, Video.js, AutoEmbed) render in Desktop Cinema Mode
  // with normal desktop subtitle sizes (~18-20px) rather than mobile oversized text (28-34px).
  const baseMiniWidth = 1024;
  const baseMiniHeight = 576;
  const miniScale = isMiniPlayer ? miniPlayerWidth / baseMiniWidth : 1;

  // Free Floating Drag & Corner Magnetic Snap State
  const [freePosition, setFreePosition] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem('cinestream_miniplayer_freepos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return parsed;
        }
      }
    } catch {}
    return null;
  });

  // Real-time Container Width Tracking for fluid responsive auto-scaling of subtitles and overlay elements
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const elem = containerRef.current;
    if (!elem) return;

    if (elem.clientWidth > 0) {
      setContainerWidth(elem.clientWidth);
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.contentRect?.width || entry.contentBoxSize?.[0]?.inlineSize || 0;
          if (width > 0) {
            setContainerWidth(Math.round(width));
          }
        }
      });
      ro.observe(elem);
      return () => ro.disconnect();
    } else {
      const handleResize = () => {
        if (elem.clientWidth > 0) setContainerWidth(elem.clientWidth);
      };
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);

  const effectivePlayerWidth = isMiniPlayer ? miniPlayerWidth : (containerWidth || containerRef.current?.clientWidth || 0);

  const [isDraggingPlayer, setIsDraggingPlayer] = useState(false);
  const [currentDragPos, setCurrentDragPos] = useState<{ x: number; y: number } | null>(null);
  const [activeSnapCorner, setActiveSnapCorner] = useState<SnapCorner | null>(null);

  const playerDragRef = useRef<{
    startX: number;
    startY: number;
    initLeft: number;
    initTop: number;
  } | null>(null);

  const getCornerCoordinates = useCallback((corner: SnapCorner, playerW: number, playerH: number) => {
    if (typeof window === 'undefined') return { x: 24, y: 80 };
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const isSm = winW >= 640;
    const marginX = isSm ? 24 : 16;
    const marginBottom = isSm ? 24 : 80;
    const marginTop = 80;

    switch (corner) {
      case 'top-left':
        return { x: marginX, y: marginTop };
      case 'top-right':
        return { x: winW - playerW - marginX, y: marginTop };
      case 'bottom-left':
        return { x: marginX, y: winH - playerH - marginBottom };
      case 'bottom-right':
      default:
        return { x: winW - playerW - marginX, y: winH - playerH - marginBottom };
    }
  }, []);

  const detectNearCorner = useCallback((curX: number, curY: number, playerW: number, playerH: number): SnapCorner | null => {
    if (typeof window === 'undefined') return null;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const isSm = winW >= 640;
    const marginX = isSm ? 24 : 16;
    const marginBottom = isSm ? 24 : 80;
    const marginTop = 80;
    const SNAP_THRESHOLD = 90;

    // 1. Top-Left
    if (curX <= marginX + SNAP_THRESHOLD && curY <= marginTop + SNAP_THRESHOLD) {
      return 'top-left';
    }

    // 2. Top-Right
    if (curX >= winW - playerW - marginX - SNAP_THRESHOLD && curY <= marginTop + SNAP_THRESHOLD) {
      return 'top-right';
    }

    // 3. Bottom-Left
    if (curX <= marginX + SNAP_THRESHOLD && curY >= winH - playerH - marginBottom - SNAP_THRESHOLD) {
      return 'bottom-left';
    }

    // 4. Bottom-Right
    if (curX >= winW - playerW - marginX - SNAP_THRESHOLD && curY >= winH - playerH - marginBottom - SNAP_THRESHOLD) {
      return 'bottom-right';
    }

    return null;
  }, []);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    playerDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initLeft: rect.left,
      initTop: rect.top,
    };

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}

    setIsDraggingPlayer(true);
    setCurrentDragPos({ x: rect.left, y: rect.top });
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPlayer || !playerDragRef.current) return;

    const deltaX = e.clientX - playerDragRef.current.startX;
    const deltaY = e.clientY - playerDragRef.current.startY;

    const playerW = miniPlayerWidth;
    const playerH = Math.round((playerW * 9) / 16);

    const winW = window.innerWidth;
    const winH = window.innerHeight;

    const rawX = playerDragRef.current.initLeft + deltaX;
    const rawY = playerDragRef.current.initTop + deltaY;

    // Boundary clamping
    const clampedX = Math.max(8, Math.min(rawX, winW - playerW - 8));
    const clampedY = Math.max(8, Math.min(rawY, winH - playerH - 8));

    // Corner detection: if approaching any corner, immediately activate snap
    const corner = detectNearCorner(clampedX, clampedY, playerW, playerH);

    if (corner) {
      const snapCoords = getCornerCoordinates(corner, playerW, playerH);
      setCurrentDragPos(snapCoords);
      setActiveSnapCorner(corner);
    } else {
      setCurrentDragPos({ x: clampedX, y: clampedY });
      setActiveSnapCorner(null);
    }
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPlayer) return;

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}

    setIsDraggingPlayer(false);
    playerDragRef.current = null;

    if (activeSnapCorner) {
      playClick();
      setSnapCorner(activeSnapCorner);
      setFreePosition(null);
      try {
        localStorage.setItem('cinestream_miniplayer_corner', activeSnapCorner);
        localStorage.removeItem('cinestream_miniplayer_freepos');
      } catch {}

      const cornerLabels: Record<SnapCorner, { id: string; en: string }> = {
        'top-left': { id: 'Kiri Atas', en: 'Top Left' },
        'top-right': { id: 'Kanan Atas', en: 'Top Right' },
        'bottom-left': { id: 'Kiri Bawah', en: 'Bottom Left' },
        'bottom-right': { id: 'Kanan Bawah', en: 'Bottom Right' },
      };
      if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
      setTheaterToast(`✓ Snap: ${language === 'en' ? cornerLabels[activeSnapCorner].en : cornerLabels[activeSnapCorner].id}`);
      theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 1800);
      setActiveSnapCorner(null);
      setCurrentDragPos(null);
    } else if (currentDragPos) {
      setFreePosition(currentDragPos);
      try {
        localStorage.setItem('cinestream_miniplayer_freepos', JSON.stringify(currentDragPos));
      } catch {}
      setCurrentDragPos(null);
    }
  };

  // Clamping free position on browser window resize
  useEffect(() => {
    if (!isMiniPlayer || !freePosition) return;
    const handleWindowResize = () => {
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const playerW = miniPlayerWidth;
      const playerH = Math.round((playerW * 9) / 16);
      const clampedX = Math.max(8, Math.min(freePosition.x, winW - playerW - 8));
      const clampedY = Math.max(8, Math.min(freePosition.y, winH - playerH - 8));
      if (clampedX !== freePosition.x || clampedY !== freePosition.y) {
        setFreePosition({ x: clampedX, y: clampedY });
      }
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [isMiniPlayer, freePosition, miniPlayerWidth]);

  const [isResizing, setIsResizing] = useState(false);
  const resizeStateRef = useRef<{
    startX: number;
    startY: number;
    startWidth: number;
    corner: SnapCorner;
  } | null>(null);

  const getSizeLabel = (w: number): string => {
    if (w <= 360) return 'S';
    if (w <= 480) return 'M';
    if (w <= 640) return 'L';
    return 'XL';
  };

  const cycleMiniPlayerSize = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    playClick();
    const maxW = typeof window !== 'undefined' ? Math.min(window.innerWidth - 32, 960) : 800;
    const presets = [320, 420, 560, 720].filter((w) => w <= maxW);
    if (presets.length === 0) presets.push(320);

    let closestIdx = 0;
    let minDiff = Infinity;
    presets.forEach((p, idx) => {
      const diff = Math.abs(miniPlayerWidth - p);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    const nextIdx = (closestIdx + 1) % presets.length;
    const nextWidth = presets[nextIdx];
    setMiniPlayerWidth(nextWidth);
    try {
      localStorage.setItem('cinestream_miniplayer_width', String(nextWidth));
    } catch {}

    const height = Math.round((nextWidth * 9) / 16);
    if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
    setTheaterToast(`${language === 'en' ? 'Mini Player Size' : 'Ukuran Mini Player'}: ${nextWidth} × ${height} (16:9)`);
    theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 1800);
  }, [miniPlayerWidth, playClick, language]);

  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    resizeStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startWidth: miniPlayerWidth,
      corner: snapCorner,
    };
    setIsResizing(true);
  };

  const handleResizePointerMove = (e: React.PointerEvent) => {
    if (!resizeStateRef.current || !isResizing) return;
    const { startX, startY, startWidth, corner } = resizeStateRef.current;

    const minWidth = 260;
    const maxWidth = typeof window !== 'undefined'
      ? Math.min(window.innerWidth - 32, Math.floor((window.innerHeight - 60) * (16 / 9)), 960)
      : 800;

    const isFree = !isDraggingPlayer && !!freePosition;
    let dx = 0;
    let dy = 0;

    if (isFree) {
      dx = e.clientX - startX;
      dy = (e.clientY - startY) * (16 / 9);
    } else {
      dx = corner.endsWith('right') ? startX - e.clientX : e.clientX - startX;
      dy = (corner.startsWith('bottom') ? startY - e.clientY : e.clientY - startY) * (16 / 9);
    }

    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    const newWidth = Math.min(maxWidth, Math.max(minWidth, Math.round(startWidth + delta)));
    setMiniPlayerWidth(newWidth);
  };

  const handleResizePointerUp = (e: React.PointerEvent) => {
    if (isResizing) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
      setIsResizing(false);
      resizeStateRef.current = null;
      try {
        localStorage.setItem('cinestream_miniplayer_width', String(miniPlayerWidth));
      } catch {}
    }
  };

  const [isResolvingServer, setIsResolvingServer] = useState(false);
  const failedServerIdsRef = useRef<Set<string>>(new Set());

  // Reset failed server history when media or episode changes
  useEffect(() => {
    failedServerIdsRef.current.clear();
  }, [media.id, currentEpisode?.id]);

  // Intelligent Automatic Server Selector (Auto-Failover / User Recovery)
  const handleSmartFailover = useCallback(async () => {
    if (!availableServers || availableServers.length <= 1 || isResolvingServer) return;
    playClick();
    setIsResolvingServer(true);

    // Record the current server as failing for this media/episode session
    if (activeServer?.id) {
      failedServerIdsRef.current.add(activeServer.id);
    }

    try {
      const result = await resolveBestServer({
        servers: availableServers,
        currentServerId: activeServer?.id || '',
        media,
        failedServerIds: failedServerIdsRef.current,
        lang: language,
      });

      if (onSelectServer) {
        onSelectServer(result.bestServer);
      }

      if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
      setTheaterToast(
        language === 'en'
          ? `⚡ Auto-Connected: ${result.cleanName} (${result.reason})`
          : `⚡ Otomatis Terhubung: ${result.cleanName} (${result.reason})`
      );
      theaterToastTimeoutRef.current = setTimeout(() => {
        setTheaterToast(null);
      }, 3000);
    } catch (err) {
      console.warn('Smart server resolution fallback:', err);
      // Graceful fallback to next available index if probe encountered error
      const currentIndex = availableServers.findIndex((s) => s.id === activeServer?.id);
      const nextIndex = (currentIndex + 1) % availableServers.length;
      const nextSrv = availableServers[nextIndex];
      if (onSelectServer) {
        onSelectServer(nextSrv);
      }
    } finally {
      setIsResolvingServer(false);
    }
  }, [availableServers, activeServer?.id, isResolvingServer, media, language, onSelectServer, playClick]);

  const toggleTheaterMode = useCallback(() => {
    playClick();
    const nextState = !isTheaterMode;
    if (onToggleTheaterMode) {
      onToggleTheaterMode();
    } else {
      setInternalTheaterMode(nextState);
    }

    if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
    setTheaterToast(nextState ? (language === 'en' ? `${t('theaterMode')} (Active)` : `${t('theaterMode')} (Aktif)`) : t('exitTheaterMode'));
    theaterToastTimeoutRef.current = setTimeout(() => {
      setTheaterToast(null);
    }, 1800);
  }, [isTheaterMode, onToggleTheaterMode, playClick, t, language]);

  // Menus
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // Automatically start active watch tracking if autoPlay is enabled
  useEffect(() => {
    if (autoPlay) {
      setIsActivelyWatching(true);
      setIsPlaying(true);
      hasPlayedThisSession.current = true;
    }
  }, [autoPlay, currentEpisode?.id]);

  // Effect to automatically resolve direct .m3u8 stream from backend when Direct HLS server is active
  useEffect(() => {
    if (!activeServer?.isDirectHls) {
      setDirectHlsUrl(null);
      setIsExtractingDirectHls(false);
      setDirectHlsError(null);
      setDirectStreamQuality(null);
      setDirectStreamMeta(null);
      return;
    }

    let isMounted = true;
    setDirectHlsUrl(null);
    setIsExtractingDirectHls(true);
    setDirectHlsError(null);
    setDirectStreamQuality(null);
    setDirectStreamMeta(null);
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      } catch {}
    }

    const tmdbId = media.tmdbId || extractTmdbId(media, currentEpisode) || (media.id && !isNaN(Number(media.id)) ? Number(media.id) : undefined);
    if (!tmdbId) {
      setDirectHlsError(language === 'en' ? 'TMDB ID not found for extraction' : 'TMDB ID tidak ditemukan untuk ekstraksi');
      setIsExtractingDirectHls(false);
      return;
    }

    const seasonNum = currentEpisode?.seasonNumber || 1;
    const epNum = currentEpisode?.episodeNumber || 1;
    const isTv = media.type !== 'movie' || Boolean(currentEpisode);
    const effectiveType = isTv ? 'tv' : 'movie';

    const triggerFallback = (reason?: string) => {
      if (!isMounted) return;
      const errMsg = reason || (language === 'en' ? 'Direct stream unavailable for this title' : 'Direct stream belum tersedia untuk judul ini');
      setDirectHlsError(errMsg);

      // Smooth auto-failover to best available fallback server so user never gets stuck
      const isIndo = isIndonesianMedia(media);
      const isAnime = isAnimeMedia(media);
      const isHentaiItem = isHentaiMedia(media);
      const fallbackServer = isHentaiItem
        ? (availableServers.find((s) => s.id !== activeServer?.id && (s.id.includes('hentai') || s.name.includes('🔞')))
           || availableServers.find((s) => s.id.includes('hentai') || s.name.includes('🔞'))
           || availableServers[0])
        : isIndo
        ? (availableServers.find((s) => !s.isDirectHls && (s.id.includes('vidlink') || s.id.includes('videasy') || s.name.toLowerCase().includes('server 5') || s.name.toLowerCase().includes('vidlink') || s.name.toLowerCase().includes('videasy')))
           || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
           || availableServers.find((s) => !s.isDirectHls))
        : isAnime
        ? (availableServers.find((s) => !s.isDirectHls && (s.id.includes('vidora') || s.name.toLowerCase().includes('server 6') || s.name.toLowerCase().includes('anime')))
           || availableServers.find((s) => !s.isDirectHls && (s.id.includes('2embed') || s.name.toLowerCase().includes('2embed') || s.name.toLowerCase().includes('server 3')))
           || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
           || availableServers.find((s) => !s.isDirectHls))
        : (availableServers.find((s) => !s.isDirectHls && s.id.includes('autoembed'))
           || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
           || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidlink'))
           || availableServers.find((s) => !s.isDirectHls));

      if (fallbackServer && onSelectServer) {
        setTimeout(() => {
          if (isMounted) {
            if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
            const cleanName = fallbackServer.name.split("•")[1]?.trim() || fallbackServer.name;
            setTheaterToast(
              language === 'en'
                ? `⚡ Auto-Switched to ${cleanName}`
                : `⚡ Dialihkan otomatis ke ${cleanName}`
            );
            theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3500);
            onSelectServer(fallbackServer);
          }
        }, 1500);
      }
    };

    fetchDirectStream(tmdbId, effectiveType, seasonNum, epNum)
      .then(async (res) => {
        if (!isMounted) return;
        if (res.success && (res.playlistContent || res.proxyStreamUrl)) {
          try {
            if (!isMounted) return;

            // Clear any lingering error immediately on resolution success
            setDirectHlsError(null);

            // Revoke any previous Blob URL to prevent memory leaks
            if (prevBlobUrlRef.current) {
              URL.revokeObjectURL(prevBlobUrlRef.current);
              prevBlobUrlRef.current = null;
            }

            // Always prioritize full HTTP proxyStreamUrl so Hls.js can resolve sub-playlists and chunks with standard URLs
            if (res.proxyStreamUrl) {
              const fullUrl = normalizeProxyStreamUrl(res.proxyStreamUrl);
              setDirectHlsUrl(fullUrl);
            } else if (res.playlistContent) {
              const origin = typeof window !== 'undefined' ? window.location.origin : '';
              const sanitizedContent = origin ? res.playlistContent.replace(/(^|["']|\n)(\/api\/stream\/proxy)/g, `$1${origin}$2`) : res.playlistContent;
              const blob = new Blob([sanitizedContent], { type: 'application/vnd.apple.mpegurl' });
              const blobUrl = URL.createObjectURL(blob);
              prevBlobUrlRef.current = blobUrl;
              setDirectHlsUrl(blobUrl);
            }

            if (res.quality) {
              setDirectStreamQuality(res.quality);
            }

            setDirectStreamMeta({
              fileName: res.fileName || '',
              imdbId: res.imdbId || '',
            });

            // Automatically bind video-extracted subtitle track only when it has a valid HTTP(S) URL
            const validStreamSubs = (res.subtitles || []).filter(
              (s) => s && typeof s.file === 'string' && /^https?:\/\//i.test(s.file)
            );
            if (validStreamSubs.length > 0 && !activeSubtitleTrack) {
              const ind = validStreamSubs.find(
                (s) => s.label.toLowerCase().includes('ind') || s.file.toLowerCase().includes('_ind')
              );
              const eng = validStreamSubs.find(
                (s) => s.label.toLowerCase().includes('eng') || s.file.toLowerCase().includes('_eng')
              );
              // When UI is Indonesian, only bind an embedded track directly if it IS Indonesian;
              // otherwise let autoFetchBestSubtitle fetch & auto-sync the Indonesian subtitle!
              const target = language === 'id' ? ind : (eng || ind);
              if (target) {
                const proxyVtt = buildStreamProxyUrl(target.file);
                setActiveSubtitleTrack({
                  id: `stream-sub-${target.label}`,
                  label: target.label,
                  language: target.label.toLowerCase().includes('ind') ? 'id' : 'en',
                  src: proxyVtt,
                  delaySeconds: 0,
                });
              }
            }

            if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
            setTheaterToast(
              language === 'en'
                ? '✨ Ad-Free Native Direct Stream Connected!'
                : '✨ Jalur Direct HLS Native Bebas Iklan Terhubung!'
            );
            theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3000);
          } catch (setupErr: any) {
            console.warn('[Cinestream] Direct HLS setup failed:', setupErr?.message);
            triggerFallback(setupErr?.message);
          }
        } else {
          if (!directHlsUrl && !isPlaying && !(videoRef.current && videoRef.current.currentTime > 0)) {
            triggerFallback(res.error);
          }
        }
      })
      .catch((err) => {
        if (!directHlsUrl && !isPlaying && !(videoRef.current && videoRef.current.currentTime > 0)) {
          triggerFallback(err?.message);
        }
      })
      .finally(() => {
        if (isMounted) setIsExtractingDirectHls(false);
      });

    return () => {
      isMounted = false;
      if (prevBlobUrlRef.current) {
        URL.revokeObjectURL(prevBlobUrlRef.current);
        prevBlobUrlRef.current = null;
      }
    };
  }, [activeServer?.id, activeServer?.isDirectHls, media.id, media.tmdbId, media.type, currentEpisode?.id, currentEpisode?.seasonNumber, currentEpisode?.episodeNumber, language]);

  // 🌟 Keyless & Automatic Subtitle Loader:
  // Automatically loads official Indonesian/English subtitles from public database
  // with ZERO API key required and ZERO manual interaction!
  useEffect(() => {
    if (!isDirectHlsActive) return;
    if (isExtractingDirectHls || !directHlsUrl) return;
    if (activeSubtitleTrack) return;

    let isMounted = true;
    const targetTmdbId = media.tmdbId || extractTmdbId(media, currentEpisode) || media.id;
    if (!targetTmdbId) return;

    const isTv = media.type !== 'movie' || Boolean(currentEpisode);
    const targetType = isTv ? 'tv' : 'movie';
    const seasonNum = currentEpisode?.seasonNumber || 1;
    const epNum = currentEpisode?.episodeNumber || 1;

    autoFetchBestSubtitle(
      {
        tmdbId: targetTmdbId,
        type: targetType,
        season: seasonNum,
        episode: epNum,
        imdbId: directStreamMeta?.imdbId || (media as any).imdb_id,
        streamFileName: directStreamMeta?.fileName,
        episodeTitle: (currentEpisode as any)?.titleEn || currentEpisode?.title,
      },
      language === 'id' ? 'id' : 'en'
    )
      .then((best) => {
        if (!isMounted || !best) return;
        setActiveSubtitleTrack({
          id: `auto-sub-${best.language}`,
          label: `${best.label}`,
          language: best.language,
          src: best.blobUrl,
          delaySeconds: 0,
        });
        if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
        setTheaterToast(
          language === 'en'
            ? `💬 Auto Subtitle: ${best.label}${best.autoSynced ? ' (Auto-Synced)' : ''}`
            : `💬 Subtitle Otomatis: ${best.label}${best.autoSynced ? ' (Auto-Sinkron)' : ''}`
        );
        theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3000);
      })
      .catch((err) => {
        console.warn('[Cinestream] Auto subtitle search warning:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [
    activeServer?.isDirectHls,
    isDirectHlsActive,
    isExtractingDirectHls,
    directHlsUrl,
    directStreamMeta?.fileName,
    directStreamMeta?.imdbId,
    media.id,
    media.tmdbId,
    media.type,
    currentEpisode?.id,
    currentEpisode?.seasonNumber,
    currentEpisode?.episodeNumber,
    currentEpisode?.title,
    language,
  ]);

  // HLS (.m3u8) native player binding with Hls.js
  const hlsInstanceRef = useRef<Hls | null>(null);
  const currentLoadedSourceRef = useRef<string | null>(null);
  const handleSmartFailoverRef = useRef(handleSmartFailover);
  useEffect(() => {
    handleSmartFailoverRef.current = handleSmartFailover;
  }, [handleSmartFailover]);

  useEffect(() => {
    const isHls = isDirectHlsActive || (typeof videoSource === 'string' && (videoSource.includes('.m3u8') || videoSource.includes('/api/stream/proxy') || videoSource.startsWith('blob:')));
    const video = videoRef.current;

    if (!isEmbedStream && isHls && video) {
      // Guard against non-streaming or unresolved API URLs to prevent fatal syntax crashes
      if (!videoSource || videoSource.includes('/api/stream/resolve') || typeof videoSource !== 'string' || (!videoSource.includes('.m3u8') && !videoSource.includes('/api/stream/proxy') && !videoSource.startsWith('blob:'))) {
        return;
      }

      // 🛡️ ANTI-FLASHING GUARD (Admin-Grade Stability):
      // If the exact same stream is already loaded and active in HLS, DO NOT destroy and recreate it!
      if (currentLoadedSourceRef.current === videoSource && hlsInstanceRef.current) {
        return;
      }

      if (Hls.isSupported()) {
        if (hlsInstanceRef.current) {
          hlsInstanceRef.current.destroy();
          hlsInstanceRef.current = null;
        }

        currentLoadedSourceRef.current = videoSource;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,

          // Optimized High-Speed Buffer Architecture (30s forward buffer for instant start & zero freeze)
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          maxBufferSize: 60 * 1000 * 1000, // 60MB max buffer memory
          maxBufferHole: 0.5,
          backBufferLength: 30,
          highBufferWatchdogPeriod: 2,
          nudgeOffset: 0.1,
          nudgeMaxRetry: 5,
          startFragPrefetch: true,

          // Resilience & Retry Watchdog (Fast recovery on network blips)
          manifestLoadingTimeOut: 12000,
          manifestLoadingMaxRetry: 4,
          manifestLoadingRetryDelay: 800,
          manifestLoadingMaxRetryTimeout: 64000,
          levelLoadingTimeOut: 12000,
          levelLoadingMaxRetry: 4,
          levelLoadingRetryDelay: 800,
          levelLoadingMaxRetryTimeout: 64000,
          fragLoadingTimeOut: 15000,
          fragLoadingMaxRetry: 5,
          fragLoadingRetryDelay: 800,
          fragLoadingMaxRetryTimeout: 64000,

          // Intelligent Adaptive Bitrate (ABR) Controller with Fast Initial Playhead
          capLevelToPlayerSize: false,     // NEVER cap resolution to window size — always allow full crisp 1080p/720p
          abrEwmaDefaultEstimate: 8000000, // 8.0 Mbps initial estimate so it immediately plays at highest resolution!
          abrBandWidthFactor: 0.95,        // 95% bandwidth utilization safety margin
          abrBandWidthUpFactor: 0.90,      // Scale up smoothly to highest available rendition
          abrMaxWithRealBitrate: true,
          progressive: false,
        });

        hls.loadSource(videoSource);
        hls.attachMedia(video);

        let mediaRecoveryAttempts = 0;
        let networkRecoveryAttempts = 0;
        let recoveryTimer: ReturnType<typeof setTimeout> | null = null;

        hls.on(Hls.Events.FRAG_LOADED, () => {
          networkRecoveryAttempts = 0;
          mediaRecoveryAttempts = 0;
          setIsBuffering(false);
          setDirectHlsError(null);
        });

        hls.on(Hls.Events.FRAG_BUFFERED, () => {
          setIsBuffering(false);
          setDirectHlsError(null);
        });

        hls.on(Hls.Events.BUFFER_APPENDED, () => {
          setIsBuffering(false);
          setDirectHlsError(null);
        });

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          setDirectHlsError(null);
          if (data.levels && data.levels.length > 0) {
            const lvls = data.levels
              .map((lvl, idx) => {
                const qInfo = formatHlsQualityLabel(lvl.width || 0, lvl.height || 0, language);
                return {
                  index: idx,
                  label: qInfo.label,
                  badge: qInfo.badge,
                  resDetail: qInfo.resDetail,
                  height: lvl.height || 0,
                  width: lvl.width || 0,
                  bitrate: lvl.bitrate || 0,
                };
              })
              .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
            setQualityLevels(lvls);
            if (lvls.length === 1 && lvls[0].height > 0) {
              setActiveLevelHeight(lvls[0].height);
            }
          }
          if (autoPlay) {
            video.play().then(() => {
              setIsPlaying(true);
              setIsBuffering(false);
              setDirectHlsError(null);
            }).catch(() => {
              setIsPlaying(false);
              setIsBuffering(false);
            });
          }
        });

        hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
          setDirectHlsError(null);
          if (data.details?.totalduration && isFinite(data.details.totalduration) && data.details.totalduration > 0) {
            durationRef.current = data.details.totalduration;
            setDuration(data.details.totalduration);
          }
          if (hls.levels && hls.levels[hls.currentLevel]) {
            setActiveLevelHeight(hls.levels[hls.currentLevel].height || null);
          }
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          if (hls.levels && hls.levels[data.level]) {
            setActiveLevelHeight(hls.levels[data.level].height || null);
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                if (networkRecoveryAttempts < 3) {
                  networkRecoveryAttempts++;
                  console.warn(`[Cinestream HLS] Network glitch detected. Initiating exponential recovery attempt ${networkRecoveryAttempts}/3...`);
                  if (recoveryTimer) clearTimeout(recoveryTimer);
                  recoveryTimer = setTimeout(() => {
                    if (hlsInstanceRef.current) {
                      hls.startLoad();
                    }
                  }, 1000 * networkRecoveryAttempts);
                } else {
                  console.error('[Cinestream HLS] Max network recoveries reached.');
                  hls.destroy();
                  hlsInstanceRef.current = null;
                  setIsBuffering(false);
                  if (isDirectHlsActive) {
                    setDirectHlsUrl(null);
                    setDirectHlsError(language === 'en' ? 'Streaming network error. Please try again or switch server.' : 'Koneksi streaming terputus. Silakan coba lagi atau beralih server.');
                  } else {
                    handleSmartFailoverRef.current?.();
                  }
                }
                break;

              case Hls.ErrorTypes.MEDIA_ERROR:
                if (mediaRecoveryAttempts === 0) {
                  mediaRecoveryAttempts++;
                  console.warn('[Cinestream HLS] Media error encountered. Attempting primary recoverMediaError()...');
                  hls.recoverMediaError();
                } else if (mediaRecoveryAttempts === 1) {
                  mediaRecoveryAttempts++;
                  console.warn('[Cinestream HLS] Secondary media error. Swapping audio codec and recovering...');
                  hls.swapAudioCodec();
                  hls.recoverMediaError();
                } else {
                  console.error('[Cinestream HLS] Unrecoverable media decoding error.');
                  hls.destroy();
                  hlsInstanceRef.current = null;
                  setIsBuffering(false);
                  if (isDirectHlsActive) {
                    setDirectHlsUrl(null);
                    setDirectHlsError(language === 'en' ? 'Media decoding error. Please try again or switch server.' : 'Gagal memproses video stream. Silakan coba lagi atau beralih server.');
                  } else {
                    handleSmartFailoverRef.current?.();
                  }
                }
                break;

              default:
                console.error('[Cinestream HLS] Fatal unhandled error:', data);
                hls.destroy();
                hlsInstanceRef.current = null;
                setIsBuffering(false);
                if (isDirectHlsActive) {
                  setDirectHlsUrl(null);
                  setDirectHlsError(language === 'en' ? 'Playback error. Please try again or switch server.' : 'Terjadi kendala pemutaran. Silakan coba lagi atau beralih server.');
                } else {
                  handleSmartFailoverRef.current?.();
                }
                break;
            }
          } else if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
            // Self-healing buffer watchdog: gently micro-nudge playhead forward to skip micro-gaps seamlessly
            if (video && !video.paused) {
              const cur = video.currentTime;
              console.warn(`[Cinestream HLS] Buffer stalled at ${cur}s. Attempting micro-nudge.`);
              video.currentTime = cur + 0.15;
            }
          }
        });

        hlsInstanceRef.current = hls;

        return () => {
          if (recoveryTimer) clearTimeout(recoveryTimer);
          if (hlsInstanceRef.current) {
            hlsInstanceRef.current.destroy();
            hlsInstanceRef.current = null;
          }
          currentLoadedSourceRef.current = null;
          setQualityLevels([]);
          setCurrentQualityIndex(-1);
          setActiveLevelHeight(null);
          setNativeResolution(null);
        };
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Native Safari HLS
        video.src = videoSource;
      }
    } else {
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
        currentLoadedSourceRef.current = null;
      }
    }
  }, [isEmbedStream, isDirectHlsActive, videoSource, autoPlay]);

  // If autoPlay is enabled on embed iframe, broadcast play signals after mount
  useEffect(() => {
    if (!isEmbedStream || !autoPlay) return;
    const delays = [500, 1200, 2500];
    const timers = delays.map((d) =>
      setTimeout(() => {
        if (iframeRef.current?.contentWindow) {
          broadcastIframePlay(iframeRef.current.contentWindow);
        }
      }, d)
    );
    return () => timers.forEach(clearTimeout);
  }, [isEmbedStream, autoPlay, videoSource]);

  // Load last watched progress or explicit resumeTime when media or episode changes
  useEffect(() => {
    const epSavedTime = (() => {
      if (resumeTime !== undefined && resumeTime > 0) return resumeTime;
      if (media.type !== 'movie' && currentEpisode?.id) {
        const epCw = continueWatching.find((p) => p.mediaId === media.id && p.episodeId === currentEpisode.id)?.currentTime;
        if (epCw && epCw > 0) return epCw;
        const epHist = historyItems.find((h) => h.mediaId === media.id && h.episodeId === currentEpisode.id)?.currentTime;
        if (epHist && epHist > 0) return epHist;
        return 0;
      }
      const savedCw = continueWatching.find((p) => p.mediaId === media.id)?.currentTime;
      if (savedCw && savedCw > 0) return savedCw;
      const savedHist = historyItems.find((h) => h.mediaId === media.id)?.currentTime;
      if (savedHist && savedHist > 0) return savedHist;
      return 0;
    })();

    currentTimeRef.current = epSavedTime;
    setCurrentTime(epSavedTime);
    hasVerifiedTimeRef.current = false;
    setHasVerifiedTime(false);

    if (videoRef.current && !isEmbedStream && epSavedTime > 5) {
      videoRef.current.currentTime = epSavedTime;
    }
  }, [media.id, currentEpisode?.id, resumeTime]);

  const hasInteractedWithPlayer = useRef(false);

  // Detect genuine user interaction with the video player / embed iframe
  useEffect(() => {
    const handleWindowBlur = () => {
      // When a user clicks inside an iframe, top window loses focus (window blur)
      if (isMouseOverPlayer.current || document.activeElement === iframeRef.current) {
        hasInteractedWithPlayer.current = true;
        hasPlayedThisSession.current = true;
        setIsActivelyWatching(true);
        setIsPlaying(true);
      }
    };

    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, []);

  // Periodic active focus check for iframe embed player (catches clicks even if blur was missed)
  useEffect(() => {
    const checkFocus = setInterval(() => {
      if (document.activeElement === iframeRef.current) {
        hasInteractedWithPlayer.current = true;
        hasPlayedThisSession.current = true;
      }
    }, 1000);
    return () => clearInterval(checkFocus);
  }, []);

  // End of episode handler for both embed iframe and native player
  const nextEpisodeRef = useRef(nextEpisode);
  nextEpisodeRef.current = nextEpisode;
  const onNextEpisodeRef = useRef(onNextEpisode);
  onNextEpisodeRef.current = onNextEpisode;
  const isAutoNextRef = useRef(isAutoNext);
  isAutoNextRef.current = isAutoNext;
  const hasTriggeredEndRef = useRef(false);
  const retriggerThresholdRef = useRef(0);

  // Reset completion trigger, duration, and buffering state when episode changes
  useEffect(() => {
    hasTriggeredEndRef.current = false;
    setShowNextPrompt(false);
    setNextCountdown(8);
    retriggerThresholdRef.current = 0;
    hasPlayedThisSession.current = Boolean(autoPlay);
    setDuration(initialDuration);
    durationRef.current = initialDuration;
    setBuffered(0);
    setIsBuffering(false);
    hasVerifiedTimeRef.current = false;
    setHasVerifiedTime(false);
    setActiveSubtitleTrack(null);
    setParsedSubtitleCues([]);
    setActiveCueText(null);
  }, [media.id, currentEpisode?.id, autoPlay, initialDuration]);

  // Subtitle cue fetcher and parser effect
  useEffect(() => {
    if (!activeSubtitleTrack?.src) {
      setParsedSubtitleCues([]);
      setActiveCueText(null);
      return;
    }

    let isCancelled = false;
    fetch(activeSubtitleTrack.src, { signal: AbortSignal.timeout(8000) })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((rawText) => {
        if (isCancelled) return;
        const cues = parseSubtitles(rawText);
        setParsedSubtitleCues(cues);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.warn('[Cinestream] Subtitle source unreachable:', err);
        setParsedSubtitleCues([]);
        setActiveCueText(null);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeSubtitleTrack?.src]);

  // Real-time subtitle cue matcher synced with currentTime & delaySeconds
  useEffect(() => {
    if (parsedSubtitleCues.length === 0 || !activeSubtitleTrack) {
      if (activeCueText !== null) setActiveCueText(null);
      return;
    }

    const effectiveTime = currentTime + (activeSubtitleTrack.delaySeconds || 0);
    const matchingCues = parsedSubtitleCues.filter(
      (c) => effectiveTime >= c.start && effectiveTime <= c.end
    );

    const newText =
      matchingCues.length > 0
        ? matchingCues
            .slice(0, 2)
            .map((c) => c.text)
            .join('\n')
        : null;
    if (newText !== activeCueText) {
      setActiveCueText(newText);
    }
  }, [currentTime, parsedSubtitleCues, activeSubtitleTrack?.delaySeconds, activeCueText]);

  // Keep native HTML5 textTracks mode hidden so browser native cue rendering does not duplicate custom overlay
  useEffect(() => {
    if (!videoRef.current) return;
    const tracks = videoRef.current.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = activeSubtitleTrack ? 'hidden' : 'disabled';
    }
  }, [activeSubtitleTrack]);

  const handleEpisodeEnded = useCallback((isExplicitEnded = false, force = false) => {
    if (hasTriggeredEndRef.current) {
      if (isExplicitEnded) {
        // Video file actually finished playing (e.g. after watching full credits to completion)
        setShowNextPrompt(false);
        if (sleepTimerOptionRef.current === 'end-of-episode') {
          triggerSleep();
          return;
        }
        if (isAutoNextRef.current && nextEpisodeRef.current && onNextEpisodeRef.current) {
          beginEpisodeTransitionFullscreenGuard();
          onNextEpisodeRef.current();
        }
      }
      return;
    }

    // Must have actually had playback in this session, unless explicitly forced by seek/user action
    if (!hasPlayedThisSession.current && !isExplicitEnded && !force) return;

    let curDur =
      (videoRef.current?.duration && !isNaN(videoRef.current.duration) && videoRef.current.duration > 0)
        ? videoRef.current.duration
        : durationRef.current || duration || initialDuration;
    const curTime = currentTimeRef.current;

    // Safety guard against midroll ads or premature triggers in the early part of playback.
    if (!force) {
      const isNearEnd = isNearEndOrCredits(curTime, curDur);
      if (!isNearEnd) {
        // If not near estimated end, only accept explicit end if playback duration was significant
        // (e.g. at least 60 seconds played or >= 50% of estimated duration) to reject short pre-roll ads.
        const hasSubstantialPlayback = curTime >= 60 || (curDur > 0 && curTime >= curDur * 0.5);
        if (!isExplicitEnded || !hasSubstantialPlayback) {
          return;
        }
        // If explicit ended occurred and curTime was substantial, adjust curDur to actual ended time
        if (curTime > 0 && curDur > curTime) {
          curDur = curTime;
        }
      }
    }

    hasTriggeredEndRef.current = true;
    hasPlayedThisSession.current = true;

    // Sync full completion to Watch History
    if (curDur > 0) {
      updateProgressRef.current(
        {
          mediaId: mediaRef.current.id,
          episodeId: currentEpisode?.id,
          currentTime: curDur,
          duration: curDur,
          lastWatched: Date.now(),
        },
        mediaRef.current
      );
    }

    // If Sleep Timer is set to 'end-of-episode', pause playback & activate sleep mode immediately!
    if (sleepTimerOptionRef.current === 'end-of-episode') {
      triggerSleep();
      return;
    }

    // Auto-prompt countdown for series next episode (video continues rolling in background)
    if (nextEpisodeRef.current && onNextEpisodeRef.current) {
      setNextCountdown(8);
      setShowNextPrompt(true);
    }
  }, [currentEpisode?.id, initialDuration, duration, triggerSleep]);

  // Register watch session in Watch History
  useEffect(() => {
    const safeEpisode = media.type === 'movie' ? undefined : currentEpisode;

    recordWatch(media, {
      currentTime: currentTimeRef.current || initialTime,
      duration: durationRef.current || initialDuration,
      episode: safeEpisode,
      seasonNumber: safeEpisode?.seasonNumber,
    });
  }, [media.id, currentEpisode?.id]);

  // Active watch tracker & heartbeat: sync elapsed watch time
  useEffect(() => {
    // Only tick when actively playing and watching — strictly freeze when paused
    if (!isPlaying || !isActivelyWatching) return;

    // Tick every 1 second: track elapsed playback time
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      const curDur = durationRef.current || initialDuration;
      if (curDur <= 0) return;

      // If we don't have a verified postMessage time, advance natural playback time
      // Capped at 95% — an unverified fallback timer must NEVER guess or trigger episode completion
      // CRITICAL FIX: Only run this synthetic estimation on embed iframes (isEmbedStream === true).
      // Native HTML5 <video> elements have their own accurate hardware clock via `onTimeUpdate`
      // and must NEVER tick forward synthetically while buffering or stalled!
      if (isEmbedStream && !hasVerifiedTime) {
        hasPlayedThisSession.current = true;
        currentTimeRef.current = Math.min(curDur * 0.95, currentTimeRef.current + 1);
        setCurrentTime(currentTimeRef.current);
      }
    }, 1000);

    // Sync to WatchlistContext every 4 seconds
    const syncInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      const curDur = durationRef.current || initialDuration;
      if (curDur <= 0) return;

      if (currentTimeRef.current > 0) {
        const safeEpId = media.type === 'movie' ? undefined : currentEpisode?.id;
        updateProgressRef.current(
          {
            mediaId: media.id,
            episodeId: safeEpId,
            currentTime: currentTimeRef.current,
            duration: curDur,
            lastWatched: Date.now(),
          },
          mediaRef.current
        );
      }
    }, 4000);

    return () => {
      clearInterval(timer);
      clearInterval(syncInterval);
    };
  }, [isActivelyWatching, isPlaying, hasVerifiedTime, isEmbedStream, media.id, currentEpisode?.id, initialDuration]);

  // Flush exact watched position on unmount / navigation
  useEffect(() => {
    return () => {
      const curDur = durationRef.current || initialDuration;
      const latestTime = currentTimeRef.current;
      if (latestTime > 0 && curDur > 0 && hasPlayedThisSession.current) {
        const safeEpId = mediaRef.current.type === 'movie' ? undefined : currentEpisode?.id;
        updateProgressRef.current(
          {
            mediaId: mediaRef.current.id,
            episodeId: safeEpId,
            currentTime: latestTime,
            duration: curDur,
            lastWatched: Date.now(),
          },
          mediaRef.current
        );
      }
    };
  }, [media.id, currentEpisode?.id, initialDuration]);

  // ── Iframe volume broadcast ──────────────────────────────────────────────────
  // Sends max-volume postMessages to embed iframe at multiple delays after mount
  useEffect(() => {
    if (!isEmbedStream) return;
    const delays = [300, 800, 2000, 4000, 8000];
    const timers = delays.map((d) =>
      setTimeout(() => {
        if (iframeRef.current?.contentWindow) {
          broadcastIframeVolume(iframeRef.current.contentWindow, 1.0);
        }
      }, d)
    );
    return () => timers.forEach(clearTimeout);
  }, [isEmbedStream, videoSource]);

  // ── Native <video> volume: always start at max ───────────────────────────────
  useEffect(() => {
    if (videoRef.current && !isEmbedStream) {
      videoRef.current.volume = 1.0;
      videoRef.current.muted = false;
    }
  }, [isEmbedStream, media.id, currentEpisode?.id]);



  // Listen for native playback events & time updates from embed players that support postMessage API
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        let data = event.data;

        // 1. Direct plain string postMessages (prevents JSON.parse syntax error swallow)
        if (typeof data === 'string') {
          const trimmed = data.trim();
          const lower = trimmed.toLowerCase();

          if (
            lower === 'ended' ||
            lower === 'player:ended' ||
            lower === 'video:ended' ||
            lower === 'media:ended' ||
            lower === 'plyr:ended'
          ) {
            handleEpisodeEnded(true);
            return;
          } else if (lower === 'pause') {
            setIsPlaying(false);
            setIsActivelyWatching(false);
            return;
          } else if (lower === 'play' || lower === 'playing') {
            hasPlayedThisSession.current = true;
            setIsPlaying(true);
            setIsActivelyWatching(true);
            return;
          }

          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
              data = JSON.parse(trimmed);
            } catch {
              return;
            }
          } else {
            return;
          }
        }

        if (!data || typeof data !== 'object') return;

        // Resolve potential nested payload (VidLink, PlayerJS, JWPlayer, etc.)
        const payload = (data.data && typeof data.data === 'object'
          ? data.data
          : data.payload && typeof data.payload === 'object'
          ? data.payload
          : data.detail && typeof data.detail === 'object'
          ? data.detail
          : data) as any;

        // Detect embed player play/pause/ended state
        const eventName = String(
          data.event || data.type || data.action || payload.event || payload.type || payload.action || ''
        ).toLowerCase();

        // Ignore any ad completion / ad break events
        const isAdEvent =
          eventName.includes('ad_') ||
          eventName.includes('adbreak') ||
          eventName.startsWith('ad') ||
          Boolean(data.ad) ||
          Boolean(payload.ad) ||
          data.isAd === true ||
          payload.isAd === true ||
          data.adBreak === true ||
          payload.adBreak === true;

        if (isAdEvent) {
          return;
        }

        // Only genuine video end events (exclude broad 'complete' or 'finish' which ad SDKs and buffer managers emit)
        const isEndedEvent =
          (eventName === 'ended' ||
            eventName === 'video_ended' ||
            eventName === 'playback_ended' ||
            eventName === 'player:ended' ||
            eventName === 'media:ended' ||
            eventName === 'plyr:ended' ||
            data.ended === true ||
            data.isEnded === true ||
            payload.ended === true ||
            payload.isEnded === true) &&
          !isAdEvent;

        if (eventName === 'play' || eventName === 'playing' || eventName === 'start') {
          hasPlayedThisSession.current = true;
          setIsPlaying(true);
          setIsActivelyWatching(true);
        } else if (isEndedEvent) {
          handleEpisodeEnded(true);
        } else if (eventName === 'pause') {
          setIsPlaying(false);
          setIsActivelyWatching(false);
        } else if (eventName.includes('seek') || eventName === 'seeked' || eventName === 'seeking') {
          hasPlayedThisSession.current = true;
          hasInteractedWithPlayer.current = true;
        }

        const rawTime =
          typeof data.currentTime === 'number'
            ? data.currentTime
            : typeof data.time === 'number'
            ? data.time
            : typeof data.position === 'number'
            ? data.position
            : typeof data.seconds === 'number'
            ? data.seconds
            : typeof data.offset === 'number'
            ? data.offset
            : typeof data.data?.currentTime === 'number'
            ? data.data.currentTime
            : typeof data.data?.time === 'number'
            ? data.data.time
            : typeof data.data?.position === 'number'
            ? data.data.position
            : typeof data.data?.seconds === 'number'
            ? data.data.seconds
            : typeof data.data?.offset === 'number'
            ? data.data.offset
            : typeof data.progress?.currentTime === 'number'
            ? data.progress.currentTime
            : typeof data.progress?.position === 'number'
            ? data.progress.position
            : typeof data.detail?.plyr?.currentTime === 'number'
            ? data.detail.plyr.currentTime
            : typeof payload.currentTime === 'number'
            ? payload.currentTime
            : typeof payload.time === 'number'
            ? payload.time
            : typeof payload.position === 'number'
            ? payload.position
            : typeof payload.seconds === 'number'
            ? payload.seconds
            : typeof payload.offset === 'number'
            ? payload.offset
            : undefined;

        const rawDur =
          typeof data.duration === 'number'
            ? data.duration
            : typeof data.data?.duration === 'number'
            ? data.data.duration
            : typeof data.progress?.duration === 'number'
            ? data.progress.duration
            : typeof data.detail?.plyr?.duration === 'number'
            ? data.detail.plyr.duration
            : typeof payload.duration === 'number'
            ? payload.duration
            : undefined;

        // Convert milliseconds to seconds if player reports in ms
        const parsedDur = typeof rawDur === 'number' && rawDur > 100000 ? rawDur / 1000 : rawDur;

        // Accept genuine video duration (>= 60s) and not a short ad clip
        if (typeof parsedDur === 'number' && parsedDur >= 60 && !isAdEvent) {
          durationRef.current = parsedDur;
          setDuration(parsedDur);
        }

        let parsedTime = typeof rawTime === 'number' && rawTime > 100000 ? rawTime / 1000 : rawTime;

        // If time is not directly given, support percentage or fraction progress
        if (typeof parsedTime !== 'number') {
          const percent =
            typeof data.percentage === 'number'
              ? data.percentage
              : typeof data.percent === 'number'
              ? data.percent
              : typeof data.data?.percentage === 'number'
              ? data.data.percentage
              : typeof data.data?.percent === 'number'
              ? data.data.percent
              : typeof payload.percentage === 'number'
              ? payload.percentage
              : typeof payload.percent === 'number'
              ? payload.percent
              : undefined;

          const progressFraction =
            typeof data.progress === 'number'
              ? data.progress
              : typeof data.data?.progress === 'number'
              ? data.data.progress
              : typeof payload.progress === 'number'
              ? payload.progress
              : undefined;

          const curDur = durationRef.current || duration || initialDuration;
          if (typeof percent === 'number' && percent >= 0 && percent <= 100) {
            parsedTime = (percent / 100) * curDur;
          } else if (typeof progressFraction === 'number' && progressFraction >= 0) {
            const fraction = progressFraction <= 1 ? progressFraction : progressFraction / 100;
            parsedTime = fraction * curDur;
          }
        }

        if (typeof parsedTime === 'number' && parsedTime > 0) {
          const prevTime = currentTimeRef.current;
          const isBackward = parsedTime < prevTime - 2;

          hasPlayedThisSession.current = true;
          hasVerifiedTimeRef.current = true;
          setHasVerifiedTime(true);
          currentTimeRef.current = parsedTime;
          setCurrentTime(parsedTime);
          const resolvedDur = durationRef.current || duration || initialDuration;

          // Check if playback reached the end credit scene (Netflix-style credits detection)
          if (resolvedDur > 60 && media.type !== 'movie' && currentEpisode) {
            if (isBackward) {
              // User scrubbed or skipped backward: immediately hide popup and reset countdown
              setShowNextPrompt(false);
              setNextCountdown(8);
              hasTriggeredEndRef.current = false;
              if (isNearEndOrCredits(parsedTime, resolvedDur)) {
                retriggerThresholdRef.current = Math.max(retriggerThresholdRef.current, prevTime);
              } else {
                retriggerThresholdRef.current = 0;
              }
            } else if (isNearEndOrCredits(parsedTime, resolvedDur)) {
              if (!hasTriggeredEndRef.current && parsedTime >= retriggerThresholdRef.current) {
                handleEpisodeEnded(false, true);
              }
            } else {
              hasTriggeredEndRef.current = false;
              setShowNextPrompt(false);
              setNextCountdown(8);
              retriggerThresholdRef.current = 0;
            }
          }
          // Throttle progress updates to context/storage every 4 seconds
          if (Math.floor(parsedTime) % 4 === 0 && resolvedDur > 0) {
            updateProgress(
              {
                mediaId: media.id,
                episodeId: currentEpisode?.id,
                currentTime: parsedTime,
                duration: resolvedDur,
                lastWatched: Date.now(),
              },
              media
            );
          }
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [media.id, currentEpisode?.id, handleEpisodeEnded, initialDuration, updateProgress]);

  // Tracks user's active subtitle language preference for iframe embeds (AutoEmbed, NextGenCloudFabric, etc.)
  const embedSubLangRef = useRef<string>(
    typeof window !== 'undefined'
      ? (localStorage.getItem('cinestream_embed_sub_lang') || (language === 'id' ? 'ind' : 'eng'))
      : (language === 'id' ? 'ind' : 'eng')
  );
  const hasUserSelectedSubRef = useRef<boolean>(false);

  // Reset explicit user override flag when changing media/episode/source so new player can auto-sync preferred sub
  useEffect(() => {
    hasUserSelectedSubRef.current = false;
  }, [media.id, currentEpisode?.id, videoSource]);

  // Staged multi-protocol postMessage subtitle synchronization for embedded players
  useEffect(() => {
    const isId = language === 'id';
    const targetTitle = isId ? 'Indonesian' : 'English';
    const targetCode = isId ? 'id' : 'en';
    const targetIso3 = isId ? 'ind' : 'eng';

    // Prioritize saved user choice if available; fallback to current UI language ISO code
    const currentIso3 = embedSubLangRef.current || targetIso3;

    const dispatchSubSync = () => {
      if (!iframeRef.current?.contentWindow) return;
      // If user has actively chosen a subtitle track during playback, do not overwrite with app defaults
      if (hasUserSelectedSubRef.current) return;
      const targetWin = iframeRef.current.contentWindow;

      const syncEvents = [
        // AutoEmbed (NextGenCloudFabric) ISO 639-2 protocol ('ind' for Indonesian, 'eng' for English)
        { type: 'STORAGE_SET', key: 'subtitleLang', value: currentIso3 },
        { type: 'STORAGE_INIT', data: { subtitleLang: currentIso3 } },

        // Generic embed players using full titles or 2-letter codes
        { type: 'SET_SUBTITLE', lang: targetTitle, code: targetCode },
        { type: 'SET_SUBTITLE_LANG', lang: targetTitle, code: targetCode },
        { type: 'CHANGE_SUBTITLE', language: targetTitle, code: targetCode },
        { type: 'setCaptions', track: targetTitle, language: targetCode },
        { action: 'setSubtitle', value: targetTitle },
        { method: 'setSubtitle', value: targetTitle },
        { command: 'setCaptions', label: targetTitle },
        // Subtitle sizing signals for embed players
        { type: 'SET_SUBTITLE_SIZE', size: isMiniPlayer ? 'small' : 'medium' },
        { type: 'SUBTITLE_SIZE', value: isMiniPlayer ? 'small' : 'medium' },
        { action: 'setSubtitleSize', size: isMiniPlayer ? 'small' : 'medium' },
        { command: 'setCaptionSize', size: isMiniPlayer ? 50 : 100 },
      ];

      syncEvents.forEach((evt) => {
        try {
          targetWin.postMessage(evt, '*');
        } catch {}
      });
    };

    dispatchSubSync();
    const t1 = setTimeout(dispatchSubSync, 600);
    const t2 = setTimeout(dispatchSubSync, 1500);
    const t3 = setTimeout(dispatchSubSync, 3000);
    const t4 = setTimeout(dispatchSubSync, 5000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [language, videoSource, isMiniPlayer]);

  // Handle incoming storage handshake requests and user changes from iframe players
  useEffect(() => {
    const handleIncomingMessage = (e: MessageEvent) => {
      if (!e.data || typeof e.data !== 'object') return;

      // When the user changes subtitle track inside AutoEmbed or any embed player,
      // preserve their preference and remember it so timers don't overwrite it
      if (e.data.type === 'STORAGE_SET' && e.data.key === 'subtitleLang' && e.data.value) {
        const selectedLang = String(e.data.value);
        embedSubLangRef.current = selectedLang;
        hasUserSelectedSubRef.current = true;
        try {
          localStorage.setItem('cinestream_embed_sub_lang', selectedLang);
        } catch {}
        return;
      }

      if (e.data.type === 'STORAGE_GET_ALL' || e.data.type === 'PLAYER_READY' || e.data.event === 'ready') {
        const isId = language === 'id';
        const defaultIso3 = isId ? 'ind' : 'eng';
        const activeIso3 = embedSubLangRef.current || defaultIso3;

        try {
          iframeRef.current?.contentWindow?.postMessage(
            {
              type: 'STORAGE_INIT',
              data: {
                subtitleLang: activeIso3,
                subSize: isMiniPlayer ? 'small' : 'medium',
                captionSize: isMiniPlayer ? 'small' : 'medium',
              },
            },
            '*'
          );
          iframeRef.current?.contentWindow?.postMessage(
            {
              type: 'STORAGE_SET',
              key: 'subtitleLang',
              value: activeIso3,
            },
            '*'
          );
        } catch {}
      }
    };

    window.addEventListener('message', handleIncomingMessage);
    return () => window.removeEventListener('message', handleIncomingMessage);
  }, [language, isMiniPlayer]);

  const isHoveringControlsRef = useRef(false);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);
  const [isPartyInteracting, setIsPartyInteracting] = useState(false);
  const isPartyInteractingRef = useRef(false);
  isPartyInteractingRef.current = isPartyInteracting;
  const isSubtitleOpenRef = useRef(false);
  isSubtitleOpenRef.current = isSubtitleModalOpen;

  // Smart Embed Scroll-Through Guard State:
  // Cross-origin iframes (VidSrc, AutoEmbed, 2Embed, VidLink, MultiStream) trap wheel/trackpad scroll events
  // when pointer-events: auto is active across the whole iframe.
  const [isPageScrolling, setIsPageScrolling] = useState(false);
  const [isEmbedControlActive, setIsEmbedControlActive] = useState(false);
  const [isCanvasPassthrough, setIsCanvasPassthrough] = useState(false);
  const pageScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const embedControlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasPassthroughTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wakeEmbedControls = useCallback(() => {
    setIsEmbedControlActive(true);
    if (embedControlTimerRef.current) clearTimeout(embedControlTimerRef.current);
    embedControlTimerRef.current = setTimeout(() => {
      setIsEmbedControlActive(false);
    }, 380);
  }, []);

  const activateCanvasPassthrough = useCallback(() => {
    setIsCanvasPassthrough(true);
    setIsEmbedControlActive(true);
    if (canvasPassthroughTimerRef.current) clearTimeout(canvasPassthroughTimerRef.current);
    canvasPassthroughTimerRef.current = setTimeout(() => {
      setIsCanvasPassthrough(false);
    }, 1500);
  }, []);

  useEffect(() => {
    if (!isEmbedStream) return;

    const engageScrollShield = () => {
      setIsPageScrolling(true);
      setIsEmbedControlActive(false);
      setIsCanvasPassthrough(false);
      if (embedControlTimerRef.current) clearTimeout(embedControlTimerRef.current);
      if (canvasPassthroughTimerRef.current) clearTimeout(canvasPassthroughTimerRef.current);
      if (pageScrollTimerRef.current) clearTimeout(pageScrollTimerRef.current);
      pageScrollTimerRef.current = setTimeout(() => {
        setIsPageScrolling(false);
      }, 320);
    };

    window.addEventListener('scroll', engageScrollShield, { passive: true });
    window.addEventListener('wheel', engageScrollShield, { passive: true });
    return () => {
      window.removeEventListener('scroll', engageScrollShield);
      window.removeEventListener('wheel', engageScrollShield);
      if (pageScrollTimerRef.current) clearTimeout(pageScrollTimerRef.current);
      if (embedControlTimerRef.current) clearTimeout(embedControlTimerRef.current);
      if (canvasPassthroughTimerRef.current) clearTimeout(canvasPassthroughTimerRef.current);
    };
  }, [isEmbedStream]);

  // Listen to Watch Party modal hover, focus, and drag interaction events
  useEffect(() => {
    const handlePartyInteraction = (e: Event) => {
      const customEvent = e as CustomEvent<{ active: boolean }>;
      const isActive = customEvent.detail?.active ?? true;
      isPartyInteractingRef.current = isActive;
      setIsPartyInteracting(isActive);
      if (isActive) {
        setShowControls(true);
        if (controlsTimeoutRef.current) {
          clearTimeout(controlsTimeoutRef.current);
        }
      } else {
        resetHideTimer();
      }
    };

    window.addEventListener('party:interaction', handlePartyInteraction);
    return () => {
      window.removeEventListener('party:interaction', handlePartyInteraction);
    };
  }, []);

  // Reset party interaction flag when Watch Party modal is closed
  useEffect(() => {
    if (!isPartyOpen) {
      setIsPartyInteracting(false);
      isPartyInteractingRef.current = false;
    }
  }, [isPartyOpen]);

  const resetHideTimer = useCallback(() => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }

    // Only skip timer if actively interacting with watch party modal,
    // or desktop hovering controls while NOT in fullscreen / theater mode.
    // On mobile touch devices or in fullscreen / theater, controls should always auto-hide after inactivity.
    const isDesktopMouseHover =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      isHoveringControlsRef.current &&
      !isFullscreen &&
      !isPortraitFullscreen &&
      !isTheaterMode;

    if (isPartyInteractingRef.current || isDesktopMouseHover || isSubtitleOpenRef.current) return;

    if (isFullscreen || isPortraitFullscreen || isTheaterMode || isPlaying || isActivelyWatching) {
      controlsTimeoutRef.current = setTimeout(() => {
        const stillDesktopHover =
          typeof window !== 'undefined' &&
          window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
          isHoveringControlsRef.current &&
          !isFullscreen &&
          !isPortraitFullscreen &&
          !isTheaterMode;

        if (!stillDesktopHover && !isPartyInteractingRef.current && !isSubtitleOpenRef.current) {
          isHoveringControlsRef.current = false;
          setShowControls(false);
          setShowSpeedMenu(false);
          setShowQualityMenu(false);
        }
      }, 3000);
    }
  }, [isFullscreen, isPortraitFullscreen, isTheaterMode, isPlaying, isActivelyWatching]);

  const handleMouseMove = useCallback((e?: MouseEvent | React.MouseEvent) => {
    if (e && 'clientX' in e && typeof e.clientX === 'number') {
      if (lastMousePosRef.current) {
        const dx = Math.abs(e.clientX - lastMousePosRef.current.x);
        const dy = Math.abs(e.clientY - lastMousePosRef.current.y);
        // Ignore synthetic or sub-pixel mousemove events dispatched by Chromium on DOM mutation / layout shift
        if (dx < 3 && dy < 3) {
          return;
        }
      }
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };

      const target = (e as any)?.target as HTMLElement | null;
      if (target && !target.closest('[data-player-controls="true"]')) {
        isHoveringControlsRef.current = false;
      }
    }

    setShowControls(true);
    resetHideTimer();
  }, [resetHideTimer]);

  const handleControlsMouseEnter = useCallback(() => {
    // Only lock hover state if user has a real desktop mouse with hover support AND not in fullscreen.
    // On touchscreens (mobile/tablet), mouseenter is simulated on tap and mouseleave never fires,
    // which would otherwise permanently lock controls visible!
    const isDesktopMouse =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (isDesktopMouse && !isFullscreen && !isPortraitFullscreen) {
      isHoveringControlsRef.current = true;
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    } else {
      isHoveringControlsRef.current = false;
    }
    setShowControls(true);
    resetHideTimer();
  }, [isFullscreen, isPortraitFullscreen, resetHideTimer]);

  const handleControlsMouseLeave = useCallback(() => {
    isHoveringControlsRef.current = false;
    resetHideTimer();
  }, [resetHideTimer]);

  // Auto-hide controls after entering/exiting fullscreen or theater mode
  useEffect(() => {
    isHoveringControlsRef.current = false;
    setShowControls(true);
    resetHideTimer();
  }, [isFullscreen, isPortraitFullscreen, isTheaterMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Synchronize controls visibility when playback state changes
  useEffect(() => {
    if (isPlaying) {
      resetHideTimer();
    } else {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    }
  }, [isPlaying, resetHideTimer]);

  // Window-level mouse move, pointer/touch, and keydown listeners in fullscreen / theater mode for reliable cursor and tap detection
  useEffect(() => {
    if (!isFullscreen && !isPortraitFullscreen && !isTheaterMode) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      // If mouse is within or over Watch Party modal or Subtitle panel, preserve cursor and pause hide timer
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('[data-watch-party-modal]') || target.closest('[data-subtitle-panel]'))) {
        if (!isPartyInteractingRef.current) {
          isPartyInteractingRef.current = true;
          setIsPartyInteracting(true);
        }
        setShowControls(true);
        if (controlsTimeoutRef.current) {
          clearTimeout(controlsTimeoutRef.current);
        }
        return;
      }

      if (isPartyInteractingRef.current && !isSubtitleOpenRef.current) {
        isPartyInteractingRef.current = false;
        setIsPartyInteracting(false);
      }
      handleMouseMove(e);
    };

    const handleWindowPointerDown = (e: Event) => {
      // Avoid interrupting Watch Party modal or Subtitle panel interaction
      const target = (e as PointerEvent).target as HTMLElement | null;
      if (target && (target.closest('[data-watch-party-modal]') || target.closest('[data-subtitle-panel]'))) {
        return;
      }
      // For touch events: skip setShowControls here — handleScreenTouchEnd manages visibility
      // and calling setShowControls(true) during a pointerdown would break the double-tap detector.
      if ((e as PointerEvent).pointerType === 'touch') return;
      isHoveringControlsRef.current = false;
      if (e instanceof MouseEvent) {
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      }
      setShowControls(true);
      resetHideTimer();
    };

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      // Prevent cursor from hiding while user is typing in Watch Party chat or Subtitle inputs
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('[data-watch-party-modal]') || target.closest('[data-subtitle-panel]'))) {
        if (!isPartyInteractingRef.current) {
          isPartyInteractingRef.current = true;
          setIsPartyInteracting(true);
        }
        setShowControls(true);
        if (controlsTimeoutRef.current) {
          clearTimeout(controlsTimeoutRef.current);
        }
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('pointerdown', handleWindowPointerDown, { passive: true });
    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('pointerdown', handleWindowPointerDown);
      window.removeEventListener('keydown', handleWindowKeyDown, true);
    };
  }, [isFullscreen, isPortraitFullscreen, isTheaterMode, handleMouseMove, resetHideTimer]);


  // Center Play/Pause Ripple Pulse Animation state & trigger
  const [playPauseFeedback, setPlayPauseFeedback] = useState<'play' | 'pause' | null>(null);
  const [playPauseFeedbackKey, setPlayPauseFeedbackKey] = useState<number>(0);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerPlayPauseRipple = useCallback((action: 'play' | 'pause') => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setPlayPauseFeedback(action);
    setPlayPauseFeedbackKey((prev) => prev + 1);
    feedbackTimerRef.current = setTimeout(() => {
      setPlayPauseFeedback(null);
    }, 650);
  }, []);

  const togglePlay = useCallback(() => {
    // Ignore synthetic click event triggered right after a touch double-tap
    if (Date.now() - lastDoubleTapTimeRef.current < 450) {
      return;
    }
    playClick();
    setShowSpeedMenu(false);
    setShowQualityMenu(false);

    if (videoRef.current) {
      const isCurrentlyPlaying = !videoRef.current.paused;
      if (isCurrentlyPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
        setIsActivelyWatching(false);
        triggerPlayPauseRipple('pause');
      } else {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
        setIsActivelyWatching(true);
        hasPlayedThisSession.current = true;
        hasInteractedWithPlayer.current = true;
        triggerPlayPauseRipple('play');
      }

      // Real-time broadcast to all connected Watch Party devices
      if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
        sendPartySignal({
          type: isCurrentlyPlaying ? 'pause' : 'play',
          currentTime: videoRef.current.currentTime,
          timestamp: Date.now(),
        });
      }
    } else if (iframeRef.current?.contentWindow) {
      const iframeWin = iframeRef.current.contentWindow;
      setIsPlaying((prev) => {
        const nextPlay = !prev;
        setIsActivelyWatching(nextPlay);
        if (nextPlay) {
          hasPlayedThisSession.current = true;
          hasInteractedWithPlayer.current = true;
          broadcastIframePlay(iframeWin);
          triggerPlayPauseRipple('play');
        } else {
          broadcastIframePause(iframeWin);
          triggerPlayPauseRipple('pause');
        }

        // Real-time broadcast to all connected Watch Party devices
        if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
          sendPartySignal({
            type: nextPlay ? 'play' : 'pause',
            currentTime: currentTimeRef.current,
            timestamp: Date.now(),
          });
        }

        return nextPlay;
      });
    }
  }, [playClick, partyStatus, sendPartySignal, triggerPlayPauseRipple]);

  // Click-to-Play/Pause on Video Screen (Desktop PC / Mouse) with double-click debounce
  const clickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleVideoSurfaceClick = useCallback((e: React.MouseEvent) => {
    // 1. Prevent event bubbling so containerRef or other parent listeners are never accidentally triggered
    e.stopPropagation();

    // 2. If click target is inside interactive controls (buttons, scrubber, inputs, menu popups), ignore
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a, [role="button"], .video-scrubber, [data-interactive="true"]')) {
      return;
    }

    // 3. Allow all mouse/pen clicks on desktop PC/laptop. Only ignore mobile phone touch taps where tap is meant for HUD toggle
    const pointerType = (e.nativeEvent as any)?.pointerType;
    if (pointerType !== 'mouse' && pointerType !== 'pen') {
      const isMobilePhoneTouch =
        typeof window !== 'undefined' &&
        window.innerWidth <= 768 &&
        (pointerType === 'touch' || Date.now() - lastTouchTimeRef.current < 700);
      if (isMobilePhoneTouch) {
        return;
      }
    }

    // 4. If a double-tap gesture was recently triggered, ignore
    if (Date.now() - lastDoubleTapTimeRef.current < 450) {
      return;
    }

    // 5. Double-click prevention: if e.detail > 1 or a single-click timer is currently pending, this is click #2!
    if (e.detail > 1 || clickTimeoutRef.current) {
      if (clickTimeoutRef.current) {
        clearTimeout(clickTimeoutRef.current);
        clickTimeoutRef.current = null;
      }
      return; // Do NOT toggle play/pause; onDoubleClick will handle fullscreen!
    }

    // 6. Single click: set 200ms timer. If no second click occurs within 200ms, toggle playback!
    clickTimeoutRef.current = setTimeout(() => {
      clickTimeoutRef.current = null;
      togglePlay();
      setShowControls(true);
      resetHideTimer();
    }, 200);
  }, [togglePlay, resetHideTimer]);

  // ── Synchronously respond to local playback control commands ────────
  useEffect(() => {
    const handleControlEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ action: 'play' | 'pause' | 'toggle' }>;
      const action = customEvent.detail?.action;
      if (action === 'play') {
        setIsPlaying(true);
        setIsActivelyWatching(true);
        hasPlayedThisSession.current = true;
        hasInteractedWithPlayer.current = true;
        if (videoRef.current) {
          videoRef.current.play().catch(() => {});
        } else if (iframeRef.current?.contentWindow) {
          broadcastIframePlay(iframeRef.current.contentWindow);
        }
      } else if (action === 'pause') {
        setIsPlaying(false);
        setIsActivelyWatching(false);
        if (videoRef.current) {
          videoRef.current.pause();
        } else if (iframeRef.current?.contentWindow) {
          broadcastIframePause(iframeRef.current.contentWindow);
        }
      } else if (action === 'toggle') {
        togglePlay();
      }
    };
    window.addEventListener('stream:playback-control', handleControlEvent);
    return () => window.removeEventListener('stream:playback-control', handleControlEvent);
  }, [togglePlay]);

  // ── Real-time Watch Party Playback Synchronization ────────
  useEffect(() => {
    if (!latestSignal || partyStatus !== 'connected') return;
    const { signal } = latestSignal;

    // Prevent echoing this incoming action back to peers
    isRemoteSyncRef.current = true;

    if (signal.type === 'play') {
      setIsPlaying(true);
      setIsActivelyWatching(true);
      hasPlayedThisSession.current = true;
      hasInteractedWithPlayer.current = true;

      // 1. Native HTML5 Video Element
      if (videoRef.current) {
        if (typeof signal.currentTime === 'number' && signal.currentTime > 0 && Math.abs(videoRef.current.currentTime - signal.currentTime) > 1.5) {
          videoRef.current.currentTime = signal.currentTime;
        }
        videoRef.current.play().catch(async () => {
          // If browser autoplay policy blocks unmuted audio without prior user gesture, try muted fallback
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            await videoRef.current.play().catch(() => {});
          }
        });
      }

      // 2. Embedded Iframe Players (Multi-protocol postMessage broadcast)
      if (iframeRef.current?.contentWindow) {
        broadcastIframePlay(iframeRef.current.contentWindow);
      }
    } else if (signal.type === 'pause') {
      setIsPlaying(false);
      setIsActivelyWatching(false);

      // 1. Native HTML5 Video Element
      if (videoRef.current) {
        videoRef.current.pause();
        if (typeof signal.currentTime === 'number' && signal.currentTime > 0) {
          videoRef.current.currentTime = signal.currentTime;
        }
      }

      // 2. Embedded Iframe Players (Multi-protocol postMessage broadcast)
      if (iframeRef.current?.contentWindow) {
        broadcastIframePause(iframeRef.current.contentWindow);
      }
    } else if (signal.type === 'seek' && typeof signal.currentTime === 'number') {
      setCurrentTime(signal.currentTime);
      if (videoRef.current) {
        videoRef.current.currentTime = signal.currentTime;
      }
      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage({ type: 'seek', time: signal.currentTime }, '*');
          iframeRef.current.contentWindow.postMessage(JSON.stringify({ type: 'seek', time: signal.currentTime }), '*');
        } catch {}
      }
    }

    const resetTimer = setTimeout(() => {
      isRemoteSyncRef.current = false;
    }, 600);

    return () => clearTimeout(resetTimer);
  }, [latestSignal, partyStatus]);

  // ── Host Periodic Playback Heartbeat (Keeps all guests synchronized) ────────
  useEffect(() => {
    if (partyStatus !== 'connected' || !isHost) return;

    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const currentPos = videoRef.current ? videoRef.current.currentTime : currentTimeRef.current;
      if (typeof currentPos === 'number' && currentPos > 0) {
        sendTimeSync(currentPos, isPlaying);
      }
    }, 5000);

    return () => clearInterval(heartbeatInterval);
  }, [partyStatus, isHost, isPlaying, sendTimeSync]);

  // ── Guest Periodic Drift Correction (Soft alignment when drift > 3.5s) ─────
  useEffect(() => {
    if (partyStatus !== 'connected' || isHost || !hostTimeSync) return;

    const hostPos = hostTimeSync.currentTime;
    if (typeof hostPos !== 'number' || hostPos <= 0) return;

    const currentPos = videoRef.current ? videoRef.current.currentTime : currentTimeRef.current;
    const drift = Math.abs(currentPos - hostPos);

    // If drifted by more than 3.5 seconds from host, softly align
    if (drift > 3.5) {
      if (videoRef.current) {
        videoRef.current.currentTime = hostPos;
        if (hostTimeSync.isPlaying && videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
        } else if (!hostTimeSync.isPlaying && !videoRef.current.paused) {
          videoRef.current.pause();
        }
      } else if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage({ type: 'seek', time: hostPos }, '*');
          if (hostTimeSync.isPlaying) {
            broadcastIframePlay(iframeRef.current.contentWindow);
          } else {
            broadcastIframePause(iframeRef.current.contentWindow);
          }
        } catch {}
      }
      setCurrentTime(hostPos);
    }
  }, [hostTimeSync, partyStatus, isHost]);

  const handleSkip = (seconds: number) => {
    playClick();
    const prevTime = currentTimeRef.current;
    let newTime = currentTime;
    const curDur =
      (videoRef.current?.duration && !isNaN(videoRef.current.duration) && videoRef.current.duration > 0)
        ? videoRef.current.duration
        : durationRef.current || duration || initialDuration;
    if (videoRef.current) {
      newTime = Math.min(Math.max(0, videoRef.current.currentTime + seconds), curDur);
      videoRef.current.currentTime = newTime;
    } else {
      newTime = Math.min(Math.max(0, currentTime + seconds), curDur);
      setCurrentTime(newTime);
      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage({ type: 'seek', time: newTime }, '*');
          iframeRef.current.contentWindow.postMessage(JSON.stringify({ type: 'seek', time: newTime }), '*');
        } catch {}
      }
    }
    currentTimeRef.current = newTime;
    hasPlayedThisSession.current = true;
    hasInteractedWithPlayer.current = true;

    // Immediately trigger end credits / autoplay next prompt if user skipped into credits window
    if (curDur > 60 && media.type !== 'movie' && currentEpisode) {
      if (seconds < 0 || newTime < prevTime - 1.5) {
        // User skipped backward: immediately dismiss popup and reset countdown
        setShowNextPrompt(false);
        setNextCountdown(8);
        hasTriggeredEndRef.current = false;
        if (isNearEndOrCredits(newTime, curDur)) {
          retriggerThresholdRef.current = Math.max(retriggerThresholdRef.current, prevTime);
        } else {
          retriggerThresholdRef.current = 0;
        }
      } else if (isNearEndOrCredits(newTime, curDur)) {
        if (newTime >= retriggerThresholdRef.current) {
          handleEpisodeEnded(false, true);
        }
      } else {
        hasTriggeredEndRef.current = false;
        setShowNextPrompt(false);
        setNextCountdown(8);
        retriggerThresholdRef.current = 0;
      }
    }

    if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
      sendPartySignal({
        type: 'seek',
        currentTime: newTime,
        timestamp: Date.now(),
      });
    }
  };

  const fullTabUrl = useMemo(() => {
    if (typeof videoSource === 'string' && videoSource.startsWith('http')) {
      return videoSource;
    }
    const fallbackSrv = availableServers.find((s) => s.url?.startsWith('http') && !s.isLocked && !s.isDirectHls);
    if (fallbackSrv?.url) {
      return fallbackSrv.isEmbed !== false ? appendSubtitleParams(fallbackSrv.url, language, autoPlay) : fallbackSrv.url;
    }
    return '';
  }, [videoSource, availableServers, language, autoPlay]);

  const handleOpenFullTab = useCallback((e?: React.MouseEvent<HTMLElement>) => {
    playClick();
    if (!fullTabUrl) {
      e?.preventDefault();
      return;
    }
    if (Capacitor.isNativePlatform()) {
      e?.preventDefault();
      window.open(fullTabUrl, '_system');
    }
  }, [playClick, fullTabUrl]);

  const wasAutoRotatedFullscreen = useRef(false);
  const userExitedFullscreenInLandscape = useRef(false);

  // Helper: detect if currently in portrait mode on a mobile device
  const isMobilePortrait = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isMobile = w <= 1024;
    const isPortrait = h > w ||
      window.matchMedia('(orientation: portrait)').matches ||
      (typeof window.orientation !== 'undefined' && (Number(window.orientation) === 0 || Number(window.orientation) === 180));
    return isMobile && isPortrait;
  };

  const toggleFullscreen = () => {
    playClick();
    const elem = containerRef.current;
    if (!elem) return;

    if (isMiniPlayer) {
      onToggleMiniPlayer?.();
    }

    const fsElem = (
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement
    );

    const isCurrentlyFs = Boolean(
      (fsElem && (fsElem === elem || elem.contains(fsElem))) ||
      isFullscreen ||
      isPortraitFullscreen
    );

    if (!isCurrentlyFs) {
      isHoveringControlsRef.current = false;
      wasAutoRotatedFullscreen.current = false;
      userExitedFullscreenInLandscape.current = false;

      const inPortrait = isMobilePortrait();

      if (inPortrait) {
        // Try orientation lock to landscape on supported devices (Android Chrome/PWA/APK)
        if ((screen.orientation as any)?.lock) {
          (screen.orientation as any).lock('landscape').catch(() => {});
        }
      }

      setIsFullscreen(true);
      onFullscreenChange?.(true);

      if (elem.requestFullscreen) {
        elem.requestFullscreen().catch(() => {
          setIsFullscreen(true);
        });
      } else if ((elem as any).webkitRequestFullscreen) {
        try { (elem as any).webkitRequestFullscreen(); } catch {}
      } else if ((elem as any).mozRequestFullScreen) {
        try { (elem as any).mozRequestFullScreen(); } catch {}
      } else if ((elem as any).msRequestFullscreen) {
        try { (elem as any).msRequestFullscreen(); } catch {}
      }

    } else {
      // === EXIT FULLSCREEN ===
      preserveFullscreenOnTransitionRef.current = false;
      if (preserveFullscreenTimerRef.current) {
        clearTimeout(preserveFullscreenTimerRef.current);
        preserveFullscreenTimerRef.current = null;
      }
      isHoveringControlsRef.current = false;
      userExitedFullscreenInLandscape.current = true;
      wasAutoRotatedFullscreen.current = false;
      setIsPortraitFullscreen(false);

      // Unlock orientation if locked
      try {
        if ((screen.orientation as any)?.unlock) {
          (screen.orientation as any).unlock();
        }
      } catch {}

      if (fsElem && (fsElem === elem || elem.contains(fsElem))) {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        } else if ((document as any).webkitExitFullscreen) {
          (document as any).webkitExitFullscreen();
        } else if ((document as any).mozCancelFullScreen) {
          (document as any).mozCancelFullScreen();
        } else if ((document as any).msExitFullscreen) {
          (document as any).msExitFullscreen();
        }
      }
      setIsFullscreen(false);
      onFullscreenChange?.(false);
    }
  };

  // Double-tap gesture detection for mobile / touch devices to toggle fullscreen
  const handleScreenTouchEnd = useCallback((e: React.TouchEvent) => {
    // If the touch target is an interactive control, let it handle its own click
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a, [role="button"], .video-scrubber, .no-double-tap')) {
      return;
    }

    const touch = e.changedTouches[0];
    if (!touch) return;

    const now = Date.now();
    lastTouchTimeRef.current = now;
    const prev = lastTouchTapRef.current;

    if (prev) {
      const timeDiff = now - prev.time;
      const distX = Math.abs(touch.clientX - prev.x);
      const distY = Math.abs(touch.clientY - prev.y);

      // Double tap detected: within 40-450ms and within 60px distance
      if (timeDiff > 40 && timeDiff < 450 && distX < 60 && distY < 60) {
        if (touchTapTimerRef.current) {
          clearTimeout(touchTapTimerRef.current);
          touchTapTimerRef.current = null;
        }
        lastTouchTapRef.current = null;
        lastDoubleTapTimeRef.current = now;

        // Toggle Fullscreen on double tap!
        toggleFullscreen();
        return;
      }
    }

    // First tap recorded
    lastTouchTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };

    // Single tap action:
    // Always SHOW controls (never pause/play the video on screen tap).
    setShowControls(true);
    resetHideTimer();

    if (touchTapTimerRef.current) {
      clearTimeout(touchTapTimerRef.current);
    }
    touchTapTimerRef.current = setTimeout(() => {
      lastTouchTapRef.current = null;
      touchTapTimerRef.current = null;
    }, 450);
  }, [toggleFullscreen, resetHideTimer]);

  // Prevent manual pinch-to-zoom gestures on mobile inside the video player
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const preventPinchZoom = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    };

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    container.addEventListener('touchstart', preventPinchZoom, { passive: false });
    container.addEventListener('touchmove', preventPinchZoom, { passive: false });
    container.addEventListener('gesturestart', preventGesture, { passive: false });
    container.addEventListener('gesturechange', preventGesture, { passive: false });
    container.addEventListener('gestureend', preventGesture, { passive: false });

    return () => {
      container.removeEventListener('touchstart', preventPinchZoom);
      container.removeEventListener('touchmove', preventPinchZoom);
      container.removeEventListener('gesturestart', preventGesture);
      container.removeEventListener('gesturechange', preventGesture);
      container.removeEventListener('gestureend', preventGesture);
    };
  }, []);



  // Sync fullscreen state with native document fullscreen events
  useEffect(() => {
    const handleFullscreenChange = () => {
      const fsElem = (
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement
      );
      // Strictly verify that the element in fullscreen belongs to THIS player container
      const isFs = Boolean(
        fsElem &&
        containerRef.current &&
        (fsElem === containerRef.current || containerRef.current.contains(fsElem))
      );

      // Keep fullscreen seamless if browser exited OS fullscreen solely because an inner iframe/video transitioned episodes
      if (!isFs && preserveFullscreenOnTransitionRef.current) {
        if (containerRef.current?.requestFullscreen) {
          containerRef.current.requestFullscreen().catch(() => {});
        }
        setIsFullscreen(true);
        onFullscreenChange?.(true);
        return;
      }

      setIsFullscreen(isFs);
      onFullscreenChange?.(isFs);
      if (!isFs) {
        setIsPortraitFullscreen(false);
        try {
          if ((screen.orientation as any)?.unlock) {
            (screen.orientation as any).unlock();
          }
        } catch {}
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, [onFullscreenChange]);

  // Mobile Device Auto-Rotate Listener (Landscape <-> Portrait)
  useEffect(() => {
    if (isMiniPlayer) return;

    const checkOrientation = () => {
      const isMobile = window.innerWidth <= 1024 || window.innerHeight <= 600;
      if (!isMobile) return;

      const isLandscape =
        window.matchMedia('(orientation: landscape)').matches ||
        (typeof window.orientation !== 'undefined' && Math.abs(Number(window.orientation)) === 90) ||
        (screen.orientation && screen.orientation.type?.startsWith('landscape'));

      if (isLandscape) {
        // Device physically rotated to landscape — clear CSS portrait rotation if any
        setIsPortraitFullscreen(false);
        // Auto-enter fullscreen on landscape rotation if not already
        if (!isFullscreen && !userExitedFullscreenInLandscape.current) {
          wasAutoRotatedFullscreen.current = true;
          setIsFullscreen(true);
          onFullscreenChange?.(true);
        }
      } else {
        // User rotated back to portrait
        userExitedFullscreenInLandscape.current = false;
        if (wasAutoRotatedFullscreen.current) {
          wasAutoRotatedFullscreen.current = false;
          setIsFullscreen(false);
          setIsPortraitFullscreen(false);
          onFullscreenChange?.(false);
        }
      }
    };

    const mql = window.matchMedia('(orientation: landscape)');
    const handleMqlChange = () => checkOrientation();

    if (mql.addEventListener) {
      mql.addEventListener('change', handleMqlChange);
    } else {
      mql.addListener(handleMqlChange);
    }

    window.addEventListener('orientationchange', checkOrientation);
    window.addEventListener('resize', checkOrientation);

    return () => {
      if (mql.removeEventListener) {
        mql.removeEventListener('change', handleMqlChange);
      } else {
        mql.removeListener(handleMqlChange);
      }
      window.removeEventListener('orientationchange', checkOrientation);
      window.removeEventListener('resize', checkOrientation);
    };
  }, [isMiniPlayer, isFullscreen, onFullscreenChange]);

  // Lock body scroll when fullscreen is active (crucial for iOS Safari CSS fullscreen)
  useEffect(() => {
    if (isFullscreen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isFullscreen]);

  const toggleMute = () => {
    playClick();
    if (!videoRef.current) return;
    const newMute = !isMuted;
    setIsMuted(newMute);
    videoRef.current.muted = newMute;
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  // Hardware Audio Gain & Dialogue Clarity Pipeline via Web Audio API
  const updateAudioPipeline = useCallback((boostVal: number, dialogueVal: boolean) => {
    const video = videoRef.current;
    if (!video || isEmbedStream) return;

    // Only hook Web Audio API if boost > 1.0 or dialogue boost is active, OR if already connected
    if (boostVal === 1.0 && !dialogueVal && !mediaElementSourceRef.current) {
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      if (!mediaElementSourceRef.current || connectedVideoRef.current !== video) {
        mediaElementSourceRef.current = ctx.createMediaElementSource(video);
        compressorNodeRef.current = ctx.createDynamicsCompressor();
        gainNodeRef.current = ctx.createGain();

        // Cinema 5.1 dialogue normalization parameters
        compressorNodeRef.current.threshold.setValueAtTime(-26, ctx.currentTime);
        compressorNodeRef.current.knee.setValueAtTime(25, ctx.currentTime);
        compressorNodeRef.current.attack.setValueAtTime(0.003, ctx.currentTime);
        compressorNodeRef.current.release.setValueAtTime(0.25, ctx.currentTime);

        mediaElementSourceRef.current.connect(compressorNodeRef.current);
        compressorNodeRef.current.connect(gainNodeRef.current);
        gainNodeRef.current.connect(ctx.destination);

        connectedVideoRef.current = video;
      }

      if (compressorNodeRef.current) {
        compressorNodeRef.current.ratio.setValueAtTime(dialogueVal ? 10 : 1, ctx.currentTime);
      }

      if (gainNodeRef.current) {
        gainNodeRef.current.gain.setValueAtTime(boostVal, ctx.currentTime);
      }
    } catch (err) {
      console.warn('[Cinestream] Web Audio Pipeline notice:', err);
    }
  }, [isEmbedStream]);

  const handleAudioBoostChange = useCallback((level: number) => {
    setAudioBoost(level);
    try { localStorage.setItem('cinestream_audio_boost', String(level)); } catch {}
    updateAudioPipeline(level, isDialogueBoost);
    if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
    setTheaterToast(level > 1.0 ? `🔊 Audio Boost: ${Math.round(level * 100)}%` : `🔊 Audio: 100% (Normal)`);
    theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2000);
  }, [isDialogueBoost, updateAudioPipeline]);

  const handleDialogueBoostChange = useCallback((enabled: boolean) => {
    setIsDialogueBoost(enabled);
    try { localStorage.setItem('cinestream_dialogue_boost', String(enabled)); } catch {}
    updateAudioPipeline(audioBoost, enabled);
    if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
    setTheaterToast(enabled ? `🗣️ Dialogue Clarity: ON` : `🗣️ Dialogue Clarity: OFF`);
    theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2000);
  }, [audioBoost, updateAudioPipeline]);

  const handleMaxVolume = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.volume = 1.0;
      videoRef.current.muted = false;
      setVolume(1.0);
      setIsMuted(false);
    }
    if (iframeRef.current?.contentWindow) {
      broadcastIframeVolume(iframeRef.current.contentWindow, 1.0);
    }
  }, []);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const prevTime = currentTimeRef.current;
    const isBackward = val < prevTime - 1.5;

    currentTimeRef.current = val;
    setCurrentTime(val);
    hasPlayedThisSession.current = true;
    hasInteractedWithPlayer.current = true;

    if (videoRef.current) {
      videoRef.current.currentTime = val;
    }
    if (iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage({ type: 'seek', time: val }, '*');
        iframeRef.current.contentWindow.postMessage(JSON.stringify({ type: 'seek', time: val }), '*');
      } catch {}
    }

    // Immediately trigger end credits / autoplay next prompt if user sought into end credits window
    const curDur =
      (videoRef.current?.duration && !isNaN(videoRef.current.duration) && videoRef.current.duration > 0)
        ? videoRef.current.duration
        : durationRef.current || duration || initialDuration;

    if (curDur > 60 && media.type !== 'movie' && currentEpisode) {
      if (isBackward) {
        // User scrubbed backward (e.g. 5-10s): immediately dismiss popup and reset countdown
        setShowNextPrompt(false);
        setNextCountdown(8);
        hasTriggeredEndRef.current = false;
        if (isNearEndOrCredits(val, curDur)) {
          retriggerThresholdRef.current = Math.max(retriggerThresholdRef.current, prevTime);
        } else {
          retriggerThresholdRef.current = 0;
        }
      } else if (isNearEndOrCredits(val, curDur)) {
        if (val >= retriggerThresholdRef.current) {
          handleEpisodeEnded(false, true);
        }
      } else {
        hasTriggeredEndRef.current = false;
        setShowNextPrompt(false);
        setNextCountdown(8);
        retriggerThresholdRef.current = 0;
      }
    }

    if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
      sendPartySignal({
        type: 'seek',
        currentTime: val,
        timestamp: Date.now(),
      });
    }
  };

  const handleSpeedChange = (speed: number) => {
    playClick();
    setPlaybackRate(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    setShowSpeedMenu(false);
  };

  const handleQualityChange = useCallback((levelIdx: number) => {
    playClick();
    setCurrentQualityIndex(levelIdx);
    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.autoLevelCapping = -1;
      hlsInstanceRef.current.currentLevel = levelIdx;
      hlsInstanceRef.current.nextLevel = levelIdx;
      hlsInstanceRef.current.loadLevel = levelIdx;
    }
    setShowQualityMenu(false);
    const label = levelIdx === -1
      ? (language === 'en' ? 'Auto' : 'Otomatis')
      : (qualityLevels.find((q) => q.index === levelIdx)?.label || 'HD');
    if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
    setTheaterToast(`${language === 'en' ? 'Quality set to:' : 'Kualitas diubah ke:'} ${label}`);
    theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2000);
  }, [playClick, language, qualityLevels]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;

      const playerKeys = [' ', 'Space', 'k', 'K', 'f', 'F', 't', 'T', 'Escape', 'm', 'M', 'c', 'C', 'ArrowLeft', 'ArrowRight', 'p', 'P', 's', 'S', 'n', 'N', 'z', 'Z'];
      if (playerKeys.includes(e.key) || playerKeys.includes(e.code)) {
        setShowControls(true);
        resetHideTimer();
      }

      if (e.code === 'Space' || e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        if (isSleeping) {
          setIsSleeping(false);
          if (!isEmbedStream) {
            togglePlay();
          }
          return;
        }
        togglePlay();
      } else if (e.shiftKey && (e.key === 'N' || e.key === 'n')) {
        if (nextEpisode && onNextEpisode) {
          e.preventDefault();
          triggerNextEpisode();
        }
      } else if (e.shiftKey && (e.key === 'P' || e.key === 'p')) {
        if (prevEpisode && onPrevEpisode) {
          e.preventDefault();
          triggerPrevEpisode();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleTheaterMode();
      } else if (e.key === 'Escape') {
        if (isSubtitleModalOpen) {
          e.preventDefault();
          setIsSubtitleModalOpen(false);
          return;
        }
        if (isFullscreen) {
          e.preventDefault();
          toggleFullscreen();
        } else if (isTheaterMode) {
          e.preventDefault();
          toggleTheaterMode();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'c' || e.key === 'C') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey && !isEmbedStream) {
          e.preventDefault();
          setIsSubtitleModalOpen((prev) => !prev);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkip(-10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSkip(10);
      } else if (e.key === 'p' || e.key === 'P') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && onToggleMiniPlayer) {
          e.preventDefault();
          onToggleMiniPlayer();
        }
      } else if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        onOpenWatchParty?.();
      } else if (e.key === 's' || e.key === 'S') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          handleSmartFailover();
        }
      } else if (e.key === 'z' || e.key === 'Z') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setIsSleepTimerOpen((prev) => !prev);
        }
      } else if (isMiniPlayer && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        setMiniPlayerWidth((prev) => {
          const maxW = typeof window !== 'undefined' ? Math.min(window.innerWidth - 32, 960) : 800;
          const next = Math.min(maxW, prev + 40);
          try { localStorage.setItem('cinestream_miniplayer_width', String(next)); } catch {}
          return next;
        });
      } else if (isMiniPlayer && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        setMiniPlayerWidth((prev) => {
          const next = Math.max(260, prev - 40);
          try { localStorage.setItem('cinestream_miniplayer_width', String(next)); } catch {}
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isSleeping, isEmbedStream, isSubtitleModalOpen, togglePlay, duration, isFullscreen, isTheaterMode, isMiniPlayer, toggleTheaterMode, onToggleMiniPlayer, onOpenWatchParty, handleSmartFailover, resetHideTimer, nextEpisode, prevEpisode, onNextEpisode, onPrevEpisode, triggerNextEpisode, triggerPrevEpisode]);

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const curr = videoRef.current.currentTime;
    currentTimeRef.current = curr;
    setCurrentTime(curr);
    hasVerifiedTimeRef.current = true;
    setHasVerifiedTime(true);

    // If media is actively producing time updates and not paused, clear any lingering buffering indicator
    if (isBuffering && !videoRef.current.paused) {
      setIsBuffering(false);
    }

    // Initial gap nudge watchdog: if playback is started but stuck at start <= 0.25 with buffered content ahead
    if (!hasNudgedInitialGapRef.current && curr < 0.25 && videoRef.current.buffered.length > 0) {
      const startBuf = videoRef.current.buffered.start(0);
      if (startBuf > 0.05 && startBuf <= 2.0 && curr < startBuf) {
        console.log(`[Cinestream HLS] Initial gap detected at ${startBuf}s. Nudging playhead to skip start gap.`);
        videoRef.current.currentTime = startBuf + 0.05;
        hasNudgedInitialGapRef.current = true;
      }
    }

    if (videoRef.current.buffered.length > 0) {
      const end = videoRef.current.buffered.end(videoRef.current.buffered.length - 1);
      setBuffered(end);
    }

    if (curr > 0) {
      hasPlayedThisSession.current = true;
    }

    // Proactively trigger end credits prompt for series episodes when entering credits scene
    const curDur =
      (videoRef.current.duration && !isNaN(videoRef.current.duration) && videoRef.current.duration > 0)
        ? videoRef.current.duration
        : durationRef.current || duration || initialDuration;

    if (curDur > 60 && media.type !== 'movie' && currentEpisode) {
      if (isNearEndOrCredits(curr, curDur)) {
        if (!hasTriggeredEndRef.current && curr >= retriggerThresholdRef.current) {
          handleEpisodeEnded();
        }
      } else {
        hasTriggeredEndRef.current = false;
        setShowNextPrompt(false);
        setNextCountdown(8);
        retriggerThresholdRef.current = 0;
      }
    }

    if (Math.floor(curr) % 4 === 0 && duration > 0 && curr > 0) {
      updateProgress({
        mediaId: media.id,
        episodeId: currentEpisode?.id,
        currentTime: curr,
        duration: duration,
        lastWatched: Date.now(),
      }, media);
    }
  };

  const handleNativePause = () => {
    setIsPlaying(false);
    if (videoRef.current && videoRef.current.currentTime > 5) {
      hasPlayedThisSession.current = true;
      currentTimeRef.current = videoRef.current.currentTime;
      updateProgress({
        mediaId: media.id,
        episodeId: currentEpisode?.id,
        currentTime: videoRef.current.currentTime,
        duration: durationRef.current || duration,
        lastWatched: Date.now(),
      }, media);
    }
  };

  const handleNativeEnded = () => {
    if (videoRef.current) {
      currentTimeRef.current = videoRef.current.duration || currentTimeRef.current;
    }
    handleEpisodeEnded(true);
  };

  const safeDuration = isFinite(duration) && duration > 0 ? duration : (isFinite(initialDuration) && initialDuration > 0 ? initialDuration : 100);
  const progressPercent = Math.min(100, Math.max(0, (currentTime / (safeDuration || 1)) * 100));
  const bufferPercent = Math.min(100, Math.max(0, (buffered / (safeDuration || 1)) * 100));

  const qualityDisplayLabel = (() => {
    if (currentQualityIndex === -1) {
      if (activeLevelHeight) {
        const activeLevel = qualityLevels.find((q) => q.height === activeLevelHeight);
        return `Auto (${activeLevel?.badge || `${activeLevelHeight}p`})`;
      }
      return 'Auto';
    }
    const found = qualityLevels.find((q) => q.index === currentQualityIndex);
    return found ? (found.badge || found.label) : (activeServer?.quality?.split(' ')[0] || 'HD');
  })();

  const streamQualityBadge = useMemo(() => {
    // 1. If we have parsed HLS quality levels, find the maximum resolution available in the stream
    if (qualityLevels.length > 0) {
      // qualityLevels is sorted descending by height and bitrate, so index 0 has the maximum resolution
      const top = qualityLevels[0];
      const h = top.height || 0;
      const w = top.width || 0;

      if (h >= 2100 || w >= 3800) return '4K UHD';
      if (h >= 1400 || w >= 2500) return '2K QHD';
      if (h >= 800 || w >= 1800) return '1080P FHD';
      if (h >= 650 || w >= 1200) return '720P HD';
      if (h >= 440 || w >= 700) return '480P SD';
      if (h >= 340) return '360P SD';
      if (h > 0) return `${h}P`;
    }

    // 2. If native HTML5 video has loaded dimensions (e.g. Safari HLS or direct mp4)
    if (nativeResolution && nativeResolution.height > 0) {
      const h = nativeResolution.height;
      const w = nativeResolution.width;

      if (h >= 2100 || w >= 3800) return '4K UHD';
      if (h >= 1400 || w >= 2500) return '2K QHD';
      if (h >= 800 || w >= 1800) return '1080P FHD';
      if (h >= 650 || w >= 1200) return '720P HD';
      if (h >= 440 || w >= 700) return '480P SD';
      if (h >= 340) return '360P SD';
      if (h > 0) return `${h}P`;
    }

    // 3. If direct stream resolver probed the upstream master playlist
    if (directStreamQuality) {
      const qLower = directStreamQuality.toLowerCase();
      if (qLower.includes('2160') || qLower.includes('4k')) return '4K UHD';
      if (qLower.includes('1440') || qLower.includes('2k')) return '2K QHD';
      if (qLower.includes('1080')) return '1080P FHD';
      if (qLower.includes('720')) return '720P HD';
      if (qLower.includes('480')) return '480P SD';
      if (qLower.includes('360')) return '360P SD';
      const match = directStreamQuality.match(/(\d+)p/i);
      if (match) return `${match[1]}P`;
    }

    // 4. If currently extracting direct HLS stream
    if (isDirectHlsActive && isExtractingDirectHls) {
      return language === 'en' ? 'CHECKING...' : 'MEMERIKSA...';
    }

    // 5. If direct HLS is active but resolution not parsed yet
    if (isDirectHlsActive) {
      return 'DIRECT HLS';
    }

    // 6. Default fallback from media.quality or '1080P FHD'
    return media.quality || '1080P FHD';
  }, [qualityLevels, nativeResolution, directStreamQuality, isDirectHlsActive, isExtractingDirectHls, language, media.quality]);

  const handlePlayerDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.name.endsWith('.srt') || file.name.endsWith('.vtt')) {
      playClick();
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        if (content) {
          const blobUrl = createSubtitleBlobUrl(content);
          const fileName = file.name.replace(/\.(srt|vtt)$/i, '');
          setActiveSubtitleTrack({
            id: `custom-file-${Date.now()}`,
            label: language === 'en' ? `Local File: ${fileName.slice(0, 24)}` : `File Lokal: ${fileName.slice(0, 24)}`,
            language: 'id',
            src: blobUrl,
            delaySeconds: 0,
          });
          if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
          setTheaterToast(language === 'en' ? `📁 Active subtitle: ${fileName}` : `📁 Subtitle aktif: ${fileName}`);
          theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3000);
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className={isMiniPlayer ? 'contents' : 'space-y-3 w-full'}>
      <div
        ref={containerRef}
        data-miniplayer={isMiniPlayer ? 'true' : 'false'}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handlePlayerDrop}
        onMouseMove={(e) => handleMouseMove(e)}
        onMouseEnter={() => {
          isMouseOverPlayer.current = true;
          isHoveringControlsRef.current = false;
          setShowControls(true);
          resetHideTimer();
        }}
        onMouseLeave={() => {
          isMouseOverPlayer.current = false;
          isHoveringControlsRef.current = false;
          lastMousePosRef.current = null;
          if (isPlaying || isActivelyWatching) {
            setShowControls(false);
            setShowSpeedMenu(false);
            setShowQualityMenu(false);
          }
        }}
        onPointerDown={(e) => {
          isMouseOverPlayer.current = true;
          hasInteractedWithPlayer.current = true;
          hasPlayedThisSession.current = true;
          lastMousePosRef.current = { x: e.clientX, y: e.clientY };
          // For touch/coarse pointer devices: let handleScreenTouchEnd manage controls visibility
          // (showing controls on pointerdown would interfere with double-tap gesture detection).
          // For mouse/fine pointer devices: immediately show controls and reset hide timer.
          const isTouchDevice = e.pointerType === 'touch';
          if (!isTouchDevice) {
            setShowControls(true);
            resetHideTimer();
          }
        }}
        onDoubleClick={isMiniPlayer ? onToggleMiniPlayer : toggleFullscreen}
        onTouchStart={() => {
          lastTouchTimeRef.current = Date.now();
        }}
        onTouchEnd={handleScreenTouchEnd}
        className={`overflow-hidden bg-black select-none group ${
          isResizing || isDraggingPlayer
            ? 'transition-none select-none'
            : isMiniPlayer
            ? 'transition-[border-color,box-shadow] duration-200'
            : isTheaterMode
            ? 'transition-all duration-500'
            : 'transition-[border-color,box-shadow] duration-200'
        } ${
          !showControls && !isPartyInteracting && !isMiniPlayer ? 'cursor-none' : 'cursor-default'
        } ${
          isFullscreen
            ? 'fixed inset-0 z-[9999] rounded-none border-none w-screen h-screen w-[100dvw] h-[100dvh] aspect-auto'
            : isMiniPlayer
            ? `fixed z-[280] aspect-video rounded-2xl shadow-2xl border-2 ${
                activeSnapCorner ? 'border-brand-gold shadow-glow-gold' : 'border-brand-gold/60 shadow-black/95'
              } backdrop-blur-xl ${!freePosition && !isDraggingPlayer ? cornerStyles[snapCorner] : ''} ${
                !freePosition && !isDraggingPlayer && !isResizing ? (isDocking ? 'animate-mini-player-out' : 'animate-mini-player-in') : ''
              }`
            : isTheaterMode
            ? 'relative w-full max-w-[calc(80vh*16/9)] max-h-[80vh] aspect-video mx-auto rounded-none sm:rounded-2xl border-none shadow-2xl'
            : 'relative w-full rounded-2xl sm:rounded-3xl shadow-2xl border border-white/[0.08] aspect-video'
        }`}
        style={{
          containerType: 'inline-size',
          touchAction: 'manipulation',
          ...(isFullscreen
            ? { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', zIndex: 9999 }
            : isMiniPlayer
            ? {
                position: 'fixed',
                width: `${miniPlayerWidth}px`,
                maxWidth: 'calc(100vw - 2rem)',
                maxHeight: 'calc(100vh - 5rem)',
                aspectRatio: '16 / 9',
                ...(isDraggingPlayer && currentDragPos
                  ? {
                      left: `${currentDragPos.x}px`,
                      top: `${currentDragPos.y}px`,
                      bottom: 'auto',
                      right: 'auto',
                    }
                  : freePosition
                  ? {
                      left: `${freePosition.x}px`,
                      top: `${freePosition.y}px`,
                      bottom: 'auto',
                      right: 'auto',
                    }
                  : {}),
              }
            : {}),
        }}
      >
      {/* ── Danmaku Floating Timed Comments ── */}
      {!isMiniPlayer && (
        <DanmakuOverlay
          mediaId={media.id}
          seasonEpisodeKey={currentEpisode ? `s${currentEpisode.seasonNumber ?? 1}e${currentEpisode.episodeNumber}` : 'movie'}
          currentTime={currentTime}
          isPlaying={isPlaying}
          isFullscreen={isFullscreen || isPortraitFullscreen}
          isTheaterMode={isTheaterMode}
          isEnabled={isDanmakuEnabled}
          isInputOpen={isDanmakuInputOpen}
          onSetIsInputOpen={setIsDanmakuInputOpen}
        />
      )}

      {/* ── Sleep Mode Screen Overlay ── */}
      {isSleeping && (
        <div className="absolute inset-0 z-[80] flex flex-col items-center justify-center p-6 bg-black/95 backdrop-blur-2xl text-center text-white select-none">
          <div className="w-16 h-16 rounded-3xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 mb-4 animate-pulse shadow-2xl shadow-indigo-950/50">
            <Moon className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold mb-2 tracking-tight">
            {language === 'en' ? 'Sleep Timer Active' : 'Waktu Tidur Selesai'}
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
            {language === 'en'
              ? 'Playback was paused automatically so you can sleep peacefully.'
              : 'Tayangan dijeda otomatis untuk kenyamanan istirahat Anda.'}
          </p>
          <button
            type="button"
            onClick={() => {
              playClick();
              setIsSleeping(false);
              if (!isEmbedStream) {
                togglePlay();
              }
            }}
            className="px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xl shadow-indigo-900/40 transition-all cursor-pointer flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>{language === 'en' ? 'Resume Watching' : 'Lanjutkan Menonton'}</span>
          </button>
        </div>
      )}

      {/* Floating Mini Player Header Overlay (Draggable Bar) */}
      {isMiniPlayer && !isFullscreen && (
        <div
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerUp}
          className={`absolute top-0 inset-x-0 z-50 flex items-center justify-between gap-2 px-3 py-2 bg-gradient-to-b from-black/95 via-black/75 to-transparent pointer-events-auto select-none touch-none ${
            isDraggingPlayer ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          title={language === 'en' ? 'Drag header to move freely (snaps to corners)' : 'Tahan & geser header untuk memindahkan (snap di sudut)'}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-gold animate-pulse flex-shrink-0" />
            <span className="text-[11px] font-medium text-white truncate drop-shadow">
              {media.title}
              {currentEpisode && (
                <span className="text-brand-champagne/90 ml-1 font-mono text-[10px]">
                  S{currentEpisode.seasonNumber ?? 1}E{currentEpisode.episodeNumber}
                </span>
              )}
            </span>
          </div>

          {/* Active Snap Badge preview while dragging */}
          {isDraggingPlayer && activeSnapCorner && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0284C7] text-white font-bold text-[9px] shadow-glow-red animate-pulse pointer-events-none">
              <Check className="w-2.5 h-2.5 stroke-[3]" />
              <span>
                Snap: {activeSnapCorner === 'top-left' ? (language === 'en' ? 'Top Left' : 'Kiri Atas') :
                       activeSnapCorner === 'top-right' ? (language === 'en' ? 'Top Right' : 'Kanan Atas') :
                       activeSnapCorner === 'bottom-left' ? (language === 'en' ? 'Bottom Left' : 'Kiri Bawah') :
                       (language === 'en' ? 'Bottom Right' : 'Kanan Bawah')}
              </span>
            </div>
          )}

          <div
            className="flex items-center gap-1 flex-shrink-0"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Quick Size Preset Cycle Button */}
            <button
              type="button"
              onClick={cycleMiniPlayerSize}
              className="px-2 py-1 rounded-md bg-black/60 hover:bg-[#0284C7] hover:text-white text-slate-300 transition-all cursor-pointer flex items-center gap-1 text-[10px] font-mono border border-white/10 hover:border-red-500/50 group/size"
              title={language === 'en' ? 'Change Size (S / M / L / XL)' : 'Ubah Ukuran (S / M / L / XL)'}
            >
              <Scaling className="w-3 h-3 text-brand-champagne group-hover/size:text-white transition-colors" />
              <span className="font-semibold text-white group-hover/size:text-white transition-colors">{getSizeLabel(miniPlayerWidth)}</span>
            </button>

            <button
              type="button"
              onClick={cycleCorner}
              className="p-1 rounded-md bg-black/60 hover:bg-white/20 text-slate-300 hover:text-white transition-all cursor-pointer border border-white/10"
              title={language === 'en' ? 'Move to another corner' : 'Pindah posisi sudut'}
            >
              <Move className="w-3.5 h-3.5 text-brand-champagne" />
            </button>
            <button
              type="button"
              onClick={onToggleMiniPlayer}
              className="p-1 rounded-md bg-black/60 hover:bg-[#0284C7] hover:text-white text-slate-300 transition-all cursor-pointer border border-white/10"
              title={t('restorePlayer')}
            >
              <Maximize2 className="w-3.5 h-3.5 text-brand-champagne hover:text-white" />
            </button>
            <button
              type="button"
              onClick={onCloseMiniPlayer}
              className="p-1 rounded-md bg-black/60 hover:bg-rose-600 text-slate-300 hover:text-white transition-all cursor-pointer border border-white/10"
              title={t('closeMiniPlayer')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Drag-to-Resize Corner Handle (Locked to 16:9 Aspect Ratio) */}
      {isMiniPlayer && !isFullscreen && (
        <div
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
          className={`absolute z-50 p-1.5 rounded-lg bg-black/80 hover:bg-brand-gold hover:text-cinema-950 text-brand-champagne/90 border border-white/20 hover:border-brand-gold/70 backdrop-blur-md transition-all shadow-xl group pointer-events-auto touch-none select-none ${
            (freePosition && !isDraggingPlayer) || !snapCorner.endsWith('right')
              ? 'bottom-2 right-2 cursor-nwse-resize'
              : 'bottom-2 left-2 cursor-nesw-resize'
          }`}
          title={t('miniPlayerDragResize')}
        >
          {(freePosition && !isDraggingPlayer) || !snapCorner.endsWith('right') ? (
            <MoveDiagonal2 className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
          ) : (
            <MoveDiagonal className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
          )}
        </div>
      )}

      {/* Real-time Resolution Overlay HUD during Drag */}
      {isMiniPlayer && !isFullscreen && isResizing && (
        <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none animate-fade-in gap-1.5">
          <div className="px-3.5 py-1.5 rounded-xl bg-black/90 border border-brand-gold/70 text-brand-champagne shadow-2xl flex items-center gap-2">
            <Scaling className="w-4 h-4 text-brand-gold animate-pulse" />
            <span className="font-mono text-sm font-bold tracking-wider text-white">
              {miniPlayerWidth} × {Math.round((miniPlayerWidth * 9) / 16)}
            </span>
            <span className="text-[10px] text-brand-champagne/90 font-sans font-medium px-1.5 py-0.5 rounded bg-brand-gold/15 border border-brand-gold/30">
              16:9 HD
            </span>
          </div>
          <span className="text-[10px] text-slate-300 font-light drop-shadow">
            {language === 'en' ? 'Aspect ratio locked (16:9)' : 'Resolusi terkunci 16:9'}
          </span>
        </div>
      )}

      {/* Theater Mode HUD Feedback Toast */}
      {theaterToast && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 pointer-events-none animate-fade-in">
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-black/90 text-brand-champagne border border-brand-gold/40 shadow-2xl backdrop-blur-xl">
            <Tv className="w-5 h-5 text-brand-gold animate-pulse" />
            <span className="font-display text-sm sm:text-base font-medium tracking-wide">
              {theaterToast}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
              Esc / T
            </span>
          </div>
        </div>
      )}

      {/* Soft Ambient Background Reflection (Disabled in fullscreen to guarantee pure pitch-black cinema black bars) */}
      {!isFullscreen && (
        <div
          className={`absolute -inset-10 bg-cover bg-center pointer-events-none transition-all duration-1000 -z-10 ${
            isTheaterMode ? 'opacity-45 blur-3xl scale-110' : 'opacity-25 blur-3xl'
          }`}
          style={{ backgroundImage: `url(${media.backdrop})` }}
        />
      )}

      {/* Video Content: Native HTML5 Video OR Sandboxed Iframe Embed */}
      {isEmbedStream ? (
        <div className={`relative w-full h-full overflow-hidden ${isMiniPlayer ? 'rounded-2xl' : ''} ${isTheaterMode ? 'bg-black/90' : 'bg-black'}`}>
          {isTheaterMode && (
            <div
              className="absolute inset-0 bg-cover bg-center opacity-25 blur-3xl scale-110 pointer-events-none -z-10"
              style={{ backgroundImage: `url(${media.backdrop})` }}
            />
          )}
          {/* Top Server Indicator & Multi-Engine Selector for Embed Streams */}
          {!isMiniPlayer && (
            <div
              data-player-controls="true"
              onMouseEnter={handleControlsMouseEnter}
              onMouseLeave={handleControlsMouseLeave}
              className={`absolute top-0 inset-x-0 z-40 flex items-center justify-between gap-2 pointer-events-none transition-all duration-300 pt-[max(env(safe-area-inset-top),0.625rem)] pl-[max(env(safe-area-inset-left),0.625rem)] pr-[max(env(safe-area-inset-right),0.625rem)] pb-3 bg-gradient-to-b from-black/90 via-black/50 to-transparent ${
                (isFullscreen || isPortraitFullscreen || isTheaterMode) && !showControls
                  ? 'opacity-0 -translate-y-3 pointer-events-none'
                  : 'opacity-100 translate-y-0'
              }`}
            >
              <div
                onMouseEnter={handleControlsMouseEnter}
                onMouseLeave={handleControlsMouseLeave}
                className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto min-w-0 flex-1 overflow-x-auto no-scrollbar py-0.5"
              >
                {/* Series Episode Quick Navigator (Prev / Episode Indicator / Next) */}
                {media.type !== 'movie' && currentEpisode && (
                  <div className="flex items-center gap-1 bg-cinema-950/90 backdrop-blur-md px-1.5 py-0.5 rounded-full border border-white/10 shadow-lg flex-shrink-0">
                    <button
                      onClick={triggerPrevEpisode}
                      disabled={!prevEpisode}
                      onMouseEnter={playHover}
                      className={`p-1 rounded-full transition-all ${
                        prevEpisode
                          ? 'text-slate-200 hover:text-brand-gold hover:bg-white/15 cursor-pointer'
                          : 'text-slate-600 opacity-30 cursor-not-allowed'
                      }`}
                      title={prevEpisode ? `${t('prevEpisode')}: S${prevEpisode.seasonNumber ?? 1}:E${prevEpisode.episodeNumber} - ${prevEpisode.title} (Shift + P)` : t('noPrevEpisode')}
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => {
                        playClick();
                        onOpenEpisodeDrawer?.();
                      }}
                      onMouseEnter={playHover}
                      className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono text-slate-200 hover:text-brand-gold hover:bg-white/10 transition-colors cursor-pointer"
                      title={t('episodeNavigation')}
                    >
                      <Tv className="w-3 h-3 text-brand-champagne" />
                      <span className="font-bold text-brand-champagne">
                        S{currentEpisode.seasonNumber ?? 1}:E{currentEpisode.episodeNumber}
                      </span>
                      <span className="hidden xl:inline max-w-[120px] truncate text-slate-300 font-sans text-[10px]">
                        • {getLocalizedEpisodeTitle(currentEpisode, language)}
                      </span>
                    </button>

                    <button
                      onClick={triggerNextEpisode}
                      disabled={!nextEpisode}
                      onMouseEnter={playHover}
                      className={`p-1 rounded-full transition-all ${
                        nextEpisode
                          ? 'text-slate-200 hover:text-brand-gold hover:bg-white/15 cursor-pointer'
                          : 'text-slate-600 opacity-30 cursor-not-allowed'
                      }`}
                      title={nextEpisode ? `${t('nextEpisode')}: S${nextEpisode.seasonNumber ?? 1}:E${nextEpisode.episodeNumber} - ${getLocalizedEpisodeTitle(nextEpisode, language)} (Shift + N)` : t('noNextEpisode')}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>

                    {/* Auto Next Toggle */}
                    <button
                      onClick={toggleAutoNext}
                      onMouseEnter={playHover}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border transition-all cursor-pointer ${
                        isAutoNext
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-black/40 text-slate-400 border-white/10 hover:text-slate-200'
                      }`}
                      title={`${t('autoNextEpisodeTooltip')} (${isAutoNext ? 'ON' : 'OFF'})`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isAutoNext ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'}`} />
                      <span>Auto: {isAutoNext ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                )}

                {/* Quick Server Switcher Pills */}
                {isHentai ? (
                  <div className="flex items-center gap-1.5 bg-pink-950/80 border border-pink-500/40 text-pink-300 text-[10px] sm:text-[11px] px-3 py-1 rounded-full backdrop-blur-md shadow-md flex-shrink-0 font-medium">
                    <span>🔞</span>
                    <span>{language === 'en' ? 'Official Hentai Gateway Active' : 'Gateway Resmi Hentai 18+ Aktif'}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-cinema-950/90 backdrop-blur-md p-1 rounded-full border border-white/10 shadow-lg flex-shrink-0">
                    {availableServers.map((srv, idx) => {
                      const isActive = srv.id === activeServer?.id;
                      const isDirect = Boolean(srv.isDirectHls);
                      const isLocked = Boolean(srv.isLocked || srv.status === 'locked');
                      const srvNumMatch = srv.name.match(/Server (\d+)/);
                      const srvNum = srvNumMatch ? srvNumMatch[1] : String(idx);
                      let label = isLocked ? '🔒 S0 (Maintenance)' : isDirect ? '⚡ Direct' : `S${srvNum}`;
                      if (isIndo && (srvNum === '5' || srv.id.includes('vidlink') || srv.id.includes('videasy') || srv.name.toLowerCase().includes('vidlink') || srv.name.toLowerCase().includes('videasy') || srv.name.toLowerCase().includes('indonesia'))) {
                        label = '🇮🇩 S5 Indo';
                      } else if (isAnime && (srvNum === '6' || srv.id.includes('vidora') || srv.name.toLowerCase().includes('server 6'))) {
                        label = '🇯🇵 S6 Anime';
                      }
                      const localizedName = formatServerName(srv.name, language);
                      const cleanName = localizedName.split('•')[1]?.trim() || localizedName;
                      return (
                        <button
                          key={srv.id}
                          onClick={() => {
                            if (isLocked) {
                              playHover();
                              if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
                              setTheaterToast(
                                language === 'en'
                                  ? '🔒 Maintenance Notice: Server 0 (Direct HLS) is currently under maintenance. Please use Server 2, S5, or S6.'
                                  : '🔒 Pemberitahuan Maintenance: Server 0 (Direct HLS) sedang dalam pemeliharaan. Silakan gunakan Server 2, S5, atau S6.'
                              );
                              theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3200);
                              return;
                            }
                            playClick();
                            onSelectServer?.(srv);
                            if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
                            setTheaterToast(`${t('switchedToServer') || 'Beralih ke'} ${cleanName}`);
                            theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2200);
                          }}
                          className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium transition-all whitespace-nowrap ${
                            isLocked
                              ? 'bg-rose-950/30 border border-rose-500/20 text-slate-500 opacity-60 cursor-not-allowed hover:bg-rose-950/50'
                              : isActive
                                ? isDirect
                                  ? 'bg-emerald-600 text-white font-bold shadow-lg shadow-emerald-500/30 border border-emerald-400/50 cursor-pointer'
                                  : 'bg-[#0284C7] text-white font-bold shadow-glow-red cursor-pointer'
                                : isDirect
                                  ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer'
                                  : 'hover:bg-white/15 text-slate-300 cursor-pointer'
                          }`}
                          title={
                            isLocked
                              ? (language === 'en' ? 'Server 0 is locked for maintenance' : 'Server 0 sedang dikunci untuk pemeliharaan')
                              : `${formatServerName(srv.name, language)} (${formatServerQuality(srv.quality, language)})`
                          }
                        >
                          {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                          <span>{label}</span>
                          {isActive && (
                            <span className="hidden sm:inline text-[9px] opacity-90 max-w-[130px] truncate font-medium">
                              • {cleanName.split('(')[0]?.trim()}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Server 5 PC Browser Quick Tip */}
                {((activeServer?.id?.includes('vidlink') || activeServer?.id?.includes('videasy') || activeServer?.name?.includes('Server 5') || activeServer?.name?.includes('VidLink') || activeServer?.name?.includes('Videasy'))) && (
                  <div
                    className="hidden xl:flex items-center gap-1.5 bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 text-[10px] px-2.5 py-1 rounded-full backdrop-blur-md shadow-md cursor-help flex-shrink-0"
                    title={
                      language === 'en'
                        ? 'Tip: Server 5 supports Multi-Subtitle & Sub Indo with customized streaming engines.'
                        : 'Tips: Server 5 mendukung Multi-Subtitle & Sub Indo dengan performa transmisi stabil.'
                    }
                  >
                    <span>💡</span>
                    <span className="font-semibold text-cyan-300">
                      {language === 'en' ? 'Sub Indo & Multi-Audio Ready' : 'Sub Indo & Multi-Audio Siap'}
                    </span>
                  </div>
                )}

                {/* Server 2 Quick Tip */}
                {((activeServer?.id?.includes('autoembed') || activeServer?.name?.includes('Server 2') || activeServer?.name?.includes('AutoEmbed'))) && (
                  <div
                    className="hidden xl:flex items-center gap-1.5 bg-amber-950/80 border border-amber-500/40 text-amber-200 text-[10px] px-2.5 py-1 rounded-full backdrop-blur-md shadow-md cursor-help flex-shrink-0"
                    title={
                      language === 'en'
                        ? 'Tip: Server 2 supports multi-language subtitles via the player CC button. Quality is automatically optimized by CDN.'
                        : 'Tips: Server 2 mendukung subtitle multi-bahasa via tombol CC di dalam player. Kualitas dioptimalkan otomatis oleh CDN.'
                    }
                  >
                    <span>💡</span>
                    <span className="font-semibold text-amber-300">
                      {language === 'en' ? 'AutoEmbed • Sub Indo via Player CC' : 'AutoEmbed • Sub Indo via CC Player'}
                    </span>
                  </div>
                )}

                {/* Emergency / Smart Failover Button */}
                {!isHentai && (
                  <button
                    onClick={handleSmartFailover}
                    disabled={isResolvingServer}
                    className="flex items-center gap-1.5 bg-amber-500/20 hover:bg-amber-400 text-amber-200 hover:text-cinema-950 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border border-amber-500/40 text-[10px] sm:text-[11px] font-medium transition-all shadow-lg hover:shadow-amber-500/20 cursor-pointer flex-shrink-0 disabled:opacity-75"
                    title={language === 'en' ? 'Auto-select verified working server' : 'Otomatis memilih server yang lancar & aktif'}
                  >
                    {isResolvingServer ? (
                      <>
                        <Loader2 className="w-3 h-3 text-amber-300 animate-spin" />
                        <span>{t('findingBestServer')}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        <span className="hidden 2xl:inline">{t('switchServerIfError')}</span>
                        <span className="2xl:hidden">{language === 'en' ? 'Fix 404' : 'Atasi 404'}</span>
                        <kbd className="hidden md:inline text-[9px] font-mono px-1 rounded bg-black/40 text-amber-200 border border-white/10">S</kbd>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Right Action Group for Embed Streams */}
              <div
                onMouseEnter={handleControlsMouseEnter}
                onMouseLeave={handleControlsMouseLeave}
                className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto flex-shrink-0 ml-2"
              >
                {/* Watch Party Button */}
                {onOpenWatchParty && (
                  <WatchPartyButton onClick={onOpenWatchParty} variant="compact" />
                )}

                {/* Danmaku Floating Comments & Timed Comment Unified Pill for Embed Streams */}
                <div className="flex items-center bg-cinema-950/85 hover:bg-black/90 backdrop-blur-md rounded-full border border-white/10 p-0.5 shadow-lg flex-shrink-0">
                  <button
                    type="button"
                    onClick={toggleDanmaku}
                    onMouseEnter={playHover}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-medium transition-all cursor-pointer ${
                      isDanmakuEnabled
                        ? 'bg-cyan-500/25 text-cyan-300 font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                    title={isDanmakuEnabled ? 'Danmaku ON' : 'Danmaku OFF'}
                  >
                    {isDanmakuEnabled ? <Eye className="w-3 h-3 text-cyan-400" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                    <span className="hidden sm:inline font-light">{isDanmakuEnabled ? 'Danmaku' : 'Danmaku Off'}</span>
                  </button>

                  {isDanmakuEnabled && (
                    <>
                      <span className="w-[1px] h-3 bg-white/15 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => { playClick(); setIsDanmakuInputOpen(true); }}
                        onMouseEnter={playHover}
                        className="flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-light text-slate-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                        title={language === 'en' ? 'Write Timed Comment' : 'Tulis Komentar di Menit Ini'}
                      >
                        <MessageSquare className="w-3 h-3 text-cyan-400" />
                        <span className="hidden md:inline">{language === 'en' ? 'Comment' : 'Komentar'}</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Sleep Timer Button for Embed Streams */}
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setIsSleepTimerOpen(true);
                  }}
                  onMouseEnter={playHover}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-medium transition-all backdrop-blur-md cursor-pointer ${
                    sleepTimerOption !== null
                      ? 'bg-indigo-600/35 border-indigo-400/60 text-indigo-200 shadow-lg shadow-indigo-950/40'
                      : 'bg-cinema-950/85 hover:bg-white/20 border-white/10 text-slate-300'
                  }`}
                  title={language === 'en' ? 'Sleep Timer (Z)' : 'Pengatur Waktu Tidur (Z)'}
                >
                  <Moon className={`w-3.5 h-3.5 ${sleepTimerOption !== null ? 'text-indigo-400 animate-pulse' : 'text-slate-400'}`} />
                  <span className={sleepTimerOption !== null ? 'inline text-[10px] sm:text-[11px] font-bold' : 'hidden sm:inline'}>
                    {sleepTimerOption === 'end-of-episode'
                      ? (language === 'en' ? 'End Ep' : 'Akhir Ep')
                      : sleepRemaining !== null
                      ? `${Math.ceil(sleepRemaining / 60)}m`
                      : (language === 'en' ? 'Sleep' : 'Tidur')}
                  </span>
                </button>

                {/* Audio Booster / Loudness Fix Button for Embed Streams */}
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setIsAudioBoosterOpen(true);
                  }}
                  onMouseEnter={playHover}
                  className="flex items-center gap-1.5 bg-cinema-950/85 hover:bg-amber-500/20 text-slate-300 hover:text-amber-200 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border border-white/10 hover:border-amber-500/40 text-[10px] sm:text-[11px] font-medium transition-all shadow-lg cursor-pointer"
                  title={language === 'en' ? 'Audio Booster & Loudness Solutions' : 'Penguat Audio & Solusi Suara Kecil'}
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">{language === 'en' ? 'Audio Fix' : 'Audio'}</span>
                </button>

                {/* Report Stream Issue Button */}
                <button
                  onClick={() => {
                    playClick();
                    setIsReportModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 bg-cinema-950/85 hover:bg-red-600/25 text-slate-300 hover:text-red-200 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border border-white/10 hover:border-red-500/40 text-[10px] sm:text-[11px] font-medium transition-all shadow-lg cursor-pointer"
                  title={language === 'en' ? 'Report broken stream, audio or subtitle issue' : 'Laporkan masalah video, audio, atau subtitle'}
                >
                  <Flag className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden lg:inline">{language === 'en' ? 'Report' : 'Lapor'}</span>
                </button>

                {/* Floating Mini Player Button (Only in normal player view) */}
                {onToggleMiniPlayer && !isFullscreen && (
                  <button
                    onClick={onToggleMiniPlayer}
                    className="flex items-center gap-1.5 bg-cinema-950/85 hover:bg-white/20 text-slate-300 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border border-white/10 text-[10px] sm:text-[11px] font-medium transition-all shadow-lg cursor-pointer"
                    title={t('miniPlayerTooltip')}
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5 text-brand-champagne" />
                    <span className="hidden md:inline">{t('miniPlayer')}</span>
                    <kbd className="hidden lg:inline text-[9px] font-mono px-1 rounded bg-black/40 text-slate-400 border border-white/10">P</kbd>
                  </button>
                )}

                {/* Theater Mode Toggle (Only in normal player view) */}
                {!isFullscreen && (
                  <button
                    onClick={toggleTheaterMode}
                    className={`flex items-center gap-1.5 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-medium transition-all shadow-lg cursor-pointer ${
                      isTheaterMode
                        ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-glow-red font-bold'
                        : 'bg-cinema-950/85 hover:bg-white/20 text-slate-300 border-white/10'
                    }`}
                    title={isTheaterMode ? t('exitTheaterMode') : t('theaterMode')}
                  >
                    <Tv className={`w-3 h-3 ${isTheaterMode ? 'text-white stroke-[2.5]' : 'text-brand-champagne'}`} />
                    <span className="hidden md:inline">{isTheaterMode ? t('exitTheaterMode') : t('theaterMode')}</span>
                    {isTheaterMode && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </button>
                )}

                {/* 🚀 Fitur Utama: Open in Full Tab Button */}
                {fullTabUrl && (
                  <a
                    href={fullTabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleOpenFullTab}
                    className="flex items-center gap-1.5 backdrop-blur-md px-2.5 sm:px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-bold transition-all shadow-lg cursor-pointer bg-gradient-to-r from-[#06B6D4] via-[#0284C7] to-[#4F46E5] hover:from-[#22D3EE] hover:to-[#6366F1] text-white border-cyan-400/45 shadow-glow-red hover:scale-105 active:scale-95 no-underline"
                    title={t('openInFullTabTooltip')}
                  >
                    <ExternalLink className="w-3 h-3 stroke-[2.5]" />
                    <span>{language === 'en' ? 'Full Tab ↗' : 'Tab Penuh ↗'}</span>
                  </a>
                )}

                {/* Native Fullscreen Toggle Button */}
                <button
                  onClick={toggleFullscreen}
                  className={`flex items-center gap-1.5 backdrop-blur-md px-3 py-1 sm:py-1.5 rounded-full border text-[11px] font-semibold transition-all shadow-lg cursor-pointer ${
                    isFullscreen
                      ? 'bg-[#0284C7] hover:bg-[#0EA5E9] text-white border-[#0284C7] shadow-glow-red'
                      : 'bg-cinema-950/85 hover:bg-white/20 text-slate-300 border-white/10'
                  }`}
                  title={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                      <span className="font-sans text-xs">{t('exitFullscreen')}</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-brand-champagne" />
                      <span className="hidden md:inline">{t('fullscreen')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Smart Scroll-Through Shield for Embed Streams (Prevents cross-origin iframe from locking page scroll) */}
          {!isMiniPlayer && !isFullscreen && !isPortraitFullscreen && (
            <>
              {/* 1. Outer Video Canvas Scroll Shield (Top, Left, Right & Upper/Lower Canvas outside Center Play button & Bottom 76px Control Bar).
                  Always catches mouse wheel / trackpad scroll immediately while letting single-click toggle play & open passthrough. */}
              {!isCanvasPassthrough && (
                <>
                  {/* Top Canvas Zone (above center play button) */}
                  <div
                    className="absolute inset-x-0 top-0 h-[34%] z-20 bg-transparent pointer-events-auto"
                    onMouseMove={(e) => {
                      handleMouseMove(e);
                      wakeEmbedControls();
                    }}
                    onPointerDown={(e) => {
                      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
                      setShowControls(true);
                      resetHideTimer();
                      togglePlay();
                      activateCanvasPassthrough();
                    }}
                    onDoubleClick={toggleFullscreen}
                  />
                  {/* Middle-Left Canvas Zone (left of center play button) */}
                  <div
                    className="absolute left-0 top-[34%] w-[38%] bottom-[76px] z-20 bg-transparent pointer-events-auto"
                    onMouseMove={(e) => {
                      handleMouseMove(e);
                      wakeEmbedControls();
                    }}
                    onPointerDown={(e) => {
                      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
                      setShowControls(true);
                      resetHideTimer();
                      togglePlay();
                      activateCanvasPassthrough();
                    }}
                    onDoubleClick={toggleFullscreen}
                  />
                  {/* Middle-Right Canvas Zone (right of center play button) */}
                  <div
                    className="absolute right-0 top-[34%] w-[38%] bottom-[76px] z-20 bg-transparent pointer-events-auto"
                    onMouseMove={(e) => {
                      handleMouseMove(e);
                      wakeEmbedControls();
                    }}
                    onPointerDown={(e) => {
                      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
                      setShowControls(true);
                      resetHideTimer();
                      togglePlay();
                      activateCanvasPassthrough();
                    }}
                    onDoubleClick={toggleFullscreen}
                  />
                  {/* Lower-Center Canvas Zone (between center play button and bottom 76px control bar) */}
                  <div
                    className="absolute left-[38%] right-[38%] top-[66%] bottom-[76px] z-20 bg-transparent pointer-events-auto"
                    onMouseMove={(e) => {
                      handleMouseMove(e);
                      wakeEmbedControls();
                    }}
                    onPointerDown={(e) => {
                      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
                      setShowControls(true);
                      resetHideTimer();
                      togglePlay();
                      activateCanvasPassthrough();
                    }}
                    onDoubleClick={toggleFullscreen}
                  />
                </>
              )}

              {/* 2. Full-Surface Stationary & Active-Scroll Shield:
                  Covers 100% of the iframe (including Center Play Zone & Bottom Control Bar) whenever the cursor rests still (>380ms)
                  or while the page is actively scrolling, guaranteeing mouse-wheel / trackpad scroll works anywhere inside the player! */}
              {(isPageScrolling || (!isEmbedControlActive && !isCanvasPassthrough)) && (
                <div
                  className="absolute inset-0 z-25 bg-transparent pointer-events-auto"
                  onMouseMove={(e) => {
                    handleMouseMove(e);
                    if (!isPageScrolling) {
                      wakeEmbedControls();
                    }
                  }}
                  onPointerDown={(e) => {
                    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
                    setShowControls(true);
                    resetHideTimer();
                    togglePlay();
                    activateCanvasPassthrough();
                  }}
                  onDoubleClick={toggleFullscreen}
                />
              )}
            </>
          )}

          {/* Fullscreen & Theater Inactivity Wake-up Detection Overlay for Embed Streams */}
          <div
            className={`absolute inset-0 z-30 bg-transparent transition-colors ${
              (isFullscreen || isPortraitFullscreen || isTheaterMode) && !showControls && !isPartyInteracting
                ? 'pointer-events-auto cursor-none'
                : 'pointer-events-none'
            }`}
            onMouseMove={(e) => {
              handleMouseMove(e);
              wakeEmbedControls();
            }}
            onPointerDown={(e) => {
              lastMousePosRef.current = { x: e.clientX, y: e.clientY };
              setShowControls(true);
              resetHideTimer();
              activateCanvasPassthrough();
            }}
            onTouchStart={() => {
              setShowControls(true);
              resetHideTimer();
            }}
            onDoubleClick={toggleFullscreen}
            onTouchEnd={handleScreenTouchEnd}
          />

          {isHentai && !hentaiIframeOverride ? (
            <div className="absolute inset-0 z-20 bg-cinema-950 overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center p-4 sm:p-6 text-center select-none animate-in fade-in duration-300">
              {/* Backdrop image with blur & gradient */}
              <div
                className="absolute inset-0 bg-cover bg-center filter blur-md opacity-25 scale-105 pointer-events-none"
                style={{ backgroundImage: `url(${media.backdrop || media.poster})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/90 to-black/70 pointer-events-none" />

              {/* Hub Card */}
              <div className="relative z-10 max-w-xl w-full flex flex-col items-center gap-2.5 sm:gap-3.5 my-auto py-2">
                {/* 18+ VIP Badge */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pink-950/80 border border-pink-500/40 text-pink-400 text-[11px] font-sans font-bold tracking-wider uppercase shadow-[0_0_15px_rgba(236,72,153,0.3)]">
                  <span>🔞</span>
                  <span>VIP 18+ HENTAI HAVEN GATEWAY</span>
                </div>

                {/* Title & Episode */}
                <div className="space-y-0.5">
                  <h2 className="text-xl sm:text-2xl lg:text-3xl font-display font-black text-white tracking-wide uppercase drop-shadow-lg line-clamp-2">
                    {getMediaTitle(media, language) || media.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-pink-200/90 font-sans font-semibold">
                    {getLocalizedEpisodeTitle(currentEpisode, language) || (currentEpisode ? (language === 'en' ? `Episode ${currentEpisode.episodeNumber}` : `Episode ${currentEpisode.episodeNumber}`) : (media.originalTitle || ''))}
                  </p>
                </div>

                {/* Feature Pills */}
                <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] sm:text-[11px] font-sans text-slate-300">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10">
                    {language === 'en' ? '🇯🇵 Original Japanese Audio' : '🇯🇵 Audio Asli Jepang'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10">
                    {language === 'en' ? '🇺🇸 English & Sub Indo' : '🇮🇩 Sub Indo & English'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10">
                    ✨ 1080p FHD High Bitrate
                  </span>
                </div>

                {/* Primary Action Button: Hentai Haven Official */}
                <div className="w-full max-w-md pt-1 space-y-2">
                  <a
                    href={hentaiTargetUrls?.hentaiHavenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2.5 py-3 sm:py-3.5 px-5 rounded-xl bg-gradient-to-r from-pink-600 via-rose-600 to-pink-600 hover:from-pink-500 hover:to-rose-500 text-white font-bold text-xs sm:text-sm tracking-wide shadow-lg shadow-pink-600/35 hover:shadow-pink-600/50 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    <span>{language === 'en' ? 'WATCH ON HENTAI HAVEN (OFFICIAL TAB)' : 'TONTON DI HENTAI HAVEN (TAB RESMI)'}</span>
                    <ExternalLink className="w-4 h-4 ml-1 opacity-80" />
                  </a>

                  {/* Mirror Alternatives */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <a
                      href={hentaiTargetUrls?.hanimeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-medium transition-all"
                    >
                      <span>📺 Hanime.tv</span>
                      <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                    </a>
                    <a
                      href={hentaiTargetUrls?.hentaiHavenMirrorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-medium transition-all"
                    >
                      <span>🌐 Hentai Haven (.red)</span>
                      <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                    </a>
                  </div>
                </div>

                {/* Security Mode Notice */}
                <div className="flex items-center gap-1.5 text-[11px] text-pink-300/90 font-medium py-1 px-3 rounded-full bg-pink-950/40 border border-pink-500/20">
                  <ShieldCheck className="w-3.5 h-3.5 text-pink-400" />
                  <span>
                    {language === 'en'
                      ? 'Official Gateway Mode Active (Anti-Blank & Anti-Iframe Protection)'
                      : 'Mode Gateway Resmi Aktif (Proteksi Anti-Blank & Anti-Iframe)'}
                  </span>
                </div>

                {/* DNS / Anti-Blokir ISP Notice */}
                <div className="text-[10px] sm:text-[11px] text-slate-400 font-sans leading-relaxed bg-white/[0.03] border border-white/10 rounded-lg p-2 sm:p-2.5 max-w-md text-left">
                  <span className="text-amber-400 font-semibold">
                    {language === 'en' ? '💡 Important Info:' : '💡 Info Penting:'}
                  </span>{' '}
                  {language === 'en' ? (
                    <>
                      Hentai Haven servers protect playback with <em>X-Frame-Options: SAMEORIGIN</em> (preventing iframe embed) & are blocked by local ISPs. Use the official buttons above and enable <strong>Cloudflare DNS 1.1.1.1</strong> in your browser if blocked by your internet provider.
                    </>
                  ) : (
                    <>
                      Server Hentai Haven memproteksi halamannya dengan <em>X-Frame-Options: SAMEORIGIN</em> (memblokir iframe) & diblokir oleh ISP lokal. Gunakan tombol resmi di atas dan aktifkan <strong>DNS Cloudflare 1.1.1.1</strong> di peramban jika terblokir MyRepublic.
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {isHentai && (
                <div className="absolute top-3 left-3 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setHentaiIframeOverride(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-pink-950/85 hover:bg-pink-900 border border-pink-500/40 text-pink-200 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-lg backdrop-blur-md cursor-pointer"
                  >
                    <span>{language === 'en' ? '⬅️ Open Hentai Haven Gateway' : '⬅️ Buka Hentai Haven Hub'}</span>
                  </button>
                </div>
              )}

              {/* Cinema Dark Loading Placeholder (Prevents White Blank Flash) */}
              <div className="absolute inset-0 bg-[#070707] flex flex-col items-center justify-center pointer-events-none z-0">
                <div className="relative flex items-center justify-center mb-3">
                  <div className="w-12 h-12 rounded-full border-2 border-brand-red/20 border-t-brand-red animate-spin" />
                  <span className="absolute text-lg">🎬</span>
                </div>
                <p className="text-xs font-sans font-medium text-slate-400 tracking-wide">
                  {language === 'en' ? 'Connecting Secure Cinema Stream...' : 'Menghubungkan Pemutar Sinema...'}
                </p>
              </div>

              <iframe
                ref={iframeRef}
                key={language}
                src={isSleeping ? 'about:blank' : videoSource}
                title={media.title}
                className={`border-0 z-10 absolute top-0 left-0 bg-[#070707] ${isMiniPlayer ? '' : 'w-full h-full'} ${
                  isResizing || isDraggingPlayer || isPageScrolling ? 'pointer-events-none' : ''
                }`}
                style={{
                  backgroundColor: '#070707',
                  colorScheme: 'dark',
                  ...(isMiniPlayer
                    ? {
                        width: `${baseMiniWidth}px`,
                        height: `${baseMiniHeight}px`,
                        transform: `scale(${miniScale})`,
                        transformOrigin: 'top left',
                        pointerEvents: isResizing || isDraggingPlayer ? 'none' : 'auto',
                      }
                    : undefined),
                }}
                allow="accelerometer *; autoplay *; clipboard-write *; encrypted-media *; gyroscope *; picture-in-picture *; web-share *; fullscreen *"
                allowFullScreen
                // @ts-expect-error - vendor fullscreen attributes
                webkitallowfullscreen="true"
                mozallowfullscreen="true"
                referrerPolicy={isHentai ? "no-referrer" : "origin"}
              />
            </>
          )}
        </div>
      ) : (
        <>
          {/* Direct HLS Extraction Loading Overlay */}
          {isDirectHlsActive && isExtractingDirectHls && (
            <div className="absolute inset-0 z-40 bg-cinema-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-4 p-6 text-center animate-in fade-in duration-300 pointer-events-auto">
              <div className="relative flex items-center justify-center">
                <div className="w-16 h-16 rounded-full border-2 border-emerald-500/20 border-t-emerald-400 animate-spin" />
                <span className="absolute text-xl">⚡</span>
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h4 className="text-white font-display font-semibold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2">
                  <span>{language === 'en' ? 'Connecting Direct Stream' : 'Menghubungkan Stream Direct HLS'}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-mono">
                    No Ads
                  </span>
                </h4>
                <p className="text-xs text-slate-400">
                  {language === 'en'
                    ? 'Resolving master .m3u8 playlist & bypass proxy...'
                    : 'Mengekstrak playlist .m3u8 & menyiapkan proxy bypass iklan...'}
                </p>
              </div>
            </div>
          )}

          {/* Direct HLS Extraction Error / Fallback Overlay */}
          {isDirectHlsActive &&
            !isExtractingDirectHls &&
            !directHlsUrl &&
            !isPlaying &&
            !(videoRef.current && videoRef.current.currentTime > 0) &&
            directHlsError && (
            <div className="absolute inset-0 z-40 bg-cinema-950/95 backdrop-blur-md flex flex-col items-center justify-center gap-4 p-6 text-center animate-in fade-in duration-300 pointer-events-auto">
              <div className="w-12 h-12 rounded-full bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h4 className="text-white font-display font-semibold text-sm sm:text-base">
                  {language === 'en' ? 'Direct Stream Unavailable' : 'Direct Stream Belum Tersedia'}
                </h4>
                <p className="text-xs text-slate-400">
                  {language === 'en'
                    ? 'This title does not have a direct HLS source yet. Please switch to standard server.'
                    : isIndonesianMedia(media)
                    ? 'Judul ini belum memiliki sumber direct HLS. Silakan beralih ke Server 5 (VidLink: Sub Indo) untuk menonton.'
                    : 'Judul ini belum memiliki sumber direct HLS. Silakan beralih ke server standar untuk menonton.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {(() => {
                  const isIndo = isIndonesianMedia(media);
                  const isAnime = isAnimeMedia(media);
                  const fallbackServer = isIndo
                    ? (availableServers.find((s) => !s.isDirectHls && (s.id.includes('vidlink') || s.id.includes('videasy') || s.name.toLowerCase().includes('server 5') || s.name.toLowerCase().includes('vidlink') || s.name.toLowerCase().includes('videasy')))
                       || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
                       || availableServers.find((s) => !s.isDirectHls))
                    : isAnime
                    ? (availableServers.find((s) => !s.isDirectHls && (s.id.includes('vidora') || s.name.toLowerCase().includes('server 6') || s.name.toLowerCase().includes('anime')))
                       || availableServers.find((s) => !s.isDirectHls && (s.id.includes('2embed') || s.name.toLowerCase().includes('2embed') || s.name.toLowerCase().includes('server 3')))
                       || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
                       || availableServers.find((s) => !s.isDirectHls))
                    : (availableServers.find((s) => !s.isDirectHls && s.id.includes('autoembed'))
                       || availableServers.find((s) => !s.isDirectHls && s.id.includes('vidsrc'))
                       || availableServers.find((s) => !s.isDirectHls));

                  if (!fallbackServer) return null;
                  const label = isIndo
                    ? (language === 'en' ? 'Switch to Server 5 (VidLink Ultra)' : 'Beralih ke Server 5 (VidLink: Sub Indo)')
                    : isAnime
                    ? (language === 'en' ? 'Switch to Server 6 (Anime Hub: Original Dub)' : 'Beralih ke Server 6 (Anime Hub: Dub Original)')
                    : (language === 'en' ? 'Switch to Server 1 (VidSrc)' : 'Beralih ke Server 1 (VidSrc)');

                  return (
                    <button
                      onClick={() => {
                        playClick();
                        onSelectServer?.(fallbackServer);
                      }}
                      className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#0284C7] hover:bg-[#0EA5E9] text-white text-xs font-semibold shadow-glow-red transition-all cursor-pointer"
                    >
                      <span>{label}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  );
                })()}
                <button
                  onClick={() => {
                    setDirectHlsError(null);
                    setIsExtractingDirectHls(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-medium transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Retry' : 'Coba Lagi'}</span>
                </button>
              </div>
            </div>
          )}

          <video
            ref={videoRef}
            src={
              (isDirectHlsActive || (typeof videoSource === 'string' && (videoSource.includes('.m3u8') || videoSource.includes('/api/stream/proxy') || videoSource.startsWith('blob:')))) &&
              Hls.isSupported()
                ? undefined
                : (isDirectHlsActive && !directHlsUrl ? undefined : videoSource)
            }
            autoPlay={autoPlay}
            preload="auto"
            playsInline
            crossOrigin="anonymous"
            onPlay={() => {
              setDirectHlsError(null);
              if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
                audioContextRef.current.resume().catch(() => {});
              }
              if (audioBoost > 1.0 || isDialogueBoost) {
                updateAudioPipeline(audioBoost, isDialogueBoost);
              }
              setIsPlaying(true);
              setIsActivelyWatching(true);
              hasPlayedThisSession.current = true;
              hasInteractedWithPlayer.current = true;
              if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
                sendPartySignal({
                  type: 'play',
                  currentTime: videoRef.current?.currentTime,
                  timestamp: Date.now(),
                });
              }
            }}
            onPause={() => {
              setIsBuffering(false);
              handleNativePause();
              setIsActivelyWatching(false);
              if (partyStatus === 'connected' && !isRemoteSyncRef.current) {
                sendPartySignal({
                  type: 'pause',
                  currentTime: videoRef.current?.currentTime,
                  timestamp: Date.now(),
                });
              }
            }}
            onEnded={() => {
              setIsBuffering(false);
              setIsActivelyWatching(false);
              handleNativeEnded();
            }}
            onWaiting={() => {
              if (videoRef.current && !videoRef.current.paused) {
                setIsBuffering(true);
              }
            }}
            onPlaying={() => {
              setIsBuffering(false);
              setIsPlaying(true);
              setIsActivelyWatching(true);
              setDirectHlsError(null);
              hasPlayedThisSession.current = true;
              hasInteractedWithPlayer.current = true;
            }}
            onCanPlay={() => {
              setIsBuffering(false);
              setDirectHlsError(null);
            }}
            onCanPlayThrough={() => {
              setIsBuffering(false);
              setDirectHlsError(null);
            }}
            onLoadedData={() => {
              setIsBuffering(false);
              setDirectHlsError(null);
            }}
            onSeeked={() => setIsBuffering(false)}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={() => {
              setDirectHlsError(null);
              if (videoRef.current?.videoHeight) {
                setNativeResolution({
                  width: videoRef.current.videoWidth || 0,
                  height: videoRef.current.videoHeight || 0,
                });
              }
              if (videoRef.current?.duration && !isNaN(videoRef.current.duration) && videoRef.current.duration > 0) {
                durationRef.current = videoRef.current.duration;
                setDuration(videoRef.current.duration);
                // Restore saved playback position after video is ready (continue watching)
                // currentTimeRef holds the progress loaded from continueWatching / historyItems
                if (!isEmbedStream && currentTimeRef.current > 5) {
                  videoRef.current.currentTime = currentTimeRef.current;
                  // Show resume toast notification
                  setResumeToastTime(currentTimeRef.current);
                  setShowResumeToast(true);
                  if (resumeToastTimerRef.current) clearTimeout(resumeToastTimerRef.current);
                  resumeToastTimerRef.current = setTimeout(() => setShowResumeToast(false), 4000);
                }
                if (autoPlay) videoRef.current.play().catch(() => {});
              }
            }}
            className={`w-full h-full object-contain bg-black ${
              !showControls && !isPartyInteracting ? 'cursor-none' : 'cursor-pointer'
            }`}
          >
            {activeSubtitleTrack && (
              <track
                key={`${activeSubtitleTrack.id}-${activeSubtitleTrack.src}`}
                kind="subtitles"
                label={activeSubtitleTrack.label}
                srcLang={activeSubtitleTrack.language}
                src={activeSubtitleTrack.src}
                onLoad={(e) => {
                  try {
                    (e.target as any).track.mode = 'hidden';
                  } catch {}
                }}
              />
            )}
          </video>

          {/* High-Visibility Custom Subtitle Cue Overlay (Guaranteed to render across all devices & browsers with custom styling) */}
          {activeCueText && (
            <div
              className={`absolute flex justify-center items-center pointer-events-none z-30 transition-all duration-200 ${
                isMiniPlayer
                  ? `left-1 right-1 ${showControls ? 'bottom-10' : 'bottom-2'}`
                  : `left-4 right-4 sm:left-12 sm:right-12 ${showControls ? 'bottom-20 sm:bottom-24' : 'bottom-8 sm:bottom-12'}`
              }`}
            >
              <div className={`${
                isMiniPlayer
                  ? 'bg-black/75 px-2 py-0.5 rounded-lg'
                  : getSubtitleContainerBgClass(subtitleStyle.bgStyle)
              } pointer-events-none ${isMiniPlayer ? 'max-w-[95%]' : 'max-w-[92%] sm:max-w-[85%] 3xl:max-w-[80%]'} text-center`}>
                <p
                  style={getSubtitleFontSizeStyle(subtitleStyle, false, isMiniPlayer, effectivePlayerWidth)}
                  className={`${getSubtitleColorClass(subtitleStyle.textColor)} ${getSubtitleFontFamilyClass(subtitleStyle.fontFamily)} ${isMiniPlayer ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]' : getSubtitleTextShadowClass(subtitleStyle.bgStyle)} font-medium leading-snug whitespace-pre-line select-none`}
                >
                  {activeCueText}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Continue Watching Resume Toast — shown briefly when video resumes from saved position */}
      {!isEmbedStream && showResumeToast && !isMiniPlayer && (
        <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-auto animate-fade-in">
          <div className="flex items-center gap-3 bg-black/90 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 shadow-2xl">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-gold/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-white/60 font-sans">
                {t('resumeAt') || (language === 'en' ? 'Resume at' : 'Lanjutkan dari')}
              </span>
              <span className="text-sm font-semibold text-white font-sans">
                {(() => {
                  const tVal = Math.floor(resumeToastTime);
                  const h = Math.floor(tVal / 3600);
                  const m = Math.floor((tVal % 3600) / 60);
                  const s = tVal % 60;
                  return h > 0
                    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
                    : `${m}:${String(s).padStart(2, '0')}`;
                })()}
              </span>
            </div>
            <button
              onClick={() => setShowResumeToast(false)}
              className="flex-shrink-0 ml-1 p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              aria-label={language === 'en' ? 'Close notification' : 'Tutup notifikasi'}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}


      {/* Top Bar Header Overlay (Only for native video player to avoid overlapping iframe embed) */}
      {!isEmbedStream && !isMiniPlayer && (
        <div
          data-player-controls="true"
          onMouseEnter={handleControlsMouseEnter}
          onMouseLeave={handleControlsMouseLeave}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-0 inset-x-0 p-3 sm:p-6 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between gap-2 transition-all duration-300 z-30 ${
            showControls ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 -translate-y-3 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto min-w-0 flex-1">
            <div className="flex flex-col min-w-0">
              <span className="text-[10px] font-sans font-medium tracking-[0.2em] text-brand-champagne uppercase flex items-center gap-1.5">
                {currentEpisode ? (
                  <>
                    <span>Episode {currentEpisode.episodeNumber}</span>
                    <span className="text-white/30">•</span>
                    <span className={isDirectHlsActive && (qualityLevels.length > 0 || directStreamQuality) ? 'text-amber-400 font-bold' : ''}>
                      {streamQualityBadge}
                    </span>
                  </>
                ) : (
                  <span className={isDirectHlsActive && (qualityLevels.length > 0 || directStreamQuality) ? 'text-amber-400 font-bold' : ''}>
                    {streamQualityBadge}
                  </span>
                )}
              </span>
              <h3 className="text-white font-display font-medium text-xs sm:text-base tracking-wide drop-shadow truncate max-w-[130px] sm:max-w-md">
                {currentEpisode ? `${getMediaTitle(media, language) || media.title} — ${getLocalizedEpisodeTitle(currentEpisode, language)}` : (getMediaTitle(media, language) || media.title)}
              </h3>
            </div>
          </div>

        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto flex-shrink-0">
          {media.type !== 'movie' && currentEpisode && (
            <div className="flex items-center gap-0.5 sm:gap-1 bg-black/60 backdrop-blur-md px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-full border border-white/[0.12]">
              <button
                onClick={triggerPrevEpisode}
                disabled={!prevEpisode}
                onMouseEnter={playHover}
                className={`p-1 rounded-full transition-all ${
                  prevEpisode
                    ? 'text-slate-200 hover:text-brand-gold hover:bg-white/15 cursor-pointer'
                    : 'text-slate-600 opacity-30 cursor-not-allowed'
                }`}
                title={prevEpisode ? `${t('prevEpisode')}: S${prevEpisode.seasonNumber ?? 1}:E${prevEpisode.episodeNumber} - ${prevEpisode.title} (Shift + P)` : t('noPrevEpisode')}
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={triggerNextEpisode}
                disabled={!nextEpisode}
                onMouseEnter={playHover}
                className={`p-1 rounded-full transition-all ${
                  nextEpisode
                    ? 'text-slate-200 hover:text-brand-gold hover:bg-white/15 cursor-pointer'
                    : 'text-slate-600 opacity-30 cursor-not-allowed'
                }`}
                title={nextEpisode ? `${t('nextEpisode')}: S${nextEpisode.seasonNumber ?? 1}:E${nextEpisode.episodeNumber} - ${getLocalizedEpisodeTitle(nextEpisode, language)} (Shift + N)` : t('noNextEpisode')}
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quick Server Switcher Pills in Native Player Header */}
          {isHentai ? (
            <div className="hidden sm:flex items-center gap-1.5 bg-pink-950/80 border border-pink-500/40 text-pink-300 text-[10px] sm:text-[11px] px-3 py-1 rounded-full backdrop-blur-md shadow-md flex-shrink-0 font-medium">
              <span>🔞</span>
              <span>{language === 'en' ? 'Official Hentai Gateway Active' : 'Gateway Resmi Hentai 18+ Aktif'}</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1 bg-black/60 backdrop-blur-md p-1 rounded-full border border-white/[0.12] shadow-lg flex-shrink-0">
              {availableServers.map((srv, idx) => {
                const isActive = srv.id === activeServer?.id;
                const isDirect = Boolean(srv.isDirectHls);
                const isLocked = Boolean(srv.isLocked || srv.status === 'locked');
                const srvNumMatch = srv.name.match(/Server (\d+)/);
                const srvNum = srvNumMatch ? srvNumMatch[1] : String(idx);
                let label = isLocked ? '🔒 S0 (Maintenance)' : isDirect ? '⚡ Direct' : `S${srvNum}`;
                if (isIndo && (srvNum === '5' || srv.id.includes('vidlink') || srv.id.includes('videasy') || srv.name.toLowerCase().includes('vidlink') || srv.name.toLowerCase().includes('videasy') || srv.name.toLowerCase().includes('indonesia'))) {
                  label = '🇮🇩 S5 Indo';
                } else if (isAnime && (srvNum === '6' || srv.id.includes('vidora') || srv.name.toLowerCase().includes('server 6'))) {
                  label = '🇯🇵 S6 Anime';
                }
                const localizedName = formatServerName(srv.name, language);
                const cleanName = localizedName.split('•')[1]?.trim() || localizedName;
                return (
                  <button
                    key={srv.id}
                    onClick={() => {
                      if (isLocked) {
                        playHover();
                        if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
                        setTheaterToast(
                          language === 'en'
                            ? '🔒 Maintenance Notice: Server 0 (Direct HLS) is currently under maintenance. Please use Server 2, S5, or S6.'
                            : '🔒 Pemberitahuan Maintenance: Server 0 (Direct HLS) sedang dalam pemeliharaan. Silakan gunakan Server 2, S5, atau S6.'
                        );
                        theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 3200);
                        return;
                      }
                      playClick();
                      onSelectServer?.(srv);
                      if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
                      setTheaterToast(`${t('switchedToServer') || 'Beralih ke'} ${cleanName}`);
                      theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2200);
                    }}
                    className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium transition-all whitespace-nowrap ${
                      isLocked
                        ? 'bg-rose-950/30 border border-rose-500/20 text-slate-500 opacity-60 cursor-not-allowed hover:bg-rose-950/50'
                        : isActive
                          ? isDirect
                            ? 'bg-emerald-600 text-white font-bold shadow-lg shadow-emerald-500/30 border border-emerald-400/50 cursor-pointer'
                            : 'bg-[#0284C7] text-white font-bold shadow-glow-red cursor-pointer'
                          : isDirect
                            ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer'
                            : 'hover:bg-white/15 text-slate-300 cursor-pointer'
                    }`}
                    title={
                      isLocked
                        ? (language === 'en' ? 'Server 0 is locked for maintenance' : 'Server 0 sedang dikunci untuk pemeliharaan')
                        : `${formatServerName(srv.name, language)} (${formatServerQuality(srv.quality, language)})`
                    }
                  >
                    {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!isHentai && onOpenServerModal && (
            <button
              onClick={() => {
                playClick();
                onOpenServerModal();
              }}
              onMouseEnter={playHover}
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-black/60 hover:bg-white/15 border border-white/[0.12] text-xs text-slate-300 transition-all backdrop-blur-md cursor-pointer"
            >
              <ServerIcon className="w-3 h-3 text-brand-champagne" />
              <span className="font-light">{activeServer?.name ? activeServer.name.split('•')[0].trim() : 'Server'}</span>
              <span className="text-brand-champagne font-mono text-[10px] hidden sm:inline">({activeServer?.speed || 'HD'})</span>
            </button>
          )}

          {media.seasons && onOpenEpisodeDrawer && (
            <button
              onClick={() => {
                playClick();
                onOpenEpisodeDrawer();
              }}
              onMouseEnter={playHover}
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-black/60 hover:bg-white/15 border border-white/[0.12] text-xs text-slate-300 transition-all backdrop-blur-md cursor-pointer"
            >
              <Tv className="w-3 h-3 text-brand-champagne" />
              <span className="font-light">Episode</span>
            </button>
          )}

          {/* Danmaku Floating Comments & Timed Comment Unified Pill */}
          <div className="flex items-center bg-black/60 hover:bg-black/70 backdrop-blur-md rounded-full border border-white/[0.12] p-0.5 shadow-lg flex-shrink-0">
            <button
              type="button"
              onClick={toggleDanmaku}
              onMouseEnter={playHover}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                isDanmakuEnabled
                  ? 'bg-cyan-500/25 text-cyan-300 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title={isDanmakuEnabled ? 'Danmaku ON' : 'Danmaku OFF'}
            >
              {isDanmakuEnabled ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
              <span className="hidden sm:inline font-light">{isDanmakuEnabled ? 'Danmaku' : 'Danmaku Off'}</span>
            </button>

            {isDanmakuEnabled && (
              <>
                <span className="w-[1px] h-3 bg-white/15 mx-0.5" />
                <button
                  type="button"
                  onClick={() => { playClick(); setIsDanmakuInputOpen(true); }}
                  onMouseEnter={playHover}
                  className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-xs font-light text-slate-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                  title={language === 'en' ? 'Write Timed Comment' : 'Tulis Komentar di Menit Ini'}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden md:inline">{language === 'en' ? 'Comment' : 'Komentar'}</span>
                </button>
              </>
            )}
          </div>

          {/* Sleep Timer Button */}
          <button
            type="button"
            onClick={() => {
              playClick();
              setIsSleepTimerOpen(true);
            }}
            onMouseEnter={playHover}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full border text-xs transition-all backdrop-blur-md cursor-pointer ${
              sleepTimerOption !== null
                ? 'bg-indigo-600/35 border-indigo-400/60 text-indigo-200 shadow-lg shadow-indigo-950/40'
                : 'bg-black/60 hover:bg-white/15 border-white/[0.12] text-slate-300'
            }`}
            title={language === 'en' ? 'Sleep Timer (Z)' : 'Pengatur Waktu Tidur (Z)'}
          >
            <Moon className={`w-3.5 h-3.5 ${sleepTimerOption !== null ? 'text-indigo-400 animate-pulse' : 'text-slate-400'}`} />
            <span className={sleepTimerOption !== null ? 'inline text-xs font-semibold' : 'hidden sm:inline font-light'}>
              {sleepTimerOption === 'end-of-episode'
                ? (language === 'en' ? 'End Ep' : 'Akhir Ep')
                : sleepRemaining !== null
                ? `${Math.ceil(sleepRemaining / 60)}m`
                : (language === 'en' ? 'Sleep' : 'Tidur')}
            </span>
          </button>

          {/* Audio Booster & Dialogue Clarity Button */}
          <button
            type="button"
            onClick={() => {
              playClick();
              setIsAudioBoosterOpen(true);
            }}
            onMouseEnter={playHover}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full border text-xs transition-all backdrop-blur-md cursor-pointer ${
              audioBoost > 1.0 || isDialogueBoost
                ? 'bg-amber-500/25 border-amber-500/50 text-amber-300 font-semibold shadow-sm'
                : 'bg-black/60 hover:bg-white/15 border-white/[0.12] text-slate-300'
            }`}
            title={language === 'en' ? 'Audio Booster & Dialogue Clarity' : 'Penguat Suara (Booster) & Kejernihan Dialog'}
          >
            <Zap className={`w-3.5 h-3.5 ${audioBoost > 1.0 ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
            <span className="hidden sm:inline font-light">
              {audioBoost > 1.0 ? `${Math.round(audioBoost * 100)}%` : isDialogueBoost ? 'Clarity' : 'Audio'}
            </span>
          </button>
        </div>
      </div>
      )}

      {/* Native Video Surface Click Layer (Desktop PC / Mouse Click-to-Play/Pause across Entire Screen) */}
      {!isEmbedStream && (
        <div
          data-video-surface="true"
          onClick={handleVideoSurfaceClick}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (clickTimeoutRef.current) {
              clearTimeout(clickTimeoutRef.current);
              clickTimeoutRef.current = null;
            }
            if (isMiniPlayer) {
              onToggleMiniPlayer?.();
            } else {
              toggleFullscreen();
            }
          }}
          onMouseMove={(e) => handleMouseMove(e)}
          onMouseEnter={() => {
            isHoveringControlsRef.current = false;
          }}
          className={`absolute inset-0 z-20 pointer-events-auto flex items-center justify-center select-none bg-black/0 transition-all ${
            !showControls && !isPartyInteracting ? 'cursor-none' : 'cursor-pointer'
          }`}
        >
          {/* Center Grand Play Icon (For native HTML5 stream when paused) */}
          {!isPlaying && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (clickTimeoutRef.current) {
                  clearTimeout(clickTimeoutRef.current);
                  clickTimeoutRef.current = null;
                }
                playClick();
                togglePlay();
              }}
              aria-label="Play"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/60 border border-brand-gold/40 flex items-center justify-center backdrop-blur-md hover:scale-110 hover:border-brand-gold hover:bg-black/80 transition-all shadow-2xl cursor-pointer"
            >
              <Play className="w-7 h-7 sm:w-8 sm:h-8 ml-1 fill-white" />
            </button>
          )}
        </div>
      )}

      {/* Center Play/Pause Ripple Pulse Animation (YouTube/Netflix/Apple TV-style seamless visual feedback) */}
      {!isEmbedStream && playPauseFeedback && (
        <div
          key={`play-pause-feedback-${playPauseFeedbackKey}`}
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-40 select-none overflow-hidden"
        >
          {/* Outward Radiating Aura Ripple */}
          <div className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-white/30 bg-white/5 backdrop-blur-sm animate-play-pause-aura pointer-events-none" />

          {/* Central Glassmorphic Feedback Badge */}
          <div className="relative w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-black/70 border border-white/20 ring-1 ring-white/10 flex items-center justify-center text-white backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.65)] animate-play-pause-badge pointer-events-none">
            {playPauseFeedback === 'play' ? (
              <Play className="w-8 h-8 sm:w-9 sm:h-9 ml-1 fill-white text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]" />
            ) : (
              <Pause className="w-8 h-8 sm:w-9 sm:h-9 fill-white text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]" />
            )}
          </div>
        </div>
      )}

      {/* Center Buffering Spinner */}
      {!isEmbedStream && isBuffering && isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-black/70 border border-white/10 backdrop-blur-md">
            <Loader2 className="w-8 h-8 text-brand-gold animate-spin" />
            <span className="text-xs font-mono text-slate-300 tracking-wider">BUFFERING</span>
          </div>
        </div>
      )}

      {/* Speed Selector Popup */}
      {showSpeedMenu && !isMiniPlayer && (
        <div className="absolute bottom-16 right-16 sm:right-28 z-30 w-36 rounded-xl bg-cinema-900/95 border border-white/[0.12] p-2 shadow-2xl backdrop-blur-2xl">
          <div className="text-[10px] font-sans tracking-wider uppercase text-slate-400 px-2 py-1 border-b border-white/[0.08] mb-1">
            {t('playbackSpeed')}
          </div>
          {[0.75, 1, 1.25, 1.5, 2].map((s) => (
            <button
              key={s}
              onClick={() => handleSpeedChange(s)}
              onMouseEnter={playHover}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                playbackRate === s
                  ? 'bg-[#0284C7] text-white font-bold'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <span>{s === 1 ? t('standardSpeed') : `${s}x`}</span>
              {playbackRate === s && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
          ))}
        </div>
      )}

      {/* Video Quality Selector Popup (Server 0 / HLS Stream) */}
      {showQualityMenu && !isMiniPlayer && (
        <div className="absolute bottom-16 right-20 sm:right-40 z-30 w-52 rounded-xl bg-cinema-900/95 border border-white/[0.12] p-2 shadow-2xl backdrop-blur-2xl animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="text-[10px] font-sans tracking-wider uppercase text-slate-400 px-2 py-1 border-b border-white/[0.08] mb-1 font-semibold flex items-center justify-between">
            <span>{language === 'en' ? 'Video Quality' : 'Kualitas Video'}</span>
            <span className="text-[9px] text-emerald-400 font-mono font-bold">HLS DIRECT</span>
          </div>
          <button
            onClick={() => handleQualityChange(-1)}
            onMouseEnter={playHover}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
              currentQualityIndex === -1
                ? 'bg-[#0284C7] text-white font-bold'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <div className="flex flex-col text-left">
              <span className="font-semibold">{language === 'en' ? 'Auto (Recommended)' : 'Auto (Otomatis)'}</span>
              {qualityLevels[0] && (
                <span className={`text-[10px] font-mono ${currentQualityIndex === -1 ? 'text-white/80' : 'text-slate-400'}`}>
                  {language === 'en' ? 'Max:' : 'Maks:'} {qualityLevels[0].label}
                </span>
              )}
            </div>
            {currentQualityIndex === -1 && <Check className="w-3.5 h-3.5 stroke-[3] ml-2 shrink-0" />}
          </button>
          {qualityLevels.map((lvl) => (
            <button
              key={lvl.index}
              onClick={() => handleQualityChange(lvl.index)}
              onMouseEnter={playHover}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                currentQualityIndex === lvl.index
                  ? 'bg-[#0284C7] text-white font-bold'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <div className="flex flex-col text-left">
                <span className="font-semibold">{lvl.label}</span>
                {lvl.resDetail && (
                  <span className={`text-[10px] font-mono ${currentQualityIndex === lvl.index ? 'text-white/80' : 'text-slate-400'}`}>
                    {lvl.resDetail}
                  </span>
                )}
              </div>
              {currentQualityIndex === lvl.index && <Check className="w-3.5 h-3.5 stroke-[3] ml-2 shrink-0" />}
            </button>
          ))}
          {qualityLevels.length <= 1 && (
            <div className="mt-1 pt-1.5 border-t border-white/[0.06] px-2 py-0.5 text-[10px] text-slate-400 leading-tight">
              {language === 'en'
                ? 'Source is streaming at highest available resolution.'
                : 'Sumber diputar pada resolusi maksimal yang tersedia.'}
            </div>
          )}
        </div>
      )}

      {/* Live Floating Watch Party Emoji Reactions Overlay */}
      <PartyReactionsOverlay />

      {/* Bottom Controls Bar (Only for native video player) */}
      {!isEmbedStream && !isMiniPlayer && (
        <div
          data-player-controls="true"
          onMouseEnter={handleControlsMouseEnter}
          onMouseLeave={handleControlsMouseLeave}
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-0 inset-x-0 px-3 py-2 sm:p-6 bg-gradient-to-t from-black/95 via-black/60 to-transparent flex flex-col gap-2 sm:gap-3 transition-all duration-300 z-30 ${
            showControls ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          {/* Progress / Scrubber Bar */}
          <div className="relative group/progress h-4 flex items-center cursor-pointer pointer-events-auto">
            {/* Background Track */}
            <div className="w-full h-1 rounded-full bg-white/20 group-hover/progress:h-1.5 transition-all" />

            {/* Buffer Gray Bar */}
            <div
              className="absolute top-1/2 -translate-y-1/2 left-0 h-1 rounded-full bg-white/30 pointer-events-none transition-all group-hover/progress:h-1.5"
              style={{ width: `${bufferPercent}%` }}
            />

            {/* Current Progress Red Bar */}
            <div
              className="absolute top-1/2 -translate-y-1/2 left-0 h-1 rounded-full bg-[#0284C7] shadow-glow-red pointer-events-none transition-all group-hover/progress:h-1.5"
              style={{ width: `${progressPercent}%` }}
            />

            {/* Custom Scrubber Thumb (Netflix-style, tracks red progress bar and scales on hover) */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 -ml-1.75 rounded-full bg-[#0284C7] shadow-glow-red scale-0 group-hover/progress:scale-100 transition-transform pointer-events-none z-10"
              style={{ left: `${progressPercent}%` }}
            />

            {/* Native Range Input (Transparent overlay for accessible interaction) */}
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Math.min(currentTime, safeDuration)}
              onChange={handleSeek}
              className="video-scrubber absolute inset-0 w-full h-full z-20 cursor-pointer opacity-0"
            />
          </div>

          {/* Buttons Row */}
          <div className="flex items-center justify-between gap-1 sm:gap-3 pointer-events-auto w-full min-w-0 overflow-x-clip">
            {/* Left Controls */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Previous Episode Button (Series Only) */}
              {media.type !== 'movie' && (
                <button
                  onClick={triggerPrevEpisode}
                  disabled={!prevEpisode}
                  onMouseEnter={playHover}
                  className={`p-1 sm:p-1.5 rounded-lg transition-all ${
                    prevEpisode
                      ? 'text-slate-300 hover:text-brand-champagne hover:scale-105 active:scale-95 cursor-pointer'
                      : 'text-slate-600 cursor-not-allowed opacity-30'
                  }`}
                  title={
                    prevEpisode
                      ? `${t('prevEpisode')}: S${prevEpisode.seasonNumber ?? 1}:E${prevEpisode.episodeNumber} - ${prevEpisode.title} (Shift + P)`
                      : t('noPrevEpisode')
                  }
                >
                  <SkipBack className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={togglePlay}
                onMouseEnter={playHover}
                className="p-1 sm:p-1.5 rounded-lg text-slate-200 hover:text-brand-champagne transition-all cursor-pointer"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>

              {/* Next Episode Button (Series Only) */}
              {media.type !== 'movie' && (
                <button
                  onClick={triggerNextEpisode}
                  disabled={!nextEpisode}
                  onMouseEnter={playHover}
                  className={`p-1 sm:p-1.5 rounded-lg transition-all ${
                    nextEpisode
                      ? 'text-slate-300 hover:text-brand-champagne hover:scale-105 active:scale-95 cursor-pointer'
                      : 'text-slate-600 cursor-not-allowed opacity-30'
                  }`}
                  title={
                    nextEpisode
                      ? `${t('nextEpisode')}: S${nextEpisode.seasonNumber ?? 1}:E${nextEpisode.episodeNumber} - ${getLocalizedEpisodeTitle(nextEpisode, language)} (Shift + N)`
                      : t('noNextEpisode')
                  }
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              )}

              {/* Auto-Next Episode Toggle (Series Only) */}
              {media.type !== 'movie' && (
                <button
                  onClick={toggleAutoNext}
                  onMouseEnter={playHover}
                  className={`px-2 py-1 rounded-md transition-all hidden sm:flex items-center gap-1.5 text-[10px] font-mono border cursor-pointer ${
                    isAutoNext
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 shadow-sm'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                  title={`${t('autoNextEpisodeTooltip')} (${isAutoNext ? 'ON' : 'OFF'})`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isAutoNext ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'}`} />
                  <span className="font-semibold">AUTO NEXT</span>
                </button>
              )}

              <button
                onClick={() => handleSkip(-10)}
                onMouseEnter={playHover}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-all hidden sm:flex items-center cursor-pointer"
                title={t('rewind10s')}
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                onClick={() => handleSkip(10)}
                onMouseEnter={playHover}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-all hidden sm:flex items-center cursor-pointer"
                title={t('forward10s')}
              >
                <RotateCw className="w-4 h-4" />
              </button>

            {/* Volume */}
            <div className="flex items-center gap-1 sm:gap-2 group/volume">
              <button
                onClick={toggleMute}
                onMouseEnter={playHover}
                className="p-1 sm:p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-all"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-brand-gold" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-12 sm:w-20 h-1 bg-white/20 rounded-lg accent-brand-gold cursor-pointer hidden group-hover/volume:inline-block transition-all"
              />

              {/* Quick Audio Boost Indicator / Button */}
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setIsAudioBoosterOpen(true);
                }}
                onMouseEnter={playHover}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                  audioBoost > 1.0 || isDialogueBoost
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white bg-white/5 border-white/10 hover:bg-white/10'
                }`}
                title={language === 'en' ? 'Audio Booster & Dialogue Clarity' : 'Penguat Suara (Booster) & Kejernihan Dialog'}
              >
                <Zap className={`w-3 h-3 ${audioBoost > 1.0 ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                <span>{audioBoost > 1.0 ? `${Math.round(audioBoost * 100)}%` : isDialogueBoost ? 'Clarity' : 'Boost'}</span>
              </button>
            </div>

            {/* Time Counter */}
            <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 font-light whitespace-nowrap shrink-0">
              <span className="text-slate-200">{formatTime(currentTime)}</span>
              <span className="hidden xs:inline">
                <span className="mx-0.5 text-slate-600">/</span>
                <span>{formatTime(duration)}</span>
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Video Quality Selector (Direct HLS / Server 0 or Native Video) */}
            {(isDirectHlsActive || qualityLevels.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setShowQualityMenu((prev) => !prev);
                  setShowSpeedMenu(false);
                  setIsSubtitleModalOpen(false);
                }}
                onMouseEnter={playHover}
                className={`px-1.5 py-1 rounded text-xs font-mono transition-all cursor-pointer flex items-center gap-1 ${
                  showQualityMenu
                    ? 'bg-[#0284C7] text-white shadow-glow-red font-bold'
                    : 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/10'
                }`}
                title={language === 'en' ? 'Video Quality' : 'Kualitas Video'}
              >
                <Sliders className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-gold flex-shrink-0" />
                <span className="text-[10px] sm:text-xs max-w-[42px] sm:max-w-none truncate">
                  {qualityDisplayLabel}
                </span>
              </button>
            )}

            {/* Subtitles & Closed Captions Button (OpenSubtitles & Local) */}
            {!isEmbedStream && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setIsSubtitleModalOpen((prev) => !prev);
                  setShowQualityMenu(false);
                  setShowSpeedMenu(false);
                }}
                onMouseEnter={playHover}
                className={`px-1.5 py-1 sm:p-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 border ${
                  activeSubtitleTrack || isSubtitleModalOpen
                    ? 'text-brand-gold bg-brand-gold/15 border-brand-gold/30 shadow-sm'
                    : 'text-slate-300 hover:text-white bg-white/5 border-white/10 hover:bg-white/10'
                }`}
                title={language === 'en' ? 'Subtitles / OpenSubtitles (C)' : 'Subtitle / OpenSubtitles (C)'}
              >
                <Subtitles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-gold flex-shrink-0" />
                <span className="text-[9px] sm:text-[10px] font-bold font-mono">
                  {activeSubtitleTrack ? activeSubtitleTrack.language.toUpperCase().slice(0, 2) : 'CC'}
                </span>
              </button>
            )}

            <button
              onClick={() => {
                playClick();
                setShowSpeedMenu((prev) => !prev);
                setShowQualityMenu(false);
                setIsSubtitleModalOpen(false);
              }}
              onMouseEnter={playHover}
              className="px-1.5 py-1 rounded text-[10px] sm:text-xs font-mono text-slate-300 hover:text-white transition-all cursor-pointer flex items-center bg-white/5 border border-white/10 sm:border-transparent sm:bg-transparent"
              title={t('playbackSpeed')}
            >
              {playbackRate === 1 ? '1x' : `${playbackRate}x`}
            </button>

            {/* Watch Party Button */}
            {onOpenWatchParty && (
              <div className="flex items-center">
                <WatchPartyButton onClick={onOpenWatchParty} variant="compact" />
              </div>
            )}

            {/* Floating Mini Player Button (Only on desktop screens) */}
            {onToggleMiniPlayer && !isFullscreen && (
              <button
                onClick={onToggleMiniPlayer}
                onMouseEnter={playHover}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer hidden sm:flex"
                title={t('miniPlayerTooltip')}
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            {/* Theater Mode Button (Only in normal player view) */}
            {!isFullscreen && (
              <button
                onClick={toggleTheaterMode}
                onMouseEnter={playHover}
                className={`p-1.5 rounded-lg transition-all hidden md:flex items-center justify-center cursor-pointer ${
                  isTheaterMode
                    ? 'text-brand-gold bg-brand-gold/20 shadow-glow-gold'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                title={isTheaterMode ? t('exitTheaterMode') : t('theaterMode')}
              >
                <div
                  className={`relative w-4 h-3 rounded-[3px] border transition-all flex items-center justify-center ${
                    isTheaterMode ? 'border-brand-gold bg-brand-gold/30' : 'border-current'
                  }`}
                >
                  {isTheaterMode && <div className="w-1.5 h-1 rounded-[1px] bg-brand-gold" />}
                </div>
              </button>
            )}

            {/* 🚀 Open in Full Tab Button — native video (Hidden on mobile since dedicated full tab button exists below) */}
            {fullTabUrl && (
              <a
                href={fullTabUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleOpenFullTab}
                onMouseEnter={playHover}
                className="p-1.5 rounded-lg transition-all cursor-pointer text-slate-400 hover:text-white hover:bg-white/10 hidden sm:flex no-underline"
                title={t('openInFullTabTooltip')}
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              onClick={toggleFullscreen}
              onMouseEnter={playHover}
              className={`p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer flex items-center justify-center flex-shrink-0 z-10 ${
                isFullscreen
                  ? 'bg-[#0284C7] hover:bg-[#0EA5E9] text-white px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full shadow-glow-red'
                  : 'text-white hover:text-brand-gold bg-white/15 hover:bg-white/25 border border-white/20'
              }`}
              title={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
              aria-label={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4 text-white stroke-[2.5]" />
                  <span className="hidden sm:inline font-sans text-xs font-semibold">{t('exitFullscreen')}</span>
                </>
              ) : (
                <Maximize2 className="w-4 h-4 text-white stroke-[2.5]" />
              )}
            </button>
          </div>
          </div>
        </div>
      )}

      {/* Floating Auto-Next Episode Prompt Card (Series Only) - Fully Responsive for Mobile, Tablet, & Desktop */}
      {showNextPrompt && nextEpisode && (
        isMiniPlayer ? (
          /* Mini Player Compact Layout */
          <div className="absolute bottom-2 right-2 p-3 max-w-[260px] z-[60] animate-in fade-in slide-in-from-bottom-2 duration-300 bg-cinema-950/95 border border-brand-gold/40 backdrop-blur-xl rounded-2xl shadow-2xl text-left pointer-events-auto ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-mono text-brand-champagne uppercase font-bold tracking-wider">
                  {t('nextEpisodeShort')}
                </span>
                <span className="text-xs font-semibold text-white truncate">
                  S{nextEpisode.seasonNumber ?? 1}:E{nextEpisode.episodeNumber}
                </span>
              </div>
              <button
                onClick={cancelNextCountdown}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-2 font-medium">
              <span>{t('autoNextEpisodePrompt')} <strong className="text-brand-gold font-mono">{nextCountdown}s</strong></span>
              <button
                onClick={toggleAutoNext}
                className="text-[10px] text-amber-300 font-mono px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 cursor-pointer"
              >
                {isAutoNext ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={triggerNextEpisode}
                className="flex-1 py-1.5 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{t('playNow')}</span>
              </button>
              <button
                onClick={cancelNextCountdown}
                className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-medium cursor-pointer"
              >
                {t('cancelAutoPlay')}
              </button>
            </div>
          </div>
        ) : (
          /* Responsive Layout for Mobile, Tablet, and Desktop */
          <div
            className="absolute z-[60] animate-in fade-in slide-in-from-bottom-5 duration-300 bg-cinema-950/95 border border-brand-gold/40 backdrop-blur-2xl rounded-2xl sm:rounded-3xl shadow-2xl shadow-black/90 text-left pointer-events-auto ring-1 ring-white/10 inset-x-3 sm:inset-x-auto bottom-20 sm:bottom-24 md:bottom-28 sm:right-6 md:right-8 lg:right-10 w-[calc(100%-24px)] sm:w-[420px] md:w-[460px] lg:w-[490px] p-3.5 sm:p-4 md:p-5"
          >
            {/* Header / Media Preview Row */}
            <div className="flex gap-3 sm:gap-4 items-start mb-3 sm:mb-3.5">
              {/* Episode Thumbnail Preview (if available) or Glowing Icon */}
              {!nextThumbError && nextEpisode.thumbnail ? (
                <div className="relative w-24 h-16 sm:w-28 sm:h-18 md:w-32 md:h-20 rounded-xl overflow-hidden flex-shrink-0 bg-cinema-900 border border-white/10 shadow-md">
                  <img
                    src={nextEpisode.thumbnail}
                    alt={getLocalizedEpisodeTitle(nextEpisode, language)}
                    className="w-full h-full object-cover"
                    loading="eager"
                    onError={() => setNextThumbError(true)}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent flex items-end p-1 sm:p-1.5">
                    <span className="text-[10px] sm:text-[11px] font-mono font-bold text-amber-300 bg-black/80 px-1.5 py-0.5 rounded backdrop-blur-sm border border-white/10">
                      S{nextEpisode.seasonNumber ?? 1}:E{nextEpisode.episodeNumber}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-2xl bg-brand-gold/20 border border-brand-gold/40 flex items-center justify-center text-brand-gold flex-shrink-0 shadow-glow-gold/25">
                  <SkipForward className="w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8" />
                </div>
              )}

              {/* Info & Title */}
              <div className="flex-1 min-w-0 pr-0.5">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] sm:text-xs font-mono font-bold tracking-wider uppercase text-brand-champagne bg-brand-gold/15 border border-brand-gold/30 px-2 py-0.5 rounded-md">
                      {t('nextEpisode')}
                    </span>
                    {(nextThumbError || !nextEpisode.thumbnail) && (
                      <span className="text-xs sm:text-sm font-mono font-bold text-amber-300">
                        S{nextEpisode.seasonNumber ?? 1}:E{nextEpisode.episodeNumber}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={cancelNextCountdown}
                    className="text-slate-400 hover:text-white p-1 sm:p-1.5 rounded-xl hover:bg-white/10 active:scale-95 transition-all cursor-pointer flex-shrink-0"
                    title={language === 'en' ? 'Close' : 'Tutup'}
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>

                {/* Episode Title */}
                <h4 className="text-sm sm:text-base md:text-lg font-bold text-white leading-snug line-clamp-2 mt-0.5">
                  {getLocalizedEpisodeTitle(nextEpisode, language)}
                </h4>

                {/* Synopsis preview (hidden on small mobile, visible on sm+) */}
                {nextEpisode.synopsis && (
                  <p className="text-xs text-slate-400 line-clamp-1 mt-1 hidden sm:block font-light">
                    {nextEpisode.synopsis}
                  </p>
                )}
              </div>
            </div>

            {/* Countdown Progress & Autoplay Status Row */}
            <div className="space-y-2 mb-3.5 sm:mb-4">
              <div className="flex items-center justify-between gap-2">
                {isAutoNext ? (
                  <p className="text-xs sm:text-sm text-slate-200 font-medium flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{t('autoNextEpisodePrompt')}</span>
                    <span className="font-mono text-brand-gold font-extrabold text-xs sm:text-sm px-2 py-0.5 rounded-lg bg-brand-gold/15 border border-brand-gold/30 shrink-0">
                      {nextCountdown}s
                    </span>
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-400 font-medium">
                    {language === 'en' ? 'Autoplay is paused' : 'Putar otomatis dijeda'}
                  </p>
                )}

                {/* Quick Toggle Auto: ON / OFF */}
                <button
                  onClick={toggleAutoNext}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-semibold border transition-all cursor-pointer shrink-0 ${
                    isAutoNext
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 shadow-sm shadow-amber-950/40'
                      : 'bg-white/5 text-slate-400 border-white/10 hover:text-slate-200'
                  }`}
                  title={t('autoNextEpisodeTooltip')}
                >
                  <span className={`w-2 h-2 rounded-full ${isAutoNext ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'}`} />
                  <span>Auto: {isAutoNext ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {/* Visual Animated Countdown Progress Bar */}
              {isAutoNext && (
                <div className="w-full h-1.5 sm:h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-brand-gold transition-all duration-1000 ease-linear rounded-full shadow-glow-gold"
                    style={{ width: `${Math.max(0, Math.min(100, (nextCountdown / 8) * 100))}%` }}
                  />
                </div>
              )}
            </div>

            {/* Action Buttons Row */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Play Now Primary Button */}
              <button
                onClick={triggerNextEpisode}
                className="flex-1 py-2.5 sm:py-3 px-4 sm:px-5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#4F46E5] hover:brightness-110 active:scale-95 text-white text-xs sm:text-sm md:text-base font-bold transition-all shadow-lg shadow-cyan-950/60 border border-cyan-400/40 flex items-center justify-center gap-2 cursor-pointer min-h-[42px] sm:min-h-[46px]"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current text-white flex-shrink-0" />
                <span>{t('playNow')}</span>
              </button>

              {/* Watch Credits Secondary Button */}
              <button
                onClick={cancelNextCountdown}
                className="py-2.5 sm:py-3 px-3.5 sm:px-4 rounded-xl sm:rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-slate-200 hover:text-white text-xs sm:text-sm md:text-base font-semibold border border-white/10 transition-colors cursor-pointer flex-shrink-0 min-h-[42px] sm:min-h-[46px]"
                title={language === 'en' ? 'Stay and watch the full end credits' : 'Tetap tonton kredit penutup hingga selesai'}
              >
                {language === 'en' ? 'Watch Credits' : 'Tonton Kredit'}
              </button>
            </div>
          </div>
        )
      )}

      {/* Report Issue Modal (Inside containerRef for fullscreen support) */}
      <ReportIssueModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        media={media}
        currentEpisode={currentEpisode}
        activeServer={activeServer}
        onSwitchServerPrompt={handleSmartFailover}
      />

      {/* Sleep Timer Modal (Inside containerRef for fullscreen support) */}
      <SleepTimerModal
        isOpen={isSleepTimerOpen}
        onClose={() => setIsSleepTimerOpen(false)}
        activeOption={sleepTimerOption}
        remainingSeconds={sleepRemaining}
        onSelectOption={handleSelectSleepTimer}
        hasEpisode={Boolean((media.seasons && media.seasons.length > 0) || currentEpisode || media.type !== 'movie')}
        isMovie={media.type === 'movie'}
      />

      {/* OpenSubtitles & Custom Subtitle In-Player Drawer (Inside containerRef for fullscreen support) */}
      <SubtitleModal
        isOpen={isSubtitleModalOpen}
        onClose={() => setIsSubtitleModalOpen(false)}
        tmdbId={media.tmdbId || (media.id && !isNaN(Number(media.id)) ? Number(media.id) : 0)}
        mediaType={media.type === 'movie' ? 'movie' : 'tv'}
        mediaTitle={media.title}
        season={currentEpisode?.seasonNumber || 1}
        episode={currentEpisode?.episodeNumber || 1}
        imdbId={directStreamMeta?.imdbId || (media as any).imdb_id}
        streamFileName={directStreamMeta?.fileName}
        episodeTitle={(currentEpisode as any)?.titleEn || currentEpisode?.title}
        activeTrack={activeSubtitleTrack}
        onSelectTrack={(track) => {
          setActiveSubtitleTrack(track);
          if (track) {
            if (theaterToastTimeoutRef.current) clearTimeout(theaterToastTimeoutRef.current);
            setTheaterToast(`Subtitle: ${track.label}`);
            theaterToastTimeoutRef.current = setTimeout(() => setTheaterToast(null), 2500);
          }
        }}
        onUpdateDelay={(delay) => {
          setActiveSubtitleTrack((prev) => prev ? { ...prev, delaySeconds: delay } : null);
        }}
        subtitleStyle={subtitleStyle}
        onUpdateStyle={(newStyle) => {
          setSubtitleStyle(newStyle);
          setStoredSubtitleStyle(newStyle);
        }}
        portalTarget={isFullscreen ? (containerRef.current ?? undefined) : undefined}
      />

      {/* Audio Booster & Dialogue Clarity Modal (Inside containerRef for fullscreen support) */}
      <AudioBoosterModal
        isOpen={isAudioBoosterOpen}
        onClose={() => setIsAudioBoosterOpen(false)}
        audioBoost={audioBoost}
        onAudioBoostChange={handleAudioBoostChange}
        isDialogueBoost={isDialogueBoost}
        onDialogueBoostChange={handleDialogueBoostChange}
        isEmbedStream={isEmbedStream}
        onMaxVolume={handleMaxVolume}
        activeServer={activeServer}
        availableServers={availableServers}
        onSelectServer={onSelectServer}
        videoSource={typeof videoSource === 'string' ? videoSource : undefined}
        mediaTitle={media.title}
      />
    </div>

    {/* Player Troubleshooting & Server Failover Helper Bar (Only in normal view to prevent HUD collision in Theater Mode, Fullscreen, & Mini Player) */}
    {!isTheaterMode && !isFullscreen && !isMiniPlayer && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-cinema-900/60 border border-white/[0.06] backdrop-blur-xl text-xs text-slate-300 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1 rounded-lg bg-brand-gold/15 text-brand-champagne flex-shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-brand-gold" />
          </span>
          <span className="font-light text-[11px] sm:text-xs">
            {t('serverTroubleshootingTip')}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
          {onOpenVpnNotice && (
            <button
              onClick={() => {
                playClick();
                onOpenVpnNotice();
              }}
              onMouseEnter={playHover}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-500/35 text-[11px] font-medium transition-all cursor-pointer shadow-sm hover:shadow-amber-500/10"
              title={language === 'en' ? 'Playback Troubleshooting: VPN & Cloudflare DNS' : 'Tips Pemutaran: VPN & DNS Cloudflare'}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span>{language === 'en' ? 'VPN / DNS Tips' : 'Tips VPN / DNS'}</span>
            </button>
          )}

          {/* Report Issue Button */}
          <button
            onClick={() => {
              playClick();
              setIsReportModalOpen(true);
            }}
            onMouseEnter={playHover}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600/15 hover:bg-red-600/30 text-red-300 hover:text-white border border-red-500/30 text-[11px] font-medium transition-all cursor-pointer shadow-sm hover:shadow-red-900/20"
            title={language === 'en' ? 'Report broken stream, audio or subtitle issue' : 'Laporkan masalah video, audio, atau subtitle'}
          >
            <Flag className="w-3.5 h-3.5 text-red-400" />
            <span>{language === 'en' ? 'Report Issue' : 'Lapor Masalah'}</span>
          </button>

          <button
            onClick={handleSmartFailover}
            disabled={isResolvingServer}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-gold/15 hover:bg-brand-gold text-brand-champagne hover:text-cinema-950 border border-brand-gold/30 text-[11px] font-medium transition-all cursor-pointer shadow-sm hover:shadow-glow-gold disabled:opacity-60"
            title={language === 'en' ? 'Auto-select verified working server' : 'Otomatis memilih server lancar & aktif'}
          >
            {isResolvingServer ? (
              <>
                <Loader2 className="w-3 h-3 text-brand-champagne animate-spin" />
                <span>{t('findingBestServer')}</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3 h-3" />
                <span>{t('switchServerIfError')}</span>
                <kbd className="hidden md:inline text-[9px] font-mono px-1 rounded bg-black/40 text-brand-champagne border border-white/10">S</kbd>
                <ChevronRight className="w-3 h-3 opacity-75" />
              </>
            )}
          </button>
        </div>
      </div>
    )}
  </div>
  );
};
