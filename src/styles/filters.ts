// Instant, non-neural looks. These run in a single pass (no model) and are
// offered alongside the neural styles. Add more here freely.

export interface Filter {
  id: string
  name: string
  apply: (img: ImageData) => ImageData
}

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b
const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v) | 0

/** Map every pixel through fn(r,g,b) -> [r,g,b]. */
function mapPixels(
  img: ImageData,
  fn: (r: number, g: number, b: number) => [number, number, number],
): ImageData {
  const out = new ImageData(img.width, img.height)
  const d = img.data
  const o = out.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = fn(d[i], d[i + 1], d[i + 2])
    o[i] = clamp(r)
    o[i + 1] = clamp(g)
    o[i + 2] = clamp(b)
    o[i + 3] = 255
  }
  return out
}

/** Separable box blur (approximate gaussian) over RGB. */
function boxBlur(src: ImageData, radius: number): ImageData {
  const { width: w, height: h, data: d } = src
  const tmp = new Float32Array(w * h * 3)
  const out = new ImageData(w, h)
  const o = out.data
  const win = radius * 2 + 1

  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let k = -radius; k <= radius; k++) {
        const x = Math.min(w - 1, Math.max(0, k))
        sum += d[(y * w + x) * 4 + c]
      }
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = sum / win
        const xo = Math.max(0, x - radius)
        const xn = Math.min(w - 1, x + radius + 1)
        sum += d[(y * w + xn) * 4 + c] - d[(y * w + xo) * 4 + c]
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let k = -radius; k <= radius; k++) {
        const y = Math.min(h - 1, Math.max(0, k))
        sum += tmp[(y * w + x) * 3 + c]
      }
      for (let y = 0; y < h; y++) {
        o[(y * w + x) * 4 + c] = sum / win
        const yo = Math.max(0, y - radius)
        const yn = Math.min(h - 1, y + radius + 1)
        sum += tmp[(yn * w + x) * 3 + c] - tmp[(yo * w + x) * 3 + c]
      }
    }
    for (let y = 0; y < h; y++) o[(y * w + x) * 4 + 3] = 255
  }
  return out
}

