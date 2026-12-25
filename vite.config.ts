import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  worker: {format:'iife',rolldownOptions:{output:{codeSplitting:false}}},
  build: {
    target: ['es2022', 'chrome111', 'safari16.4', 'firefox115'],
    assetsInlineLimit: 4096,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1000,
  },
  server: { port: 5273, strictPort: true },
  preview: { port: 5276, strictPort: true }
})
