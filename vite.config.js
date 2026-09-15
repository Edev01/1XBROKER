import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const scrapperUrl = (env.VITE_SCRAPPER_URL || 'http://localhost:3000').replace(/\/$/, '')

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      proxy: {
        '/ml-api': {
          target: scrapperUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ml-api/, ''),
        },
      },
    },
  }
})
