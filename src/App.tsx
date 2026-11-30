import { useEffect, useRef, useState } from 'react'
import { stylize, runFilter, type StylizeResult } from './engine/stylize'
import { STYLES } from './styles/gallery'
import { FILTERS } from './styles/filters'
import {
  ADJUST_CONTROLS,
  NO_ADJUST,
  applyAdjustments,
  type Adjustments,
} from './engine/adjust'
import './App.css'

const QUALITY = [
  { id: 'fast', name: 'Fast', maxSize: 512 },
  { id: 'standard', name: 'Standard', maxSize: 768 },
  { id: 'high', name: 'High', maxSize: 1152 },
]

type Selection = { kind: 'style' | 'filter'; id: string }

export default function App() {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [result, setResult] = useState<StylizeResult | null>(null)
  const [strength, setStrength] = useState(1)
  const [adjust, setAdjust] = useState<Adjustments>(NO_ADJUST)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [sel, setSel] = useState<Selection>({ kind: 'style', id: STYLES[0].id })
  const [qualityId, setQualityId] = useState('standard')

  const maxSize = QUALITY.find((q) => q.id === qualityId)!.maxSize
  const effectName =
    sel.kind === 'style'
      ? STYLES.find((s) => s.id === sel.id)?.name
      : FILTERS.find((f) => f.id === sel.id)?.name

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

  const run = async () => {
    if (!img) return
    setBusy(true)
    setStatus('Working…')
    try {
      let res: StylizeResult
      if (sel.kind === 'style') {
        const style = STYLES.find((s) => s.id === sel.id)!
        res = await stylize(img, style.model, { maxSize })
      } else {
        const filter = FILTERS.find((f) => f.id === sel.id)!
        res = await runFilter(img, filter.apply, { maxSize })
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

  const download = () => {
    if (!result) return
    const after = compose(result, strength, adjust)
    after.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `stylethatphoto-${sel.id}.png`
      a.click()
      URL.revokeObjectURL(a.href)
    }, 'image/png')
  }

  return (
    <div className="app">
      <h1>StyleThatPhoto</h1>
      <p className="sub">Neural style transfer, 100% in your browser.</p>

      <div className="panel">
        <Dropzone onFile={onFile} />
      </div>

      {img && (
        <div className="panel">
          <div className="pickers">
            <ChipRow
              label="Neural styles"
              items={STYLES}
              activeId={sel.kind === 'style' ? sel.id : null}
              onPick={(id) => select({ kind: 'style', id })}
              disabled={busy}
            />
            <ChipRow
              label="Filters"
              items={FILTERS}
              activeId={sel.kind === 'filter' ? sel.id : null}
              onPick={(id) => select({ kind: 'filter', id })}
              disabled={busy}
            />
          </div>

          <div className="row" style={{ margin: '14px 0 12px' }}>
            <button onClick={run} disabled={busy}>
              {busy ? 'Working…' : `Apply ${effectName}`}
            </button>
            <label className="quality">
              <span className="sub" style={{ margin: 0 }}>Quality</span>
              <select
                value={qualityId}
                onChange={(e) => setQualityId(e.target.value)}
                disabled={busy}
              >
                {QUALITY.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} · {q.maxSize}px
                  </option>
                ))}
              </select>
            </label>
            {result && (
              <button className="ghost" onClick={download}>
                Download PNG
              </button>
            )}
            <span className="status">{status}</span>
          </div>

          {result ? (
            <>
              <Compare result={result} strength={strength} adjust={adjust} />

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

// Dev-only hook so the pipeline can be exercised from the console.
if (import.meta.env.DEV) {
  ;(window as unknown as Record<string, unknown>).sttStylize = stylize
}
