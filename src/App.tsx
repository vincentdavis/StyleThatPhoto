import { useEffect, useRef, useState } from 'react'
import { stylize, runFilter, type StylizeResult } from './engine/stylize'
import { STYLES } from './styles/gallery'
import { CARTOON_STYLES } from './styles/cartoon'
import { PAINTER_STYLES } from './styles/painters'
import { FILTERS } from './styles/filters'
import { ART_STYLES } from './styles/art'
import {
  PORTRAIT_STYLES,
  composePortrait,
  segmentPortrait,
  type Matte,
  type PortraitBg,
} from './engine/portrait'
import { colorize } from './engine/colorize'
import { upscale } from './engine/superres'
import {
  DEPTH_STYLES,
  estimateDepth,
  composeDepth,
  type DepthMap,
  type DepthKind,
} from './engine/depth'

const RESTORE = [
  { id: 'colorize', name: 'Colorize' },
  { id: 'upscale', name: 'Upscale 4×' },
]
import {
  ADJUST_CONTROLS,
  NO_ADJUST,
  applyAdjustments,
  type Adjustments,
} from './engine/adjust'
import { SHOWCASE, SHOWCASE_CATEGORIES, type ShowcaseItem } from './showcase'
import './App.css'

const BASE = import.meta.env.BASE_URL

const QUALITY = [
  { id: 'fast', name: 'Fast', maxSize: 512 },
  { id: 'standard', name: 'Standard', maxSize: 768 },
  { id: 'high', name: 'High', maxSize: 1152 },
  { id: 'ultra', name: 'Ultra', maxSize: 1536 },
]

// Export dimensions (long side). The effect is processed at `maxSize`; the
// finished composite is then high-quality resampled up to the chosen size on
// download, so files can be delivered at up to 8K regardless of quality preset.
// (Running the neural nets at 8K directly would need multi-GB activation
// tensors and crash the browser.)
const EXPORT_SIZES = [
  { id: 'native', name: 'Native', px: 0 },
  { id: '2k', name: '2K', px: 2048 },
  { id: '4k', name: '4K', px: 3840 },
  { id: '8k', name: '8K', px: 7680 },
]

type Selection =
  | { kind: 'style'; id: string }
  | { kind: 'cartoon'; id: string }
  | { kind: 'painter'; id: string }
  | { kind: 'portrait'; id: PortraitBg }
  | { kind: 'depth'; id: DepthKind }
  | { kind: 'colorize' }
  | { kind: 'upscale' }
  | { kind: 'filter'; id: string }
  | { kind: 'art'; id: string }
  | { kind: 'custom' }

