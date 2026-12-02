import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { recipeCatalog } from './recipeCatalog.mjs'

export default defineConfig({
  plugins: [vue(), recipeCatalog()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
