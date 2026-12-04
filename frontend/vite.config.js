import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Бэкенд FastAPI (локально в песочнице слушает 127.0.0.1:8001)
const BACKEND = 'http://127.0.0.1:8001'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/auth': BACKEND,
      '/orders': BACKEND,
      '/webhooks': BACKEND,
      '/docs': BACKEND,
      '/openapi.json': BACKEND,
    },
  },
})
