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
      // Only the wasm binaries + their loader glue are fetched at runtime
      // (wasmPaths = /ort/). The other ort.*.mjs entry bundles are ~21MB of
      // alternate bundler entry points our app never loads — skip them.
      targets: [
        { src: 'node_modules/onnxruntime-web/dist/*.wasm', dest: 'ort' },
        { src: 'node_modules/onnxruntime-web/dist/ort-wasm-*.mjs', dest: 'ort' },
      ],
    }),
  ],
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  server: { port: 5173 },
}))
