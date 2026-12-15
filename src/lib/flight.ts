/**
 * Transisi kartu galeri → viewer 3D, dalam dua tahap supaya tidak tersendat:
 * 1. launch: foto langsung terbang dari kartu ke tengah layar selagi halaman galeri masih diam,
 *    dan tirai warna kertas menutup halaman. Baru setelah itu halaman berganti.
 * 2. land: halaman workshop sudah dirender di balik tirai; foto pindah ke kotak viewer dan tirai
 *    terbuka. Viewer 3D (berat) baru dipasang setelahnya, tersembunyi di bawah foto.
 * Hanya transform dan opacity yang dianimasikan (Web Animations API, jalan di compositor).
 */
type Box = { left: number; top: number; width: number; height: number }

let el: HTMLDivElement | null = null
let curtain: HTMLDivElement | null = null
let stage: HTMLDivElement | null = null
let at: Box | null = null
let landing: Promise<void> | null = null

const EASE = 'cubic-bezier(0.22, 0.8, 0.2, 1)'
const place = (node: HTMLElement, r: Box) =>
  Object.assign(node.style, {
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
  })
const layer = (cls: string) => {
  const n = document.createElement('div')
  n.className = cls
  n.setAttribute('aria-hidden', 'true')
  return n
}
const done = (a: Animation) =>
  a.finished.then(
    () => undefined,
    () => undefined,
  )
/** Pindahkan node dari kotak `a` ke kotak `b` dengan transform saja. */
function move(node: HTMLElement, a: Box, b: Box, duration: number) {
  place(node, b)
  const k = a.width / b.width
  return done(
    node.animate(
      [
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${k})` },
        { transform: 'none' },
      ],
      { duration, easing: EASE, fill: 'both' },
    ),
  )
}

/** Tahap 1. Selesai saat foto sudah di tengah layar dan halaman tertutup. */
export function launch(still: HTMLElement): Promise<void> {
  clear()
  const from = still.getBoundingClientRect()
  curtain = layer('flight-curtain')
  el = still.cloneNode(true) as HTMLDivElement
  el.className = 'flight'
  el.setAttribute('aria-hidden', 'true')
  el.style.transformOrigin = '0 0'
  el.querySelectorAll('img').forEach((img) => {
    img.loading = 'eager'
    img.decoding = 'sync'
  })
  document.body.append(curtain, el)
  curtain.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out', fill: 'both' })
  const side = Math.min(innerWidth, innerHeight) * 0.5
  at = { left: (innerWidth - side) / 2, top: (innerHeight - side) / 2, width: side, height: side }
  return move(el, from, at, 460)
}

/** Ada transisi yang menunggu viewer? */
export const pending = () => el !== null

/** Tahap 2. Foto pindah ke tengah kotak viewer dan tirai terbuka. */
export function land(target: HTMLElement): Promise<void> {
  // efek React bisa jalan dua kali (StrictMode): pakai pendaratan yang sama
  if (landing) return landing
  if (!el || !at) return Promise.resolve()
  const t = target.getBoundingClientRect()
  stage = layer('flight-stage')
  place(stage, t)
  document.body.insertBefore(stage, el)
  stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out', fill: 'both' })
  const lift = curtain
  if (lift)
    void done(
      lift.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 420,
        delay: 80,
        easing: 'ease-out',
        fill: 'both',
      }),
    ).then(() => lift.remove())
  curtain = null
  const side = Math.min(t.width, t.height) * 0.86
  const end = {
    left: t.left + (t.width - side) / 2,
    top: t.top + (t.height - side) / 2,
    width: side,
    height: side,
  }
  el.getAnimations().forEach((a) => a.cancel())
  landing = move(el, at, end, 520)
  return landing
}

/** Tunggu sampai frame stabil (beberapa frame berturut-turut cepat), paling lama `max` ms. */
export function settle(max = 1500): Promise<void> {
  return new Promise((done) => {
    const start = performance.now()
    let last = start,
      calm = 0
    const tick = (now: number) => {
      calm = now - last < 24 ? calm + 1 : 0
      last = now
      if (calm >= 5 || now - start > max) done()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

/** Pudarkan foto begitu model 3D sudah tampil di bawahnya. */
export function release(delay = 0) {
  const nodes = [el, stage, curtain].filter(Boolean) as HTMLElement[]
  el = stage = curtain = at = null
  landing = null
  nodes.forEach((n) => {
    void done(
      n.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 450,
        delay,
        easing: 'ease-out',
        fill: 'forwards',
      }),
    ).then(() => n.remove())
  })
}

function clear() {
  ;[el, stage, curtain].forEach((n) => n?.remove())
  el = stage = curtain = at = null
  landing = null
}
