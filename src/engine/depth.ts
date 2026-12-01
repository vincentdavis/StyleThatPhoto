import * as ort from 'onnxruntime-web'
import { loadSession, getActiveEP } from './session'

/** Depth-driven treatments, selected from the picker. */
export type DepthKind = 'dof' | 'fog' | 'pop'

export interface DepthStyle {
  id: DepthKind
  name: string
}

export const DEPTH_STYLES: DepthStyle[] = [
  { id: 'dof', name: 'Depth blur' },
  { id: 'fog', name: 'Fog' },
  { id: 'pop', name: '3D pop' },
]

/** A per-pixel depth map (0..1, 1 = nearest) plus the pixels it aligns to.
 *  Cache this so switching the effect or amount recomposes without re-running
 *  the (slow) depth model. */
export interface DepthMap {
  depth: Float32Array // length width*height, 0..1, 1 = near
  original: ImageData
  width: number
  height: number
  ep: string
  ms: number
}

const B = import.meta.env.BASE_URL
const MODEL_URL = `${B}models/depth-small.onnx`
const IN = 256 // MiDaS small fixed input size
// ImageNet normalization the MiDaS transform expects.
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

/**
 * Estimate relative depth with MiDaS v2.1 small.
 *
 * The model takes a fixed 256x256 ImageNet-normalized RGB image and returns a
 * 256x256 inverse-depth map (larger = nearer). We run it at 256, bilinearly
 * upsample the map to the working resolution, and min-max normalize to 0..1 so
 * 1 = the nearest point in the frame.
 */
export async function estimateDepth(
  source: Source,
  opts: { maxSize?: number } = {},
): Promise<DepthMap> {
  const { maxSize = 768 } = opts
  const session = await loadSession(MODEL_URL)

  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxSize)
  const original = readPixels(drawTo(source, w, h))
  const in256 = readPixels(drawTo(source, IN, IN))

  const input = toTensor(in256)
  const inName = session.inputNames[0]
  const outName = session.outputNames[0]

  const t0 = performance.now()
  const out = await session.run({ [inName]: input })
  const ms = performance.now() - t0

  const raw = out[outName].data as Float32Array // 256x256 inverse depth
  const depthWork = resizeChannel(raw, IN, IN, w, h)
  normalize(depthWork)

  return { depth: depthWork, original, width: w, height: h, ep: getActiveEP(), ms }
}

/**
 * Composite a depth-driven effect. Pure pixel work, cheap enough to run live on
 * a slider. `amount` (0..1) scales the effect intensity.
 */
export function composeDepth(m: DepthMap, kind: DepthKind, amount: number): ImageData {
  const t = clamp01(amount)
  if (kind === 'dof') return depthOfField(m, t)
  if (kind === 'fog') return fog(m, t)
  return pop(m, t)
}

/** Keep the nearest plane sharp, blur everything by how far it recedes. */
function depthOfField(m: DepthMap, t: number): ImageData {
  const { original, depth, width, height } = m
  const r = Math.max(1, Math.round((Math.max(width, height) / 110) * (0.5 + 1.8 * t)))
  const blurred = boxBlur(original, r)
  const out = new ImageData(width, height)
  const n = width * height
  for (let p = 0; p < n; p++) {
    const far = clamp01((1 - depth[p]) * (0.3 + 1.7 * t)) // 0 near .. 1 far
    const i = p * 4
    for (let k = 0; k < 3; k++) {
      out.data[i + k] = original.data[i + k] * (1 - far) + blurred.data[i + k] * far
    }
    out.data[i + 3] = 255
  }
  return out
}

/** Fade distant pixels toward an atmospheric haze colour. */
function fog(m: DepthMap, t: number): ImageData {
  const { original, depth, width, height } = m
  const FOG = [236, 239, 243]
  const out = new ImageData(width, height)
  const n = width * height
  for (let p = 0; p < n; p++) {
    const far = clamp01((1 - depth[p]) * t * 1.2)
    const i = p * 4
    for (let k = 0; k < 3; k++) {
      out.data[i + k] = original.data[i + k] * (1 - far) + FOG[k] * far
    }
    out.data[i + 3] = 255
  }
  return out
}

/** 3D pop: lift and warm the foreground, sink and cool the background. */
function pop(m: DepthMap, t: number): ImageData {
  const { original, depth, width, height } = m
  const out = new ImageData(width, height)
  const n = width * height
  for (let p = 0; p < n; p++) {
    const f = (depth[p] - 0.5) * 2 // -1 far .. +1 near
    const i = p * 4
    const bright = 1 + 0.28 * t * f // near brighter, far darker
    const warm = 10 * t * f // near warmer, far cooler
    const r = original.data[i]
    const g = original.data[i + 1]
    const b = original.data[i + 2]
    const y = 0.299 * r + 0.587 * g + 0.114 * b
    // Desaturate the background (negative f), keep/boost the foreground.
    const sat = 1 + 0.25 * t * f
    out.data[i] = clamp255((y + (r - y) * sat) * bright + warm)
    out.data[i + 1] = clamp255((y + (g - y) * sat) * bright)
    out.data[i + 2] = clamp255((y + (b - y) * sat) * bright - warm)
    out.data[i + 3] = 255
  }
  return out
}

