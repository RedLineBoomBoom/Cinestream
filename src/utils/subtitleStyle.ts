import React from 'react';

export type SubtitleFontSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type SubtitleTextColor = 'white' | 'yellow' | 'cyan' | 'green';
export type SubtitleFontFamily = 'sans' | 'serif' | 'mono' | 'display';
export type SubtitleBgStyle = 'semi-transparent' | 'solid' | 'outline' | 'none';

export interface SubtitleStyle {
  fontSize: SubtitleFontSize;
  fontScale?: number; // Zoom percentage from 70% to 260% (for 2K/4K high-res displays)
  textColor: SubtitleTextColor;
  fontFamily: SubtitleFontFamily;
  bgStyle: SubtitleBgStyle;
}

export function getPresetScale(size: SubtitleFontSize): number {
  switch (size) {
    case 'sm':
      return 75;
    case 'md':
      return 100;
    case 'lg':
      return 140;
    case 'xl':
      return 185;
    case '2xl':
      return 240;
    default:
      return 100;
  }
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  fontSize: 'md',
  fontScale: 100,
  textColor: 'white',
  fontFamily: 'sans',
  bgStyle: 'semi-transparent',
};

export function getStoredSubtitleStyle(): SubtitleStyle {
  try {
    const raw = localStorage.getItem('cinestream_subtitle_style');
    if (raw) {
      const parsed = JSON.parse(raw);
      const fontSize = parsed.fontSize || 'md';
      const fontScale = typeof parsed.fontScale === 'number' ? parsed.fontScale : getPresetScale(fontSize);
      return {
        ...DEFAULT_SUBTITLE_STYLE,
        ...parsed,
        fontSize,
        fontScale,
      };
    }
  } catch {}
  return DEFAULT_SUBTITLE_STYLE;
}

export function setStoredSubtitleStyle(style: SubtitleStyle): void {
  try {
    localStorage.setItem('cinestream_subtitle_style', JSON.stringify(style));
  } catch {}
}

/**
 * Returns dynamic CSS properties for subtitle font size that auto-scales proportionally
 * to the ACTUAL video player size (whether in Admin Inspector, Detail Modal, Mini Player, or Fullscreen).
 * Uses standard theatrical subtitle proportion (~2.7% of player width for 100% scale).
 */
export function getSubtitleFontSizeStyle(
  style: SubtitleStyle,
  isPreview = false,
  isMiniPlayer = false,
  playerWidth = 0,
): React.CSSProperties {
  const scale = (style.fontScale || getPresetScale(style.fontSize || 'md')) / 100;

  if (isPreview) {
    // Sized comfortably for the in-drawer preview box
    const previewScale = Math.min(scale, 1.45);
    return {
      fontSize: `${Math.round(15 * previewScale)}px`,
      lineHeight: 1.35,
    };
  }

  // 1. Proportional scaling relative to the physical video player container width (px)
  if (playerWidth > 0) {
    const baseProportion = isMiniPlayer ? 0.032 : 0.027;
    const computed = Math.round(playerWidth * baseProportion * scale);
    const minSize = isMiniPlayer ? 11 : 12;
    // Cap maximum font size at 6.5% of player width so it never covers the screen even at large zoom
    const maxSize = isMiniPlayer ? 28 : Math.max(minSize, Math.round(playerWidth * 0.065 * Math.min(scale, 2.0)));
    const clamped = Math.max(minSize, Math.min(computed, maxSize));

    return {
      fontSize: `${clamped}px`,
      lineHeight: 1.35,
    };
  }

  // 2. CSS Container Query units (cqw) with fallback
  // When playerWidth hasn't resolved yet via ResizeObserver, use 2.7cqw which scales
  // strictly according to the @container inline-size of the video player, NOT the viewport window!
  return {
    fontSize: `clamp(12px, calc(2.7cqw * ${scale}), calc(6.5cqw * ${scale}))`,
    lineHeight: 1.35,
  };
}

export function getSubtitleSizeClass(size: SubtitleFontSize): string {
  switch (size) {
    case 'sm':
      return 'text-sm sm:text-base md:text-lg 2xl:text-xl 3xl:text-2xl';
    case 'lg':
      return 'text-lg sm:text-xl md:text-2xl 2xl:text-3xl 3xl:text-4xl';
    case 'xl':
      return 'text-xl sm:text-2xl md:text-3xl 2xl:text-4xl 3xl:text-5xl';
    case '2xl':
      return 'text-2xl sm:text-3xl md:text-4xl 2xl:text-5xl 3xl:text-6xl 4xl:text-7xl';
    case 'md':
    default:
      return 'text-base sm:text-lg md:text-xl 2xl:text-2xl 3xl:text-3xl';
  }
}

export function getSubtitleColorClass(color: SubtitleTextColor): string {
  switch (color) {
    case 'yellow':
      return 'text-[#FFE500]';
    case 'cyan':
      return 'text-[#38BDF8]';
    case 'green':
      return 'text-[#4ADE80]';
    case 'white':
    default:
      return 'text-white';
  }
}

export function getSubtitleFontFamilyClass(family: SubtitleFontFamily): string {
  switch (family) {
    case 'serif':
      return 'font-serif';
    case 'mono':
      return 'font-mono';
    case 'display':
      return 'font-display uppercase tracking-wider';
    case 'sans':
    default:
      return 'font-sans';
  }
}

export function getSubtitleContainerBgClass(bg: SubtitleBgStyle): string {
  switch (bg) {
    case 'solid':
      return 'bg-black px-4 py-1.5 sm:px-6 sm:py-2.5 rounded-xl border border-black shadow-[0_8px_32px_rgba(0,0,0,0.95)]';
    case 'outline':
      return 'bg-transparent px-2 py-1 shadow-none';
    case 'none':
      return 'bg-transparent px-2 py-1 shadow-none';
    case 'semi-transparent':
    default:
      return 'bg-black/80 backdrop-blur-sm px-4 py-1.5 sm:px-6 sm:py-2.5 rounded-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.85)]';
  }
}

export function getSubtitleTextShadowClass(bg: SubtitleBgStyle): string {
  switch (bg) {
    case 'outline':
      return '[text-shadow:_0_2px_4px_#000,_0_0_8px_#000,_0_0_2px_#000,_-1px_-1px_0_#000,_1px_-1px_0_#000,_-1px_1px_0_#000,_1px_1px_0_#000]';
    case 'none':
      return 'drop-shadow-none';
    case 'solid':
    case 'semi-transparent':
    default:
      return 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]';
  }
}
