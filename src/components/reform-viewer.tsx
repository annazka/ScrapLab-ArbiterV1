'use client'
import { useEffect, useRef } from 'react'
import { Maximize, Minus, Orbit, Plus, RotateCw } from 'lucide-react'
import { createEngine, type Tag, type View } from '@/lib/reform/engine'
import { RECIPES } from '@/lib/reform/recipes'
import type { Recipe, Ukuran } from '@/lib/reform/types'

type Engine = ReturnType<typeof createEngine>
export type ViewerProps = {
  recipe: Recipe
  /** ukuran asli bahan pengguna per part id */
  sizes?: Record<string, Ukuran>
  /** langkah aktif; recipe.steps.length = hasil akhir */
  index: number
  /** posisi animasi di dalam langkah, 0..1 */
  progress: number
  shading: View
  /** dibuka dari kartu galeri: kamera mengikuti bingkai gambar kartunya selama di hasil akhir */
  hero?: boolean
  /** tutorial belum dimulai: latar sama dengan gambar kartunya */
  wall?: boolean
  /** dipanggil setelah resep dimuat, berisi durasi animasi tiap langkah (detik) */
  onReady?: (durations: number[]) => void
}

const NS = 'http://www.w3.org/2000/svg'

/** Label anotasi dengan garis penunjuk; label yang bertabrakan digeser ke atas. */
function attachTags(eng: Engine, layer: HTMLDivElement, svg: SVGSVGElement) {
  const pool: { el: HTMLDivElement; line: SVGLineElement; dot: SVGCircleElement }[] = []
  const caption = document.createElement('div')
  caption.className = 'r3-caption'
  layer.appendChild(caption)
  eng.onTags((list: { tag: Tag; x: number; y: number; vis: boolean }[]) => {
    const W = layer.clientWidth
    const now = list.find((t) => t.vis && t.tag.caption)?.tag.text ?? ''
    caption.hidden = !now
    if (now && caption.dataset.text !== now) {
      caption.dataset.text = now
      // nama ujung tali diberi warna yang sama dengan talinya
      caption.replaceChildren(
        ...now.split(/(^\d+\/\d+|blue|orange)/).map((part) => {
          if (!/^(\d+\/\d+|blue|orange)$/.test(part)) return part
          const b = document.createElement('b')
          b.className = /\d/.test(part) ? 'step' : part
          b.textContent = part
          return b
        }),
      )
    }
    const vis = list.filter((t) => t.vis && !t.tag.caption).sort((a, b) => a.y - b.y)
    const placed: { x: number; y: number; w: number; h: number }[] = []
    vis.forEach((t, i) => {
      let p = pool[i]
      if (!p) {
        const el = document.createElement('div')
        el.className = 'r3-tag'
        layer.appendChild(el)
        const line = document.createElementNS(NS, 'line')
        const dot = document.createElementNS(NS, 'circle')
        dot.setAttribute('r', '3.5')
        svg.append(line, dot)
        p = pool[i] = { el, line, dot }
      }
      const c = eng.tagColor[t.tag.kind]
      if (p.el.textContent !== t.tag.text) p.el.textContent = t.tag.text
      p.el.style.display = 'block'
      const w = p.el.offsetWidth || t.tag.text.length * 7 + 20,
        h = 26
      let lx = t.x + 22,
        ly = t.y - 46
      if (lx + w > W - 64) lx = t.x - 22 - w
      lx = Math.max(6, lx)
      const hit = () =>
        placed.some(
          (r) => lx < r.x + r.w + 6 && lx + w + 6 > r.x && ly < r.y + r.h + 4 && ly + h + 4 > r.y,
        )
      let guard = 0
      while (hit() && guard++ < 12) ly -= h + 4
      placed.push({ x: lx, y: ly, w, h })
      p.el.style.setProperty('--c', c)
      p.el.style.transform = `translate(${lx}px, ${ly}px)`
      const ax = lx < t.x ? lx + w : lx
      p.line.setAttribute('x1', String(t.x))
      p.line.setAttribute('y1', String(t.y))
      p.line.setAttribute('x2', String(ax))
      p.line.setAttribute('y2', String(ly + h / 2))
      p.line.setAttribute('stroke', c)
      p.dot.setAttribute('cx', String(t.x))
      p.dot.setAttribute('cy', String(t.y))
      p.dot.setAttribute('fill', c)
      p.line.style.display = p.dot.style.display = ''
    })
    for (let i = vis.length; i < pool.length; i++) {
      pool[i].el.style.display = 'none'
      pool[i].line.style.display = pool[i].dot.style.display = 'none'
    }
  })
  return () => {
    pool.forEach((p) => p.el.remove())
    caption.remove()
    svg.replaceChildren()
  }
}