export default function App() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [result, setResult] = useState<StylizeResult | null>(null)
  const [strength, setStrength] = useState(1)
  const [adjust, setAdjust] = useState<Adjustments>(NO_ADJUST)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [sel, setSel] = useState<Selection>({ kind: 'style', id: STYLES[0].id })
  const [customStyle, setCustomStyle] = useState<HTMLImageElement | null>(null)
  const [qualityId, setQualityId] = useState('standard')
  const [exportId, setExportId] = useState('native')
  const [bgAmount, setBgAmount] = useState(0.6)
  const arbWarmed = useRef(false)
  // Cached portrait matte (keyed by source image) so switching the background
  // effect or amount recomposes instantly without re-running segmentation.
  const matteRef = useRef<{ img: HTMLImageElement; matte: Matte } | null>(null)
  // Cached depth map (same recompose-instantly trick as the portrait matte).
  const depthRef = useRef<{ img: HTMLImageElement; map: DepthMap } | null>(null)
  // Set when a showcase tile loads a photo: auto-run once the image is ready.
  const autoRunRef = useRef(false)

  const maxSize = QUALITY.find((q) => q.id === qualityId)!.maxSize
  const effectName = nameFor(sel)

  const select = (next: Selection) => {
    setSel(next)
    setResult(null)
    setStatus('')
  }

  const onFile = (file: File) => {
    const el = new Image()
    el.onload = () => {
      setImg(el)
      setResult(null)
      setStatus('')
    }
    el.src = URL.createObjectURL(file)
  }

  const onStyleUpload = (file: File) => {
    const el = new Image()
    el.onload = () => {
      setCustomStyle(el)
      select({ kind: 'custom' })
    }
    el.src = URL.createObjectURL(file)
  }

  const pickSample = async (item: ShowcaseItem) => {
    try {
      let el = await loadImage(`${BASE}samples/sources/${item.src}.jpg`)
      if (item.gray) el = await grayscale(el)
      setSel(item.sel as Selection)
      setResult(null)
      setStatus('')
      autoRunRef.current = true
      setImg(el)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setStatus('Could not load sample')
    }
  }

  const run = async () => {
    if (!img) return
    setBusy(true)
    try {
      let res: StylizeResult
      if (sel.kind === 'style') {
        setStatus('Stylizing…')
        res = await stylize(img, STYLES.find((s) => s.id === sel.id)!.model, { maxSize })
      } else if (sel.kind === 'cartoon') {
        setStatus('Cartooning…')
        res = await stylize(img, CARTOON_STYLES.find((c) => c.id === sel.id)!.model, {
          maxSize,
          norm: 'tanh',
        })
      } else if (sel.kind === 'painter') {
        setStatus('Painting (first run ~10s)…')
        res = await stylize(img, PAINTER_STYLES.find((p) => p.id === sel.id)!.model, {
          maxSize,
          norm: 'tanh',
        })
      } else if (sel.kind === 'portrait') {
        let cached = matteRef.current
        if (!cached || cached.img !== img) {
          setStatus('Finding subject (first run ~10s)…')
          const matte = await segmentPortrait(img, { maxSize })
          cached = { img, matte }
          matteRef.current = cached
        }
        const { matte } = cached
        const styled = composePortrait(matte, sel.id, bgAmount)
        res = { styled, original: matte.original, width: matte.width, height: matte.height, ep: matte.ep, ms: matte.ms }
      } else if (sel.kind === 'depth') {
        let cached = depthRef.current
        if (!cached || cached.img !== img) {
          setStatus('Estimating depth (first run ~10s)…')
          const map = await estimateDepth(img, { maxSize })
          cached = { img, map }
          depthRef.current = cached
        }
        const { map } = cached
        const styled = composeDepth(map, sel.id, bgAmount)
        res = { styled, original: map.original, width: map.width, height: map.height, ep: map.ep, ms: map.ms }
      } else if (sel.kind === 'colorize') {
        setStatus('Colorizing (first run ~10s)…')
        res = await colorize(img, { maxSize })
      } else if (sel.kind === 'upscale') {
        setStatus('Upscaling 4× (first run ~10s)…')
        res = await upscale(img)
      } else if (sel.kind === 'filter') {
        setStatus('Applying…')
        res = await runFilter(img, FILTERS.find((f) => f.id === sel.id)!.apply, { maxSize })
      } else {
        const styleEl =
          sel.kind === 'custom' ? customStyle : await loadImage(ART_STYLES.find((a) => a.id === sel.id)!.url)
        if (!styleEl) {
          setStatus('Pick or upload a style image first')
          return
        }
        setStatus(arbWarmed.current ? 'Stylizing…' : 'Loading art model (first run ~10s)…')
        const { stylizeArbitrary } = await import('./engine/arbitrary')
        res = await stylizeArbitrary(img, styleEl, { maxSize })
        arbWarmed.current = true
      }
      setResult(res)
      setStrength(1)
      setAdjust(NO_ADJUST)
      setStatus(`Done in ${res.ms.toFixed(0)} ms · ${res.ep.toUpperCase()}`)
    } catch (e) {
      setStatus('Error: ' + (e instanceof Error ? e.message : String(e)))
      console.error(e)
    } finally {
      setBusy(false)
    }
  }

  // Auto-run once a showcase-loaded image is in place (sel is already set).
  useEffect(() => {
    if (img && autoRunRef.current) {
      autoRunRef.current = false
      run()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img])

  const download = () => {
    if (!result) return
    const composed = compose(result, strength, adjust)
    const target = EXPORT_SIZES.find((e) => e.id === exportId)!.px
    const after = upscaleCanvas(composed, target)
    after.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const name = 'id' in sel ? sel.id : sel.kind
      a.download = `stylethatphoto-${name}-${after.width}x${after.height}.png`
      a.click()
      URL.revokeObjectURL(a.href)
    }, 'image/png')
  }

  // Recompose the cached matte in place (instant) when the background effect or
  // amount changes. Returns false if there's no matte for the current image yet.
  const recomposePortrait = (bg: PortraitBg, amount: number): boolean => {
    const c = matteRef.current
    if (!c || c.img !== img) return false
    const styled = composePortrait(c.matte, bg, amount)
    setResult((r) => (r ? { ...r, styled } : r))
    return true
  }

  const pickPortrait = (id: PortraitBg) => {
    if (sel.kind === 'portrait' && recomposePortrait(id, bgAmount)) {
      setSel({ kind: 'portrait', id })
    } else {
      select({ kind: 'portrait', id })
    }
  }

  const recomposeDepth = (kind: DepthKind, amount: number): boolean => {
    const c = depthRef.current
    if (!c || c.img !== img) return false
    const styled = composeDepth(c.map, kind, amount)
    setResult((r) => (r ? { ...r, styled } : r))
    return true
  }

  const pickDepth = (id: DepthKind) => {
    if (sel.kind === 'depth' && recomposeDepth(id, bgAmount)) {
      setSel({ kind: 'depth', id })
    } else {
      select({ kind: 'depth', id })
    }
  }

  const onBgAmount = (v: number) => {
    setBgAmount(v)
    if (sel.kind === 'portrait') recomposePortrait(sel.id, v)
    else if (sel.kind === 'depth') recomposeDepth(sel.id, v)
  }

  const artActiveId = sel.kind === 'art' ? sel.id : sel.kind === 'custom' ? '__custom' : null

  return (
    <div className="app">
      <h1>StyleThatPhoto</h1>
      <p className="sub">Neural style transfer, 100% in your browser.</p>

      <div className="panel">
        <Dropzone onFile={onFile} />
      </div>

      {!img && <Showcase onPick={pickSample} disabled={busy} />}

      {img && (
        <div className="panel">
          <div className="pickers">
            <TileRow
              label="Neural styles"
              items={STYLES}
              activeId={sel.kind === 'style' ? sel.id : null}
              onPick={(id) => select({ kind: 'style', id })}
              disabled={busy}
            />
            <TileRow
              label="Cartoon & anime"
              items={CARTOON_STYLES}
              activeId={sel.kind === 'cartoon' ? sel.id : null}
              onPick={(id) => select({ kind: 'cartoon', id })}
              disabled={busy}
            />
            <TileRow
              label="Painters"
              items={PAINTER_STYLES}
              activeId={sel.kind === 'painter' ? sel.id : null}
              onPick={(id) => select({ kind: 'painter', id })}
              disabled={busy}
            />
            <ChipRow
              label="Portrait"
              items={PORTRAIT_STYLES}
              activeId={sel.kind === 'portrait' ? sel.id : null}
              onPick={(id) => pickPortrait(id as PortraitBg)}
              disabled={busy}
            />
            <ChipRow
              label="Depth effects"
              items={DEPTH_STYLES}
              activeId={sel.kind === 'depth' ? sel.id : null}
              onPick={(id) => pickDepth(id as DepthKind)}
              disabled={busy}
            />
            <ChipRow
              label="Restore"
              items={RESTORE}
              activeId={sel.kind === 'colorize' ? 'colorize' : sel.kind === 'upscale' ? 'upscale' : null}
              onPick={(id) => select({ kind: id as 'colorize' | 'upscale' })}
              disabled={busy}
            />
            <TileRow
              label="Filters"
              items={FILTERS}
              activeId={sel.kind === 'filter' ? sel.id : null}
              onPick={(id) => select({ kind: 'filter', id })}
              disabled={busy}
              prefix="filter-"
            />
            <ArtRow
              label="Art styles"
              items={ART_STYLES}
              activeId={artActiveId}
              custom={customStyle}
              onPick={(id) => select(id === '__custom' ? { kind: 'custom' } : { kind: 'art', id })}
              onUpload={onStyleUpload}
              disabled={busy}
            />
          </div>

          <div className="row" style={{ margin: '14px 0 12px' }}>
            <button onClick={run} disabled={busy}>
              {busy ? 'Working…' : `Apply ${effectName}`}
            </button>
            <label className="quality">
              <span className="sub" style={{ margin: 0 }}>Quality</span>
              <select value={qualityId} onChange={(e) => setQualityId(e.target.value)} disabled={busy}>
                {QUALITY.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} · {q.maxSize}px
                  </option>
                ))}
              </select>
            </label>
            {result && (
              <>
                <label className="quality">
                  <span className="sub" style={{ margin: 0 }}>Export</span>
                  <select value={exportId} onChange={(e) => setExportId(e.target.value)}>
                    {EXPORT_SIZES.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                        {e.px ? ` · ${e.px}px` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="ghost" onClick={download}>
                  Download PNG
                </button>
              </>
            )}
            {busy && <span className="spinner" aria-label="working" />}
            <span className="status">{status}</span>
          </div>

          {result ? (
            <>
              <Compare result={result} strength={strength} adjust={adjust} />

              {(sel.kind === 'portrait' || sel.kind === 'depth') && (
                <div className="row" style={{ marginTop: 12 }}>
                  <span className="sub ctrl-label">
                    {sel.kind === 'depth' ? 'Effect' : 'Background'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={bgAmount}
                    onChange={(e) => onBgAmount(parseFloat(e.target.value))}
                  />
                  <span className="sub ctrl-val">{Math.round(bgAmount * 100)}%</span>
                </div>
              )}

              <div className="row" style={{ marginTop: 12 }}>
                <span className="sub ctrl-label">Strength</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={strength}
                  onChange={(e) => setStrength(parseFloat(e.target.value))}
                />
                <span className="sub ctrl-val">{Math.round(strength * 100)}%</span>
              </div>

              <div className="adjust">
                <div className="adjust-head">
                  <span className="sub" style={{ margin: 0 }}>Adjustments</span>
                  <button className="link" onClick={() => setAdjust(NO_ADJUST)}>Reset</button>
                </div>
                {ADJUST_CONTROLS.map((c) => (
                  <div className="row" key={c.key}>
                    <span className="sub ctrl-label">{c.name}</span>
                    <input
                      type="range"
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      value={adjust[c.key]}
                      onChange={(e) =>
                        setAdjust((a) => ({ ...a, [c.key]: parseFloat(e.target.value) }))
                      }
                    />
                    <span className="sub ctrl-val">{formatVal(adjust[c.key], c.center)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <img className="preview-img" src={img.src} alt="original" />
          )}
        </div>
      )}
    </div>
  )
}

function nameFor(sel: Selection): string {
  if (sel.kind === 'style') return STYLES.find((s) => s.id === sel.id)?.name ?? ''
  if (sel.kind === 'cartoon') return CARTOON_STYLES.find((c) => c.id === sel.id)?.name ?? ''
  if (sel.kind === 'painter') return PAINTER_STYLES.find((p) => p.id === sel.id)?.name ?? ''
  if (sel.kind === 'portrait') return PORTRAIT_STYLES.find((p) => p.id === sel.id)?.name ?? ''
  if (sel.kind === 'depth') return DEPTH_STYLES.find((d) => d.id === sel.id)?.name ?? ''
  if (sel.kind === 'colorize') return 'Colorize'
  if (sel.kind === 'upscale') return 'Upscale 4×'
  if (sel.kind === 'filter') return FILTERS.find((f) => f.id === sel.id)?.name ?? ''
  if (sel.kind === 'art') return ART_STYLES.find((a) => a.id === sel.id)?.name ?? ''
  return 'Your style'
}

function Showcase({
  onPick,
  disabled,
}: {
  onPick: (item: ShowcaseItem) => void
  disabled: boolean
}) {
  return (
    <div className="panel showcase">
      <div className="showcase-head">
        <strong>See every effect</strong>
        <span className="sub" style={{ margin: 0 }}>
          Open-access sample photos. Click any example to try it on that photo.
        </span>
      </div>
      {SHOWCASE_CATEGORIES.map((cat) => (
        <div className="showcase-group" key={cat}>
          <span className="sub chip-row-label">{cat}</span>
          <div className="showcase-grid">
            {SHOWCASE.filter((s) => s.category === cat).map((s) => (
              <button
                key={s.slug}
                className="showcase-tile"
                onClick={() => onPick(s)}
                disabled={disabled}
                title={`Try ${s.label} on this photo`}
              >
                <img src={`${BASE}samples/showcase/${s.slug}.jpg`} alt={`${s.label} example`} loading="lazy" />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="sub showcase-credit">
        Sample photos via Lorem Picsum (Unsplash License, free to use). Effects run
        entirely in your browser.
      </p>
    </div>
  )
}

function ChipRow({
  label,
  items,
  activeId,
  onPick,
  disabled,
}: {
  label: string
  items: { id: string; name: string }[]
  activeId: string | null
  onPick: (id: string) => void
  disabled: boolean
}) {
  return (
    <div className="chip-row">
      <span className="sub chip-row-label">{label}</span>
      <div className="chips">
        {items.map((it) => (
          <button
            key={it.id}
            className={'chip' + (it.id === activeId ? ' active' : '')}
            onClick={() => onPick(it.id)}
            disabled={disabled}
          >
            {it.name}
          </button>
        ))}
      </div>
    </div>
  )
}

// Like ChipRow but with a thumbnail of the effect applied to a sample photo
// (public/samples/thumbs/<id>.jpg), matching the Art styles tiles.
function TileRow({
  label,
  items,
  activeId,
  onPick,
  disabled,
  prefix = '',
}: {
  label: string
  items: { id: string; name: string }[]
  activeId: string | null
  onPick: (id: string) => void
  disabled: boolean
  /** Optional thumbnail filename prefix, e.g. 'filter-' for filter-<id>.jpg. */
  prefix?: string
}) {
  return (
    <div className="chip-row art-row">
      <span className="sub chip-row-label">{label}</span>
      <div className="art-tiles">
        {items.map((it) => (
          <button
            key={it.id}
            className={'art-tile' + (it.id === activeId ? ' active' : '')}
            onClick={() => onPick(it.id)}
            disabled={disabled}
            title={it.name}
          >
            <img src={`${BASE}samples/thumbs/${prefix}${it.id}.jpg`} alt={it.name} loading="lazy" />
            <span>{it.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function ArtRow({
  label,
  items,
  activeId,
  custom,
  onPick,
  onUpload,
  disabled,
}: {
  label: string
  items: { id: string; name: string; artist: string; url: string }[]
  activeId: string | null
  custom: HTMLImageElement | null
  onPick: (id: string) => void
  onUpload: (f: File) => void
  disabled: boolean
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className="chip-row art-row">
      <span className="sub chip-row-label">{label}</span>
      <div className="art-tiles">
        {items.map((a) => (
          <button
            key={a.id}
            className={'art-tile' + (a.id === activeId ? ' active' : '')}
            onClick={() => onPick(a.id)}
            disabled={disabled}
            title={`${a.name} — ${a.artist}`}
          >
            <img src={a.url} alt={a.name} />
            <span>{a.name}</span>
          </button>
        ))}
        {custom && (
          <button
            className={'art-tile' + (activeId === '__custom' ? ' active' : '')}
            onClick={() => onPick('__custom')}
            disabled={disabled}
            title="Your uploaded style"
          >
            <img src={custom.src} alt="your style" />
            <span>Yours</span>
          </button>
        )}
        <button className="art-tile upload" onClick={() => fileRef.current?.click()} disabled={disabled}>
          <span className="plus">＋</span>
          <span>Upload</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onUpload(f)
            }}
          />
        </button>
      </div>
    </div>
  )
}

/** Before/after wipe with live strength + adjustments baked in. */
function Compare({
  result,
  strength,
  adjust,
}: {
  result: StylizeResult
  strength: number
  adjust: Adjustments
}) {
  const [reveal, setReveal] = useState(50)
  const wrapRef = useRef<HTMLDivElement>(null)
  const beforeRef = useRef<HTMLCanvasElement>(null)
  const afterRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    paint(beforeRef.current, result.original)
    paint(afterRef.current, composeData(result, strength, adjust))
  }, [result, strength, adjust])

  const moveTo = (clientX: number) => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r) return
    setReveal(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)))
  }

  return (
    <div
      className="compare"
      ref={wrapRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        moveTo(e.clientX)
      }}
      onPointerMove={(e) => {
        if (e.buttons) moveTo(e.clientX)
      }}
    >
      <canvas ref={beforeRef} className="layer" />
      <canvas ref={afterRef} className="layer top" style={{ clipPath: `inset(0 0 0 ${reveal}%)` }} />
      <div className="handle" style={{ left: `${reveal}%` }} />
      <span className="tag left">Before</span>
      <span className="tag right">After</span>
    </div>
  )
}

function Dropzone({ onFile }: { onFile: (f: File) => void }) {
  const [hover, setHover] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div
      className={'drop' + (hover ? ' hover' : '')}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setHover(true)
      }}
      onDragLeave={() => setHover(false)}
      onDrop={(e) => {
        e.preventDefault()
        setHover(false)
        const f = e.dataTransfer.files[0]
        if (f) onFile(f)
      }}
    >
      <strong>Drop a photo</strong> or click to choose
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
        }}
      />
    </div>
  )
}

// --- helpers ---

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error('failed to load ' + src))
    i.src = src
  })
}

