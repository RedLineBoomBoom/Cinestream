import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Subtitles,
  Upload,
  Check,
  X,
  Sliders,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import {
  searchUnifiedSubtitles,
  downloadPublicSubtitleAsVtt,
  downloadOpenSubtitleAsVtt,
  type OpenSubtitleItem,
} from '../../services/opensubtitles';
import {
  type SubtitleStyle,
  DEFAULT_SUBTITLE_STYLE,
  getPresetScale,
  type SubtitleFontSize,
  type SubtitleTextColor,
  type SubtitleBgStyle,
  type SubtitleFontFamily,
} from '../../utils/subtitleStyle';
import { createSubtitleBlobUrl } from '../../utils/srtToVtt';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';

export interface ActiveSubtitleTrack {
  id: string;
  label: string;
  language: string;
  src: string;
  delaySeconds: number;
}

interface SubtitleModalProps {
  isOpen: boolean;
  onClose: () => void;
  tmdbId: number | string;
  mediaType?: 'movie' | 'tv' | 'series';
  mediaTitle?: string;
  season?: number;
  episode?: number;
  activeTrack: ActiveSubtitleTrack | null;
  onSelectTrack: (track: ActiveSubtitleTrack | null) => void;
  onUpdateDelay: (delay: number) => void;
  subtitleStyle?: SubtitleStyle;
  onUpdateStyle?: (style: SubtitleStyle) => void;
  portalTarget?: HTMLElement | null;
}

