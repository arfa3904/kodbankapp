import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Express backend runs on :5000. In dev we proxy every backend route to it
// (with cookies preserved) so the SPA and API share an origin from the browser's
// point of view. In prod, build to ../frontend-dist and let Express serve it.
const BACKEND = 'http://localhost:5000'
const proxied = [
  '/login',
  '/register',
  '/logout',
  '/check-balance',
  '/receivers',
  '/transfer',
  '/transactions',
  '/api',
]

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      proxied.map((path) => [path, { target: BACKEND, changeOrigin: true }]),
    ),
  },
  build: {
    outDir: 'dist',
  },
})
