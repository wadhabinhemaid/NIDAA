import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The visitor app only ever talks to the NIDAA backend (Member 02).
// In development, /api is proxied to VITE_API_TARGET so no CORS setup is needed.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    base: './',   // relative asset paths: works at /, under a sub-path, or in a sandboxed preview
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 4173,
      host: true,
      proxy: { '/api': { target: env.VITE_API_TARGET || 'http://localhost:8000', changeOrigin: true } },
    },
    test: { environment: 'jsdom' },
  };
});