/** Desaturated copy of an image (used so the Colorize sample starts grayscale). */
function grayscale(img: HTMLImageElement): Promise<HTMLImageElement> {
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const ctx = c.getContext('2d')!
  ctx.filter = 'grayscale(1)'
  ctx.drawImage(img, 0, 0)
  return loadImage(c.toDataURL('image/jpeg', 0.9))
}

/** Per-pixel blend of styled over original by strength, then adjustments. */
function composeData(result: StylizeResult, strength: number, adjust: Adjustments): ImageData {
  const { original, styled } = result
  const out = new ImageData(original.width, original.height)
  for (let i = 0; i < original.data.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      out.data[i + k] =
        original.data[i + k] + (styled.data[i + k] - original.data[i + k]) * strength
    }
    out.data[i + 3] = 255
  }
  return applyAdjustments(out, adjust)
}

/** Resample a canvas up to a target long-side for export. Only ever enlarges —
 *  if the source already meets or exceeds the target (or target is 0/Native),
 *  the source is returned untouched. */
function upscaleCanvas(src: HTMLCanvasElement, longSide: number): HTMLCanvasElement {
  const cur = Math.max(src.width, src.height)
  if (!longSide || longSide <= cur) return src
  const scale = longSide / cur
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * scale)
  c.height = Math.round(src.height * scale)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, c.width, c.height)
  return c
}

