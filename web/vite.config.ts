import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    proxy: {
      '/api': { target: process.env.AULAHUB_API ?? 'http://localhost:8080', changeOrigin: true },
    },
  },
  preview: {
    host: true,
    proxy: {
      '/api': { target: process.env.AULAHUB_API ?? 'http://localhost:8080', changeOrigin: true },
    },
  },
})
