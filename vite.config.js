import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  build: {
    target: ['es2020', 'safari14', 'chrome87'],
    chunkSizeWarningLimit: 1500,
  },
})