// --- model I/O ---

function toTensor(img: ImageData): ort.Tensor {
  const { data, width, height } = img
  const size = width * height
  const f = new Float32Array(3 * size)
  for (let i = 0; i < size; i++) {
    f[i] = (data[i * 4] / 255 - MEAN[0]) / STD[0]
    f[size + i] = (data[i * 4 + 1] / 255 - MEAN[1]) / STD[1]
    f[2 * size + i] = (data[i * 4 + 2] / 255 - MEAN[2]) / STD[2]
  }
  return new ort.Tensor('float32', f, [1, 3, height, width])
}

/** Stretch a depth buffer to the full 0..1 range in place (1 = nearest). */
function normalize(d: Float32Array): void {
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < d.length; i++) {
    if (d[i] < min) min = d[i]
    if (d[i] > max) max = d[i]
  }
  const span = max - min || 1
  for (let i = 0; i < d.length; i++) d[i] = (d[i] - min) / span
}

// --- pixel helpers (box blur shared with the portrait path's approach) ---

function boxBlur(img: ImageData, r: number): ImageData {
  let cur = img
  for (let pass = 0; pass < 2; pass++) {
    cur = blurH(cur, r)
    cur = blurV(cur, r)
  }
  return cur
}

function blurH(img: ImageData, r: number): ImageData {
  const { width: w, height: h, data } = img
  const out = new ImageData(w, h)
  const win = 2 * r + 1
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let x = -r; x <= r; x++) sum += data[(y * w + clampIdx(x, w)) * 4 + c]
      for (let x = 0; x < w; x++) {
        out.data[(y * w + x) * 4 + c] = sum / win
        sum +=
          data[(y * w + clampIdx(x + r + 1, w)) * 4 + c] -
          data[(y * w + clampIdx(x - r, w)) * 4 + c]
      }
    }
    for (let x = 0; x < w; x++) out.data[(y * w + x) * 4 + 3] = 255
  }
  return out
}

function blurV(img: ImageData, r: number): ImageData {
  const { width: w, height: h, data } = img
  const out = new ImageData(w, h)
  const win = 2 * r + 1
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let y = -r; y <= r; y++) sum += data[(clampIdx(y, h) * w + x) * 4 + c]
      for (let y = 0; y < h; y++) {
        out.data[(y * w + x) * 4 + c] = sum / win
        sum +=
          data[(clampIdx(y + r + 1, h) * w + x) * 4 + c] -
          data[(clampIdx(y - r, h) * w + x) * 4 + c]
      }
    }
  }
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255
  return out
}

/** Bilinear resize of a single float channel. */
function resizeChannel(
  src: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Float32Array {
  if (sw === dw && sh === dh) return Float32Array.from(src)
  const out = new Float32Array(dw * dh)
  const sx = sw / dw
  const sy = sh / dh
  for (let y = 0; y < dh; y++) {
    const fy = (y + 0.5) * sy - 0.5
    const y0 = Math.max(0, Math.floor(fy))
    const y1 = Math.min(sh - 1, y0 + 1)
    const wy = fy - y0
    for (let x = 0; x < dw; x++) {
      const fx = (x + 0.5) * sx - 0.5
      const x0 = Math.max(0, Math.floor(fx))
      const x1 = Math.min(sw - 1, x0 + 1)
      const wx = fx - x0
      const top = src[y0 * sw + x0] * (1 - wx) + src[y0 * sw + x1] * wx
      const bot = src[y1 * sw + x0] * (1 - wx) + src[y1 * sw + x1] * wx
      out[y * dw + x] = top * (1 - wy) + bot * wy
    }
  }
  return out
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v)
const clampIdx = (i: number, n: number): number => (i < 0 ? 0 : i >= n ? n - 1 : i)

function dimOf(s: Source, axis: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return axis === 'w' ? s.naturalWidth : s.naturalHeight
  return axis === 'w' ? s.width : s.height
}

/** Fit within maxSize (keep aspect), snap to a multiple of 8. */
function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h))
  const snap = (x: number) => Math.max(8, Math.round((x * scale) / 8) * 8)
  return { w: snap(w), h: snap(h) }
}

function drawTo(source: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(source, 0, 0, w, h)
  return c
}

function readPixels(c: HTMLCanvasElement): ImageData {
  return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
}
