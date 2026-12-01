import * as ort from 'onnxruntime-web'
import { loadSession, getActiveEP } from './session'
import type { StylizeResult } from './stylize'

/**
 * 4x super-resolution with realesr-general-x4v3 (SRVGGNetCompact).
 *
 * RGB NCHW in 0..1, RGB out 0..1 at 4x. The net is fully convolutional, so it
 * runs at the input's own size. We cap the *input* (4x blows up fast) and use a
 * high-quality bicubic upscale of the same input as the before/after baseline,
 * so the compare slider shows plain upscaling vs. the model at matched size and
 * the strength slider blends between them.
 */
const B = import.meta.env.BASE_URL
const MODEL_URL = `${B}models/realesr-x4.onnx`
const SCALE = 4

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

export async function upscale(
  source: Source,
  opts: { maxInput?: number } = {},
): Promise<StylizeResult> {
  const { maxInput = 512 } = opts
  const session = await loadSession(MODEL_URL)

  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxInput)
  const inData = readPixels(drawTo(source, w, h, false))

  const input = toTensor(inData)
  const inName = session.inputNames[0]
  const outName = session.outputNames[0]

  const t0 = performance.now()
  const results = await session.run({ [inName]: input })
  const ms = performance.now() - t0

  const out = results[outName]
  const [, , oh, ow] = out.dims as number[]
  const styled = fromTensor(out.data as Float32Array, ow, oh)

  // Baseline: smooth (bicubic) upscale of the same input to the model's output
  // size, so compare + strength operate on matched dimensions.
  const original = readPixels(drawTo(source, ow, oh, true))

  return { styled, original, width: ow, height: oh, ep: getActiveEP(), ms }
}

function toTensor(img: ImageData): ort.Tensor {
  const { data, width, height } = img
  const size = width * height
  const f = new Float32Array(3 * size) // planar RGB (NCHW), 0..1
  for (let i = 0; i < size; i++) {
    f[i] = data[i * 4] / 255
    f[size + i] = data[i * 4 + 1] / 255
    f[2 * size + i] = data[i * 4 + 2] / 255
  }
  return new ort.Tensor('float32', f, [1, 3, height, width])
}

function fromTensor(data: Float32Array, width: number, height: number): ImageData {
  const size = width * height
  const out = new ImageData(width, height)
  for (let i = 0; i < size; i++) {
    out.data[i * 4] = clamp255(data[i] * 255)
    out.data[i * 4 + 1] = clamp255(data[size + i] * 255)
    out.data[i * 4 + 2] = clamp255(data[2 * size + i] * 255)
    out.data[i * 4 + 3] = 255
  }
  return out
}

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v)

function dimOf(s: Source, axis: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return axis === 'w' ? s.naturalWidth : s.naturalHeight
  return axis === 'w' ? s.width : s.height
}

/** Fit within max (keep aspect); snap to a multiple of 4 for clean 4x output. */
function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h))
  const snap = (x: number) => Math.max(4, Math.round((x * scale) / 4) * 4)
  return { w: snap(w), h: snap(h) }
}

function drawTo(source: CanvasImageSource, w: number, h: number, smooth: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = smooth
  if (smooth) ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, w, h)
  return c
}

function readPixels(c: HTMLCanvasElement): ImageData {
  return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
}

export { SCALE }