function compose(result: StylizeResult, strength: number, adjust: Adjustments): HTMLCanvasElement {
  const data = composeData(result, strength, adjust)
  const c = document.createElement('canvas')
  c.width = data.width
  c.height = data.height
  c.getContext('2d')!.putImageData(data, 0, 0)
  return c
}

function paint(canvas: HTMLCanvasElement | null, data: ImageData) {
  if (!canvas) return
  canvas.width = data.width
  canvas.height = data.height
  canvas.getContext('2d')!.putImageData(data, 0, 0)
}

function formatVal(value: number, center: number): string {
  if (center === 0) return (value > 0 ? '+' : '') + Math.round(value * 100)
  return Math.round(value * 100) + '%'
}

// Dev-only hooks so the pipeline can be exercised from the console.
if (import.meta.env.DEV) {
  const w = window as unknown as Record<string, unknown>
  w.sttStylize = stylize
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  w.sttFilter = (img: any, id: string, opts: any) =>
    runFilter(img, FILTERS.find((f) => f.id === id)!.apply, opts)
  w.sttArbitrary = async (content: unknown, style: unknown, opts: unknown) => {
    const { stylizeArbitrary } = await import('./engine/arbitrary')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return stylizeArbitrary(content as any, style as any, opts as any)
  }
}
