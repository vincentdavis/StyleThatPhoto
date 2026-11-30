export interface CartoonStyle {
  id: string
  name: string
  /** URL of the ONNX model, served from /public/models. */
  model: string
}

// AnimeGANv2 generators (bryandlee PyTorch exports, opset 11, dynamic NCHW).
// Unlike the fast-neural-style models these expect tanh normalization
// (-1..1 in and out), so the engine runs them with { norm: 'tanh' }.
const B = import.meta.env.BASE_URL

export const CARTOON_STYLES: CartoonStyle[] = [
  { id: 'anime-hayao', name: 'Hayao', model: `${B}models/anime-hayao.onnx` },
  { id: 'anime-shinkai', name: 'Shinkai', model: `${B}models/anime-shinkai.onnx` },
  { id: 'anime-paprika', name: 'Paprika', model: `${B}models/anime-paprika.onnx` },
]
