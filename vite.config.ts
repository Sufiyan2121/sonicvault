import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api/converter': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'zustand', 'dexie'],
          ui: ['lucide-react', '@dnd-kit/core', '@dnd-kit/sortable', '@tanstack/react-virtual'],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png'],
      manifest: {
        name: 'SonicVault — Web Player: Music for everyone',
        short_name: 'SonicVault',
        description:
          'Ad-free, zero-paywall music streaming & offline vault PWA with Spotify UI & UX, 5-band EQ, and synced lyrics.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/([^/]*audius\.co\/v1\/tracks\/.*\/stream|archive\.org\/download\/|[^/]*\.archive\.org\/|audio-ssl\.itunes\.apple\.com\/)/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/(api\.audius\.co|[^/]*audius\.co\/v1\/tracks\/(trending|search)|itunes\.apple\.com|archive\.org\/(advancedsearch|metadata)|lrclib\.net\/api\/)/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sonicvault-api-cache',
              networkTimeoutSeconds: 5,
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 24 * 60 * 60,
              },
            },
          },
          {
            urlPattern: /^https:\/\/(is\d-ssl\.mzstatic\.com|archive\.org\/services\/img|i\.ytimg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'sonicvault-media-assets',
              expiration: {
                maxEntries: 150,
                maxAgeSeconds: 7 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
    }),
  ],
});
