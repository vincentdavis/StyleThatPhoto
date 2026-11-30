// Instant, non-neural looks. These run in a single pixel pass (no model) and
// are offered alongside the neural styles. Add more here freely.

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

export const FILTERS: Filter[] = [
  {
    id: 'bw',
    name: 'B&W',
    apply: (img) =>
      mapPixels(img, (r, g, b) => {
        const y = lum(r, g, b)
        return [y, y, y]
      }),
  },
  {
    id: 'noir',
    name: 'Noir',
    apply: (img) =>
      mapPixels(img, (r, g, b) => {
        const y = (lum(r, g, b) - 128) * 1.4 + 118
        return [y, y, y]
      }),
  },
  {
    id: 'sepia',
    name: 'Sepia',
    apply: (img) =>
      mapPixels(img, (r, g, b) => [
        0.393 * r + 0.769 * g + 0.189 * b,
        0.349 * r + 0.686 * g + 0.168 * b,
        0.272 * r + 0.534 * g + 0.131 * b,
      ]),
  },
  {
    id: 'vintage',
    name: 'Vintage',
    apply: (img) =>
      mapPixels(img, (r, g, b) => {
        const y = lum(r, g, b)
        // desaturate a touch, then warm
        const dr = r * 0.65 + y * 0.35
        const dg = g * 0.65 + y * 0.35
        const db = b * 0.65 + y * 0.35
        return [dr * 1.1 + 12, dg * 1.02 + 6, db * 0.88]
      }),
  },
  {
    id: 'pop',
    name: 'Pop Art',
    apply: (img) =>
      mapPixels(img, (r, g, b) => {
        const y = lum(r, g, b)
        // boost saturation, then posterize
        const q = (v: number) => Math.round((y + (v - y) * 1.7) / 56) * 56
        return [q(r), q(g), q(b)]
      }),
  },
]
