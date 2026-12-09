import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export default defineConfig(({ mode }) => {
  // Support VITE_* variables from both root .env and client/.env (client/.env takes precedence)
  const rootViteEnv = loadEnv(mode, rootDir, 'VITE_');
  const clientViteEnv = loadEnv(mode, __dirname, 'VITE_');
  const mergedEnv = { ...rootViteEnv, ...clientViteEnv };

  for (const [key, val] of Object.entries(mergedEnv)) {
    if (process.env[key] === undefined && val !== undefined) {
      process.env[key] = val;
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            charts: ['recharts'],
            motion: ['framer-motion'],
            firebase: ['firebase/app', 'firebase/auth'],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
        '/health': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
  };
});
