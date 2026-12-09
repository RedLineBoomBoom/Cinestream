import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { streamResolverPlugin } from './src/server/streamResolverPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    streamResolverPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: {
        enabled: false, // disable SW in dev to avoid noise
      },
      includeAssets: [
        'nova-favicon.svg',
        'nova-apple-touch-icon.png',
        'nova-icon-192.png',
        'nova-icon-512.png',
        'nova-icon-maskable-512.png',
      ],
      manifest: {
        name: 'Cinestream Nova — Modern Cinematic Streaming',
        short_name: 'Cinestream Nova',
        description:
          'Nonton film, serial TV, drama, dan anime dengan pengalaman sinematik modern dan Watch Party.',
        theme_color: '#070B14',
        background_color: '#07080c',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui', 'browser'],
        orientation: 'any',
        start_url: '/?source=pwa',
        scope: '/',
        id: 'cinestream-nova-app',
        lang: 'id',
        dir: 'ltr',
        categories: ['entertainment', 'video', 'movies'],
        prefer_related_applications: false,
        icons: [
          {
            src: '/nova-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/nova-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/nova-icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/nova-apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
            purpose: 'any',
          },
        ],
        screenshots: [
          {
            src: '/nova-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Cinestream Nova — Home',
          },
          {
            src: '/nova-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            form_factor: 'wide',
            label: 'Cinestream Nova — Browse',
          },
        ],
        shortcuts: [
          {
            name: 'Beranda',
            short_name: 'Home',
            description: 'Ke halaman utama Cinestream Nova',
            url: '/',
            icons: [{ src: '/nova-icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Watchlist Saya',
            short_name: 'Watchlist',
            description: 'Buka daftar tontonan yang disimpan',
            url: '/watchlist',
            icons: [{ src: '/nova-icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Watch Party',
            short_name: 'Party',
            description: 'Mulai Watch Party bersama teman',
            url: '/party',
            icons: [{ src: '/nova-icon-192.png', sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cacheId: 'cinestream-nova-pwa-v1.6.6',
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/privacy/, /^\/terms/, /^\/version\.json/, /^\/Cinestream/],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          // TMDB API — network first, 24h cache
          {
            urlPattern: /^https:\/\/api\.themoviedb\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'tmdb-api-cache',
              networkTimeoutSeconds: 10,
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24, // 24 hours
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // TMDB Images — cache first (posters, backdrops)
          {
            urlPattern: /^https:\/\/image\.tmdb\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-images-cache',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Google Fonts
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // OpenSubtitles & other APIs — network only
          {
            urlPattern: /^https:\/\/api\.opensubtitles\.com\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api/opensubtitles': {
        target: 'https://api.opensubtitles.com/api/v1',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/opensubtitles/, ''),
        headers: {
          'User-Agent': 'AntigravityStreaming v1.0.0',
        },
      },
    },
  },
})
