import * as ort from 'onnxruntime-web'

// Serve the ort wasm/jsep binaries locally (copied by vite-plugin-static-copy).
ort.env.wasm.wasmPaths = import.meta.env.BASE_URL + 'ort/'
// Single-threaded WASM: reliable everywhere and needs no cross-origin isolation
// (COOP/COEP), which would otherwise break loading cross-origin resources in
// production. WebGPU is the fast path where the browser supports it.
ort.env.wasm.numThreads = 1

const cache = new Map<string, Promise<ort.InferenceSession>>()
let activeEP = 'unknown'

export function getActiveEP(): string {
  return activeEP
}

/** Load (and cache) an inference session for a model URL. */
export function loadSession(modelUrl: string): Promise<ort.InferenceSession> {
  let p = cache.get(modelUrl)
  if (!p) {
    p = createSession(modelUrl)
    cache.set(modelUrl, p)
  }
  return p
}

async function createSession(modelUrl: string): Promise<ort.InferenceSession> {
  const res = await fetch(modelUrl)
  if (!res.ok) throw new Error(`Failed to fetch model (${res.status}): ${modelUrl}`)
  const buf = await res.arrayBuffer()

  // Try WebGPU first, fall back to WASM.
  try {
    const s = await ort.InferenceSession.create(buf, { executionProviders: ['webgpu'] })
    activeEP = 'webgpu'
    return s
  } catch (e) {
    console.warn('[engine] WebGPU unavailable, falling back to WASM', e)
    const s = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] })
    activeEP = 'wasm'
    return s
  }
}
