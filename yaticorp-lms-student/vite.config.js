import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// The `site` mode is the combined website (see ../DEPLOYMENT.md): one address serves the Yaticorp X3 website at /,
// this app at /login and its other pages, and the admin at /admin. There the Dashboard is /dashboard
// (src/utils/home.js), and no service worker: one working at the root would answer the website's own pages with this
// app. `selfDestroying` also removes a worker an earlier build left in a visitor's browser.
export default defineConfig(({ mode }) => ({
  // `npm run dev` at the repo root opens this app through the website's dev server (port 3000); live reload still
  // talks to this server directly.
  ...(mode === 'site' ? { server: { port: 5173, strictPort: true, hmr: { clientPort: 5173 } } } : {}),
  // The voice model's Web Worker (src/lib/kokoro.worker.js) is an ES module: it loads the model's own code in parts.
  worker: { format: 'es' },
  plugins: [
    react(),
    tailwindcss({ optimize: false }),
    // The 'mobile' build runs inside the Capacitor WebView, which has its own
    // install/update story — a service worker there would only fight it, so
    // the PWA is web-only.
    ...(mode === 'mobile'
      ? []
      : [
          VitePWA({
            selfDestroying: mode === 'site',
            registerType: 'autoUpdate',
            includeAssets: ['assets/favicon.ico', 'assets/apple-touch-icon.png', 'assets/YATICORP.png'],
            manifest: {
              name: 'YATICORPX3',
              short_name: 'YATICORPX3',
              description: 'YATICORPX3 Learning Management System',
              start_url: mode === 'site' ? '/dashboard' : '/',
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
              // three.min.js and the walker are only needed on the screens that
              // show the 3D mascot; fetched (and cached) on first use instead.
              globIgnores: ['loop-walker/**', 'assets/kokoro-*.js', 'assets/kokoro.worker-*.js'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              // No runtime route touches the API (api.learn.yaticorp.in) or the
              // Bunny video CDN: those requests pass straight through to the
              // network, so nothing dynamic or range-requested is ever served
              // stale from a cache.
              runtimeCaching: [
                {
                  urlPattern: ({ sameOrigin, request }) => sameOrigin && request.destination === 'image',
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'static-images',
                    expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60 },
                  },
                },
                {
                  urlPattern: ({ sameOrigin, url }) =>
                    sameOrigin && (url.pathname.startsWith('/loop-walker/') || url.pathname.endsWith('.glb')),
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'loop-walker',
                    expiration: { maxEntries: 20, maxAgeSeconds: 30 * 24 * 60 * 60 },
                  },
                },
                {
                  urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/i18n/'),
                  handler: 'StaleWhileRevalidate',
                  options: { cacheName: 'i18n' },
                },
                {
                  urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
                  handler: 'StaleWhileRevalidate',
                  options: { cacheName: 'google-fonts-css' },
                },
                {
                  urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'google-fonts-files',
                    expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 },
                  },
                },
              ],
            },
          }),
        ]),
  ],
}))
