import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// onnxruntime-web ships its wasm/jsep binaries in dist/. Copy them so they are
// served at /ort/ in both dev and build; session.ts points wasmPaths there.
export default defineConfig({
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
})
