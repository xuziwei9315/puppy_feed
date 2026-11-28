import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png', 'push-sw.js'],
      workbox: {
        // 推播與點通知的處理寫在 public/push-sw.js
        importScripts: ['/push-sw.js'],
        navigateFallbackDenylist: [/^\/api\//]
      },
      manifest: {
        name: 'Doggo Life',
        short_name: 'DoggoLife',
        description: '全家一起記錄狗狗的生活：餵食、遛狗、健康',
        lang: 'zh-Hant',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'fullscreen'],
        orientation: 'portrait',
        background_color: '#FAF4EC',
        theme_color: '#8B5E3C',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    strictPort: false,
    host: true
  }
})

