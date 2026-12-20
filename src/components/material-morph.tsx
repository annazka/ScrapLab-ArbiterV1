'use client'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { createEngine, type Rule } from '@/lib/reform/engine'
import { layRules, type Label, type Rect } from '@/lib/reform/rules'
import type { MaterialId, Ukuran } from '@/lib/reform/types'
import type { Look } from '@/lib/measure'

type Engine = ReturnType<typeof createEngine>
export type MorphProps = {
  mat: MaterialId
  size: Ukuran
  /** data URL foto bahan; tanpa foto, model langsung ditampilkan */
  photo: string
  /** hasil baca bentuk dari foto: fotonya ditempel ke model */
  look?: Look
  /** warna utama benda di foto, dipakai kalau fotonya tidak ditempel */
  tint?: string
  label: string
  /** angka ukuran: elemen dengan data-side ditempel ke garisnya */
  children?: ReactNode
}
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-0.26, 0],
  ArrowRight: [0.26, 0],
  ArrowUp: [0, 0.2],
  ArrowDown: [0, -0.2],
}

/** Foto bahan pecah menjadi partikel yang membentuk model 3D, lengkap dengan garis ukurannya. */
export default function MaterialMorph({ mat, size, photo, look, tint, label, children }: MorphProps) {
  const host = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const eng = useRef<Engine | null>(null)
  const [run, setRun] = useState(0)
  const [busy, setBusy] = useState(false)
  const [broken, setBroken] = useState(false)
  const [turned, setTurned] = useState(false)
  /** foto yang animasinya sudah diputar: kembali ke barang itu langsung menampilkan modelnya */
  const played = useRef(new Set<string>())
  const last = useRef({ photo: '', run: 0 })
  /** ukuran model yang sedang tampil; isian yang sedang diketik bisa lebih baru */
  const drawn = useRef(size)
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    let e: Engine
    try {
      e = createEngine(canvas.current!)
    } catch {
      // tanpa WebGL: ukurannya tetap bisa dibaca dan diubah
      return setBroken(true)
    }
    e.setShading('real')
    e.onRules((rules) => draw(host.current, rules, drawn.current))
    eng.current = e
    return () => {
      e.dispose()
      eng.current = null
    }
  }, [])
  // lebar angka berubah saat diketik: tata ulang letaknya
  useEffect(() => void eng.current?.measure())

  // ukuran diketik angka per angka: tunggu sebentar sebelum membentuk ulang modelnya
  const live = `${mat}|${size.w}|${size.h}|${size.d}|${size.terbuka}`
  const [key, setKey] = useState(live)
  useEffect(() => {
    const t = setTimeout(() => setKey(live), 450)
    return () => clearTimeout(t)
  }, [live])
  useEffect(() => {
    const e = eng.current
    if (!e) return
    let alive = true
    const same = last.current.photo === photo && last.current.run === run
    const morph = !!photo && !reduce && !same && (!played.current.has(photo) || last.current.run !== run)
    last.current = { photo, run }
    setBusy(morph)
    // tunggu satu frame supaya ukuran canvas sudah final sebelum titik foto dihitung
    const id = requestAnimationFrame(() => {
      drawn.current = size
      played.current.add(photo)
      e.materialize(
        mat,
        size,
        morph ? photo : undefined,
        look && photo ? { photo, look } : undefined,
        tint,
        same,
      ).finally(() => alive && setBusy(false))
    })
    return () => {
      alive = false
      cancelAnimationFrame(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, photo, look, tint, run])

  function turn(e: KeyboardEvent) {
    const by = KEYS[e.key]
    if (!by) return
    e.preventDefault()
    setTurned(true)
    eng.current?.orbit(...by)
  }
  return (
    <figure className={'r3-morph' + (broken ? ' plain' : '')} ref={host}>
      {broken && <p>3D preview is not available on this device.</p>}
      <canvas
        ref={canvas}
        className="canvas"
        role="img"
        tabIndex={broken ? -1 : 0}
        aria-label={`3D model of ${label}. Drag or use the arrow keys to rotate.`}
        onKeyDown={turn}
        onPointerDown={() => setTurned(true)}
      />
      <svg className="sizeLines" aria-hidden="true">
        <path className="ends" />
        <path />
        <path className="tips" />
      </svg>
      {children}
      {!broken && (
        <div className="morphTools" data-block>
          {!turned && <span onAnimationEnd={() => setTurned(true)}>Drag to rotate</span>}
          <button
            type="button"
            className="icon"
            aria-label={photo && !reduce ? 'Replay photo to 3D' : 'Reset the 3D view'}
            disabled={busy}
            onClick={() => setRun((n) => n + 1)}
          >
            <RotateCcw />
          </button>
        </div>
      )}
      <figcaption className="sr-only">
        {label} · {+size.w.toFixed(1)} × {+size.d.toFixed(1)} × {+size.h.toFixed(1)} cm
      </figcaption>
    </figure>
  )
}

/** Gambar garisnya dan tempelkan angkanya. Langsung ke DOM karena berjalan tiap frame saat diputar. */
function draw(host: HTMLElement | null, rules: Rule[], size: Ukuran) {
  if (!host) return
  host.toggleAttribute('data-ruled', !!rules.length)
  if (!rules.length) return
  const tags = [...host.querySelectorAll<HTMLElement>('[data-side]')]
  const taken = [...host.querySelectorAll<HTMLElement>('[data-block]')].map((e): Rect => [
    e.offsetLeft,
    e.offsetTop,
    e.offsetWidth,
    e.offsetHeight,
  ])
  const { lines, ends, tips, spots } = layRules(
    rules,
    { l: size.w, w: size.d, h: size.h },
    tags.map((e) => ({
      side: e.dataset.side as Label['side'],
      width: e.offsetWidth,
      height: e.offsetHeight,
    })),
    [host.clientWidth, host.clientHeight],
    taken,
  )
  const paths = host.querySelectorAll('.sizeLines path')
  ;[ends, lines, tips].forEach((d, i) => paths[i].setAttribute('d', d))
  for (const e of tags) {
    const spot = spots[e.dataset.side as Label['side']]
    if (spot) e.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)`
  }
}
