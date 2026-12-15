import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5174,
      strictPort: true,
      // The dashboard always calls same-origin /api/v1 (src/api/client.js is unchanged).
      // VITE_API_BASE says which backend the dev server forwards /api to; VITE_PROXY_TARGET is the
      // older name for the same thing. No secrets go into the bundle.
      proxy: { '/api': { target: env.VITE_API_BASE || env.VITE_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true } },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.js'],
      globals: true,
    },
  };
});
