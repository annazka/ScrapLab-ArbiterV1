import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Minus, Plus, Weight } from 'lucide-react'
import { conditions, kinds, type Kind, type Material } from '@/lib/catalog'
import type { Box } from '@/lib/boxes'
import type { Sized } from '@/lib/vision'
import { useDims } from './materials'

/** Ukuran foto terakhir: halaman hasil langsung menampilkannya tanpa berkedip. */
let seen: { src: string; shape: [number, number] } | undefined

/** Foto utuh dengan satu kotak bernomor per barang. Ketuk kotaknya untuk memilih barang itu. */
export function Spotlight({
  src,
  marks = [],
  at,
  pick,
  reading,
}: {
  src: string
  marks?: { name: string; box?: Box }[]
  at?: number
  pick?: (i: number) => void
  reading?: boolean
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<[number, number]>()
  const [shape, setShape] = useState(() => (seen?.src === src ? seen.shape : undefined))
  useLayoutEffect(() => {
    const el = frame.current!
    const measure = () => setRoom([el.clientWidth, el.clientHeight])
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  let image: CSSProperties = { opacity: 0 }
  let place: ((box: Box) => CSSProperties & { tight: boolean; top: number }) | undefined
  if (room && shape && room[0] && room[1]) {
    const [W, H] = room
    const ratio = shape[0] / shape[1]
    const w = Math.min(W, H * ratio),
      h = w / ratio
    const x = (W - w) / 2,
      y = (H - h) / 2
    image = { width: w, height: h, transform: `translate(${x}px, ${y}px)` }
    const air = marks.length > 4 ? 2 : 4
    place = ([l, t, r, b]) => {
      const left = Math.max(3, x + w * l - air),
        top = Math.max(3, y + h * t - air),
        width = Math.min(W - 3, x + w * r + air) - left
      return { left, top, width, height: Math.min(H - 3, y + h * b + air) - top, tight: width < 46 }
    }
  }
  return (
    <div className="scanFrame spotlight" ref={frame}>
      <img className="spotBlur" src={src} alt="" aria-hidden="true" />
      <img
        className="spotPhoto"
        src={src}
        alt="Your photo"
        draggable={false}
        style={image}
        onLoad={(e) => {
          seen = { src, shape: [e.currentTarget.naturalWidth, e.currentTarget.naturalHeight] }
          setShape(seen.shape)
        }}
      />
      {place &&
        marks.map(({ name, box }, i) => {
          if (!box) return null
          const { tight, ...style } = place(box)
          return (
            <button
              type="button"
              className={'spotItem' + (tight ? ' tight' : '') + (style.top < 14 ? ' high' : '')}
              key={i}
              aria-label={`Item ${i + 1}, ${name}`}
              aria-pressed={i === at}
              style={style}
              onClick={() => pick?.(i)}
            >
              <b>{i + 1}</b>
            </button>
          )
        })}
      {reading && (
        <div className="scanFx" style={image} aria-hidden="true">
          <span className="scanBeam">
            <span className="scanDots" />
          </span>
          <span className="scanCorners" />
        </div>
      )}
    </div>
  )
}

/** Lebar tulisan angkanya; titiknya jauh lebih sempit dari angkanya. */
const wide = (value: number) =>
  [...String(value || 0)].reduce((n, c) => n + (c === '.' ? 0.45 : 0.98), 0.1)

/** Angka yang melebar mengikuti isinya. */
function Digits({
  value,
  set,
  ...rest
}: {
  value: number
  set: (v: number) => void
  required?: boolean
  min: string
  max: string
  step: string
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      value={value || ''}
      placeholder="0"
      style={{ width: wide(value) + 'ch' }}
      onChange={(e) => set(+e.target.value)}
      {...rest}
    />
  )
}

/** Berat dan ukuran di atas model 3D: ketuk angkanya untuk mengubahnya. */
export function Numbers({
  m,
  update,
  estimate,
}: {
  m: Material
  update: (m: Material) => void
  estimate?: Sized
}) {
  const { sides, draft, put, round } = useDims({
    m,
    update,
    shape: estimate?.fitted ? estimate.size : undefined,
  })
  return (
    <>
      <label className="weightTag" data-block>
        <Weight aria-hidden="true" />
        <span className="sr-only">Weight (g)</span>
        <small aria-hidden="true">about</small>
        <Digits
          required
          value={m.weight}
          min=".01"
          step=".01"
          max="1000000"
          set={(weight) => update({ ...m, weight })}
        />
        <small aria-hidden="true">g</small>
      </label>
      {sides.map(([k, name]) => (
        <label className="sizeTag" data-side={k} key={k} title={name}>
          <span className="sr-only">{name} (cm)</span>
          {round && k === 'l' && <small aria-hidden="true">⌀</small>}
          <Digits value={draft[k]} min="0.1" max="500" step="0.1" set={(v) => put(k, v)} />
          <small aria-hidden="true">cm</small>
        </label>
      ))}
    </>
  )
}

/** Isian satu bahan. Semuanya sudah terisi sebagai perkiraan; mengubahnya boleh, tidak wajib. */
export function Details({
  m,
  update,
  children,
}: {
  m: Material
  update: (m: Material) => void
  children?: ReactNode
}) {
  const step = (by: number) =>
    update({ ...m, quantity: Math.min(10000, Math.max(1, (m.quantity || 0) + by)) })
  return (
    <>
      {children}
      <label>
        Name
        <input
          required
          value={m.name}
          maxLength={100}
          placeholder="e.g. Water bottle"
          onChange={(e) => update({ ...m, name: e.target.value })}
        />
      </label>
      <label>
        Type
        <select value={m.category} onChange={(e) => update({ ...m, category: e.target.value as Kind })}>
          {kinds.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="stepField">
        <label htmlFor="scan-quantity">Quantity</label>
        <div>
          <button
            type="button"
            aria-label="One less"
            disabled={m.quantity <= 1}
            onClick={() => step(-1)}
          >
            <Minus />
          </button>
          <input
            id="scan-quantity"
            required
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            value={m.quantity || ''}
            onChange={(e) => update({ ...m, quantity: +e.target.value })}
          />
          <button type="button" aria-label="One more" onClick={() => step(1)}>
            <Plus />
          </button>
        </div>
      </div>
      <label>
        Condition
        <select
          value={m.condition}
          onChange={(e) => update({ ...m, condition: e.target.value as Material['condition'] })}
        >
          {conditions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
    </>
  )
}
