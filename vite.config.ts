import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

/**
 * Guards against Vite 8 on Windows intermittently caching `const __vite__css = ""`
 * when a CSS file is read mid-write or touched during rapid saves/HMR.
 */
function odimCssEmptyGuard(): Plugin {
  return {
    name: 'odim-css-empty-guard',
    apply: 'serve',
    enforce: 'post',
    async transform(code, id) {
      if (!/\.css($|\?)/.test(id) || id.includes('node_modules')) return null
      if (!code.includes('const __vite__css = ""')) return null

      const cleanId = path.normalize(id.split('?')[0])
      try {
        let raw = fs.readFileSync(cleanId, 'utf-8')
        if (!raw.trim()) {
          await new Promise((r) => setTimeout(r, 80))
          raw = fs.readFileSync(cleanId, 'utf-8')
        }
        if (raw.trim()) {
          return code.replace(
            'const __vite__css = ""',
            `const __vite__css = ${JSON.stringify(raw)}`
          )
        }
      } catch {
        // Ignore transient fs errors
      }
      return null
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    odimCssEmptyGuard(),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    watch: {
      ignored: ['**/server_py/**', '**/server/**', '**/*.db*', '**/dist/**', '**/media/**'],
      awaitWriteFinish: {
        stabilityThreshold: 120,
        pollInterval: 30,
      },
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false
      },
      // Realtime (chat, kanban, video) for users opening the app via the public link
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        ws: true,
        changeOrigin: true
      }
    }
  }
})
