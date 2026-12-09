import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// VITE_BASE=/DataToolHub/ khi deploy GitHub Pages dạng project site
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  server: process.env.DATATOOLHUB_LOCAL_API
    ? { proxy: { '/api': process.env.DATATOOLHUB_LOCAL_API } }
    : undefined,
  build: { rollupOptions: { output: { manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom'], libs: ['sql-formatter', 'js-yaml', 'exifr', 'axios'] } } } },
})
