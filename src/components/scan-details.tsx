import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { conditions, kinds, type Kind, type Material } from '@/lib/catalog'
import type { Outline, Sized } from '@/lib/vision'
import { DimsField } from './materials'

/** Kotak di sekeliling benda, 0..1 dari lebar dan tinggi foto. */
export type Box = [left: number, top: number, right: number, bottom: number]
export function boxOf({ mask, width, height }: Outline): Box | undefined {
  let [l, t, r, b] = [width, height, -1, -1]
  mask.forEach((on, i) => {
    if (!on) return
    const x = i % width,
      y = (i - x) / width
    l = Math.min(l, x)
    r = Math.max(r, x)
    t = Math.min(t, y)
    b = Math.max(b, y)
  })
  return r < 0 ? undefined : [l / width, t / height, (r + 1) / width, (b + 1) / height]
}

/** Ukuran foto terakhir: halaman hasil langsung menampilkannya tanpa berkedip. */
let seen: { src: string; shape: [number, number] } | undefined

/** Foto yang bergeser dan membesar ke benda yang sedang dipilih. `still` = fotonya tetap utuh di tempatnya. */
export function Spotlight({
  src,
  box,
  reading,
  still,
}: {
  src: string
  box?: Box
  reading?: boolean
  still?: boolean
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
  let mark: CSSProperties | undefined
  if (room && shape && room[0] && room[1]) {
    const [W, H] = room
    const ratio = shape[0] / shape[1]
    const whole = Math.min(W, H * ratio)
    const [l, t, r, b] = box ?? [0, 0, 1, 1]
    const fitted = Math.min((W * 0.86) / (r - l), ((H * 0.86) / (b - t)) * ratio)
    const w = box && !still ? Math.min(whole * 3, Math.max(whole, fitted)) : whole
    const h = w / ratio
    // bendanya di tengah, tanpa ruang kosong selama fotonya masih cukup besar
    const place = (space: number, size: number, middle: number) =>
      size <= space ? (space - size) / 2 : Math.min(0, Math.max(space - size, space / 2 - size * middle))
    const x = place(W, w, (l + r) / 2)
    const y = place(H, h, (t + b) / 2)
    image = { width: w, height: h, transform: `translate(${x}px, ${y}px)` }
    if (box) {
      const x0 = Math.max(4, x + w * l - 4),
        y0 = Math.max(4, y + h * t - 4)
      mark = {
        width: Math.min(W - 4, x + w * r + 4) - x0,
        height: Math.min(H - 4, y + h * b + 4) - y0,
        transform: `translate(${x0}px, ${y0}px)`,
      }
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
      {mark && <i style={mark} />}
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

/** Isian satu bahan. Semuanya sudah terisi sebagai perkiraan; mengubahnya boleh, tidak wajib. */
export function Details({
  m,
  update,
  estimate,
}: {
  m: Material
  update: (m: Material) => void
  estimate?: Sized
}) {
  return (
    <>
      {/* tanpa foto, modelnya tampil besar di kiri, jadi tidak butuh tempat di sini */}
      <div className={'scanWho' + (m.photo ? '' : ' solo')}>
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
          <select
            value={m.category}
            onChange={(e) => update({ ...m, category: e.target.value as Kind })}
          >
            {kinds.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="scanNums">
        <label>
          Weight (g)
          <input
            required
            type="number"
            inputMode="decimal"
            min=".01"
            step=".01"
            max="1000000"
            value={m.weight || ''}
            onChange={(e) => update({ ...m, weight: +e.target.value })}
          />
        </label>
        <label>
          Quantity
          <input
            required
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            value={m.quantity || ''}
            onChange={(e) => update({ ...m, quantity: +e.target.value })}
          />
        </label>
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
      </div>
      <DimsField
        key={m.category + JSON.stringify(estimate?.size)}
        m={m}
        update={update}
        shape={estimate?.fitted ? estimate.size : undefined}
        short
      />
    </>
  )
}
