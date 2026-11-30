export interface Style {
  id: string
  name: string
  /** URL of the ONNX model, served from /public/models. */
  model: string
}

// Fast-neural-style presets from the ONNX Model Zoo, converted to dynamic input
// (see scripts/prepare_models.sh). Add more here to grow the gallery.
export const STYLES: Style[] = [
  { id: 'candy', name: 'Candy', model: '/models/candy-dynamic.onnx' },
  { id: 'mosaic', name: 'Mosaic', model: '/models/mosaic-dynamic.onnx' },
  { id: 'rain-princess', name: 'Rain Princess', model: '/models/rain-princess-dynamic.onnx' },
  { id: 'udnie', name: 'Udnie', model: '/models/udnie-dynamic.onnx' },
  { id: 'pointilism', name: 'Pointilism', model: '/models/pointilism-dynamic.onnx' },
]
