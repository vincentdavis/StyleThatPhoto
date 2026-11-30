import * as ort from 'onnxruntime-web'
import { loadSession, getActiveEP } from './session'

/** Background treatments applied outside the matted subject. */
export type PortraitBg = 'blur' | 'bw' | 'spotlight'

export interface PortraitStyle {
  id: PortraitBg
  name: string
}

export const PORTRAIT_STYLES: PortraitStyle[] = [
  { id: 'blur', name: 'Blur BG' },
  { id: 'bw', name: 'B&W BG' },
  { id: 'spotlight', name: 'Spotlight' },
]

/** A computed alpha matte plus the original pixels it aligns to. Cache this so
 *  changing the background effect or amount recomposes without re-running the
 *  (slow) segmentation model. */
export interface Matte {
  alpha: Float32Array // length width*height, 0..1
  original: ImageData
  width: number
  height: number
  ep: string
  ms: number
}

const B = import.meta.env.BASE_URL
const MODEL_URL = `${B}models/portrait-matting.onnx`

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

/**
 * Run MODNet to get a soft alpha matte of the subject.
 *
 * MODNet (opset 11, dynamic NCHW) wants tanh-normalized input (-1..1) and
 * downsamples by 32, so the working size is snapped to a multiple of 32. The
 * output is a single-channel matte in 0..1 at the same H/W, so it aligns 1:1
 * with `original` and needs no resize.
 */
export async function segmentPortrait(
  source: Source,
  opts: { maxSize?: number } = {},
): Promise<Matte> {
  const { maxSize = 768 } = opts
  const session = await loadSession(MODEL_URL)

  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxSize)
  const original = readPixels(drawTo(source, w, h))

  const input = toTensor(original)
  const inName = session.inputNames[0]
  const outName = session.outputNames[0]

  const t0 = performance.now()
  const results = await session.run({ [inName]: input })
  const ms = performance.now() - t0

  const alpha = Float32Array.from(results[outName].data as Float32Array)
  return { alpha, original, width: w, height: h, ep: getActiveEP(), ms }
}

/**
 * Composite the subject over a treated background.
 *   out = subject * alpha + effect(background, amount) * (1 - alpha)
 * `amount` (0..1) controls effect intensity: blur radius, darkness, or
 * desaturation. Pure pixel work — cheap enough to run live on a slider.
 */
export function composePortrait(
  m: Matte,
  bg: PortraitBg,
  amount: number,
): ImageData {
  const { original, alpha, width, height } = m
  const back = backgroundEffect(original, bg, amount)
  const out = new ImageData(width, height)
  const n = width * height
  for (let p = 0; p < n; p++) {
    const a = clamp01(alpha[p])
    const i = p * 4
    for (let k = 0; k < 3; k++) {
      out.data[i + k] = original.data[i + k] * a + back.data[i + k] * (1 - a)
    }
    out.data[i + 3] = 255
  }
  return out
}

function backgroundEffect(img: ImageData, bg: PortraitBg, amount: number): ImageData {
  const t = clamp01(amount)
  if (bg === 'blur') {
    const r = Math.max(1, Math.round((Math.max(img.width, img.height) / 120) * (0.4 + 2.2 * t)))
    return boxBlur(img, r)
  }
  if (bg === 'bw') return desaturate(img, t)
  return darken(img, 1 - 0.9 * t) // spotlight: t=0 untouched, t=1 near-black
}

/** Mix each pixel toward its luminance by `amount` (1 = fully gray). */
function desaturate(img: ImageData, amount: number): ImageData {
  const out = new ImageData(img.width, img.height)
  for (let i = 0; i < img.data.length; i += 4) {
    const y = lum(img.data[i], img.data[i + 1], img.data[i + 2])
    for (let k = 0; k < 3; k++) out.data[i + k] = img.data[i + k] + (y - img.data[i + k]) * amount
    out.data[i + 3] = 255
  }
  return out
}

function darken(img: ImageData, factor: number): ImageData {
  const out = new ImageData(img.width, img.height)
  for (let i = 0; i < img.data.length; i += 4) {
    out.data[i] = img.data[i] * factor
    out.data[i + 1] = img.data[i + 1] * factor
    out.data[i + 2] = img.data[i + 2] * factor
    out.data[i + 3] = 255
  }
  return out
}

/** Separable box blur, two passes ≈ a gaussian bokeh. */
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

function toTensor(img: ImageData): ort.Tensor {
  const { data, width, height } = img
  const size = width * height
  const f = new Float32Array(3 * size)
  for (let i = 0; i < size; i++) {
    f[i] = data[i * 4] / 127.5 - 1
    f[size + i] = data[i * 4 + 1] / 127.5 - 1
    f[2 * size + i] = data[i * 4 + 2] / 127.5 - 1
  }
  return new ort.Tensor('float32', f, [1, 3, height, width])
}

const lum = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const clampIdx = (i: number, n: number): number => (i < 0 ? 0 : i >= n ? n - 1 : i)

function dimOf(s: Source, axis: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return axis === 'w' ? s.naturalWidth : s.naturalHeight
  return axis === 'w' ? s.width : s.height
}

/** Fit within maxSize (keep aspect), snap to a multiple of 32 for MODNet. */
function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h))
  const snap = (x: number) => Math.max(32, Math.round((x * scale) / 32) * 32)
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
