import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // En desarrollo FastAPI suele escuchar en 8000; el proxy mantiene las
    // llamadas relativas /api/* y evita problemas de CORS.
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  build: {
    outDir: 'dist',
  },
})
