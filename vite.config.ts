import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'

// Head hints injected after the build, because the files are content-hashed:
//  - preload the Latin subsets of the two self-hosted variable fonts (used above the fold)
//  - modulepreload the Today route chunk and its static imports, in parallel with the entry
function preloadHints(): Plugin {
  return {
    name: 'preload-hints',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle ?? {}
        const fonts = Object.keys(bundle).filter((f) =>
          /(inter-tight|fraunces)-latin-wght-normal-.*\.woff2$/.test(f),
        )
        const chunks = Object.values(bundle).filter((o) => o.type === 'chunk')
        const today = chunks.find((o) => /features\/today\/TodayPage/.test(o.facadeModuleId ?? ''))
        // Today's own static imports (not its dynamic ones, which would pull in charts etc.).
        // Anything the entry already modulepreloads is skipped; the browser dedupes, but keep the head tidy.
        const entry = chunks.find((o) => o.isEntry)
        const already = new Set(entry?.imports ?? [])
        const todayFiles = today
          ? [today.fileName, ...today.imports.filter((f) => !already.has(f))]
          : []
        return [
          ...fonts.map((f) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              href: `/${f}`,
              crossorigin: '',
            },
            injectTo: 'head' as const,
          })),
          ...todayFiles.map((f) => ({
            tag: 'link',
            attrs: { rel: 'modulepreload', crossorigin: '', href: `/${f}` },
            injectTo: 'head' as const,
          })),
        ]
      },
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    preloadHints(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'Daily Tracker',
        short_name: 'Daily',
        description: 'Log your day in seconds and see how it adds up.',
        theme_color: '#FAF7F2',
        background_color: '#FAF7F2',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // Only the Latin font subsets are precached; other scripts are cached on first use (fonts rule below).
        // three.js (streak medal) is a lazy chunk for 30+ streaks: keep it out of the install precache.
        globIgnores: [
          '**/StreakMedal-*.js',
          '**/*-{latin-ext,cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2',
        ],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-motion',
              test: /node_modules\/(motion|motion-dom|motion-utils|framer-motion)\//,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/**/*.test.*', 'src/test/**'] },
  },
})
