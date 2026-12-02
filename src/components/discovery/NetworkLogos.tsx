import React, { useState } from 'react';
import { STREAMING_NETWORKS } from '../../services/networksService';

const TMDB_LOGO_BASE = 'https://image.tmdb.org/t/p/w300';

interface NetworkLogoProps {
  networkId: string;
  logoPath?: string;
  name?: string;
  className?: string;
}

/**
 * Renders the genuine official brand logo fetched from TMDB CDN.
 * Styled in clean silver-white monochrome (`brightness-0 invert`) so dark-ink and colored
 * official logos alike look uniform, razor-sharp, and legible on dark obsidian cards.
 */
export const NetworkLogo: React.FC<NetworkLogoProps> = ({
  networkId,
  logoPath,
  name,
  className = 'max-h-8 sm:max-h-9 w-auto max-w-[130px]',
}) => {
  const [hasError, setHasError] = useState(false);

  const networkMeta = STREAMING_NETWORKS.find((n) => n.id === networkId);
  const resolvedPath = logoPath || networkMeta?.logoPath;
  const displayName = name || networkMeta?.name || networkId;

  if (!resolvedPath || hasError) {
    return (
      <span className="font-display font-black text-base sm:text-lg tracking-wider text-current uppercase text-center leading-tight">
        {displayName}
      </span>
    );
  }

  return (
    <img
      src={`${TMDB_LOGO_BASE}${resolvedPath}`}
      alt={`${displayName} logo`}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setHasError(true)}
      className={`${className} object-contain select-none pointer-events-none brightness-0 invert`}
    />
  );
};
