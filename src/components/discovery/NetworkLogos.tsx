import React from 'react';

interface NetworkLogoProps {
  networkId: string;
  className?: string;
}

/**
 * Monochrome crisp vector brand marks & wordmarks matching the Networks discovery grid.
 * Uses currentColor so parent tiles can smoothly transition brightness / brand accent on hover.
 */
export const NetworkLogo: React.FC<NetworkLogoProps> = ({ networkId, className = 'h-7 w-auto' }) => {
  switch (networkId) {
    case 'netflix':
      return (
        <svg viewBox="0 0 120 34" fill="currentColor" className={className} aria-label="Netflix">
          <text
            x="60"
            y="25"
            textAnchor="middle"
            fontFamily="Impact, 'Bebas Neue', 'Arial Black', sans-serif"
            fontSize="26"
            letterSpacing="2.2"
          >
            NETFLIX
          </text>
        </svg>
      );

    case 'hbo':
      return (
        <svg viewBox="0 0 110 38" fill="currentColor" className={className} aria-label="HBO">
          <text
            x="55"
            y="18"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="16"
            letterSpacing="1.2"
          >
            HBO
          </text>
          <text
            x="55"
            y="33"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="700"
            fontSize="12"
            letterSpacing="1"
            opacity="0.85"
          >
            max
          </text>
        </svg>
      );

    case 'prime-video':
      return (
        <svg viewBox="0 0 130 38" fill="currentColor" className={className} aria-label="Prime Video">
          <text
            x="65"
            y="20"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="700"
            fontSize="14.5"
            letterSpacing="-0.2"
          >
            prime video
          </text>
          <path
            d="M36 26 Q65 36 92 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d="M89 24 L94 26 L90 30" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'disney-plus':
      return (
        <svg viewBox="0 0 120 36" fill="currentColor" className={className} aria-label="Disney+">
          <path
            d="M28 11 C48 2 76 3 92 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
          <text
            x="56"
            y="27"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontStyle="italic"
            fontSize="20"
          >
            Disney
          </text>
          <path d="M95 15 V25 M90 20 H100" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'apple-tv':
      return (
        <svg viewBox="0 0 110 34" fill="currentColor" className={className} aria-label="Apple TV+">
          <g transform="translate(22, 6)">
            <path d="M12.6 5.4 C13.5 4.3 14.1 2.8 13.9 1.2 C12.6 1.3 11 2.1 10.1 3.2 C9.3 4.2 8.6 5.7 8.8 7.2 C10.3 7.3 11.8 6.5 12.6 5.4 Z" />
            <path d="M14.1 7.6 C12 7.5 10.2 8.8 9.2 8.8 C8.1 8.8 6.6 7.7 4.9 7.7 C2.7 7.8 0.7 9 0 11.1 C-1.6 14.1 -0.4 18.7 1.1 21 C1.9 22.1 2.8 23.4 4.1 23.3 C5.3 23.3 5.8 22.5 7.3 22.5 C8.8 22.5 9.2 23.3 10.5 23.3 C11.8 23.3 12.6 22.1 13.4 21 C14.3 19.7 14.6 18.4 14.7 18.3 C14.6 18.2 12.1 17.3 12.1 14.3 C12.1 11.8 14.1 10.6 14.2 10.5 C13.1 8.8 11.3 8.6 10.7 8.5 Z" transform="translate(0, 0) scale(0.92)" />
          </g>
          <text
            x="64"
            y="26"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="700"
            fontSize="22"
            letterSpacing="-0.5"
          >
            tv+
          </text>
        </svg>
      );

    case 'tencent-video':
      return (
        <svg viewBox="0 0 150 34" fill="currentColor" className={className} aria-label="Tencent Video">
          <text
            x="75"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="17"
            letterSpacing="-0.3"
          >
            Tencent Video
          </text>
        </svg>
      );

    case 'tvn':
      return (
        <svg viewBox="0 0 90 34" fill="currentColor" className={className} aria-label="tvN">
          <text
            x="45"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="24"
            letterSpacing="-0.8"
          >
            tvN
          </text>
        </svg>
      );

    case 'iqiyi':
      return (
        <svg viewBox="0 0 100 34" fill="currentColor" className={className} aria-label="iQIYI">
          <text
            x="50"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="22"
            letterSpacing="0.5"
          >
            iQIYI
          </text>
        </svg>
      );

    case 'sbs':
      return (
        <svg viewBox="0 0 90 34" fill="currentColor" className={className} aria-label="SBS">
          <text
            x="45"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="23"
            letterSpacing="1"
          >
            SBS
          </text>
        </svg>
      );

    case 'mbc':
      return (
        <svg viewBox="0 0 90 34" fill="currentColor" className={className} aria-label="MBC">
          <text
            x="45"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="23"
            letterSpacing="0.8"
          >
            MBC
          </text>
        </svg>
      );

    case 'tv-tokyo':
      return (
        <svg viewBox="0 0 120 34" fill="currentColor" className={className} aria-label="TV Tokyo">
          <text
            x="60"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="19"
            letterSpacing="-0.2"
          >
            TV Tokyo
          </text>
        </svg>
      );

    case 'kbs':
      return (
        <svg viewBox="0 0 90 34" fill="currentColor" className={className} aria-label="KBS">
          <text
            x="45"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="23"
            letterSpacing="0.8"
          >
            KBS
          </text>
        </svg>
      );

    case 'jtbc':
      return (
        <svg viewBox="0 0 95 34" fill="currentColor" className={className} aria-label="JTBC">
          <text
            x="47.5"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="22"
            letterSpacing="0.8"
          >
            JTBC
          </text>
        </svg>
      );

    case 'fuji-tv':
      return (
        <svg viewBox="0 0 110 34" fill="currentColor" className={className} aria-label="Fuji TV">
          <text
            x="55"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="20"
            letterSpacing="-0.2"
          >
            Fuji TV
          </text>
        </svg>
      );

    case 'youku':
      return (
        <svg viewBox="0 0 100 34" fill="currentColor" className={className} aria-label="Youku">
          <text
            x="50"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="20"
            letterSpacing="-0.3"
          >
            Youku
          </text>
        </svg>
      );

    case 'nbc':
      return (
        <svg viewBox="0 0 80 42" fill="currentColor" className={className} aria-label="NBC">
          <g transform="translate(40, 29)">
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(-70)" />
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(-42)" />
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(-14)" />
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(14)" />
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(42)" />
            <ellipse cx="0" cy="-16" rx="3.2" ry="9" transform="rotate(70)" />
          </g>
        </svg>
      );

    case 'tving':
      return (
        <svg viewBox="0 0 100 34" fill="currentColor" className={className} aria-label="TVING">
          <text
            x="50"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="20"
            letterSpacing="0.8"
          >
            TVING
          </text>
        </svg>
      );

    case 'paramount-plus':
      return (
        <svg viewBox="0 0 90 42" fill="currentColor" className={className} aria-label="Paramount+">
          <path d="M45 12 L27 34 H63 Z" opacity="0.85" />
          <path d="M45 16 L36 34 H54 Z" fill="#0d0f14" opacity="0.65" />
          <circle cx="45" cy="6" r="1.4" />
          <circle cx="37" cy="8" r="1.4" />
          <circle cx="53" cy="8" r="1.4" />
          <circle cx="30" cy="12" r="1.4" />
          <circle cx="60" cy="12" r="1.4" />
          <circle cx="25" cy="18" r="1.4" />
          <circle cx="65" cy="18" r="1.4" />
        </svg>
      );

    case 'mango-tv':
      return (
        <svg viewBox="0 0 120 34" fill="currentColor" className={className} aria-label="Mango TV">
          <text
            x="60"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="18"
            letterSpacing="-0.2"
          >
            Mango TV
          </text>
        </svg>
      );

    case 'bbc':
      return (
        <svg viewBox="0 0 120 36" fill="currentColor" className={className} aria-label="BBC">
          <rect x="12" y="5" width="28" height="26" rx="2" />
          <rect x="46" y="5" width="28" height="26" rx="2" />
          <rect x="80" y="5" width="28" height="26" rx="2" />
          <text x="26" y="25" textAnchor="middle" fill="#0d0f14" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="20">B</text>
          <text x="60" y="25" textAnchor="middle" fill="#0d0f14" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="20">B</text>
          <text x="94" y="25" textAnchor="middle" fill="#0d0f14" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="20">C</text>
        </svg>
      );

    case 'wavve':
      return (
        <svg viewBox="0 0 100 34" fill="currentColor" className={className} aria-label="Wavve">
          <text
            x="50"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="800"
            fontSize="20"
            letterSpacing="-0.4"
          >
            Wavve
          </text>
        </svg>
      );

    case 'fox':
      return (
        <svg viewBox="0 0 90 34" fill="currentColor" className={className} aria-label="FOX">
          <text
            x="45"
            y="26"
            textAnchor="middle"
            fontFamily="Impact, 'Arial Black', sans-serif"
            fontWeight="900"
            fontSize="26"
            letterSpacing="1.5"
          >
            FOX
          </text>
        </svg>
      );

    case 'peacock':
      return (
        <svg viewBox="0 0 140 34" fill="currentColor" className={className} aria-label="Peacock">
          <text
            x="60"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="700"
            fontSize="20"
            letterSpacing="-0.3"
          >
            peacock
          </text>
          <circle cx="107" cy="9" r="2" />
          <circle cx="107" cy="14" r="2" />
          <circle cx="107" cy="19" r="2" />
          <circle cx="107" cy="24" r="2" />
          <circle cx="107" cy="29" r="2" />
        </svg>
      );

    case 'cbs':
      return (
        <svg viewBox="0 0 60 36" fill="currentColor" className={className} aria-label="CBS">
          <path d="M6 18 C14 7 46 7 54 18 C46 29 14 29 6 18 Z" fill="none" stroke="currentColor" strokeWidth="3.2" />
          <circle cx="30" cy="18" r="6.5" />
        </svg>
      );

    case 'youtube':
      return (
        <svg viewBox="0 0 56 38" fill="currentColor" className={className} aria-label="YouTube">
          <rect x="6" y="4" width="44" height="30" rx="8" />
          <polygon points="23,12 23,26 36,19" fill="#0d0f14" />
        </svg>
      );

    case 'bilibili':
      return (
        <svg viewBox="0 0 56 42" fill="currentColor" className={className} aria-label="bilibili">
          <line x1="17" y1="5" x2="22" y2="11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="39" y1="5" x2="34" y2="11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <rect x="9" y="11" width="38" height="25" rx="6" fill="none" stroke="currentColor" strokeWidth="3.2" />
          <line x1="19" y1="20" x2="22" y2="24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="37" y1="20" x2="34" y2="24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M24 27 Q28 30 32 27" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'showtime':
      return (
        <svg viewBox="0 0 90 36" fill="currentColor" className={className} aria-label="Showtime">
          <circle cx="28" cy="18" r="12" />
          <text x="28" y="23" textAnchor="middle" fill="#0d0f14" fontFamily="Arial Black, sans-serif" fontWeight="900" fontSize="13">SH</text>
          <circle cx="48" cy="18" r="12" />
          <text x="48" y="23" textAnchor="middle" fill="#0d0f14" fontFamily="Arial Black, sans-serif" fontWeight="900" fontSize="13">O</text>
          <rect x="59" y="12" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <text x="68" y="21" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="7">TIME</text>
        </svg>
      );

    case 'cartoon-network':
      return (
        <svg viewBox="0 0 150 34" fill="currentColor" className={className} aria-label="Cartoon Network">
          <text
            x="75"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="16"
            letterSpacing="-0.2"
          >
            Cartoon Network
          </text>
        </svg>
      );

    case 'starz':
      return (
        <svg viewBox="0 0 100 34" fill="currentColor" className={className} aria-label="STARZ">
          <text
            x="50"
            y="24"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="19"
            letterSpacing="2"
          >
            STARZ
          </text>
        </svg>
      );

    case 'sky':
      return (
        <svg viewBox="0 0 80 34" fill="currentColor" className={className} aria-label="Sky">
          <text
            x="40"
            y="25"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="24"
            letterSpacing="-0.8"
          >
            sky
          </text>
        </svg>
      );

    case 'channel-4':
      return (
        <svg viewBox="0 0 50 40" fill="currentColor" className={className} aria-label="Channel 4">
          <path d="M27 4 L14 25 H26 V36 H32 V25 H36 V20 H32 V4 Z M26 12 V20 H20 Z" />
        </svg>
      );

    case 'crunchyroll':
      return (
        <svg viewBox="0 0 44 44" fill="currentColor" className={className} aria-label="Crunchyroll">
          <path d="M22 4 A18 18 0 1 0 38 30 A13 13 0 1 1 28 9 A9 9 0 0 1 33 13 A14 14 0 0 0 22 4 Z" />
          <circle cx="28" cy="21" r="6" />
          <circle cx="30" cy="19.5" r="2.2" fill="#0d0f14" />
        </svg>
      );

    default:
      return (
        <span className="font-display font-black text-lg tracking-wider uppercase">{networkId}</span>
      );
  }
};
