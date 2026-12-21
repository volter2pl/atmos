import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Na GitHub Pages aplikacja działa pod /<nazwa-repo>/; BASE_PATH ustawia workflow.
const base = process.env.BASE_PATH ?? '/atmos/'

export default defineConfig({
  base,
  // Serwer MCP wstawia rasteryzator do paczki przez ?inline (src/mcp/raster.ts); potrzebne też testom.
  assetsInclude: ['**/*.wasm'],
  build: { chunkSizeWarningLimit: 1500 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,wasm,pfb,ttf,woff2}'],
        // Serwer MCP do pobrania to plik, a nie strona aplikacji.
        navigateFallbackDenylist: [/\.mjs$/, /^\/(?:api(?:\/|$)|mcp(?:\/|$)|health(?:\/|$))/],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      manifest: {
        name: 'Atmos Planer',
        short_name: 'Atmos Planer',
        description: 'Planowanie ustawienia głośników Dolby Atmos na rzucie pomieszczenia',
        lang: 'pl',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#10233f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
