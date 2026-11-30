import * as ort from 'onnxruntime-web'
import { loadSession, getActiveEP } from './session'

export interface StylizeResult {
  styled: ImageData
  original: ImageData
  width: number
  height: number
  ep: string
  ms: number
}

export interface StylizeOptions {
  /** Max long-side the model runs at. Bigger = sharper but slower. */
  maxSize?: number
  /**
   * Pixel normalization expected by the model.
   *  - 'direct' (default): raw 0..255, as the fast-neural-style models want.
   *  - 'tanh': scaled to -1..1 in, -1..1 out (AnimeGANv2 and most GANs).
   */
  norm?: 'direct' | 'tanh'
}

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

/**
 * Fast neural style transfer at the image's own aspect ratio.
 *
 * The models are fully convolutional with dynamic H/W axes (see
 * scripts/make_dynamic.py), so we infer at the display resolution directly —
 * no 224 square, no tiling, no seams. NCHW float32 in 0..255, no normalization.
 */
export async function stylize(
  source: Source,
  modelUrl: string,
  opts: StylizeOptions = {},
): Promise<StylizeResult> {
  const { maxSize = 768, norm = 'direct' } = opts
  const session = await loadSession(modelUrl)

  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxSize)
  const original = readPixels(drawTo(source, w, h))

  const input = imageDataToTensor(original, norm)
  const inputName = session.inputNames[0]
  const outputName = session.outputNames[0]

  const t0 = performance.now()
  const results = await session.run({ [inputName]: input })
  const ms = performance.now() - t0

  const out = results[outputName]
  const [, , oh, ow] = out.dims as number[]
  const styled = tensorToImageData(out.data as Float32Array, ow, oh, norm)

  return { styled, original, width: ow, height: oh, ep: getActiveEP(), ms }
}

/** Run an instant (non-neural) pixel filter through the same resize pipeline,
 *  so its output is interchangeable with a neural StylizeResult. */
export async function runFilter(
  source: Source,
  filter: (img: ImageData) => ImageData,
  opts: StylizeOptions = {},
): Promise<StylizeResult> {
  const { maxSize = 768 } = opts
  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxSize)
  const original = readPixels(drawTo(source, w, h))
  const t0 = performance.now()
  const styled = filter(original)
  const ms = performance.now() - t0
  return { styled, original, width: w, height: h, ep: 'cpu', ms }
}

function imageDataToTensor(img: ImageData, norm: 'direct' | 'tanh'): ort.Tensor {
  const { data, width, height } = img
  const size = width * height
  const f = new Float32Array(3 * size) // planar RGB (NCHW)
  const enc = norm === 'tanh' ? (v: number) => v / 127.5 - 1 : (v: number) => v
  for (let i = 0; i < size; i++) {
    f[i] = enc(data[i * 4])
    f[size + i] = enc(data[i * 4 + 1])
    f[2 * size + i] = enc(data[i * 4 + 2])
  }
  return new ort.Tensor('float32', f, [1, 3, height, width])
}

function tensorToImageData(
  data: Float32Array,
  width: number,
  height: number,
  norm: 'direct' | 'tanh',
): ImageData {
  const size = width * height
  const out = new ImageData(width, height)
  const dec = norm === 'tanh' ? (v: number) => (v + 1) * 127.5 : (v: number) => v
  for (let i = 0; i < size; i++) {
    out.data[i * 4] = clamp(dec(data[i]))
    out.data[i * 4 + 1] = clamp(dec(data[size + i]))
    out.data[i * 4 + 2] = clamp(dec(data[2 * size + i]))
    out.data[i * 4 + 3] = 255
  }
  return out
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v) | 0

function dimOf(s: Source, axis: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return axis === 'w' ? s.naturalWidth : s.naturalHeight
  return axis === 'w' ? s.width : s.height
}

/** Fit within maxSize (keep aspect) and snap to a multiple of 8 so the two
 *  stride-2 downsamples + two 2x upsamples round-trip to the same size. */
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
