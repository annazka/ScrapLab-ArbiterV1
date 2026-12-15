/**
 * Transisi kartu galeri → viewer 3D lewat View Transitions API.
 * Kartu (render sketch di atas cutting mat) melebar langsung menjadi kotak viewer yang isinya sama:
 * gambar yang sama di atas mat yang sama, setinggi kotaknya, jadi tidak ada pergantian yang terlihat.
 * Model 3D baru dipasang setelah animasi selesai dan muncul dengan bingkai kamera yang sama dengan gambarnya.
 * Browser tanpa API ini (atau dengan reduced motion) langsung pindah halaman.
 */
type Doc = Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> } }

const HERO = 'hero'
let active = false
let finished: Promise<void> = Promise.resolve()

/** Tunggu sampai kotak viewer tujuan sudah dirender (paling lama `max` ms). */
function arrived(max = 2000) {
  return new Promise<void>((done) => {
    const start = performance.now()
    const check = () =>
      document.querySelector('[data-hero]') || performance.now() - start > max ? done() : setTimeout(check, 16)
    check()
  })
}

export function fly(still: HTMLElement, go: () => void) {
  const doc = document as Doc
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
  active = true
  still.style.setProperty('view-transition-name', HERO)
  const vt = doc.startViewTransition(async () => {
    still.style.removeProperty('view-transition-name')
    go()
    await arrived()
  })
  finished = vt.finished.then(
    () => undefined,
    () => undefined,
  )
}

/** Halaman workshop dibuka dari kartu? */
export const pending = () => active
/** Selesai saat kartu sudah menjadi kotak viewer. */
export const landed = () => finished
export function release() {
  active = false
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