export const FILTERS: Filter[] = [
  {
    id: 'bw',
    name: 'B&W',
    apply: (img) => mapPixels(img, (r, g, b) => { const y = lum(r, g, b); return [y, y, y] }),
  },
  {
    id: 'noir',
    name: 'Noir',
    apply: (img) => mapPixels(img, (r, g, b) => { const y = (lum(r, g, b) - 128) * 1.4 + 118; return [y, y, y] }),
  },
  {
    id: 'sepia',
    name: 'Sepia',
    apply: (img) => mapPixels(img, (r, g, b) => [
      0.393 * r + 0.769 * g + 0.189 * b,
      0.349 * r + 0.686 * g + 0.168 * b,
      0.272 * r + 0.534 * g + 0.131 * b,
    ]),
  },
  {
    id: 'vintage',
    name: 'Vintage',
    apply: (img) => mapPixels(img, (r, g, b) => {
      const y = lum(r, g, b)
      const dr = r * 0.65 + y * 0.35
      const dg = g * 0.65 + y * 0.35
      const db = b * 0.65 + y * 0.35
      return [dr * 1.1 + 12, dg * 1.02 + 6, db * 0.88]
    }),
  },
  {
    id: 'pop',
    name: 'Pop Art',
    apply: (img) => mapPixels(img, (r, g, b) => {
      const y = lum(r, g, b)
      const q = (v: number) => Math.round((y + (v - y) * 1.7) / 56) * 56
      return [q(r), q(g), q(b)]
    }),
  },

  // --- procedural renderers ---
  {
    id: 'sketch',
    name: 'Sketch',
    apply: (img) => {
      const { width: w, height: h, data: d } = img
      const gray = new Float32Array(w * h)
      const inv = new ImageData(w, h)
      for (let p = 0; p < w * h; p++) {
        const y = lum(d[p * 4], d[p * 4 + 1], d[p * 4 + 2])
        gray[p] = y
        const v = 255 - y
        inv.data[p * 4] = v
        inv.data[p * 4 + 1] = v
        inv.data[p * 4 + 2] = v
        inv.data[p * 4 + 3] = 255
      }
      const blur = boxBlur(inv, Math.max(2, Math.round(w / 180)))
      const out = new ImageData(w, h)
      for (let p = 0; p < w * h; p++) {
        const base = gray[p]
        const t = blur.data[p * 4]
        const dodge = t >= 255 ? 255 : Math.min(255, (base * 255) / (255 - t))
        out.data[p * 4] = dodge
        out.data[p * 4 + 1] = dodge
        out.data[p * 4 + 2] = dodge
        out.data[p * 4 + 3] = 255
      }
      return out
    },
  },
  {
    id: 'comic',
    name: 'Comic',
    apply: (img) => {
      const { width: w, height: h, data: d } = img
      const out = new ImageData(w, h)
      const o = out.data
      const L = (x: number, y: number) => {
        const i = (y * w + x) * 4
        return lum(d[i], d[i + 1], d[i + 2])
      }
      const q = (v: number) => Math.round(v / 51) * 51 // 6 levels
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          let r = q(d[i])
          let g = q(d[i + 1])
          let b = q(d[i + 2])
          const gx = Math.abs(L(Math.min(w - 1, x + 1), y) - L(Math.max(0, x - 1), y))
          const gy = Math.abs(L(x, Math.min(h - 1, y + 1)) - L(x, Math.max(0, y - 1)))
          if (gx + gy > 36) { r *= 0.12; g *= 0.12; b *= 0.12 }
          o[i] = r
          o[i + 1] = g
          o[i + 2] = b
          o[i + 3] = 255
        }
      }
      return out
    },
  },
  {
    id: 'pixelate',
    name: 'Pixelate',
    apply: (img) => {
      const { width: w, height: h, data: d } = img
      const out = new ImageData(w, h)
      const o = out.data
      const bs = Math.max(4, Math.round(w / 90))
      for (let by = 0; by < h; by += bs) {
        for (let bx = 0; bx < w; bx += bs) {
          let r = 0, g = 0, b = 0, n = 0
          const ye = Math.min(h, by + bs)
          const xe = Math.min(w, bx + bs)
          for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) {
            const i = (y * w + x) * 4
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++
          }
          r /= n; g /= n; b /= n
          for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) {
            const i = (y * w + x) * 4
            o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 255
          }
        }
      }
      return out
    },
  },

  // --- film / LUT looks ---
  {
    id: 'tealorange',
    name: 'Teal · Orange',
    apply: (img) => mapPixels(img, (r, g, b) => {
      const y = lum(r, g, b) / 255
      const sh = 1 - y
      return [r + y * 26 - sh * 12, g + y * 6 + sh * 4, b + sh * 24 - y * 20]
    }),
  },
  {
    id: 'warmfilm',
    name: 'Warm Film',
    apply: (img) => mapPixels(img, (r, g, b) => {
      r = (r - 128) * 1.08 + 128
      g = (g - 128) * 1.05 + 128
      b = (b - 128) * 1.05 + 128
      return [r * 1.0 + 12, g * 0.98 + 6, b * 0.86 + 4]
    }),
  },
  {
    id: 'faded',
    name: 'Faded',
    apply: (img) => mapPixels(img, (r, g, b) => {
      const y = lum(r, g, b)
      r = y + (r - y) * 0.75
      g = y + (g - y) * 0.75
      b = y + (b - y) * 0.75
      return [r * 0.82 + 26, g * 0.82 + 26, b * 0.82 + 30]
    }),
  },
  {
    id: 'cool',
    name: 'Cool',
    apply: (img) => mapPixels(img, (r, g, b) => {
      const sh = 1 - lum(r, g, b) / 255
      return [r * 0.95 - sh * 6, g + sh * 4, b * 1.06 + sh * 14]
    }),
  },
]
