import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`       -> normal installable PWA (dist/)
// `npm run build:demo`  -> one self-contained HTML file in demo mode (dist-demo/)
// `npm run build:native` -> files for the Android / iPhone apps (Capacitor, dist-native/), no service worker
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  const native = mode === 'native'
  return {
    // relative paths: works on any host or sub-folder (e.g. example.de/rechnung/)
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      demo
        ? viteSingleFile()
        : native
          ? null
          : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
            manifest: {
              id: '/',
              name: 'Taxi Rechnung',
              short_name: 'Taxi Rechnung',
              description: 'Rechnungen für Taxiunternehmen – schnell, GoBD-konform, mobil.',
              lang: 'de',
              start_url: './',
              scope: './',
              display: 'standalone',
              background_color: '#111111',
              theme_color: '#111111',
              categories: ['business', 'finance', 'productivity'],
              orientation: 'any',
              prefer_related_applications: false,
              related_applications: [{ platform: 'play', url: 'https://play.google.com/store/apps/details?id=de.meinerechnungs.app', id: 'de.meinerechnungs.app' }],
              screenshots: [
                { src: 'screenshots/1_start.jpg', sizes: '540x960', type: 'image/jpeg', form_factor: 'narrow', label: 'Start: Umsatz und offene Rechnungen' },
                { src: 'screenshots/2_sammelrechnung.jpg', sizes: '540x960', type: 'image/jpeg', form_factor: 'narrow', label: 'Sammelrechnung mit mehreren Fahrten' },
                { src: 'screenshots/3_rechnung.jpg', sizes: '540x960', type: 'image/jpeg', form_factor: 'narrow', label: 'Fertige Rechnung' },
              ],
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            },
          }),
    ],
    define: { __DEMO_BUILD__: JSON.stringify(demo) },
    build: { outDir: demo ? 'dist-demo' : native ? 'dist-native' : 'dist' },
  }
})
