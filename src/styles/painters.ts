export interface PainterStyle {
  id: string
  name: string
  /** URL of the ONNX model, served from /public/models. */
  model: string
}

// CycleGAN photo→painting generators (junyanz pretrained style_* models,
// ResnetGenerator 9-blocks, exported to ONNX fp16 with dynamic NCHW axes).
// Like the anime generators they use tanh normalization (-1..1 in and out),
// so the engine runs them with { norm: 'tanh' }.
const B = import.meta.env.BASE_URL

export const PAINTER_STYLES: PainterStyle[] = [
  { id: 'painter-monet', name: 'Monet', model: `${B}models/painter-monet.onnx` },
  { id: 'painter-vangogh', name: 'Van Gogh', model: `${B}models/painter-vangogh.onnx` },
  { id: 'painter-cezanne', name: 'Cézanne', model: `${B}models/painter-cezanne.onnx` },
  { id: 'painter-ukiyoe', name: 'Ukiyo-e', model: `${B}models/painter-ukiyoe.onnx` },
]
