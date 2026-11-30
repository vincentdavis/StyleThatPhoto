export interface Adjustments {
  brightness: number // 1 = unchanged
  contrast: number // 1 = unchanged
  saturation: number // 1 = unchanged
  warmth: number // 0 = unchanged (+ warmer, - cooler)
  vignette: number // 0 = none
}

export const NO_ADJUST: Adjustments = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  vignette: 0,
}

export interface AdjustControl {
  key: keyof Adjustments
  name: string
  min: number
  max: number
  step: number
  center: number
}

export const ADJUST_CONTROLS: AdjustControl[] = [
  { key: 'brightness', name: 'Brightness', min: 0.5, max: 1.5, step: 0.01, center: 1 },
  { key: 'contrast', name: 'Contrast', min: 0.5, max: 1.5, step: 0.01, center: 1 },
  { key: 'saturation', name: 'Saturation', min: 0, max: 2, step: 0.01, center: 1 },
  { key: 'warmth', name: 'Warmth', min: -0.5, max: 0.5, step: 0.01, center: 0 },
  { key: 'vignette', name: 'Vignette', min: 0, max: 1, step: 0.01, center: 0 },
]

export function isIdentity(a: Adjustments): boolean {
  return (
    a.brightness === 1 &&
    a.contrast === 1 &&
    a.saturation === 1 &&
    a.warmth === 0 &&
    a.vignette === 0
  )
}

/** Apply brightness/contrast/saturation/warmth/vignette in pixel space so the
 *  displayed result and the downloaded PNG match exactly. */
export function applyAdjustments(src: ImageData, a: Adjustments): ImageData {
  if (isIdentity(a)) return src
  const { width, height, data } = src
  const out = new ImageData(width, height)
  const o = out.data
  const { brightness: b, contrast: c, saturation: s, warmth, vignette } = a
  const wr = 1 + warmth
  const wb = 1 - warmth
  const cx = width / 2
  const cy = height / 2
  const maxD2 = cx * cx + cy * cy

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let r = data[i]
    let g = data[i + 1]
    let bl = data[i + 2]

    // brightness
    r *= b
    g *= b
    bl *= b
    // contrast
    r = (r - 128) * c + 128
    g = (g - 128) * c + 128
    bl = (bl - 128) * c + 128
    // warmth (push red up / blue down, or vice versa)
    r *= wr
    bl *= wb
    // saturation around luma
    if (s !== 1) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * bl
      r = gray + (r - gray) * s
      g = gray + (g - gray) * s
      bl = gray + (bl - gray) * s
    }
    // vignette (darker toward the corners)
    if (vignette > 0) {
      const x = p % width
      const y = (p / width) | 0
      const dx = x - cx
      const dy = y - cy
      const f = 1 - vignette * ((dx * dx + dy * dy) / maxD2)
      r *= f
      g *= f
      bl *= f
    }

    o[i] = clamp(r)
    o[i + 1] = clamp(g)
    o[i + 2] = clamp(bl)
    o[i + 3] = 255
  }
  return out
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v) | 0
