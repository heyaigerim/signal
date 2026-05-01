import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/mock': {
        target: 'http://localhost:5001',
        rewrite: path => path.replace(/^\/mock/, '')
      }
    }
  }
})
