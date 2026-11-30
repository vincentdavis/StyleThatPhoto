# StyleThatPhoto

Prisma-style neural style transfer that runs **entirely in the browser** — no
server, photos never leave the device.

- **UI:** Vite + React + TypeScript
- **Engine:** [onnxruntime-web](https://onnxruntime.ai/) — WebGPU with a WASM fallback
- **Models:** pre-trained fast-neural-style `.onnx`, one per style (ONNX Model Zoo)

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173, drop in a photo, hit **Apply Candy**.

## Models

Fast-neural-style nets from the ONNX Model Zoo, converted to accept **any input
size** (`scripts/make_dynamic.py`) so the app runs at the photo's real
resolution and aspect ratio — no 224 cap, no tiling seams. Regenerate all five:

```bash
PYTHON=/path/to/venv/bin/python ./scripts/prepare_models.sh
```

**Add a style:** convert a new `.onnx` to dynamic input, drop it in
`public/models/`, and add an entry to `STYLES` in
[`src/styles/gallery.ts`](src/styles/gallery.ts).

## Performance

Inference runs on **WebGPU** where the browser supports it, else single-threaded
**WASM**. The **Quality** selector trades detail for speed (512 / 768 / 1152 px
long side); on WASM larger sizes take a few seconds, while WebGPU stays fast.

## Layout

```
public/models/   style .onnx models (git-ignored if large)
src/engine/      session.ts (ORT setup), stylize.ts (pre/infer/post)
src/styles/      gallery.ts  style registry
src/App.tsx      upload → stylize → strength → download
```

## Roadmap

- [x] In-browser inference — 5 neural styles + 5 instant filters
- [x] Full-resolution dynamic-input models (no 224 cap, no seams)
- [x] WebGPU + WASM backends, quality presets (speed/detail)
- [x] Before/after compare slider
- [x] Adjustments — brightness, contrast, saturation, warmth, vignette
- [ ] More neural styles (train in PyTorch → ONNX)
- [ ] PWA / offline, mobile tuning
