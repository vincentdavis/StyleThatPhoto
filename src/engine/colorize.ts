import * as ort from 'onnxruntime-web'
import { loadSession, getActiveEP } from './session'
import type { StylizeResult } from './stylize'

/**
 * Photo colorization with richzhang's eccv16 model (Lab space).
 *
 * The network takes the L (lightness) channel and predicts the ab chroma
 * channels. We extract L from the image, run the model on a fixed 256x256 L
 * (what it was trained on), bilinearly upsample the predicted ab to the working
 * resolution, recombine with the full-res L, and convert Lab -> sRGB.
 *
 * Works on black-and-white photos (gives them colour) and on colour photos
 * (re-imagines the palette from luminance alone).
 */
const B = import.meta.env.BASE_URL
const MODEL_URL = `${B}models/colorization.onnx`
const IN = 256 // model input size

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

export async function colorize(
  source: Source,
  opts: { maxSize?: number } = {},
): Promise<StylizeResult> {
  const { maxSize = 768 } = opts
  const session = await loadSession(MODEL_URL)

  const { w, h } = fitSize(dimOf(source, 'w'), dimOf(source, 'h'), maxSize)
  const original = readPixels(drawTo(source, w, h))

  // Full-res L (0..100) and a 256x256 L for the model.
  const L = new Float32Array(w * h)
  for (let p = 0; p < w * h; p++) {
    L[p] = rgbToL(original.data[p * 4], original.data[p * 4 + 1], original.data[p * 4 + 2])
  }
  const L256 = resizeChannel(L, w, h, IN, IN)

  const input = new ort.Tensor('float32', L256, [1, 1, IN, IN])
  const inName = session.inputNames[0]
  const outName = session.outputNames[0]

  const t0 = performance.now()
  const out = await session.run({ [inName]: input })
  const ms = performance.now() - t0

  const ab = out[outName]
  const [, , oh, ow] = ab.dims as number[]
  const abData = ab.data as Float32Array
  const aCh = abData.subarray(0, ow * oh)
  const bCh = abData.subarray(ow * oh, 2 * ow * oh)
  const aFull = resizeChannel(aCh, ow, oh, w, h)
  const bFull = resizeChannel(bCh, ow, oh, w, h)

  const styled = new ImageData(w, h)
  for (let p = 0; p < w * h; p++) {
    const [r, g, b] = labToRgb(L[p], aFull[p], bFull[p])
    const i = p * 4
    styled.data[i] = r
    styled.data[i + 1] = g
    styled.data[i + 2] = b
    styled.data[i + 3] = 255
  }

  return { styled, original, width: w, height: h, ep: getActiveEP(), ms }
}

// --- sRGB <-> CIE Lab (D65) ---

const Xn = 0.95047, Yn = 1.0, Zn = 1.08883

function srgbToLinear(c: number): number {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
function linearToSrgb(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return clamp255(v * 255)
}
const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
const fInv = (t: number): number => {
  const t3 = t * t * t
  return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787
}

function rgbToL(r: number, g: number, b: number): number {
  const rl = srgbToLinear(r), gl = srgbToLinear(g), bl = srgbToLinear(b)
  const Y = (0.2126 * rl + 0.7152 * gl + 0.0722 * bl) / Yn
  return 116 * f(Y) - 16
}

function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const X = Xn * fInv(fx)
  const Y = Yn * fInv(fy)
  const Z = Zn * fInv(fz)
  const rl = 3.2406 * X - 1.5372 * Y - 0.4986 * Z
  const gl = -0.9689 * X + 1.8758 * Y + 0.0415 * Z
  const bl = 0.0557 * X - 0.204 * Y + 1.057 * Z
  return [linearToSrgb(rl), linearToSrgb(gl), linearToSrgb(bl)]
}

// --- helpers ---

/** Bilinear resize of a single float channel. */
function resizeChannel(
  src: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Float32Array {
  if (sw === dw && sh === dh) return src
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

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v)

function dimOf(s: Source, axis: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return axis === 'w' ? s.naturalWidth : s.naturalHeight
  return axis === 'w' ? s.width : s.height
}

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
