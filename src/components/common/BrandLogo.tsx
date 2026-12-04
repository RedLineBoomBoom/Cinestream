import React, { useId } from 'react';

interface NovaEmblemProps {
  className?: string;
  size?: number;
  withFrame?: boolean;
}

/**
 * Custom geometric Cinestream Nova emblem:
 * Deep cosmic obsidian badge framing a segmented orbital cinema "C" aperture,
 * luminous faceted prism core, and a 4-point Nova starburst.
 */
export const NovaEmblem: React.FC<NovaEmblemProps> = ({
  className = 'w-9 h-9',
  withFrame = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `novaBg-${uid}`;
  const ringId = `novaRing-${uid}`;
  const prismId = `novaPrism-${uid}`;
  const starId = `novaStar-${uid}`;
  const glowId = `novaGlow-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D152B" />
          <stop offset="55%" stopColor="#080D1B" />
          <stop offset="100%" stopColor="#050811" />
        </linearGradient>
        <radialGradient id={glowId} cx="68%" cy="28%" r="65%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.34" />
          <stop offset="48%" stopColor="#6366F1" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#050811" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ringId} x1="22" y1="24" x2="104" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="50%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient id={prismId} x1="48" y1="42" x2="88" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id={starId} x1="82" y1="16" x2="106" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F0FDFA" />
          <stop offset="60%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>

      {withFrame && (
        <>
          <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${bgId})`} />
          <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${glowId})`} />
          <rect
            x="5.5"
            y="5.5"
            width="117"
            height="117"
            rx="28.5"
            stroke={`url(#${ringId})`}
            strokeOpacity="0.42"
            strokeWidth="2.5"
          />
        </>
      )}

      {/* Orbital Cinema "C" Aperture */}
      <path
        d="M90.5 89.5C82.4 97.6 71.2 102.5 58.8 102.5C34.2 102.5 19.5 84.5 19.5 64C19.5 43.5 34.2 25.5 58.8 25.5C65.6 25.5 72.1 27.1 77.9 30.1"
        stroke={`url(#${ringId})`}
        strokeWidth="9.5"
        strokeLinecap="round"
      />

      {/* Subtle Outer Nova Orbit Arc */}
      <path
        d="M101 57C102.2 66.4 100.3 75.8 95.6 83.4"
        stroke="#67E8F9"
        strokeOpacity="0.45"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Faceted Play Prism Core */}
      <path
        d="M52 44.5C52 41.9 54.9 40.3 57.1 41.7L87.8 60.9C89.9 62.2 89.9 65.4 87.8 66.7L57.1 85.9C54.9 87.3 52 85.7 52 83.1V44.5Z"
        fill={`url(#${prismId})`}
      />

      {/* Inner Depth Facet */}
      <path
        d="M52 64L89 63.8L57.1 85.9C54.9 87.3 52 85.7 52 83.1V64Z"
        fill="#0284C7"
        fillOpacity="0.35"
      />

      {/* 4-Point Nova Starburst at Upper Orbital Node */}
      <path
        d="M94 16L97.6 27.4L109 31L97.6 34.6L94 46L90.4 34.6L79 31L90.4 27.4L94 16Z"
        fill={`url(#${starId})`}
      />
    </svg>
  );
};

interface BrandWordmarkProps {
  variant?: 'navbar' | 'footer' | 'hero';
  showSubtitle?: boolean;
  subtitle?: string;
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  variant = 'navbar',
  showSubtitle = true,
  subtitle = 'IMAX • AURORA NOVA',
}) => {
  const titleSizeClass =
    variant === 'navbar'
      ? 'text-lg sm:text-xl xl:text-2xl 2xl:text-[26px]'
      : variant === 'hero'
      ? 'text-4xl sm:text-6xl md:text-7xl lg:text-8xl'
      : 'text-lg';

  return (
    <div className="flex flex-col">
      <span
        className={`font-display font-black ${titleSizeClass} tracking-[0.05em] leading-none uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] whitespace-nowrap`}
      >
        <span className="bg-gradient-to-r from-slate-100 via-sky-100 to-cyan-200 bg-clip-text text-transparent">
          CINESTREAM
        </span>{' '}
        <span className="bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#818CF8] bg-clip-text text-transparent">
          NOVA
        </span>
      </span>
      {showSubtitle && (
        <span
          className={`${
            variant === 'navbar' ? 'hidden xl:inline-block tracking-[0.28em]' : 'tracking-[0.26em]'
          } text-[8px] font-mono font-semibold text-cyan-300/90 uppercase mt-0.5`}
        >
          {subtitle}
        </span>
      )}
    </div>
  );
};