export default function ReformViewer({ recipe, sizes, index, progress, shading, hero, wall, onReady }: ViewerProps) {
  const canvas = useRef<HTMLCanvasElement>(null),
    layer = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null)
  const eng = useRef<Engine | null>(null)
  const ready = useRef(onReady)
  useEffect(() => {
    ready.current = onReady
  })
  useEffect(() => {
    const e = createEngine(canvas.current!)
    const detach = attachTags(e, layer.current!, svg.current!)
    eng.current = e
    // handle debug untuk dev saja
    if (process.env.NODE_ENV !== 'production') Object.assign(window, { __reform: e, __recipes: RECIPES })
    return () => {
      detach()
      e.dispose()
      eng.current = null
    }
  }, [])
  useEffect(() => {
    const e = eng.current
    if (!e) return
    e.load(recipe, sizes)
    ready.current?.(e.durations)
  }, [recipe, sizes])
  // ganti gaya dengan crossfade: frame lama dibekukan di atas kanvas lalu memudar
  const fade = useRef<HTMLCanvasElement>(null)
  const shown = useRef<string | null>(null)
  useEffect(() => {
    const e = eng.current,
      f = fade.current
    if (!e) return
    const next = shading + (wall ? '|wall' : '')
    const swap = shown.current !== null && shown.current !== next
    shown.current = next
    const apply = () => {
      e.setStage(wall ? 'wall' : 'grid')
      e.setShading(shading)
    }
    if (!swap || !f || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply()
      return
    }
    e.freezeTo(f)
    f.getAnimations().forEach((a) => a.cancel())
    apply()
    const anim = f.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 650,
      easing: 'cubic-bezier(.4,0,.2,1)',
      fill: 'forwards',
    })
    return () => anim.cancel()
  }, [shading, wall, recipe, sizes])
  useEffect(() => {
    eng.current?.seek(index, progress)
    if (hero && index === recipe.steps.length) eng.current?.hero()
  }, [index, progress, recipe, sizes, hero])
  return (
    <>
      <canvas
        ref={canvas}
        className="canvas"
        aria-label={'3D model of ' + recipe.nama + '. Drag to orbit, right-drag to pan, scroll to zoom.'}
      />
      <canvas ref={fade} className="r3-fade" aria-hidden="true" />
      <svg ref={svg} className="r3-leaders" aria-hidden="true" />
      <div ref={layer} className="r3-tags" aria-hidden="true" />
      <p className="r3-hud" aria-hidden="true">
        User perspective · 1 unit = 1 cm
      </p>
      <div className="r3-zoom">
        <button type="button" aria-label="Rotate model" onClick={() => eng.current?.orbit()}>
          <Orbit />
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => eng.current?.zoom(1.25)}>
          <Plus />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => eng.current?.zoom(0.8)}>
          <Minus />
        </button>
        <button type="button" aria-label="Reset camera" onClick={() => eng.current?.resetView()}>
          <RotateCw />
        </button>
        <button
          type="button"
          aria-label="Toggle fullscreen"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : canvas.current?.parentElement?.requestFullscreen?.()
          }
        >
          <Maximize />
        </button>
      </div>
    </>
  )
}