export const SubtitleModal: React.FC<SubtitleModalProps> = ({
  isOpen,
  onClose,
  tmdbId,
  mediaType = 'movie',
  season = 1,
  episode = 1,
  activeTrack,
  onSelectTrack,
  onUpdateDelay,
  subtitleStyle = DEFAULT_SUBTITLE_STYLE,
  onUpdateStyle,
  portalTarget,
}) => {
  const { language } = useLanguage();
  const { playClick } = useSound();

  const [activeTab, setActiveTab] = useState<'languages' | 'style'>('languages');
  const [subtitles, setSubtitles] = useState<OpenSubtitleItem[]>([]);
  const [isLoadingSubs, setIsLoadingSubs] = useState(false);
  const [subsError, setSubsError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | number | null>(null);
  const [expandedLang, setExpandedLang] = useState<string | null>(null);
  const [subtitleDelay, setSubtitleDelay] = useState<number>(activeTrack?.delaySeconds || 0);

  const currentStyle = subtitleStyle || DEFAULT_SUBTITLE_STYLE;

  // Load subtitles when popover opens
  useEffect(() => {
    if (!isOpen || !tmdbId) return;

    let isMounted = true;
    setIsLoadingSubs(true);
    setSubsError(null);

    searchUnifiedSubtitles({
      tmdbId,
      type: mediaType,
      season,
      episode,
      languages: ['id', 'en', 'ms', 'ar', 'es'],
    })
      .then((res) => {
        if (!isMounted) return;
        if (res.success) {
          setSubtitles(res.subtitles);
        } else {
          setSubsError(res.error || 'Gagal mencari subtitle');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setSubsError(err?.message || 'Error fetching subtitles');
      })
      .finally(() => {
        if (isMounted) setIsLoadingSubs(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, tmdbId, mediaType, season, episode]);

/**
 * Calculates a match score for a subtitle based on stream quality (FHD/WEB-DL/BluRay)
 * and penalizes CAM/TS rips so the best synced subtitle is always ranked first.
 */
function scoreSubtitle(sub: OpenSubtitleItem): number {
  const text = (sub.release || '').toLowerCase();
  let score = 100;

  // Digital / WEB-DL / BluRay match (highest priority for our direct stream)
  if (text.includes('web-dl') || text.includes('webrip') || text.includes('web.dl') || text.includes('web dl')) score += 100;
  if (text.includes('bluray') || text.includes('bdrip') || text.includes('brrip')) score += 95;
  if (text.includes('1080p')) score += 70;
  if (text.includes('2160p') || text.includes('4k')) score += 65;
  if (text.includes('720p')) score += 40;
  if (text.includes('amzn') || text.includes('nf') || text.includes('dsnp') || text.includes('hmax') || text.includes('atvp')) score += 45;
  if (text.includes('repack') || text.includes('proper')) score += 35;

  // Heavy penalty for CAM / Telesync / Theater recordings (wrong FPS / desynced timing)
  if (text.includes('cam') || text.includes('hdcam') || text.includes('camrip')) score -= 300;
  if (text.includes('telesync') || text.includes('tsrip') || text.includes('tsr') || text.includes('hdts') || text.includes('hd-ts')) score -= 250;
  if (text.includes('720p.hdc') || text.includes('1080p.hdc') || text.includes('.hdc.')) score -= 300;

  // Community Rating bonus (0 - 10)
  if (sub.rating && sub.rating > 0) {
    score += sub.rating * 10;
  }

  // Popularity / Download count bonus
  if (sub.downloads && sub.downloads > 0) {
    score += Math.min(Math.log10(sub.downloads) * 15, 60);
  }

  return score;
}

/**
 * Returns a friendly tag badge for the subtitle release
 */
function getSubtitleQualityBadge(release: string, lang = 'id'): { label: string; isBest: boolean; isWarning: boolean } {
  const text = release.toLowerCase();
  if (text.includes('cam') || text.includes('hdcam') || text.includes('telesync') || text.includes('tsr') || text.includes('hdts') || text.includes('hdc')) {
    return { label: lang === 'en' ? 'CAM/TS (Different Sync)' : 'CAM/TS (Sync Berbeda)', isBest: false, isWarning: true };
  }
  if (text.includes('web-dl') || text.includes('webrip') || text.includes('web.dl') || text.includes('1080p')) {
    return { label: lang === 'en' ? '1080p WEB-DL (Best Match)' : '1080p WEB-DL (Paling Cocok)', isBest: true, isWarning: false };
  }
  if (text.includes('bluray') || text.includes('bdrip') || text.includes('brrip')) {
    return { label: 'BluRay / Remux', isBest: true, isWarning: false };
  }
  if (text.includes('720p')) {
    return { label: '720p Digital', isBest: false, isWarning: false };
  }
  return { label: lang === 'en' ? 'Standard Digital' : 'Standar Digital', isBest: false, isWarning: false };
}

  // Group and sort subtitles by best quality and sync match
  const groupedLanguages = useMemo(() => {
    const map = new Map<
      string,
      {
        language: string;
        languageName: string;
        flag: string;
        bestItem: OpenSubtitleItem;
        items: OpenSubtitleItem[];
      }
    >();

    for (const item of subtitles) {
      const rawLang = (item.language || 'unknown').toLowerCase();
      const langKey = rawLang.startsWith('id') || rawLang === 'ind' ? 'id' : rawLang.startsWith('en') ? 'en' : rawLang;

      const flag =
        langKey === 'id' ? '🇮🇩' : langKey === 'en' ? '🇬🇧' : langKey === 'ms' ? '🇲🇾' : langKey === 'ar' ? '🇸🇦' : langKey === 'es' ? '🇪🇸' : '🌐';

      const displayName =
        langKey === 'id'
          ? (language === 'en' ? 'Indonesian' : 'Bahasa Indonesia')
          : langKey === 'en'
          ? 'English'
          : langKey === 'ms'
          ? (language === 'en' ? 'Malay' : 'Bahasa Melayu')
          : langKey === 'ar'
          ? (language === 'en' ? 'Arabic' : 'Arab')
          : langKey === 'es'
          ? (language === 'en' ? 'Spanish' : 'Spanyol')
          : item.languageName || langKey.toUpperCase();

      const existing = map.get(langKey);
      if (!existing) {
        map.set(langKey, {
          language: langKey,
          languageName: displayName,
          flag,
          bestItem: item,
          items: [item],
        });
      } else {
        existing.items.push(item);
      }
    }

    // Sort items inside each language so #1 is ALWAYS the best quality match (1080p WEB-DL)
    for (const group of map.values()) {
      group.items.sort((a, b) => scoreSubtitle(b) - scoreSubtitle(a));
      group.bestItem = group.items[0];
    }

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (a.language === 'id') return -1;
      if (b.language === 'id') return 1;
      if (a.language === 'en') return -1;
      if (b.language === 'en') return 1;
      return a.languageName.localeCompare(b.languageName);
    });

    return list;
  }, [subtitles, language]);

  const handleDownloadAndApply = async (sub: OpenSubtitleItem, langLabel?: string) => {
    playClick();
    setDownloadingId(sub.fileId);
    try {
      let res: { success: boolean; blobUrl?: string; error?: string };
      if (sub.downloadUrl) {
        res = await downloadPublicSubtitleAsVtt(sub.downloadUrl);
      } else {
        res = await downloadOpenSubtitleAsVtt(sub.fileId);
      }

      if (res.success && res.blobUrl) {
        onSelectTrack({
          id: `sub-${sub.fileId}`,
          label: langLabel || sub.languageName || 'Subtitle',
          language: sub.language,
          src: res.blobUrl,
          delaySeconds: subtitleDelay,
        });
        onClose(); // Automatically close menu on selection like standard embed players
      }
    } catch (err: any) {
      console.warn('Subtitle download error:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    playClick();
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const blobUrl = createSubtitleBlobUrl(content);
        const fileName = file.name.replace(/\.(srt|vtt)$/i, '');
        onSelectTrack({
          id: `custom-file-${Date.now()}`,
          label: `${fileName.slice(0, 24)}`,
          language: 'id',
          src: blobUrl,
          delaySeconds: subtitleDelay,
        });
        onClose();
      }
    };
    reader.readAsText(file);
  };

  const adjustDelay = (delta: number) => {
    playClick();
    const next = Math.round((subtitleDelay + delta) * 10) / 10;
    setSubtitleDelay(next);
    onUpdateDelay(next);
  };

  const handleUpdateStyle = (partial: Partial<SubtitleStyle>) => {
    playClick();
    const updated = { ...currentStyle, ...partial };
    onUpdateStyle?.(updated);
  };

  if (!isOpen) return null;

  const content = (
    <div
      data-subtitle-panel="true"
      className="absolute inset-0 z-50 pointer-events-none"
    >
      {/* Invisible backdrop to dismiss on click outside without dimming the movie */}
      <div
        className="absolute inset-0 pointer-events-auto"
        onClick={onClose}
      />

      {/* Embed-Player Style Compact Popover Menu (Right above the CC button) */}
      <div
        className="absolute bottom-14 sm:bottom-20 left-2 right-2 sm:left-auto sm:right-16 md:right-20 z-50 sm:w-80 max-h-[75dvh] sm:max-h-[460px] bg-cinema-950/95 border border-white/[0.16] backdrop-blur-2xl rounded-2xl shadow-[0_16px_40px_rgba(0,0,0,0.9)] flex flex-col text-slate-200 pointer-events-auto animate-in fade-in zoom-in-95 duration-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08] bg-black/40 shrink-0">
          <div className="flex items-center gap-2">
            {activeTab === 'style' ? (
              <button
                onClick={() => { playClick(); setActiveTab('languages'); }}
                className="p-1 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                title={language === 'en' ? 'Back' : 'Kembali'}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Subtitles className="w-4 h-4 text-brand-gold" />
            )}
            <span className="text-xs font-semibold text-white tracking-wide">
              {activeTab === 'languages'
                ? language === 'en' ? 'Subtitles' : 'Subtitle'
                : language === 'en' ? 'Subtitle Appearance' : 'Gaya & Ukuran'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => { playClick(); setActiveTab((prev) => (prev === 'languages' ? 'style' : 'languages')); }}
              className={`p-1.5 rounded-lg text-xs transition-colors flex items-center gap-1 ${
                activeTab === 'style'
                  ? 'bg-brand-gold/20 text-brand-gold font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title={activeTab === 'style' ? (language === 'en' ? 'Language Options' : 'Pilihan Bahasa') : (language === 'en' ? 'Style Settings' : 'Pengaturan Gaya')}
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              title={language === 'en' ? 'Close' : 'Tutup'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab 1: Clean Language List (Embed Player Style) */}
        {activeTab === 'languages' && (
          <div className="flex-1 overflow-y-auto no-scrollbar py-1">
            {/* Option: Turn Off Subtitles */}
            <button
              onClick={() => {
                playClick();
                onSelectTrack(null);
                onClose();
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2 text-xs transition-all ${
                !activeTrack
                  ? 'bg-white/10 text-brand-gold font-semibold'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>{language === 'en' ? 'Off' : 'Matikan Subtitle'}</span>
              {!activeTrack && <Check className="w-3.5 h-3.5 text-brand-gold stroke-[3]" />}
            </button>

            <div className="h-[1px] bg-white/[0.06] my-1 mx-3" />

            {/* Loading state */}
            {isLoadingSubs && (
              <div className="flex items-center justify-center py-6 gap-2 text-xs text-slate-400">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-gold" />
                <span>{language === 'en' ? 'Finding subtitles...' : 'Mencari subtitle...'}</span>
              </div>
            )}

            {/* Error or No Subtitles state */}
            {!isLoadingSubs && subsError && groupedLanguages.length === 0 && (
              <div className="px-3.5 py-4 text-center">
                <p className="text-xs text-slate-400 mb-2">
                  {language === 'en' ? 'No online subtitles found.' : 'Subtitle online tidak ditemukan.'}
                </p>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload .SRT / .VTT</span>
                  <input type="file" accept=".srt,.vtt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            )}

            {/* Clean Grouped Languages List */}
            {!isLoadingSubs &&
              groupedLanguages.map((group) => {
                const isThisLangActive = Boolean(
                  activeTrack && (activeTrack.language === group.language || activeTrack.label.includes(group.languageName))
                );
                const isDownloading = downloadingId === group.bestItem.fileId;
                const isExpanded = expandedLang === group.language;

                return (
                  <div key={group.language} className="border-b border-white/[0.04] last:border-none">
                    <div
                      className={`flex items-center justify-between px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                        isThisLangActive
                          ? 'bg-brand-gold/15 text-white font-medium'
                          : 'text-slate-200 hover:bg-white/5'
                      }`}
                      onClick={() => handleDownloadAndApply(group.bestItem, group.languageName)}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-sm">{group.flag}</span>
                        <span className="truncate">{group.languageName}</span>
                        {group.items.length > 1 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/10 text-slate-400 font-mono">
                            {group.items.length}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {isDownloading ? (
                          <RefreshCw className="w-3.5 h-3.5 text-brand-gold animate-spin" />
                        ) : isThisLangActive ? (
                          <Check className="w-3.5 h-3.5 text-brand-gold stroke-[3]" />
                        ) : null}

                        {group.items.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              playClick();
                              setExpandedLang(isExpanded ? null : group.language);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                            title={language === 'en' ? 'Select other version' : 'Pilih versi lain'}
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Sub-releases accordion sorted by best quality match */}
                    {isExpanded && (
                      <div className="bg-black/50 px-2 py-1.5 space-y-1 border-t border-white/[0.04]">
                        {group.items.slice(0, 8).map((subItem, idx) => {
                          const badge = getSubtitleQualityBadge(subItem.release || '', language);
                          const isSubItemActive = activeTrack?.id === `sub-${subItem.fileId}`;
                          const isDownloadingThis = downloadingId === subItem.fileId;

                          return (
                            <button
                              key={subItem.fileId}
                              onClick={() => handleDownloadAndApply(subItem, group.languageName)}
                              className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] transition-all flex items-center justify-between gap-2 ${
                                isSubItemActive
                                  ? 'bg-brand-gold/20 text-white font-medium border border-brand-gold/40'
                                  : 'text-slate-300 hover:text-white hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                {idx === 0 && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-brand-gold/20 text-brand-gold border border-brand-gold/30 shrink-0">
                                    {language === 'en' ? '⭐ Best' : '⭐ Terbaik'}
                                  </span>
                                )}
                                <span className="truncate">
                                  {subItem.release ? subItem.release.slice(0, 32) : (language === 'en' ? 'Alternative Subtitle' : 'Versi Subtitle Alternatif')}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {badge.isWarning ? (
                                  <span className="px-1 py-0.2 rounded text-[8px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                    CAM/TS
                                  </span>
                                ) : badge.isBest ? (
                                  <span className="px-1 py-0.2 rounded text-[8px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    FHD
                                  </span>
                                ) : null}

                                {isDownloadingThis ? (
                                  <RefreshCw className="w-3 h-3 text-brand-gold animate-spin" />
                                ) : isSubItemActive ? (
                                  <Check className="w-3 h-3 text-brand-gold stroke-[3]" />
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Quick Upload Action */}
            <div className="px-3.5 pt-2 pb-1.5 border-t border-white/[0.08] mt-1 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-brand-gold cursor-pointer transition-colors py-0.5">
                <Upload className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'Upload Custom File (.srt/.vtt)' : 'Upload File Sendiri (.srt/.vtt)'}</span>
                <input type="file" accept=".srt,.vtt" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>
        )}

        {/* Tab 2: Clean Style & Timing Adjustments */}
        {activeTab === 'style' && (
          <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-3.5 text-xs">
            {/* Font Size Preset */}
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                {language === 'en' ? 'Font Size' : 'Ukuran Font'}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['sm', 'md', 'lg', 'xl'] as SubtitleFontSize[]).map((size) => {
                  const label = size === 'sm' ? (language === 'en' ? 'Small' : 'Kecil') : size === 'md' ? 'Normal' : size === 'lg' ? (language === 'en' ? 'Large' : 'Besar') : '2K/4K';
                  const isSelected = currentStyle.fontSize === size;
                  return (
                    <button
                      key={size}
                      onClick={() => handleUpdateStyle({ fontSize: size, fontScale: getPresetScale(size) })}
                      className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
                        isSelected
                          ? 'bg-brand-gold text-white font-bold shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Family (Pemilihan Font) */}
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                {language === 'en' ? 'Font Family' : 'Jenis Font'}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'sans', label: 'Sans', fontClass: 'font-sans' },
                  { id: 'serif', label: 'Serif', fontClass: 'font-serif' },
                  { id: 'mono', label: 'Mono', fontClass: 'font-mono' },
                  { id: 'display', label: 'Display', fontClass: 'font-display uppercase tracking-wider' },
                ].map((f) => {
                  const isSelected = currentStyle.fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      onClick={() => handleUpdateStyle({ fontFamily: f.id as SubtitleFontFamily })}
                      className={`py-1.5 px-2 rounded-lg text-xs transition-all ${f.fontClass} ${
                        isSelected
                          ? 'bg-brand-gold text-white font-bold shadow-sm'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtitle Text Color */}
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                {language === 'en' ? 'Text Color' : 'Warna Teks'}
              </span>
              <div className="flex items-center gap-2">
                {[
                  { id: 'white', label: language === 'en' ? 'White' : 'Putih', color: '#FFFFFF' },
                  { id: 'yellow', label: language === 'en' ? 'Yellow' : 'Kuning', color: '#FFE500' },
                  { id: 'cyan', label: 'Cyan', color: '#38BDF8' },
                  { id: 'green', label: language === 'en' ? 'Green' : 'Hijau', color: '#4ADE80' },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleUpdateStyle({ textColor: c.id as SubtitleTextColor })}
                    className={`flex-1 py-1 rounded-lg border text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 ${
                      currentStyle.textColor === c.id
                        ? 'border-brand-gold bg-white/10 text-white font-bold'
                        : 'border-white/10 hover:border-white/20 text-slate-300'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Subtitle Background / Shadow Style */}
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                {language === 'en' ? 'Background Style' : 'Latar / Bayangan'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'none', label: language === 'en' ? 'Transparent' : 'Transparan' },
                  { id: 'semi-transparent', label: language === 'en' ? 'Semi-Dark' : 'Semi-Gelap' },
                  { id: 'outline', label: language === 'en' ? 'Thick Outline' : 'Outline Tebal' },
                ].map((bg) => (
                  <button
                    key={bg.id}
                    onClick={() => handleUpdateStyle({ bgStyle: bg.id as SubtitleBgStyle })}
                    className={`py-1 px-1.5 rounded-lg border text-[11px] transition-all truncate text-center ${
                      currentStyle.bgStyle === bg.id
                        ? 'border-brand-gold bg-brand-gold/15 text-white font-semibold'
                        : 'border-white/10 hover:border-white/20 text-slate-300'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Timing Offset (Delay) */}
            <div className="pt-2 border-t border-white/[0.08]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{language === 'en' ? 'Sync Offset' : 'Sinkronisasi Waktu'}</span>
                </span>
                <span className="font-mono text-xs font-semibold text-brand-gold">
                  {subtitleDelay > 0 ? `+${subtitleDelay.toFixed(1)}s` : `${subtitleDelay.toFixed(1)}s`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => adjustDelay(-0.5)}
                  className="flex-1 py-1 rounded bg-white/5 hover:bg-white/10 text-xs font-mono transition-colors"
                >
                  -0.5s
                </button>
                <button
                  onClick={() => { playClick(); setSubtitleDelay(0); onUpdateDelay(0); }}
                  className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-400 hover:text-white transition-colors"
                >
                  Reset
                </button>
                <button
                  onClick={() => adjustDelay(0.5)}
                  className="flex-1 py-1 rounded bg-white/5 hover:bg-white/10 text-xs font-mono transition-colors"
                >
                  +0.5s
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (portalTarget) {
    return createPortal(content, portalTarget);
  }
  return content;
};
