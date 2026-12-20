'use client'
import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { createEngine } from '@/lib/reform/engine'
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
  /** gambar kecil: keterangannya hanya untuk pembaca layar */
  compact?: boolean
}

/** Foto bahan pecah menjadi partikel yang membentuk model 3D dengan ukuran milik pengguna. */
export default function MaterialMorph({ mat, size, photo, look, tint, label, compact }: MorphProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const eng = useRef<Engine | null>(null)
  const [run, setRun] = useState(0)
  const [busy, setBusy] = useState(false)
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const e = createEngine(canvas.current!)
    e.setShading('real')
    eng.current = e
    return () => {
      e.dispose()
      eng.current = null
    }
  }, [])

  // ukuran diketik angka per angka: tunggu sebentar sebelum memutar ulang transisi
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
    setBusy(!!photo && !reduce)
    // tunggu satu frame supaya ukuran canvas sudah final sebelum titik foto dihitung
    const id = requestAnimationFrame(() => {
      e.materialize(
        mat,
        size,
        reduce ? undefined : photo || undefined,
        look && photo ? { photo, look } : undefined,
        tint,
      ).finally(() => alive && setBusy(false))
    })
    return () => {
      alive = false
      cancelAnimationFrame(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, photo, look, tint, run])

  return (
    <figure className="r3-morph">
      <canvas ref={canvas} className="canvas" aria-label={`3D model of ${label}`} />
      <figcaption className={compact ? 'sr-only' : undefined}>
        <span>
          {label} · {+size.w.toFixed(1)} × {+size.d.toFixed(1)} × {+size.h.toFixed(1)} cm
        </span>
        {photo && !reduce && !compact && (
          <button
            type="button"
            className="icon"
            aria-label="Replay photo to 3D"
            disabled={busy}
            onClick={() => setRun((n) => n + 1)}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </figcaption>
    </figure>
  )
}
