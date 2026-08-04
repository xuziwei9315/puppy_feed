import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icons/icon.svg'],
            manifest: {
                name: 'Doggo Life',
                short_name: 'DoggoLife',
                description: '記錄狗狗生活：遛狗、日常、共同扶養',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                display_override: ['standalone', 'fullscreen'],
                orientation: 'portrait',
                background_color: '#FAF4EC',
                theme_color: '#8B5E3C',
                icons: [
                    {
                        src: '/icons/icon.svg',
                        sizes: 'any',
                        type: 'image/svg+xml',
                        purpose: 'any maskable'
                    }
                ]
            }
        })
    ],
    server: {
        port: 5173,
        strictPort: false,
        host: true
    }
});
