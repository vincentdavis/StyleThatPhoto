import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// onnxruntime-web ships its wasm/jsep binaries in dist/. Copy them so they are
// served under <base>/ort/ in both dev and build; session.ts resolves wasmPaths
// from import.meta.env.BASE_URL. The production base matches the GitHub Pages
// project path (https://<user>.github.io/StyleThatPhoto/).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/StyleThatPhoto/' : '/',
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: 'node_modules/onnxruntime-web/dist/*.wasm', dest: 'ort' },
        { src: 'node_modules/onnxruntime-web/dist/*.mjs', dest: 'ort' },
      ],
    }),
  ],
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  server: { port: 5173 },
}))
