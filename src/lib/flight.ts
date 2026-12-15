import { gsap } from 'gsap'

/**
 * Transisi kartu galeri → viewer 3D. Gambar kartu disalin ke lapisan tetap di <body> supaya tetap
 * hidup saat halaman berganti, terbang ke posisi viewer, lalu memudar saat model 3D siap.
 */
let el: HTMLDivElement | null = null

export function launch(img: HTMLImageElement, bg: string) {
  el?.remove()
  const r = img.getBoundingClientRect()
  el = document.createElement('div')
  el.className = 'flight'
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, {
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
    background: bg,
  })
  const copy = document.createElement('img')
  copy.src = img.currentSrc || img.src
  copy.alt = ''
  el.append(copy)
  document.body.append(el)
}

/** Ada transisi yang menunggu viewer? */
export const pending = () => el !== null

/** Terbangkan gambar ke kotak viewer. */
export function land(target: HTMLElement) {
  if (!el) return
  const r = target.getBoundingClientRect()
  gsap.to(el, {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    borderRadius: 22,
    backgroundColor: '#d9d1c3',
    duration: 0.7,
    ease: 'power3.inOut',
  })
}

/** Lepas gambar begitu model 3D sudah tampil di bawahnya. */
export function release(delay = 0) {
  const node = el
  if (!node) return
  el = null
  gsap.to(node, {
    opacity: 0,
    duration: 0.5,
    delay,
    ease: 'sine.out',
    onComplete: () => node.remove(),
  })
}
