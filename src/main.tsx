import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { useRegisterSW } from 'virtual:pwa-register/react'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx'

import { notifyUpdateAvailable, startVersionWatchdog } from './utils/pwaUpdate'

// PWA Service Worker — auto-update manager across all devices
function ServiceWorkerManager() {
  // Start continuous multi-device version watchdog
  useEffect(() => {
    return startVersionWatchdog();
  }, []);

  const { updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_swUrl, r) {
      if (!r) return;

      // If a service worker is already waiting to activate (from previous session), claim immediately
      if (r.waiting) {
        r.waiting.postMessage({ type: 'SKIP_WAITING' });
        notifyUpdateAvailable();
      }

      // Listen for newly installed updates
      r.addEventListener('updatefound', () => {
        const newWorker = r.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: 'SKIP_WAITING' });
            notifyUpdateAvailable();
          }
        });
      });

      // Immediately check for updates
      const checkForUpdate = () => {
        if (navigator.onLine && !r.installing) {
          r.update().catch(() => {});
        }
      };

      // 1. Check immediately on register
      checkForUpdate();

      // 2. Check on app resume (user reopens PWA or tab becomes visible)
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('focus', checkForUpdate);
      window.addEventListener('online', checkForUpdate);

      // 3. Periodic check every 15 seconds
      const interval = setInterval(checkForUpdate, 15 * 1000);

      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', checkForUpdate);
        window.removeEventListener('online', checkForUpdate);
      };
    },
    onNeedRefresh() {
      notifyUpdateAvailable();
      updateServiceWorker(true);
    },
    onOfflineReady() {
      console.info('[Cinestream PWA] Ready to work offline.');
    },
  });

  // Listen for controllerchange: when new service worker takes over, notify & reload smoothly
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let refreshing = false;
    const handleControllerChange = () => {
      notifyUpdateAvailable();

      if (refreshing) return;
      const now = Date.now();
      let lastSwReload = 0;
      try {
        lastSwReload = Number(localStorage.getItem('cinestream_last_sw_reload') || 0);
      } catch {}
      if (now - lastSwReload < 30000) {
        console.warn('[Cinestream PWA] Controller change reload suppressed by 30s anti-loop guard.');
        return;
      }
      try {
        localStorage.setItem('cinestream_last_sw_reload', String(now));
      } catch {}

      // Don't auto-reload abruptly if user is currently watching video
      const isVideoPlaying = document.querySelector('video') && !document.querySelector('video')?.paused;
      if (isVideoPlaying) {
        console.info('[Cinestream PWA] Update ready, deferring reload until video ends or user taps update.');
        return;
      }
      refreshing = true;
      console.info('[Cinestream PWA] New version activated, refreshing to apply updates...');
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  return null;
}

// Auto-recover from stale stylesheet or missing asset errors after deployment (with 30s anti-loop cooldown)
if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'LINK' && (target as HTMLLinkElement).rel === 'stylesheet') {
        const now = Date.now();
        let lastErr = 0;
        try {
          lastErr = Number(localStorage.getItem('cinestream_last_err_reload') || 0);
        } catch {}
        if (now - lastErr < 30000) return;
        try {
          localStorage.setItem('cinestream_last_err_reload', String(now));
        } catch {}

        console.warn('[Cinestream] Stylesheet failed to load, performing reload to sync latest assets...');
        window.location.reload();
      }
    },
    true
  );

  // Auto-recover from dynamic module load failure (Vite chunk 404 after fresh deploy)
  window.addEventListener('unhandledrejection', (event) => {
    const reason = (event?.reason?.message || event?.reason || '').toString().toLowerCase();
    if (
      reason.includes('failed to fetch dynamically imported module') ||
      reason.includes('loading chunk') ||
      reason.includes('error loading dynamically imported module')
    ) {
      const now = Date.now();
      let lastChunk = 0;
      try {
        lastChunk = Number(localStorage.getItem('cinestream_last_chunk_reload') || 0);
      } catch {}
      if (now - lastChunk < 30000) return;
      try {
        localStorage.setItem('cinestream_last_chunk_reload', String(now));
      } catch {}

      console.warn('[Cinestream] Dynamic import failed due to outdated deployment chunk, reloading...');
      window.location.reload();
    }
  });
}

// Anti-Frame Loop Guard: If accidentally mounted inside an iframe with hentai queries, stop execution
if (typeof window !== 'undefined' && window.self !== window.top) {
  try {
    if (window.location.pathname.includes('hentai') || window.location.search.includes('server=')) {
      document.body.innerHTML = '';
      window.stop?.();
    }
  } catch {}
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ServiceWorkerManager />
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

