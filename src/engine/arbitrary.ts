import * as tf from '@tensorflow/tfjs'
import type { StylizeResult } from './stylize'

// Arbitrary (any-style-image) transfer via Magenta's two-network model:
//   styleNet(styleImage) -> 100-d bottleneck;  transformNet(content, bottleneck) -> stylized.
// Ported TF.js models from reiinakano/arbitrary-image-stylization-tfjs.

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap

const B = import.meta.env.BASE_URL
let styleNet: tf.GraphModel | null = null
let transformNet: tf.GraphModel | null = null

async function load(): Promise<void> {
  if (!styleNet) styleNet = await tf.loadGraphModel(`${B}models/arbitrary/style/model.json`)
  if (!transformNet) transformNet = await tf.loadGraphModel(`${B}models/arbitrary/transformer/model.json`)
}

export async function stylizeArbitrary(
  content: Source,
  style: Source,
  opts: { maxSize?: number; styleSize?: number } = {},
): Promise<StylizeResult> {
  const { maxSize = 768, styleSize = 256 } = opts
  await load()

  const cs = fitSize(dimOf(content, 'w'), dimOf(content, 'h'), maxSize)
  const contentCanvas = drawTo(content, cs.w, cs.h)
  const original = readPixels(contentCanvas)

  const ss = fitSize(dimOf(style, 'w'), dimOf(style, 'h'), styleSize)
  const styleCanvas = drawTo(style, ss.w, ss.h)

  const t0 = performance.now()
  const outTensor = tf.tidy(() => {
    const c = tf.browser.fromPixels(contentCanvas).toFloat().div(255).expandDims()
    const s = tf.browser.fromPixels(styleCanvas).toFloat().div(255).expandDims()
    const bottleneck = styleNet!.predict(s) as tf.Tensor
    const stylized = transformNet!.predict([c, bottleneck]) as tf.Tensor
    return (stylized.squeeze() as tf.Tensor3D).clipByValue(0, 1) as tf.Tensor3D
  })
  const rgba = await tf.browser.toPixels(outTensor)
  outTensor.dispose()
  const ms = performance.now() - t0

  const styled = new ImageData(rgba, cs.w, cs.h)
  return { styled, original, width: cs.w, height: cs.h, ep: 'tfjs-' + tf.getBackend(), ms }
}

function dimOf(s: Source, a: 'w' | 'h'): number {
  if (s instanceof HTMLImageElement) return a === 'w' ? s.naturalWidth : s.naturalHeight
  return a === 'w' ? s.width : s.height
}

function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const sc = Math.min(1, max / Math.max(w, h))
  const snap = (x: number) => Math.max(8, Math.round((x * sc) / 8) * 8)
  return { w: snap(w), h: snap(h) }
}

function drawTo(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(src, 0, 0, w, h)
  return c
}

function readPixels(c: HTMLCanvasElement): ImageData {
  return c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
}
