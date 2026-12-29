import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// On the web the admin is its own site at the root. Inside the mobile app it
// travels in the student app's bundle under /admin/, so the `mobile` build
// sets that base and writes into the student app's dist folder.
// The `site` mode is the combined website (../DEPLOYMENT.md): the admin is the /admin part of one address shared
// with the Yaticorp X3 website and the student app, with no service worker of its own, like the mobile build.
const UNDER_ADMIN = ['mobile', 'site'];
export default defineConfig(({ mode }) => ({
  // `npm run dev` at the repo root opens the admin through the website's dev server (port 3000, /admin); live
  // reload still talks to this server directly.
  ...(mode === 'site' ? { server: { port: 5174, strictPort: true, hmr: { clientPort: 5174 } } } : {}),
  plugins: [
    react(),
    tailwindcss(),
    // PWA is web-only: the mobile build lives inside the Capacitor WebView
    // (under the student app), where a service worker would only fight it.
    ...(UNDER_ADMIN.includes(mode)
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['assets/favicon.ico', 'assets/apple-touch-icon.png', 'assets/YATICORP.png'],
            manifest: {
              name: 'YATICORPX3 Admin',
              short_name: 'YATICORPX3 Admin',
              description: 'YATICORPX3 Learning Management System — Admin',
              start_url: '/',
              scope: '/',
              display: 'standalone',
              theme_color: '#0f172a',
              background_color: '#0f172a',
              icons: [
                { src: '/assets/pwa-192.png', sizes: '192x192', type: 'image/png' },
                { src: '/assets/pwa-512.png', sizes: '512x512', type: 'image/png' },
                { src: '/assets/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,woff2}'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              // No runtime route touches the API: its requests always pass
              // straight through to the network, never a stale cache.
              runtimeCaching: [
                {
                  urlPattern: ({ sameOrigin, request }) => sameOrigin && request.destination === 'image',
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'static-images',
                    expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 },
                  },
                },
              ],
            },
          }),
        ]),
  ],
  base: UNDER_ADMIN.includes(mode) ? '/admin/' : '/',
  build: mode === 'mobile' ? { outDir: '../yaticorp-lms-student/dist/admin', emptyOutDir: true } : {}
}))
