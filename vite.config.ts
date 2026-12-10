import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// GitHub Pages 프로젝트 주소(/bold2026-kaia-survey/) 아래에서 동작한다.
// index.html = 설문, results.html = 부스 모니터용 실시간 결과 화면(다중 페이지).
export default defineConfig({
  base: '/bold2026-kaia-survey/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        results: path.resolve(__dirname, 'results.html'),
      },
    },
  },
})
