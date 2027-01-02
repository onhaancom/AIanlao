import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/stream': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        timeout: 0,
        proxyTimeout: 0,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            if (err?.code === 'ECONNRESET' || err?.code === 'EPIPE') return;
            console.warn('[vite sse proxy]', err.message);
          });
        },
      },
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        timeout: 0,
        proxyTimeout: 0,
      },
    },
  },
});
