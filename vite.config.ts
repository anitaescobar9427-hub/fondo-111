import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Los datos financieros NUNCA se guardan en el repositorio.
// - Modo "local": empaqueta local-data/seed.json (ignorado por git) en un solo HTML para ver sin internet.
// - Modo normal (producción): no lleva datos; los lee de Supabase después del login.
export default defineConfig(({ mode }) => {
  const local = mode === 'vista-local'
  const seed = resolve(__dirname, 'local-data/seed.json')
  return {
    base: './',
    plugins: [react(), tailwindcss(), ...(local ? [viteSingleFile()] : [])],
    resolve: {
      alias: {
        '@seed': local && existsSync(seed) ? seed : resolve(__dirname, 'src/lib/empty-seed.json'),
      },
    },
    define: { __EMBEDDED__: JSON.stringify(local) },
    build: { outDir: local ? 'dist-local' : 'dist', chunkSizeWarningLimit: 2000 },
  }
})
