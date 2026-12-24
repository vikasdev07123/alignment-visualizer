import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'robots.txt', 'sitemap.xml'],
      manifest: {
        name: 'Alignment Visualizer',
        short_name: 'Alignment',
        description:
          'Interactive sequence alignment visualizer for Needleman-Wunsch (global) and Smith-Waterman (local) dynamic programming.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#eaf2ff',
        theme_color: '#eaf2ff',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'New Analysis',
            short_name: 'Analyze',
            url: '/#analysis',
          },
          {
            name: 'Learn',
            short_name: 'Learn',
            url: '/#learn',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
});
