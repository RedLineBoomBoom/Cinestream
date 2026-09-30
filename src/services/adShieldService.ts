/**
 * Cinestream Built-in Ad-Shield & Navigation Guard
 * Protects users from malicious pop-ups, background tab spawns, fake overlay clicks,
 * and unauthorized page redirects from third-party embed servers.
 */

export type AdShieldMode = 'strict' | 'balanced' | 'off';

export interface ShieldStats {
  blockedPopups: number;
  blockedRedirects: number;
  lastBlockedTime: number | null;
}

const STORAGE_KEY = 'cinestream_ad_shield_mode';
const STATS_KEY = 'cinestream_ad_shield_stats';

// Known suspicious advertising / tracker domain keywords to immediately neutralize
const AD_DOMAIN_PATTERNS = [
  'adkeeper',
  'popcash',
  'exoclick',
  'propellerads',
  'onclickads',
  'bet365',
  'slot',
  'casino',
  'gacor',
  'judionline',
  'adnxs',
  'doubleclick',
  'syndication',
  'adsterra',
  'monetag',
  'hilltopads',
  'trafficjunky',
  'trafficstars',
  'deloton',
  'highcpmgate',
  'creativecdn',
  'vungle',
  'outbrain',
  'taboola',
  'clicksor',
  'yadro.ru',
  'histats',
  'whos.amung.us',
  'coinhive',
];

export function getStoredAdShieldMode(): AdShieldMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'strict' || val === 'balanced' || val === 'off') {
      return val;
    }
  } catch {}
  return 'strict'; // Default is strict mode for maximum protection
}

export function setStoredAdShieldMode(mode: AdShieldMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {}
}

export function getStoredShieldStats(): ShieldStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}
  return { blockedPopups: 0, blockedRedirects: 0, lastBlockedTime: null };
}

function updateShieldStats(updater: (prev: ShieldStats) => ShieldStats): ShieldStats {
  const current = getStoredShieldStats();
  const next = updater(current);
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/**
 * Returns the HTML5 iframe sandbox attribute string based on the active shield mode.
 * - 'strict': Disallows popups, popup escaping, top navigation, downloads, and modals.
 *             Allows only scripts, same-origin storage, forms, and presentation.
 * - 'balanced': Same as strict but permits allow-popups for servers requiring external auth.
 * - 'off': Returns undefined (unconfined).
 */
export function getSandboxAttributes(mode: AdShieldMode): string | undefined {
  if (mode === 'off') {
    return undefined;
  }

  // Common baseline permissions needed for video playback
  const base = [
    'allow-scripts',
    'allow-same-origin',
    'allow-forms',
    'allow-presentation',
  ];

  if (mode === 'balanced') {
    // In balanced mode, popups are allowed if user clicks, but top navigation is still strictly forbidden
    return [...base, 'allow-popups'].join(' ');
  }

  // Strict mode: absolutely NO allow-popups, NO allow-popups-to-escape-sandbox, NO allow-top-navigation
  return base.join(' ');
}

/**
 * Checks if a given URL matches known advertising, popup, or tracking domains.
 */
export function isAdOrTrackerUrl(urlStr: string): boolean {
  if (!urlStr || typeof urlStr !== 'string') return false;
  const lower = urlStr.toLowerCase();
  return AD_DOMAIN_PATTERNS.some((pattern) => lower.includes(pattern));
}

let isShieldInstalled = false;
let originalWindowOpen: typeof window.open | null = null;
let activeBlockListener: ((reason: string) => void) | null = null;

/**
 * Installs parent-window protection:
 * 1. Wraps window.open to intercept rogue pop-up ads spawned by clickjacking scripts.
 * 2. Neutralizes pop-up attempts to known ad networks or unprovoked window spawns.
 */
export function installAdShield(onBlock?: (reason: string) => void): void {
  if (typeof window === 'undefined') return;

  activeBlockListener = onBlock || null;

  if (isShieldInstalled) return;
  isShieldInstalled = true;

  originalWindowOpen = window.open;

  // Intercept window.open calls from the main window context
  window.open = function (
    url?: string | URL,
    target?: string,
    features?: string
  ): WindowProxy | null {
    const mode = getStoredAdShieldMode();

    if (mode === 'off') {
      return originalWindowOpen ? originalWindowOpen.call(window, url, target, features) : null;
    }

    const urlStr = url ? String(url) : '';

    // Allow internal links or benign schemes
    if (urlStr) {
      try {
        const parsed = new URL(urlStr, window.location.href);
        const isSameOrigin = parsed.origin === window.location.origin;
        const isBenignScheme = parsed.protocol === 'mailto:' || parsed.protocol === 'tel:';

        if (isSameOrigin || isBenignScheme) {
          return originalWindowOpen ? originalWindowOpen.call(window, url, target, features) : null;
        }

        // Check if explicitly matching an ad network
        if (isAdOrTrackerUrl(urlStr)) {
          console.warn('[Cinestream Shield] Blocked malicious ad popup:', urlStr);
          updateShieldStats((prev) => ({
            ...prev,
            blockedPopups: prev.blockedPopups + 1,
            lastBlockedTime: Date.now(),
          }));
          activeBlockListener?.('Iklan pop-up berhasil dicegat oleh Cinestream Shield');
          return null;
        }
      } catch {
        // Malformed URL, block it in strict mode
        if (mode === 'strict') {
          return null;
        }
      }
    }

    // In strict mode, block any unrequested external popup window spawned from player clicks
    if (mode === 'strict' && urlStr && !urlStr.startsWith('/') && !urlStr.includes(window.location.hostname)) {
      console.warn('[Cinestream Shield (Strict)] Blocked external popup attempt:', urlStr);
      updateShieldStats((prev) => ({
        ...prev,
        blockedPopups: prev.blockedPopups + 1,
        lastBlockedTime: Date.now(),
      }));
      activeBlockListener?.('Pop-up eksternal otomatis dicegat oleh Cinestream Shield');
      return null;
    }

    return originalWindowOpen ? originalWindowOpen.call(window, url, target, features) : null;
  };

  // Safe handler for unexpected blur / window hijacking
  const handleBlur = () => {
    const mode = getStoredAdShieldMode();
    if (mode === 'strict' && document.activeElement && document.activeElement.tagName === 'IFRAME') {
      // Focus shifted into iframe; maintain parent window stability
      window.focus();
    }
  };

  window.addEventListener('blur', handleBlur, { passive: true });
}

/**
 * Uninstalls parent-window protection and restores native window.open.
 */
export function uninstallAdShield(): void {
  if (typeof window === 'undefined' || !isShieldInstalled) return;

  if (originalWindowOpen) {
    window.open = originalWindowOpen;
    originalWindowOpen = null;
  }

  activeBlockListener = null;
  isShieldInstalled = false;
}
