import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4300,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        ws: true,
        proxyTimeout: 120000,
        configure: (proxy: any) => {
          proxy.on('proxyRes', (proxyRes: any, _req: any, res: any) => {
            // Pass through SSE headers so the client can read the stream
            // without buffering. Vite/dev-server must not buffer event-stream.
            if (proxyRes.headers['content-type']?.includes('text/event-stream')) {
              res.setHeader('Content-Type', 'text/event-stream');
              res.setHeader('Cache-Control', 'no-cache, no-transform');
              res.setHeader('Connection', 'keep-alive');
              res.setHeader('X-Accel-Buffering', 'no');
            }
          });
        },
      },
    },
  },
  build: {
    sourcemap: true,
  },
});
