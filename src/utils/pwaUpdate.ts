/**
 * Universal Multi-Device Update & Cache-Busting Manager for Cinestream
 * Ensures instant synchronized updates across Browser, PWA, and Android APK devices.
 */

import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.6.2';
export const UPDATE_AVAILABLE_EVENT = 'cinestream:sw-update-available';

type UpdateCallback = (available: boolean, version?: string) => void;
const subscribers = new Set<UpdateCallback>();

let isUpdateReady = false;
let latestServerVersion = APP_VERSION;

export function getIsUpdateReady(): boolean {
  return isUpdateReady;
}

export function getLatestServerVersion(): string {
  return latestServerVersion;
}

export function notifyUpdateAvailable(version?: string) {
  if (version) {
    latestServerVersion = version;
  }
  isUpdateReady = true;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(UPDATE_AVAILABLE_EVENT, {
        detail: { version: latestServerVersion, currentVersion: APP_VERSION },
      })
    );
  }
  subscribers.forEach((cb) => {
    try {
      cb(true, latestServerVersion);
    } catch (e) {
      console.warn('Update listener error:', e);
    }
  });
}

export function subscribeToUpdate(callback: UpdateCallback): () => void {
  subscribers.add(callback);
  if (isUpdateReady) {
    callback(true, latestServerVersion);
  }

  const handleCustomEvent = (e: Event) => {
    const custom = e as CustomEvent;
    callback(true, custom.detail?.version || latestServerVersion);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(UPDATE_AVAILABLE_EVENT, handleCustomEvent);
  }

  return () => {
    subscribers.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener(UPDATE_AVAILABLE_EVENT, handleCustomEvent);
    }
  };
}

/**
 * Actively triggers a check for new version from /version.json and Service Worker across all devices
 */
export async function checkForAppUpdate(lang: 'id' | 'en' = 'id'): Promise<{ hasUpdate: boolean; message: string; version?: string }> {
  if (typeof window === 'undefined') {
    return { hasUpdate: false, message: 'SSR' };
  }

  if (!navigator.onLine) {
    return { hasUpdate: false, message: lang === 'en' ? 'Offline connection' : 'Koneksi offline' };
  }

  let foundNew = false;
  let newVer = APP_VERSION;

  // 1. Direct Server Endpoint Check (/version.json)
  try {
    const res = await fetch(`/version.json?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.version && data.version !== APP_VERSION) {
        foundNew = true;
        newVer = data.version;
        latestServerVersion = data.version;
        notifyUpdateAvailable(data.version);
      }
    }
  } catch (err) {
    console.warn('[Cinestream] Version endpoint check notice:', err);
  }

  // 2. Service Worker Check (for Browser & PWA)
  if ('serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        if (reg.waiting) {
          foundNew = true;
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          notifyUpdateAvailable(newVer);
          break;
        }

        try {
          await reg.update();
          const currentReg = reg as ServiceWorkerRegistration;
          if (currentReg.waiting || currentReg.installing) {
            foundNew = true;
            if (currentReg.waiting) {
              currentReg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
            notifyUpdateAvailable(newVer);
            break;
          }
        } catch (err) {
          console.warn('SW update check error:', err);
        }
      }
    } catch (err) {
      console.warn('Failed to query service workers:', err);
    }
  }

  if (foundNew) {
    return {
      hasUpdate: true,
      version: newVer,
      message: lang === 'en'
        ? `Cinestream update v${newVer} found and ready to install!`
        : `Pembaruan Cinestream v${newVer} ditemukan dan siap dipasang!`,
    };
  }

  return {
    hasUpdate: false,
    version: APP_VERSION,
    message: lang === 'en'
      ? `Cinestream is up to date (v${APP_VERSION})`
      : `Cinestream sudah versi terbaru (v${APP_VERSION})`,
  };
}

/**
 * Applies pending update immediately across platforms
 * - Native APK: Triggers direct APK download and prompt
 * - Browser & PWA: Clears caches and hard reloads
 */
export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined') return;

  // Handle native APK environment
  if (Capacitor.isNativePlatform()) {
    const origin = window.location.origin.includes('localhost')
      ? 'https://cinestream.id'
      : window.location.origin;
    const downloadUrl = `${origin}/Cinestream.apk`;
    try {
      window.open(downloadUrl, '_system');
    } catch {
      window.location.href = downloadUrl;
    }
    return;
  }

  // Handle Browser & PWA
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }

    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
  } catch (err) {
    console.warn('Error applying SW update:', err);
  }

  // Small timeout to allow skip_waiting to take effect before reload
  setTimeout(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('_v', Date.now().toString());
    window.location.href = url.toString();
  }, 100);
}

/**
 * Hard-refreshes the app and clears caches (for troubleshooting or instant device cache refresh)
 */
export async function forceHardRefresh(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }

    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        reg.unregister().catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Hard refresh error:', err);
  }

  const url = new URL(window.location.href);
  url.searchParams.set('_r', Date.now().toString());
  window.location.href = url.toString();
}

/**
 * Starts continuous multi-device version watchdog
 * Checks /version.json on launch, on visibilitychange (app resume/tab switch), and every 25s
 */
export function startVersionWatchdog(): () => void {
  if (typeof window === 'undefined') return () => {};

  let active = true;

  const runCheck = async () => {
    if (!active || !navigator.onLine) return;
    try {
      const res = await fetch(`/version.json?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });

      if (!res.ok) return;
      const data = await res.json();

      if (data && data.version && data.version !== APP_VERSION) {
        console.info(`[Cinestream Watchdog] New version available: v${data.version} (current: v${APP_VERSION})`);
        latestServerVersion = data.version;
        notifyUpdateAvailable(data.version);

        // In Browser / PWA: if user is not actively watching a video, auto reload smoothly
        if (!Capacitor.isNativePlatform()) {
          const isVideoPlaying = document.querySelector('video') && !document.querySelector('video')?.paused;
          if (!isVideoPlaying) {
            const hasAutoReloaded = sessionStorage.getItem(`cinestream_autoreloaded_${data.version}`);
            if (!hasAutoReloaded) {
              sessionStorage.setItem(`cinestream_autoreloaded_${data.version}`, '1');
              console.info(`[Cinestream Watchdog] Applying seamless update to v${data.version}...`);
              applyAppUpdate();
            }
          }
        }
      }
    } catch {
      // ignore transient network errors
    }
  };

  // 1. Check immediately after short delay
  const initialTimer = setTimeout(runCheck, 1500);

  // 2. Check on app resume or tab focus
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      runCheck();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('focus', runCheck);
  window.addEventListener('online', runCheck);

  // 3. Periodic interval (every 25 seconds)
  const interval = setInterval(runCheck, 25 * 1000);

  return () => {
    active = false;
    clearTimeout(initialTimer);
    clearInterval(interval);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('focus', runCheck);
    window.removeEventListener('online', runCheck);
  };
}
