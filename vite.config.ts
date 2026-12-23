/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The local API server (server/index.ts) runs on API_PORT (default 8787).
// Vite proxies /api/* to it so the browser never sees the AI key.
const apiPort = process.env.API_PORT ?? '8787'

export default defineConfig(({ mode }) => ({
  // "npm run build:demo" makes the public demo website. See src/demo.ts.
  ...(mode === 'demo' && { define: { 'import.meta.env.VITE_DEMO': '"1"' } }),
  // "npm run dev" opens without accounts, but keeps the local server and its AI key.
  ...(mode === 'open' && { define: { 'import.meta.env.VITE_NO_SIGN_IN': '"1"' } }),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
}))
