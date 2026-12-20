import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Camera, Crop, RotateCcw } from 'lucide-react'

type Rect = [left: number, top: number, right: number, bottom: number]
const WHOLE: Rect = [0, 0, 1, 1]
const CORNERS = { nw: 'Top left', ne: 'Top right', sw: 'Bottom left', se: 'Bottom right' }
const EDGES = ['n', 'e', 's', 'w']
/** sisi terpendek potongan, px di layar */
const MIN = 56

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Pilih bagian foto yang dipakai. Fotonya utuh dan proporsinya tetap; tanpa digeser, semuanya dipakai. */
export function CropPhoto({
  src,
  onDone,
  onCancel,
}: {
  src: string
  onDone: (photo: string) => void
  onCancel: () => void
}) {
  const frame = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLImageElement>(null)
  const drag = useRef<{ part: string; x: number; y: number; from: Rect } | null>(null)
  const [room, setRoom] = useState<[number, number]>([0, 0])
  const [ratio, setRatio] = useState(0)
  const [rect, setRect] = useState(WHOLE)
  const [held, setHeld] = useState(false)

  useLayoutEffect(() => {
    const el = frame.current!
    const measure = () => setRoom([el.clientWidth, el.clientHeight])
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const width = ratio ? Math.min(room[0], room[1] * ratio) : 0
  const height = ratio ? width / ratio : 0
  const [l, t, r, b] = rect

  function change(part: string, from: Rect, dx: number, dy: number) {
    const [x0, y0, x1, y1] = from
    if (part === 'move') {
      const x = clamp(dx, -x0, 1 - x1),
        y = clamp(dy, -y0, 1 - y1)
      return setRect([x0 + x, y0 + y, x1 + x, y1 + y])
    }
    const w = Math.min(1, MIN / width),
      h = Math.min(1, MIN / height)
    setRect([
      part.includes('w') ? clamp(x0 + dx, 0, x1 - w) : x0,
      part.includes('n') ? clamp(y0 + dy, 0, y1 - h) : y0,
      part.includes('e') ? clamp(x1 + dx, x0 + w, 1) : x1,
      part.includes('s') ? clamp(y1 + dy, y0 + h, 1) : y1,
    ])
  }
  function down(e: PointerEvent) {
    const part = (e.target as HTMLElement).dataset.part
    if (!part || e.button || drag.current) return
    e.preventDefault()
    ;(e.target as HTMLElement).focus?.({ preventScroll: true })
    frame.current!.setPointerCapture(e.pointerId)
    drag.current = { part, x: e.clientX, y: e.clientY, from: rect }
    setHeld(true)
  }
  function move(e: PointerEvent) {
    const p = drag.current
    if (p) change(p.part, p.from, (e.clientX - p.x) / width, (e.clientY - p.y) / height)
  }
  function up() {
    drag.current = null
    setHeld(false)
  }
  function key(e: KeyboardEvent) {
    const part = (e.target as HTMLElement).dataset.part
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!part || !step) return
    e.preventDefault()
    const n = e.shiftKey ? 0.1 : 0.02
    change(part, rect, step[0] * n, step[1] * n)
  }

  function apply() {
    const img = photo.current
    if (!img?.naturalWidth) return
    const w = (r - l) * img.naturalWidth,
      h = (b - t) * img.naturalHeight
    const scale = Math.min(1, 1280 / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      img,
      l * img.naturalWidth,
      t * img.naturalHeight,
      w,
      h,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    onDone(canvas.toDataURL('image/jpeg', 0.86))
  }

  const whole = rect.every((x, i) => x === WHOLE[i])
  const place = { width, height, left: (room[0] - width) / 2, top: (room[1] - height) / 2 }
  const area = {
    left: l * 100 + '%',
    top: t * 100 + '%',
    width: (r - l) * 100 + '%',
    height: (b - t) * 100 + '%',
  }
  return (
    <div className="scanView cropView">
      <div
        className="scanFrame cropFrame"
        ref={frame}
        data-held={held || undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        {/* letaknya sama persis dengan saat dibaca, jadi fotonya tidak bergeser sesudah dipotong */}
        <div className="cropClip">
          <img className="spotBlur" src={src} alt="" aria-hidden="true" />
          <img
            className="cropImage"
            ref={photo}
            src={src}
            alt="Photo to crop"
            draggable={false}
            style={place}
            onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          />
          <div className="cropShade" style={place}>
            <div style={area} />
          </div>
        </div>
        <div className="cropPhoto" style={place}>
          {width > 0 && (
            <div className="cropBox" style={area}>
              <div className="cropGrid" data-part="move" />
              {EDGES.map((part) => (
                <span key={part} className={'cropEdge ' + part} data-part={part} />
              ))}
              {Object.entries(CORNERS).map(([part, name]) => (
                <button
                  type="button"
                  key={part}
                  className={'cropCorner ' + part}
                  data-part={part}
                  aria-label={name + ' corner. Use the arrow keys to move it.'}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="scanCard cropCard">
        <div>
          <h2>Crop your photo</h2>
          <p>Drag the corners around your items, or keep the whole photo.</p>
          <p className="muted wide">
            Leave a little space around each item so its edges can be measured.
          </p>
        </div>
        <div className="cropActions">
          <button type="button" className="btn hot" onClick={apply}>
            <Crop /> {whole ? 'Scan whole photo' : 'Crop and scan'}
          </button>
          <button type="button" className="scanStep" disabled={whole} onClick={() => setRect(WHOLE)}>
            <RotateCcw /> Reset
          </button>
          <button type="button" className="scanStep" onClick={onCancel}>
            <Camera /> Another photo
          </button>
        </div>
      </div>
    </div>
  )
}
