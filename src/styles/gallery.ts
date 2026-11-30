export interface Style {
  id: string
  name: string
  /** URL of the ONNX model, served from /public/models. */
  model: string
}

// Fast-neural-style presets from the ONNX Model Zoo, converted to dynamic input
// (see scripts/prepare_models.sh). Add more here to grow the gallery.
// Model URLs are resolved against the app base so they work at a subpath
// (e.g. GitHub Pages: /StyleThatPhoto/models/...).
const B = import.meta.env.BASE_URL

export const STYLES: Style[] = [
  { id: 'candy', name: 'Candy', model: `${B}models/candy-dynamic.onnx` },
  { id: 'mosaic', name: 'Mosaic', model: `${B}models/mosaic-dynamic.onnx` },
  { id: 'rain-princess', name: 'Rain Princess', model: `${B}models/rain-princess-dynamic.onnx` },
  { id: 'udnie', name: 'Udnie', model: `${B}models/udnie-dynamic.onnx` },
  { id: 'pointilism', name: 'Pointilism', model: `${B}models/pointilism-dynamic.onnx` },
]
