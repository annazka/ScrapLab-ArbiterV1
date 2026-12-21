// Engine REFORM: membaca Recipe (JSON) lalu merakit animasi dari library aksi.
// Satuan 1 unit = 1 cm. Semua state digerakkan lewat satu timeline GSAP supaya bisa maju/mundur.
import * as THREE from 'three'
import {
  bundleEnd,
  bundlePath,
  createStrand,
  hitchPath,
  loopPath,
  nooseState,
  STOP_CROSS,
  STOP_LENGTH,
  stopPath,
  stopState,
  tiePath,
  tieState,
  type TieShape,
} from './knots'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import gsap from 'gsap'
import { MATERIAL_BY_ID } from './materials'
import type { Look } from '../measure'
import { photoModel } from './photo-model'
import type { Material, MaterialId, Prop, Recipe, Step, TiePoint, Ukuran } from './types'
import { USE } from './use'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
/**
 * Tema tampilan. Ganti preset di sini (atau tambah preset baru) untuk mengubah
 * latar, grid, bayangan, cahaya dan warna penanda tanpa menyentuh logika animasi.
 * "blender": viewport gelap dengan grid, seperti editor 3D.
 * "paper": latar transparan mengikuti warna krem ScrapLab.
 */
export const THEMES = {
  blender: {
    background: '#2b2b2b' as string | null,
    grid: { major: '#4a4a4a', minor: '#363636', axes: true },
    shadow: { color: '#000000', opacity: 0.28 },
    light: { sun: '#ffffff', sunIntensity: 1.5, sky: '#ffffff', ground: '#444444', hemi: 0.45 },
    marks: {
      cut: '#e5484d',
      hole: '#f5a524',
      glue: '#ffd60a',
      tie: '#46a758',
      fold: '#3e9bff',
      fill: '#b08968',
      paint: '#ff6f91',
    },
  },
  paper: {
    background: null as string | null,
    grid: null as null | { major: string; minor: string; axes: boolean },
    shadow: { color: '#173d2b', opacity: 0.16 },
    light: { sun: '#fff8ec', sunIntensity: 1.45, sky: '#ffffff', ground: '#c9c2ae', hemi: 0.55 },
    marks: {
      cut: '#c2452d',
      hole: '#d87936',
      glue: '#b8860b',
      tie: '#234d38',
      fold: '#3d6b8c',
      fill: '#b08968',
      paint: '#a8506f',
    },
  },
}
export type ThemeName = keyof typeof THEMES
/** Tema aktif untuk seluruh aplikasi. */
export const THEME: (typeof THEMES)[ThemeName] = THEMES.blender
export const COL = THEME.marks
const ROPE_R = 0.2
// warna dua ujung tali selama disimpul
const END_A = '#1f78e6'
const END_B = '#f2711c'
// bahan mode realistis, sama dengan Bottle planter
const JUTE = '#cbb08a'
const PET = '#1c8a38'
const CAP = '#ff5a0a'
const PITCH = 0.46

type Size = { w: number; h: number; d: number }
/**
 * Gaya tampilan model: penyesuaian warna (saturasi, kehangatan, terang) dan garis tinta.
 * Disuntikkan ke shader, jadi berlaku juga untuk warna cat yang dianimasikan.
 */
export const LOOKS = {
  studio: {
    sat: 1.18,
    warm: 0.012,
    lift: 0,
    con: 1.04,
    ink: 0,
    sun: 1.6,
    hemi: 1.1,
    env: 0.62,
    exp: 0.94,
  },
  blender: { sat: 1, warm: 0, lift: 0, con: 1, ink: 0.09, sun: 1, hemi: 1, env: 1, exp: 1 },
}
export type LookName = keyof typeof LOOKS
export type View = 'clay' | 'real'
const GU = {
  uSat: { value: 1 },
  uWarm: { value: 0 },
  uLift: { value: 0 },
  uCon: { value: 1 },
  uInk: { value: 0 },
}
/** Cincin datar setebal h, alasnya di y = 0. */
function ringGeo(R: number, r: number, h: number) {
  const shape = new THREE.Shape().absarc(0, 0, R, 0, Math.PI * 2, false)
  shape.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true))
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 48 })
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (2 * R) + 0.5, uv.getY(i) / (2 * R) + 0.5)
  return g.rotateX(-Math.PI / 2)
}
function graded(m: any) {
  if (!m || m.userData.graded || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial)) return
  m.userData.graded = true
  const std = !!m.isMeshStandardMaterial
  m.onBeforeCompile = (sh: any) => {
    m.userData.hook?.(sh)
    Object.assign(sh.uniforms, GU)
    let f = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSat, uWarm, uLift, uCon, uInk;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.2126, .7152, .0722));
          c = mix(vec3(l), c, uSat); c = (c - .18) * uCon + .18 + uLift;
          c += vec3(uWarm, uWarm * .45, -uWarm * .5); diffuseColor.rgb = clamp(c, 0., 1.); }`,
      )
    if (std)
      f = f.replace(
        '#include <opaque_fragment>',
        `// benda bening: garis tepi tinta dari sudut pandang (garis luar biasa tidak bisa dipakai di kaca)
          if (uInk > 0. && diffuseColor.a < .9) {
            float e = 1. - smoothstep(.16, .3, abs(dot(normalize(normal), normalize(vViewPosition))));
            outgoingLight = mix(outgoingLight, vec3(.03, .025, .02), e);
            diffuseColor.a = mix(diffuseColor.a, 1., e);
          }
          #include <opaque_fragment>`,
      )
    sh.fragmentShader = f
  }
  m.needsUpdate = true
}

type FlapKind = 'dalam' | 'luar'
type Flap = {
  pivot: THREE.Group
  mesh: THREE.Mesh
  kind: FlapKind
  axis: 'x' | 'z'
  closed: number
  open: number
  hinge: [THREE.Vector3, THREE.Vector3]
}
/** dia = garis tengah (cm), step = langkah yang membuatnya: tali hanya masuk ke lubang kecil yang terakhir dibuat. */
type Hole = { pos: THREE.Vector3; n: THREE.Vector3; floor: boolean; dia: number; step: number }
type Standing = '' | 'x' | 'z'
/** Titik di kanvas, 0..1 dari lebar dan tingginya. */
export type Spot = [x: number, y: number]
/** Satu garis ukuran: `line` garisnya, `edge` rusuk benda yang diukur, `size` panjangnya dalam cm. */
export type Rule = { axis: 'x' | 'y' | 'z'; size: number; line: [Spot, Spot]; edge: [Spot, Spot] }
type Part = {
  id: string
  mat: Material
  group: THREE.Group
  mesh: THREE.Mesh
  size: Size // ukuran rencana (berubah setelah dipotong)
  h0: number // tinggi asli geometri (untuk profil botol)
  /** garis luar dari foto benda milik pengguna, menggantikan profil standar */
  prof?: [number, number][]
  t: number // tebal dinding
  plan: THREE.Vector3 // posisi rencana (berubah setelah dipindah)
  /** dipanggil saat bagian ini dijadwalkan berpindah (sumbu tali ikut turun) */
  onMove?: (at: number, dur: number) => void
  /** tinggi daun di atas bibir wadah, supaya kamera tidak memotongnya */
  crown?: number
  standing: Standing
  hidden: boolean
  roundNow: boolean
  isRope: boolean
  open: boolean // wadah tanpa tutup (kaleng susu yang sudah dibuka)
  flaps: Flap[]
  flapState: 'buka' | 'dalam' | 'semua' | 'hilang' | ''
  cut: { n: THREE.Vector3; c: number; on: number; world: THREE.Plane }
  holes: Hole[]
  /** garis lem yang nanti tertutup lilitan tali */
  beads: THREE.Material[]
  fill: number
  clay: THREE.MeshStandardMaterial
  real: THREE.MeshStandardMaterial
}
export type Tag = {
  step: number
  text: string
  obj: THREE.Object3D
  kind: keyof typeof COL
  /** hanya tampil pada rentang waktu ini (detik di timeline) */
  from?: number
  to?: number
  /** petunjuk gerakan yang sedang berjalan, ditulis di bagian bawah layar 3D */
  caption?: boolean
}

// ---------- profil wadah bulat (radius relatif, tinggi relatif) ----------
const PROFILE: Record<string, [number, number][]> = {
  tabung_kertas: [
    [1, 0],
    [1, 1],
  ],
  botol_plastik: [
    [0, 0],
    [0.86, 0],
    [0.95, 0.012],
    [1, 0.04],
    [1, 0.6],
    [0.9, 0.69],
    [0.56, 0.8],
    [0.42, 0.86],
    [0.4, 0.92],
    [0.4, 1],
  ],
  gelas_plastik: [
    [0, 0],
    [0.72, 0],
    [0.74, 0.02],
    [1, 0.97],
    [1.03, 1],
  ],
  toples_kaca: [
    [0, 0],
    [0.94, 0],
    [1, 0.05],
    [1, 0.84],
    [0.86, 0.9],
    [0.8, 0.93],
    [0.8, 1],
  ],
}

/**
 * Garis luar dari foto: dasarnya ditutup, dirapikan dari titik yang terlalu rapat, dan jari-jarinya
 * dibagi yang terlebar supaya badan = 1 seperti profil standar. Garis yang tidak masuk akal diabaikan.
 */
function outline(raw?: [number, number][]): [number, number][] | undefined {
  if (!raw || raw.length < 4) return undefined
  const pts = [...raw].sort((a, b) => a[1] - b[1]).filter(([r, y]) => r > 0 && y >= 0 && y <= 1)
  const wide = Math.max(...pts.map(([r]) => r))
  if (!(wide > 0) || pts.length < 4) return undefined
  const out: [number, number][] = [[0, 0]]
  for (const [r, y] of pts) {
    const last = out[out.length - 1]
    if (y - last[1] < 0.015 && out.length > 1) continue
    out.push([Math.max(r / wide, 0.12), y])
  }
  if (out[1][1] > 0) out.splice(1, 0, [out[1][0], 0])
  const top = out[out.length - 1]
  if (top[1] < 1) out.push([top[0], 1])
  return out
}

// ---------- profil detail untuk tampilan ----------
// PROFILE di atas tetap dipakai untuk hitungan (tali, lubang, isi). DETAIL hanya untuk bentuk yang dirender,
// jadi detail kecil (rusuk, ulir, kaki botol) tidak mengubah posisi tali atau lem.
const DETAIL: Record<string, [number, number][]> = {
  botol_plastik: [
    [0, 0.02],
    [0.3, 0.014],
    [0.62, 0.003],
    [0.82, 0],
    [0.93, 0.012],
    [0.985, 0.035],
    [1, 0.07],
    [1, 0.17],
    [0.976, 0.18],
    [1, 0.19],
    [1, 0.25],
    [0.976, 0.26],
    [1, 0.27],
    [1, 0.57],
    [0.986, 0.61],
    [0.945, 0.655],
    [0.865, 0.7],
    [0.75, 0.745],
    [0.63, 0.785],
    [0.53, 0.82],
    [0.46, 0.848],
    [0.42, 0.866],
    [0.41, 0.874],
    [0.47, 0.878],
    [0.47, 0.888],
    [0.41, 0.892],
    [0.41, 0.902],
    [0.44, 0.912],
    [0.41, 0.922],
    [0.44, 0.932],
    [0.41, 0.942],
    [0.44, 0.952],
    [0.41, 0.962],
    [0.41, 0.99],
    [0.39, 1],
  ],
  gelas_plastik: [
    [0, 0.012],
    [0.66, 0.004],
    [0.7, 0],
    [0.73, 0.01],
    [0.745, 0.04],
    [0.76, 0.08],
    [1, 0.955],
    [1.025, 0.966],
    [1.04, 0.98],
    [1.035, 0.994],
    [1.015, 1],
    [0.995, 0.99],
  ],
  toples_kaca: [
    [0, 0.014],
    [0.85, 0.005],
    [0.94, 0.01],
    [0.99, 0.03],
    [1, 0.06],
    [1, 0.8],
    [0.985, 0.83],
    [0.93, 0.86],
    [0.86, 0.885],
    [0.81, 0.9],
    [0.81, 0.91],
    [0.84, 0.92],
    [0.81, 0.935],
    [0.84, 0.95],
    [0.81, 0.965],
    [0.84, 0.98],
    [0.81, 0.99],
    [0.8, 1],
  ],
}
/** Ubah bentuk vertex lathe berdasarkan sudut (kaki botol, alur gelas, gerigi tutup). */
function shapeLathe(
  g: THREE.BufferGeometry,
  f: (rad: number, y: number, a: number) => [number, number],
) {
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const rad = Math.hypot(x, z)
    if (rad < 1e-4) continue
    const a = Math.atan2(z, x)
    const [r2, y2] = f(rad, y, a)
    pos.setXYZ(i, (x / rad) * r2, y2, (z / rad) * r2)
  }
  g.computeVertexNormals()
  return g
}
/** Profil kaleng susu: alas berlipat, rusuk melingkar, bibir tergulung. */
function tinProfile(r: number, h: number, open: boolean): [number, number][] {
  const pts: [number, number][] = [
    [0, 0.25],
    [r - 0.35, 0.25],
    [r - 0.3, 0.08],
    [r - 0.15, 0],
    [r - 0.03, 0.05],
    [r, 0.3],
    [r, 0.16 * h],
  ]
  const y0 = 0.16 * h,
    y1 = 0.86 * h,
    ribs = 9,
    n = ribs * 8
  for (let k = 1; k < n; k++) {
    const y = y0 + ((y1 - y0) * k) / n
    pts.push([r - 0.07 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ribs * k) / n)), y])
  }
  pts.push([r, y1], [r, h - 0.25], [r + 0.05, h - 0.12])
  if (open)
    pts.push(
      [r + 0.09, h - 0.02],
      [r + 0.06, h + 0.06],
      [r - 0.02, h + 0.07],
      [r - 0.08, h],
      [r - 0.07, h - 0.12],
    )
  else
    pts.push(
      [r + 0.06, h - 0.03],
      [r - 0.08, h + 0.02],
      [r - 0.3, h + 0.1],
      [r - 0.45, h + 0.06],
      [r - 0.5, h - 0.08],
      [0, h - 0.08],
    )
  return pts
}

// ---------- tekstur prosedural (tanpa file gambar) ----------
let seed = 7
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function speckle(base: string, dots: string[], n: number, r: [number, number]) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < n; i++) {
      g.fillStyle = dots[Math.floor(rand() * dots.length)]
      g.beginPath()
      g.ellipse(
        rand() * s,
        rand() * s,
        r[0] + rand() * (r[1] - r[0]),
        r[0] + rand() * (r[1] - r[0]) * 0.6,
        rand() * 3,
        0,
        Math.PI * 2,
      )
      g.fill()
    }
  })
}
/** Serat acak halus: dipakai kardus dan kayu supaya tidak terlihat rata seperti plastik. */
function fibers(
  g: CanvasRenderingContext2D,
  s: number,
  n: number,
  cols: string[],
  len: number,
  angle = 0,
) {
  for (let i = 0; i < n; i++) {
    const x = rand() * s,
      y = rand() * s,
      l = len * (0.4 + rand())
    const a = angle + (rand() - 0.5) * 0.9
    g.strokeStyle = cols[Math.floor(rand() * cols.length)]
    g.lineWidth = 0.6 + rand() * 0.9
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
}
const TEX = {
  // tali: tiga pilinan dengan bayangan di sela, plus serat yang mencuat
  rope: canvasTex(128, (g, s) => {
    g.fillStyle = '#efe7d6'
    g.fillRect(0, 0, s, s)
    for (let i = -s; i < 2 * s; i += s / 4) {
      const grad = g.createLinearGradient(i, 0, i + s / 4, 0)
      grad.addColorStop(0, 'rgba(60,40,20,.38)')
      grad.addColorStop(0.35, 'rgba(255,255,255,.18)')
      grad.addColorStop(0.7, 'rgba(60,40,20,.05)')
      grad.addColorStop(1, 'rgba(60,40,20,.38)')
      g.save()
      g.translate(i, 0)
      g.transform(1, 0, 0.9, 1, 0, 0)
      g.fillStyle = grad
      g.fillRect(0, 0, s / 4, s)
      g.restore()
    }
    fibers(g, s, 260, ['rgba(80,60,30,.35)', 'rgba(255,250,235,.45)'], 6, 0.9)
  }),
  // kardus cokelat: bercak tipis dan serat halus rapat, tanpa noda besar yang terlihat seperti kulit
  kraft: canvasTex(512, (g, s) => {
    g.fillStyle = '#a06f42'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${rand() > 0.5 ? '120,80,40' : '235,205,165'},${0.015 + rand() * 0.03})`
      g.beginPath()
      g.ellipse(rand() * s, rand() * s, 8 + rand() * 40, 4 + rand() * 18, rand() * 3, 0, Math.PI * 2)
      g.fill()
    }
    fibers(g, s, 3000, ['rgba(110,72,36,.22)', 'rgba(236,206,160,.28)', 'rgba(80,52,24,.14)'], 5)
    // bekas lakban dan cetakan tipis di satu sisi supaya terbaca sebagai kardus bekas
    g.fillStyle = 'rgba(214,190,140,.55)'
    g.fillRect(0, s * 0.46, s, s * 0.08)
    g.fillStyle = 'rgba(255,255,255,.12)'
    g.fillRect(0, s * 0.47, s, s * 0.012)
    g.strokeStyle = 'rgba(60,40,25,.35)'
    g.lineWidth = 6
    g.strokeRect(s * 0.08, s * 0.08, s * 0.16, s * 0.16)
    g.beginPath()
    g.moveTo(s * 0.16, s * 0.21)
    g.lineTo(s * 0.16, s * 0.11)
    g.moveTo(s * 0.12, s * 0.15)
    g.lineTo(s * 0.16, s * 0.11)
    g.lineTo(s * 0.2, s * 0.15)
    g.stroke()
  }),
  /** Relief kardus: serat dan alur gelombang tipis di bawah lapisan luar. */
  kraftBump: canvasTex(512, (g, s) => {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, s, s)
    for (let x = 0; x < s; x += 8) {
      const grad = g.createLinearGradient(x, 0, x + 8, 0)
      grad.addColorStop(0, 'rgba(0,0,0,.05)')
      grad.addColorStop(0.5, 'rgba(255,255,255,.05)')
      grad.addColorStop(1, 'rgba(0,0,0,.05)')
      g.fillStyle = grad
      g.fillRect(x, 0, 8, s)
    }
    fibers(g, s, 2000, ['rgba(0,0,0,.25)', 'rgba(255,255,255,.25)'], 4)
  }),
  /** Kertas bekas: bergaris seperti buku tulis, dengan garis margin merah. */
  paper: canvasTex(512, (g, s) => {
    g.fillStyle = '#f5f2ea'
    g.fillRect(0, 0, s, s)
    fibers(g, s, 1500, ['rgba(150,140,120,.08)', 'rgba(255,255,255,.4)'], 4)
    g.fillStyle = 'rgba(80,130,190,.35)'
    for (let y = s * 0.12; y < s; y += s / 22) g.fillRect(0, y, s, 1.5)
    g.fillStyle = 'rgba(210,80,80,.45)'
    g.fillRect(s * 0.14, 0, 2, s)
  }),
  /** Koran: judul, foto abu-abu dan kolom teks. */
  news: canvasTex(512, (g, s) => {
    g.fillStyle = '#e8e3d6'
    g.fillRect(0, 0, s, s)
    const m = s * 0.05
    g.fillStyle = 'rgba(30,30,30,.85)'
    g.fillRect(m, m, s * 0.62, s * 0.05)
    g.fillRect(m, m + s * 0.075, s * 0.4, s * 0.03)
    g.fillStyle = 'rgba(70,70,70,.55)'
    g.fillRect(m, s * 0.2, s * 0.44, s * 0.3)
    g.fillStyle = 'rgba(40,40,40,.25)'
    g.fillRect(m + 10, s * 0.2 + 10, s * 0.44 - 20, s * 0.3 - 20)
    const cols = 4,
      cw = (s - 2 * m) / cols
    for (let c = 0; c < cols; c++)
      for (let y = c < 2 ? s * 0.53 : s * 0.2; y < s - m; y += 6) {
        if (rand() < 0.06) continue
        g.fillStyle = `rgba(40,40,40,${0.35 + rand() * 0.2})`
        g.fillRect(m + c * cw, y, cw - 8 - (rand() < 0.15 ? rand() * cw * 0.5 : 0), 3)
      }
  }),
  /** Tabung tisu: karton abu-cokelat dengan sambungan spiral. */
  roll: canvasTex(512, (g, s) => {
    g.fillStyle = '#bea283'
    g.fillRect(0, 0, s, s)
    fibers(g, s, 1500, ['rgba(110,85,55,.2)', 'rgba(240,225,200,.25)'], 4)
    g.strokeStyle = 'rgba(95,70,45,.45)'
    g.lineWidth = 3
    for (let i = -2; i < 3; i++) {
      g.beginPath()
      g.moveTo(0, s * 0.5 + i * s * 0.5)
      g.lineTo(s, i * s * 0.5)
      g.stroke()
    }
  }),
  /** Permukaan yang sudah dicat: hampir putih dengan bekas sapuan kuas, warnanya dari material. */
  paint: canvasTex(256, (g, s) => {
    g.fillStyle = '#f2f2f2'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${rand() > 0.5 ? '0,0,0' : '255,255,255'},${0.015 + rand() * 0.02})`
      g.fillRect(rand() * s, rand() * s, 6 + rand() * 20, 1 + rand() * 2)
    }
  }),
  tin: canvasTex(512, (g, s) => {
    g.fillStyle = '#c8cbcf'
    g.fillRect(0, 0, s, s)
    for (let y = 0; y < s; y += 1) {
      g.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '60,65,70'},${rand() * 0.08})`
      g.fillRect(0, y, s, 1)
    }
  }),
  // karton susu: putih, panel biru bergelombang, logo dan baris teks kecil
  carton: canvasTex(512, (g, s) => {
    g.fillStyle = '#f6f5f0'
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#2f6fb8'
    g.beginPath()
    g.moveTo(0, s * 0.5)
    for (let x = 0; x <= s; x += 8) g.lineTo(x, s * 0.5 + Math.sin((x / s) * Math.PI * 2) * s * 0.04)
    g.lineTo(s, s)
    g.lineTo(0, s)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.roundRect(s * 0.2, s * 0.16, s * 0.6, s * 0.2, s * 0.05)
    g.fill()
    g.fillStyle = '#2f6fb8'
    g.fillRect(s * 0.27, s * 0.21, s * 0.46, s * 0.045)
    g.fillStyle = '#e94f3d'
    g.fillRect(s * 0.33, s * 0.285, s * 0.34, s * 0.025)
    g.fillStyle = 'rgba(255,255,255,.85)'
    for (let i = 0; i < 6; i++)
      g.fillRect(s * 0.14, s * (0.66 + i * 0.045), s * (0.5 + (i % 3) * 0.12), 5)
    g.fillStyle = '#f1c232'
    g.beginPath()
    g.arc(s * 0.8, s * 0.82, s * 0.07, 0, Math.PI * 2)
    g.fill()
  }),
  soil: speckle('#4a3324', ['#3a281c', '#5e4330', '#6b4d36', '#2e2018'], 900, [1, 3]),
  sand: speckle('#d6bf8f', ['#c9ae79', '#e3d0a6', '#b89c68'], 1400, [0.6, 1.6]),
  seeds: speckle('#c9a25e', ['#8a6a3a', '#2b2219', '#e3c88a', '#a7854a'], 700, [2, 4]),
  plastic: canvasTex(256, (g, s) => {
    const cols = ['#d94b4b', '#3f73c4', '#f0f0f0', '#2f2f2f', '#e3c443', '#4aa35a', '#e08bb2', '#7a7a7a']
    let y = 0
    while (y < s) {
      const h = 3 + rand() * 12
      g.fillStyle = cols[Math.floor(rand() * cols.length)]
      g.fillRect(0, y, s, h + 1)
      y += h
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = cols[Math.floor(rand() * cols.length)]
      g.fillRect(rand() * s, rand() * s, 6 + rand() * 18, 1 + rand() * 3)
    }
  }),
}

// ---------- helper geometri ----------
function polyCurve(pts: THREE.Vector3[], closed = false) {
  const cp = new THREE.CurvePath<THREE.Vector3>()
  const all = closed ? [...pts, pts[0]] : pts
  for (let i = 0; i < all.length - 1; i++) cp.add(new THREE.LineCurve3(all[i], all[i + 1]))
  return cp
}
/** Garis patah yang sudutnya dibulatkan, supaya talinya membelok dan tidak menekuk tajam. */
function bent(pts: THREE.Vector3[], r: number) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]
    const cut = (q: THREE.Vector3) => {
      const d = q.distanceTo(p)
      return p.clone().lerp(q, Math.min(0.45, r / (d || 1)))
    }
    out.push(...new THREE.QuadraticBezierCurve3(cut(pts[i - 1]), p, cut(pts[i + 1])).getPoints(6))
  }
  out.push(pts[pts.length - 1])
  return out
}
function circlePts(c: THREE.Vector3, r: number, n = 64, rz = r) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.PI / 2
    return V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * rz)
  })
}
function rectPts(c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  return [
    c.clone().add(a).add(b),
    c.clone().add(a).sub(b),
    c.clone().sub(a).sub(b),
    c.clone().sub(a).add(b),
  ]
}
function dashed(pts: THREE.Vector3[], color: string, closed = true) {
  const g = new THREE.BufferGeometry().setFromPoints(closed ? [...pts, pts[0]] : pts)
  const l = new THREE.Line(
    g,
    new THREE.LineDashedMaterial({
      color,
      dashSize: 0.7,
      gapSize: 0.45,
      transparent: true,
      opacity: 0,
      depthTest: false,
    }),
  )
  l.computeLineDistances()
  l.renderOrder = 5
  return l
}
/** Tabung yang "tumbuh" (drawRange) sepanjang kurva. */
function growable(geo: THREE.TubeGeometry) {
  const total = geo.index!.count
  geo.setDrawRange(0, 0)
  // setter: ikut ter-update walau timeline digeser dengan seek (callback onUpdate tidak dipanggil saat seek)
  let v = 0
  const apply = () => geo.setDrawRange(0, Math.floor((v * total) / 6) * 6)
  const p = {
    get t() {
      return v
    },
    set t(x: number) {
      v = x
      apply()
    },
  }
  return { p, apply }
}
function hull2(pts: [number, number][]) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: [number, number][] = [],
    up: [number, number][] = []
  for (const p of s) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop()
    lo.push(p)
  }
  for (const p of s.reverse()) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop()
    up.push(p)
  }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}
function resampleLoop(poly: [number, number][], n: number) {
  const segs = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]
    return Math.hypot(q[0] - p[0], q[1] - p[1])
  })
  const total = segs.reduce((a, b) => a + b, 0)
  const out: [number, number][] = []
  let si = 0,
    acc = 0
  for (let k = 0; k < n; k++) {
    const d = (k / n) * total
    while (acc + segs[si] < d) {
      acc += segs[si]
      si++
    }
    const f = (d - acc) / (segs[si] || 1)
    const p = poly[si],
      q = poly[(si + 1) % poly.length]
    out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f])
  }
  let best = 0
  out.forEach((p, i) => {
    if (p[1] > out[best][1]) best = i
  })
  return out.slice(best).concat(out.slice(0, best))
}

const WARNA: Record<string, string> = {
  merah: '#cf4a43',
  biru: '#3d7cc9',
  hijau: '#4f9d5b',
  kuning: '#e8c547',
  putih: '#f1efe9',
  hitam: '#2e2e2e',
  pink: '#e58fb2',
  ungu: '#8b6bbf',
  oranye: '#e8893c',
  coklat: '#8a5a3b',
  abu: '#8e9399',
  tosca: '#3fb4a5',
  krem: '#e9dcc0',
  red: '#cf4a43',
  blue: '#3d7cc9',
  green: '#4f9d5b',
  yellow: '#e8c547',
  white: '#f1efe9',
  black: '#2e2e2e',
  purple: '#8b6bbf',
  orange: '#e8893c',
  brown: '#8a5a3b',
  grey: '#8e9399',
  gray: '#8e9399',
  teal: '#3fb4a5',
  cream: '#e9dcc0',
  navy: '#2d4263',
  mustard: '#d4a72c',
  terracotta: '#c0683f',
}
export type Pola = 'garis' | 'polkadot' | 'kotak' | 'washi' | 'tali' | 'wajah' | 'bunga' | 'label'
export type Hewan = 'kucing' | 'katak' | 'kelinci' | 'beruang'
/**
 * Motif hiasan seperti di kerajinan asli: garis cat, polkadot, kertas kotak-kotak, strip washi tape,
 * lilitan tali rami, wajah hewan, kertas bunga (decoupage) dan label papan tulis.
 * Untuk wadah bulat, u = 0 ada di depan, jadi wajah digambar di kedua tepi kanvas.
 */
const WHITE_TEX = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
})()
const PATTERN_CACHE = new Map<string, THREE.Texture>()
function patternTex(
  pola: Pola,
  c1: string,
  c2: string,
  hewan: Hewan = 'kucing',
  teks = '',
  mid = 0.5,
  ax = 1,
  fs = 1,
) {
  // bagian yang sama (mis. 6 pin bowling) memakai satu tekstur: lebih ringan di GPU
  const key = [pola, c1, c2, hewan, teks, mid.toFixed(2), ax.toFixed(2), fs.toFixed(2)].join('|')
  const hit = PATTERN_CACHE.get(key)
  if (hit) return hit
  const t = makePattern(pola, c1, c2, hewan, teks, mid, ax, fs)
  PATTERN_CACHE.set(key, t)
  return t
}
function makePattern(
  pola: Pola,
  c1: string,
  c2: string,
  hewan: Hewan,
  teks: string,
  mid: number,
  ax: number,
  fs: number,
) {
  const S = 512
  const t = canvasTex(S, (g, s) => {
    const fill = (c: string) => {
      g.fillStyle = c
      g.fillRect(0, 0, s, s)
    }
    const dot = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    switch (pola) {
      case 'garis': {
        fill(c1)
        g.fillStyle = c2
        for (let i = 0; i < 8; i += 2) g.fillRect(0, (i / 8) * s + s / 32, s, s / 8 - s / 16)
        break
      }
      case 'polkadot': {
        fill(c1)
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++)
            dot(((x + (y % 2) * 0.5) / 8) * s + s / 16, (y / 8) * s + s / 16, s / 40, c2)
        break
      }
      case 'kotak': {
        fill('#f6f1e6')
        g.globalAlpha = 0.55
        g.fillStyle = c1
        for (let i = 0; i < 12; i += 2) {
          g.fillRect((i / 12) * s, 0, s / 12, s)
          g.fillRect(0, (i / 12) * s, s, s / 12)
        }
        g.globalAlpha = 1
        break
      }
      case 'washi': {
        fill(c1)
        const bands: [number, string][] = [
          [0.16, c2],
          [0.46, '#f2e3b8'],
          [0.76, c2],
        ]
        for (const [y, c] of bands) {
          g.fillStyle = c
          g.globalAlpha = 0.92
          g.fillRect(0, y * s, s, s * 0.09)
          g.globalAlpha = 0.35
          g.fillStyle = '#ffffff'
          for (let x = -s; x < s * 2; x += 18) {
            g.beginPath()
            g.moveTo(x, y * s)
            g.lineTo(x + 9, y * s)
            g.lineTo(x + 9 + s * 0.09, y * s + s * 0.09)
            g.lineTo(x + s * 0.09, y * s + s * 0.09)
            g.fill()
          }
          g.globalAlpha = 1
        }
        break
      }
      case 'tali': {
        fill('#b8915c')
        for (let y = 0; y < s; y += 7) {
          g.fillStyle = y % 14 ? '#c9a46c' : '#a47e4b'
          g.fillRect(0, y, s, 5)
          g.fillStyle = 'rgba(70,45,20,.35)'
          g.fillRect(0, y + 5, s, 2)
          g.strokeStyle = 'rgba(255,240,210,.25)'
          for (let x = (y * 7) % 11; x < s; x += 11) {
            g.beginPath()
            g.moveTo(x, y + 1)
            g.lineTo(x + 6, y + 4)
            g.stroke()
          }
        }
        // pita warna di tengah, seperti di referensi
        g.fillStyle = c1
        g.fillRect(0, s * 0.44, s, s * 0.06)
        break
      }
      case 'bunga': {
        fill(c2)
        let k = 7
        const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647
        for (let i = 0; i < 46; i++) {
          const x = rnd() * s
          const y = rnd() * s
          const r = s * (0.018 + rnd() * 0.02)
          g.fillStyle = '#7aa36b'
          g.beginPath()
          g.ellipse(x + r * 1.6, y + r, r * 1.1, r * 0.5, 0.6, 0, Math.PI * 2)
          g.fill()
          for (let a = 0; a < 5; a++)
            dot(
              x + Math.cos((a / 5) * Math.PI * 2) * r,
              y + Math.sin((a / 5) * Math.PI * 2) * r,
              r * 0.75,
              c1,
            )
          dot(x, y, r * 0.5, '#f2c94c')
        }
        break
      }
      case 'label': {
        fill(c1)
        g.fillStyle = '#2f3a36'
        // digeser sedikit ke kanan: kamera melihat dari serong kanan
        g.fillRect(0, s * (mid - 0.14), s * 0.4, s * 0.28)
        g.fillRect(s * 0.76, s * (mid - 0.14), s * 0.24, s * 0.28)
        g.fillStyle = 'rgba(255,255,255,.85)'
        g.font = `${s * 0.07}px "Comic Sans MS", "Segoe Print", cursive`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        const w = (teks || 'MINE').toUpperCase()
        g.fillText(w, s * 1.08, s * mid)
        g.fillText(w, s * 0.08, s * mid)
        break
      }
      case 'wajah': {
        fill(c1)
        const face = (cx0: number) => {
          // gambar di sekitar (0,0) lalu diskalakan: ax menjaga mata tetap bulat di wadah bulat
          g.save()
          g.translate(cx0, s * mid)
          g.scale(ax * fs, fs)
          const cx = 0
          const cy = 0
          const eye = s * (hewan === 'katak' ? 0.05 : 0.035)
          const ex = s * 0.06
          const ey = hewan === 'katak' ? cy - s * 0.12 : cy - s * 0.04
          for (const sx of [-1, 1]) {
            if (hewan === 'katak') dot(cx + sx * ex, ey, eye * 1.5, '#ffffff')
            dot(cx + sx * ex, ey, eye * 0.62, '#1d1d1f')
            dot(cx + sx * ex + eye * 0.2, ey - eye * 0.25, eye * 0.2, '#ffffff')
            dot(cx + sx * s * 0.1, cy + s * 0.05, s * 0.028, 'rgba(240,120,120,.55)')
          }
          g.strokeStyle = '#1d1d1f'
          g.lineWidth = s * 0.008
          g.lineCap = 'round'
          if (hewan === 'kucing' || hewan === 'kelinci' || hewan === 'beruang') {
            const nc = hewan === 'beruang' ? '#3a2a22' : '#e88a9a'
            g.fillStyle = nc
            g.beginPath()
            g.moveTo(cx - s * 0.018, cy + s * 0.02)
            g.lineTo(cx + s * 0.018, cy + s * 0.02)
            g.lineTo(cx, cy + s * 0.04)
            g.fill()
          }
          g.beginPath()
          g.arc(cx - s * 0.018, cy + s * 0.045, s * 0.018, 0, Math.PI)
          g.arc(cx + s * 0.018, cy + s * 0.045, s * 0.018, 0, Math.PI)
          g.stroke()
          if (hewan === 'kucing')
            for (const sx of [-1, 1])
              for (const dy of [-0.01, 0.012]) {
                g.beginPath()
                g.moveTo(cx + sx * s * 0.05, cy + s * (0.04 + dy))
                g.lineTo(cx + sx * s * 0.12, cy + s * (0.03 + dy * 2))
                g.stroke()
              }
          if (hewan === 'kelinci') {
            g.fillStyle = '#ffffff'
            g.fillRect(cx - s * 0.012, cy + s * 0.06, s * 0.024, s * 0.025)
          }
          g.restore()
        }
        face(0)
        face(s)
        // perut / dada warna kedua
        for (const x0 of [0, s]) {
          g.save()
          g.translate(x0, s)
          g.scale(ax * fs, fs)
          g.globalAlpha = 0.55
          dot(0, -s * 0.03, s * 0.12, c2)
          g.restore()
        }
        g.globalAlpha = 1
        break
      }
    }
  })
  t.anisotropy = 8
  return t
}
const HIAS_TAG: Record<Pola, string> = {
  garis: 'Painted stripes',
  polkadot: 'Polka dots',
  kotak: 'Gingham paper',
  washi: 'Washi tape bands',
  tali: 'Twine wrap',
  wajah: 'Painted face',
  bunga: 'Flower paper (decoupage)',
  label: 'Chalkboard label',
}
const warnaDari = (s?: string) => {
  const k = Object.keys(WARNA).find((w) => (s ?? '').toLowerCase().includes(w))
  return new THREE.Color(k ? WARNA[k] : '#d9825b')
}

// ---------- model alat ----------
function steel() {
  return new THREE.MeshStandardMaterial({ color: '#d4d6d8', metalness: 0.85, roughness: 0.3 })
}
function makeCutter() {
  const g = new THREE.Group()
  const sh = new THREE.Shape()
  sh.moveTo(0, -0.9)
  sh.lineTo(-1.1, 1.3)
  sh.lineTo(0.5, 1.3)
  sh.lineTo(0.5, -0.25)
  sh.closePath()
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }),
    steel(),
  )
  blade.rotation.y = -Math.PI / 2
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(1, 7, 1.7),
    new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.5 }),
  )
  handle.position.set(0, 4.8, -0.25)
  const slider = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 1.4, 0.5),
    new THREE.MeshStandardMaterial({ color: '#555', roughness: 0.6 }),
  )
  slider.position.set(0.55, 2.6, -0.25)
  g.add(blade, handle, slider)
  return g
}
function makeNail() {
  const g = new THREE.Group()
  const m = steel()
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 10), m)
  tip.rotation.x = Math.PI
  tip.position.y = 0.175
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.4, 10), m)
  shaft.position.y = 0.35 + 2.2
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 20), m)
  head.position.y = 4.8
  g.add(tip, shaft, head)
  return g
}
function makeGun() {
  const g = new THREE.Group()
  const nozzle = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1, 16),
    new THREE.MeshStandardMaterial({ color: '#b08d57', metalness: 0.8, roughness: 0.35 }),
  )
  nozzle.rotation.x = Math.PI
  nozzle.position.y = 0.5
  const blue = new THREE.MeshStandardMaterial({ color: '#3d6fd6', roughness: 0.45 })
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 4.2, 20), blue)
  barrel.position.y = 3.1
  const handle = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 1.3), blue)
  handle.position.set(1.9, 4.3, 0)
  handle.rotation.z = 0.35
  const trigger = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.9, 0.45),
    new THREE.MeshStandardMaterial({ color: '#222' }),
  )
  trigger.position.set(0.95, 3.3, 0)
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 2.4, 16),
    new THREE.MeshStandardMaterial({
      color: '#f4f1e4',
      transparent: true,
      opacity: 0.8,
      roughness: 0.2,
    }),
  )
  stick.position.y = 6.3
  g.add(nozzle, barrel, handle, trigger, stick)
  return g
}
function makeBrush() {
  const g = new THREE.Group()
  const bristle = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.6, 0.5),
    new THREE.MeshStandardMaterial({ color: '#3a2e24', roughness: 0.9 }),
  )
  bristle.position.y = 0.8
  const ferrule = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 0.7), steel())
  ferrule.position.y = 2
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.45, 7, 12),
    new THREE.MeshStandardMaterial({ color: '#c58b4f', roughness: 0.6 }),
  )
  handle.position.y = 5.9
  g.add(bristle, ferrule, handle)
  return g
}
/** Orientasikan alat: sumbu y alat = arah keluar, sumbu z = arah gerak. */
function orient(obj: THREE.Object3D, travel: THREE.Vector3, outward: THREE.Vector3, lean = 0) {
  const z = travel.clone().normalize()
  const y = outward.clone().addScaledVector(z, -outward.dot(z))
  if (y.lengthSq() < 1e-6) y.copy(UP)
  y.normalize()
  const x = y.clone().cross(z).normalize()
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  if (lean) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), lean))
}

// ---------- engine ----------
/** Daun hati sedikit melengkung, tingginya sekitar satu satuan (dipakai bersama semua tanaman). */
const HEART = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(-0.37, 0.17, -0.59, -0.22, 0, -0.8)
  s.bezierCurveTo(0.59, -0.22, 0.37, 0.17, 0, 0)
  const g = new THREE.ShapeGeometry(s, 18)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.32 * Math.abs(p.getX(i)) - 0.4 * p.getY(i) ** 2)
  g.computeVertexNormals()
  return g
})()
/** Latar viewer realistis: hijau muda bergradasi, sama dengan viewer Bottle planter. */
const studioBackdrop = () =>
  backdrop(512, 256, (g, w, h) => {
    const r = g.createRadialGradient(w * 0.26, h * 0.2, 0, w * 0.26, h * 0.2, w * 0.85)
    r.addColorStop(0, '#e8edda')
    r.addColorStop(1, '#c6d3b0')
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
  })
/** Latar gambar kartu: dinding plester hijau dengan bayangan dedaunan, seperti foto Bottle planter. */
const wallBackdrop = () =>
  backdrop(2048, 1024, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h)
    base.addColorStop(0, '#b3ba7c')
    base.addColorStop(0.62, '#a4ad6c')
    base.addColorStop(1, '#8f9a5a')
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    // acak sendiri (bukan rand()) supaya bayangannya sama di kartu dan di viewer
    let n = 7
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
    // digambar pekat di kanvas terpisah lalu ditempel sekali, supaya daun yang bertumpuk tidak makin gelap
    const layer = document.createElement('canvas')
    layer.width = w
    layer.height = h
    const l = layer.getContext('2d')!
    l.fillStyle = '#4a5a20'
    const leaf = (x: number, y: number, size: number, a: number) => {
      l.save()
      l.translate(x, y)
      l.rotate(a)
      l.beginPath()
      l.moveTo(0, 0)
      l.quadraticCurveTo(size * 0.26, size * 0.4, 0, size)
      l.quadraticCurveTo(-size * 0.26, size * 0.4, 0, 0)
      l.fill()
      l.restore()
    }
    // pelepah: tangkai melengkung dengan daun berpasangan, jatuh miring seperti bayangan matahari sore
    const frond = (x: number, y: number, dir: number, len: number, size: number) => {
      const bend = (rnd() - 0.5) * 0.9
      for (let i = 2; i < 11; i++) {
        const t = i / 10,
          a = dir + bend * t
        const px = x + Math.cos(a) * len * t,
          py = y + Math.sin(a) * len * t
        const k = size * Math.sin(Math.PI * (0.18 + 0.74 * t))
        leaf(px, py, k, a - Math.PI / 2 + 0.75)
        leaf(px, py, k, a - Math.PI / 2 - 0.75)
      }
    }
    // dua lapis per setengah lebar: rumpun jauh yang kabur, lalu pelepah dekat yang lebih tegas
    for (const [blur, alpha, size, many] of [
      [20, 0.3, 230, 2],
      [6, 0.34, 170, 3],
    ]) {
      l.clearRect(0, 0, w, h)
      for (let cx = 0; cx <= w; cx += h) {
        for (let i = 0; i < many; i++) {
          frond(
            cx - 150 + rnd() * 60,
            -80 + i * 270 + rnd() * 80,
            0.3 + rnd() * 0.4,
            420 + rnd() * 120,
            size,
          )
          frond(
            cx + 90 - rnd() * 60,
            -120 + i * 250 + rnd() * 80,
            2.4 + rnd() * 0.4,
            360 + rnd() * 120,
            size,
          )
        }
      }
      g.filter = 'blur(' + blur + 'px)'
      g.globalAlpha = alpha
      g.drawImage(layer, 0, 0)
    }
    g.globalAlpha = 1
    g.filter = 'none'
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,250,210,.05)' : 'rgba(50,60,20,.05)'
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2)
    }
  })
function backdrop(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function createEngine(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  // layar sangat tajam: 1.5x sudah halus, 2x memakan GPU empat kali lipat
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.localClippingEnabled = true
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  scene.background = THEME.background ? new THREE.Color(THEME.background) : null
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 2000)
  camera.position.set(60, 50, 90)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  // render hanya saat ada yang berubah: animasi, kamera digeser, atau sesaat setelahnya
  let awakeUntil = 0
  const wake = (ms = 1200) => (awakeUntil = Math.max(awakeUntil, performance.now() + ms))
  controls.addEventListener('change', () => wake())
  for (const ev of ['pointerdown', 'wheel', 'touchstart'] as const)
    canvas.addEventListener(ev, () => wake(), { passive: true })

  const sun = new THREE.DirectionalLight(THEME.light.sun, THEME.light.sunIntensity)
  sun.position.set(40, 90, 60)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 300 })
  sun.shadow.bias = -0.0005
  scene.add(sun, new THREE.HemisphereLight(THEME.light.sky, THEME.light.ground, THEME.light.hemi))
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.ShadowMaterial({ color: THEME.shadow.color, opacity: THEME.shadow.opacity }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  // objek latar khusus mode clay (grid, sumbu) dan khusus mode realistis (meja kayu)
  const clayEnv: THREE.Object3D[] = []
  if (THEME.grid) {
    const grid = new THREE.GridHelper(600, 120, THEME.grid.major, THEME.grid.minor)
    grid.position.y = 0.01
    scene.add(grid)
    clayEnv.push(grid)
    if (THEME.grid.axes) {
      const axis = (a: THREE.Vector3, b: THREE.Vector3, c: string) => {
        const l = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([a, b]),
          new THREE.LineBasicMaterial({ color: c }),
        )
        scene.add(l)
        clayEnv.push(l)
      }
      axis(V(-300, 0.03, 0), V(300, 0.03, 0), '#8a3a3a')
      axis(V(0, 0.03, -300), V(0, 0.03, 300), '#557d2b')
    }
  }
  // kisi lantai mode realistis (seperti viewer Bottle planter); besarnya mengikuti resep
  const grid = new THREE.GridHelper(1, 56, 0xf2f7cf, 0xfffeeb)
  grid.position.y = 0.01
  grid.visible = false
  Object.assign(grid.material, { transparent: true, opacity: 0.45, depthWrite: false })
  scene.add(grid)
  function fitGrid(box: THREE.Box3) {
    const size = box.getSize(V()),
      c = box.getCenter(V())
    grid.position.set(c.x, 0.01, c.z)
    grid.scale.setScalar(Math.max(size.x, size.z, size.y * 0.8, 12) * 5)
  }
  /** Latar mode realistis: 'grid' untuk tutorial, 'wall' untuk gambar kartu dan layar pembuka. */
  let stage: 'grid' | 'wall' = 'grid'
  let backdrops: Record<'grid' | 'wall', THREE.Texture> | null = null
  function setStage(v: 'grid' | 'wall') {
    stage = v
    if (view !== 'real') return
    backdrops ??= { grid: studioBackdrop(), wall: wallBackdrop() }
    scene.background = backdrops[v]
    grid.visible = v === 'grid'
    fitBackdrop()
  }
  /** Latar dinding mengikuti tinggi kotak dan terpusat, jadi kartu persegi dan viewer lebar tetap sama. */
  function fitBackdrop() {
    const t = backdrops?.wall
    if (!t) return
    const x = Math.min(1, camera.aspect / 2)
    t.repeat.set(x, 1)
    t.offset.set((1 - x) / 2, 0)
  }
  const CLAY_BG = THEME.background ? new THREE.Color(THEME.background) : null

  let root = new THREE.Group()
  scene.add(root)
  let parts = new Map<string, Part>()
  let tl = gsap.timeline({ paused: true })
  let labels: number[] = []
  let tags: Tag[] = []
  let shading: 'clay' | 'real' = 'clay'
  let ropeTop: THREE.Vector3 | null = null
  /** berapa tali yang bertemu di titik gantung */
  let ropeCount = 1
  const camDir = V(0.85, 0.7, 1.35).normalize()
  const get = (id: string) => parts.get(id)
  const visibleParts = () => [...parts.values()].filter((p) => !p.hidden)

  // ----- material bergantian clay / asli -----
  function dual(mesh: THREE.Mesh, clay: THREE.Material, real: THREE.Material) {
    mesh.userData.mats = { clay, real }
    mesh.material = shading === 'clay' ? clay : real
    mesh.castShadow = true
    return mesh
  }
  function ropeMats(len: number) {
    const mk = (color: string, bump = 0) => {
      const map = TEX.rope.clone()
      map.needsUpdate = true
      map.repeat.set(Math.max(1, len / 0.8), 1)
      return new THREE.MeshStandardMaterial({
        color,
        map,
        roughness: 0.9,
        ...(bump ? { bumpMap: map, bumpScale: bump } : {}),
      })
    }
    return { clay: mk('#d8d1c1'), real: mk(JUTE, 1.2) }
  }
  function ropeTube(pts: THREE.Vector3[], closed = false, smooth = false) {
    const curve: THREE.Curve<THREE.Vector3> = smooth
      ? new THREE.CatmullRomCurve3(pts, closed, 'centripetal')
      : polyCurve(pts, closed)
    const len = curve.getLength()
    const geo = new THREE.TubeGeometry(
      curve,
      Math.min(1600, Math.max(48, Math.round(len * 5))),
      ROPE_R,
      8,
      closed && smooth,
    )
    const m = ropeMats(len)
    const mesh = dual(new THREE.Mesh(geo), m.clay, m.real)
    return { mesh, curve, ...growable(geo) }
  }

  // ----- pembuatan bagian -----
  function geomFor(
    m: Material,
    s: Size,
    t: number,
    open: boolean,
    own?: [number, number][],
  ): THREE.BufferGeometry {
    switch (m.shape) {
      case 'lathe': {
        const prof = own ?? DETAIL[m.id] ?? PROFILE[m.id] ?? PROFILE.botol_plastik
        const g = new THREE.LatheGeometry(
          prof.map(([r, y]) => new THREE.Vector2(Math.max((r * s.w) / 2, 0.01), y * s.h)),
          96,
        )
        if (m.id === 'botol_plastik') {
          // kaki botol (petaloid): lima kaki di dasar, lembah di antaranya sedikit naik
          const zone = 0.07 * s.h
          return shapeLathe(g, (rad, y, a) => {
            if (y > zone) return [rad, y]
            const k = 1 - y / zone,
              valley = 0.5 - 0.5 * Math.cos(5 * a)
            return [
              rad * (1 - 0.1 * valley * k),
              y + valley * k * 0.02 * s.h * Math.min(1, rad / (s.w * 0.3)),
            ]
          })
        }
        if (m.id === 'gelas_plastik')
          return shapeLathe(g, (rad, y, a) =>
            y < 0.35 * s.h && y > 0.02 * s.h
              ? [rad * (1 - 0.012 * (0.5 + 0.5 * Math.cos(28 * a))), y]
              : [rad, y],
          )
        return g
      }
      case 'box': {
        if (m.id !== 'kardus_box') {
          const g = new THREE.BoxGeometry(s.w, s.h, s.d)
          g.translate(0, s.h / 2, 0)
          return g
        }
        // kardus: dinding tipis + alas, tanpa tutup (tutupnya = flap)
        const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
          const g = new THREE.BoxGeometry(w, h, d)
          g.translate(x, y, z)
          return g
        }
        return mergeGeometries([
          wall(s.w, s.h, t, 0, s.h / 2, s.d / 2 - t / 2),
          wall(s.w, s.h, t, 0, s.h / 2, -s.d / 2 + t / 2),
          wall(t, s.h, s.d - 2 * t, -s.w / 2 + t / 2, s.h / 2, 0),
          wall(t, s.h, s.d - 2 * t, s.w / 2 - t / 2, s.h / 2, 0),
          wall(s.w - 2 * t, t, s.d - 2 * t, 0, t / 2, 0),
        ])
      }
      case 'sheet': {
        const g = new THREE.BoxGeometry(s.w, s.h, s.d)
        g.translate(0, s.h / 2, 0)
        return g
      }
      case 'cylinder': {
        const g = new THREE.LatheGeometry(
          tinProfile(s.w / 2, s.h, open).map(([r, y]) => new THREE.Vector2(Math.max(r, 0.01), y)),
          96,
        )
        g.computeVertexNormals()
        return g
      }
      case 'disc': {
        // tutup botol: atas sedikit membulat, sisi bergerigi, bagian dalam berongga
        const r = s.w / 2,
          h = s.h
        const prof: [number, number][] = [
          [0.01, h],
          [r - 0.18, h],
          [r - 0.04, h - 0.06],
          [r, h - 0.18],
          [r, 0.1],
          [r - 0.06, 0],
          [r - 0.16, 0],
          [r - 0.16, h - 0.16],
          [0.01, h - 0.16],
        ]
        const g = new THREE.LatheGeometry(
          prof.map(([a, b]) => new THREE.Vector2(a, b)),
          120,
        )
        return shapeLathe(g, (rad, y, a) =>
          rad > r * 0.97 && y > 0.12 && y < h - 0.2
            ? [rad * (1 - 0.035 * Math.max(0, Math.sin(30 * a))), y]
            : [rad, y],
        )
      }
      case 'rope': {
        const pts = Array.from({ length: 220 }, (_, i) => {
          const a = (i / 220) * Math.PI * 10
          const r = 3.2 + (i / 220) * 1.4
          return V(Math.cos(a) * r, ROPE_R + (i / 220) * 1.2, Math.sin(a) * r)
        })
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 440, ROPE_R, 8)
      }
    }
  }

  function addFlaps(p: Part, open: boolean) {
    const { w, h, d } = p.size
    const t = p.t,
      L = d / 2
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.position.set(sx * (w / 2 - t / 2), h, 0)
      const mesh = dual(new THREE.Mesh(new THREE.BoxGeometry(t, L, d - 2 * t)), p.clay, p.real)
      mesh.position.y = L / 2
      pivot.add(mesh)
      p.group.add(pivot)
      const f: Flap = {
        pivot,
        mesh,
        kind: 'dalam',
        axis: 'z',
        closed: (sx * Math.PI) / 2,
        open: -sx * 0.28,
        hinge: [V(sx * (w / 2 - t), h, -d / 2 + t), V(sx * (w / 2 - t), h, d / 2 - t)],
      }
      pivot.rotation.z = open ? f.open : f.closed
      p.flaps.push(f)
    }
    for (const sz of [1, -1]) {
      const pivot = new THREE.Group()
      pivot.position.set(0, h, sz * (d / 2 - t / 2))
      const mesh = dual(new THREE.Mesh(new THREE.BoxGeometry(w, L, t)), p.clay, p.real)
      mesh.position.set(0, L / 2, sz * t)
      pivot.add(mesh)
      p.group.add(pivot)
      const f: Flap = {
        pivot,
        mesh,
        kind: 'luar',
        axis: 'x',
        closed: (-sz * Math.PI) / 2,
        open: sz * 0.28,
        hinge: [V(-w / 2, h, sz * (d / 2 - t)), V(w / 2, h, sz * (d / 2 - t))],
      }
      pivot.rotation.x = open ? f.open : f.closed
      p.flaps.push(f)
    }
    p.flapState = open ? 'buka' : 'semua'
  }

  function makePart(
    id: string,
    matId: string,
    ukuran: string,
    flapsOpen: boolean,
    custom?: Ukuran,
  ): Part {
    const mat = MATERIAL_BY_ID[matId] as Material
    // ukuran dari pengguna (diukur sendiri) menggantikan varian standar
    const s0 = custom ? { ...mat.ukuran[ukuran], ...custom } : mat.ukuran[ukuran]
    const size: Size = mat.shape === 'rope' ? { w: 9.5, h: 1.8, d: 9.5 } : { w: s0.w, h: s0.h, d: s0.d }
    const t = s0.tebal ?? (mat.shape === 'box' ? 0.4 : 0.3)
    const world = new THREE.Plane(V(0, -1, 0), 1e4)
    const glassy = ['botol_plastik', 'gelas_plastik', 'toples_kaca'].includes(mat.id)
    const clay = new THREE.MeshStandardMaterial({
      color: mat.warnaClay,
      roughness: 0.72,
      envMapIntensity: 0.6,
      side: THREE.DoubleSide,
      clippingPlanes: [world],
      transparent: glassy,
      opacity: glassy ? 0.5 : 1,
      depthWrite: !glassy,
    })
    // mode realistis: plastik/kaca mengkilap bening, kaleng logam disikat, kardus bertekstur serat
    const real = new THREE.MeshPhysicalMaterial({
      color: mat.id === 'botol_plastik' ? PET : mat.id === 'tutup_botol' ? CAP : mat.warnaAsli,
      roughness: glassy ? 0.1 : 0.82,
      metalness: mat.id === 'botol_plastik' ? 0.2 : 0,
      clearcoat: glassy ? 1 : 0,
      clearcoatRoughness: 0.08,
      transparent: glassy,
      opacity: !glassy ? 1 : mat.id === 'botol_plastik' ? 0.46 : 0.3,
      envMapIntensity: glassy ? 1.6 : 0.8,
      sheen: glassy ? 0 : 0.2,
      depthWrite: !glassy,
      side: THREE.DoubleSide,
      clippingPlanes: [world],
    })
    if (mat.id === 'kaleng')
      Object.assign(real, {
        map: TEX.tin,
        metalness: 0.92,
        roughness: 0.34,
        color: new THREE.Color('#ffffff'),
      })
    if (mat.id === 'kardus_box' || mat.id === 'lembar_kardus')
      Object.assign(real, {
        map: TEX.kraft,
        bumpMap: TEX.kraftBump,
        bumpScale: 0.6,
        color: new THREE.Color('#ffffff'),
        roughness: 0.93,
        sheen: 0.35,
        sheenColor: new THREE.Color('#f3dcb8'),
      })
    if (mat.id === 'karton_susu')
      Object.assign(real, {
        map: TEX.carton,
        color: new THREE.Color('#ffffff'),
        roughness: 0.38,
        clearcoat: 0.35,
        clearcoatRoughness: 0.3,
        sheen: 0,
      })
    if (mat.id === 'kertas' || mat.id === 'koran')
      Object.assign(real, {
        map: mat.id === 'kertas' ? TEX.paper : TEX.news,
        color: new THREE.Color('#ffffff'),
        roughness: 0.95,
        sheen: 0.3,
      })
    if (mat.id === 'tabung_kertas')
      Object.assign(real, {
        map: TEX.roll,
        bumpMap: TEX.kraftBump,
        bumpScale: 0.4,
        color: new THREE.Color('#ffffff'),
        roughness: 0.95,
      })
    if (mat.id === 'tutup_botol') Object.assign(real, { roughness: 0.38, clearcoat: 0.3 })
    if (mat.shape === 'rope') {
      clay.color.set('#d8d1c1')
      clay.map = real.map = TEX.rope
      real.color.set(JUTE)
    }
    const open = !!s0.terbuka
    const prof = mat.shape === 'lathe' ? outline(custom?.profil) : undefined
    // warna benda milik pengguna; tekstur bawaan tetap dipakai, hanya rona warnanya yang ikut
    if (custom?.warna && !glassy && mat.shape !== 'rope') {
      const c = new THREE.Color(custom.warna)
      const top = Math.max(c.r, c.g, c.b, 0.05)
      real.color.lerp(real.map ? c.multiplyScalar(1 / top) : c, 0.7)
    }
    const mesh = dual(new THREE.Mesh(geomFor(mat, size, t, open, prof)), clay, real)
    const group = new THREE.Group()
    group.add(mesh)
    root.add(group)
    const p: Part = {
      id,
      mat,
      group,
      mesh,
      size,
      h0: size.h,
      prof,
      t,
      plan: V(),
      standing: '',
      hidden: false,
      roundNow: ['lathe', 'cylinder', 'disc'].includes(mat.shape),
      isRope: mat.shape === 'rope',
      open,
      flaps: [],
      flapState: '',
      cut: { n: V(0, -1, 0), c: 1e4, on: 0, world },
      holes: [],
      beads: [],
      fill: mat.shape === 'box' ? t : 0.05,
      clay,
      real,
    }
    if (mat.id === 'kardus_box') addFlaps(p, flapsOpen)
    return p
  }

  const round = (p: Part) => p.roundNow
  /** Radius luar wadah bulat pada ketinggian lokal y. */
  function radiusAt(p: Part, y: number) {
    const prof = p.prof ?? PROFILE[p.mat.id]
    if (!prof || p.mat.shape !== 'lathe') return p.size.w / 2
    const v = THREE.MathUtils.clamp(y / p.h0, 0, 1)
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i],
        [r1, y1] = prof[i + 1]
      if (y1 > y0 && v >= y0 && v <= y1)
        return ((r0 + ((v - y0) / (y1 - y0)) * (r1 - r0)) * p.size.w) / 2
    }
    return (prof[prof.length - 1][0] * p.size.w) / 2
  }
  /** Permukaan atas lokal (memperhitungkan flap yang tertutup dan bibir kaleng). */
  function topY(p: Part) {
    if (p.mat.id === 'kardus_box')
      return p.size.h + (p.flapState === 'semua' ? 1.5 * p.t : p.flapState === 'dalam' ? 0.5 * p.t : 0)
    if (p.mat.shape === 'cylinder' && p.open) return p.size.h + 0.1
    return p.size.h
  }
  function anchorLocal(p: Part, anchorId: string) {
    const a = p.mat.anchors.find((x) => x.id === anchorId) ?? p.mat.anchors[0]
    const s = p.size
    const pos = V((a.pos[0] - 0.5) * s.w, a.pos[1] * s.h, (a.pos[2] - 0.5) * s.d)
    const n = V(...a.normal).normalize()
    if (n.y > 0.5 && a.pos[1] > 0.99) pos.y = topY(p)
    if (round(p) && Math.abs(n.y) < 0.5) {
      const dir = V(n.x, 0, n.z).normalize()
      const r = radiusAt(p, pos.y)
      pos.x = dir.x * r
      pos.z = dir.z * r
    }
    return { pos, n, label: a.label }
  }
  function extents(p: Part) {
    const s = p.size
    if (p.standing === 'x')
      return {
        hx: s.h / 2,
        hz: s.w / 2,
        y0: p.plan.y - s.d / 2,
        hh: s.d,
        cx: p.plan.x + s.h / 2,
        cz: p.plan.z,
      }
    if (p.standing === 'z')
      return {
        hx: s.w / 2,
        hz: s.h / 2,
        y0: p.plan.y - s.d / 2,
        hh: s.d,
        cx: p.plan.x,
        cz: p.plan.z + s.h / 2,
      }
    return { hx: s.w / 2, hz: s.d / 2, y0: p.plan.y, hh: topY(p), cx: p.plan.x, cz: p.plan.z }
  }
  function planBox(ids: string[]) {
    const b = new THREE.Box3()
    for (const id of ids) {
      const p = get(id)
      if (!p || p.hidden) continue
      const e = extents(p)
      b.expandByPoint(V(e.cx - e.hx, e.y0, e.cz - e.hz))
      b.expandByPoint(V(e.cx + e.hx, e.y0 + e.hh, e.cz + e.hz))
    }
    if (ropeTop && ids.some((id) => get(id)?.isRope)) b.expandByPoint(ropeTop)
    return b
  }
  function outline2D(p: Part, yWorld: number, pad: number): [number, number][] {
    if (round(p) && !p.standing) {
      const r = radiusAt(p, yWorld - p.plan.y) + pad
      return Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2
        return [p.plan.x + Math.cos(a) * r, p.plan.z + Math.sin(a) * r] as [number, number]
      })
    }
    const e = extents(p)
    const x0 = e.cx - e.hx - pad,
      x1 = e.cx + e.hx + pad,
      z0 = e.cz - e.hz - pad,
      z1 = e.cz + e.hz + pad
    return [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ]
  }
  /** Lintasan tali melilit (spiral) di sekeliling satu atau beberapa bagian, tanpa menembus. */
  function wrapPath(solids: Part[], y0: number, turns: number) {
    const N = 72
    const pts: THREE.Vector3[] = []
    if (solids.length === 1 && round(solids[0])) {
      const p = solids[0]
      for (let i = 0; i <= turns * N; i++) {
        const a = Math.PI / 2 + (i / N) * Math.PI * 2
        const y = y0 + (i / N) * PITCH
        const r = radiusAt(p, y - p.plan.y) + ROPE_R + 0.03
        pts.push(V(p.plan.x + Math.cos(a) * r, y, p.plan.z + Math.sin(a) * r))
      }
      return pts
    }
    const ring = resampleLoop(
      hull2(
        solids.flatMap((p) => {
          let o: [number, number][] = []
          for (let k = 0; k <= turns; k++) o = o.concat(outline2D(p, y0 + k * PITCH, ROPE_R + 0.03))
          return o
        }),
      ),
      N,
    )
    // mulai dari tengah sisi depan lalu ke kiri, supaya simpulnya menghadap penonton
    const cx = ring.reduce((a, q) => a + q[0], 0) / N,
      front = Math.max(...ring.map((q) => q[1]))
    const off = ring.map((q) => Math.abs(q[0] - cx) + (front - q[1]) * 4)
    const k0 = off.indexOf(Math.min(...off))
    const way = ring[(k0 + 1) % N][0] < ring[k0][0] ? 1 : -1
    for (let i = 0; i <= turns * N; i++) {
      const q = ring[(k0 + way * (i % N) + N) % N]
      pts.push(V(q[0], y0 + (i / N) * PITCH, q[1]))
    }
    return pts
  }

  // ----- timeline helper -----
  function camTo(ids: string[], at: number, bias?: THREE.Vector3, include?: THREE.Vector3) {
    const b = planBox(ids)
    if (include) b.expandByPoint(include)
    if (b.isEmpty()) return
    for (const id of ids) {
      const p = get(id)
      if (p?.crown && !p.hidden) b.expandByPoint(V(p.plan.x, p.plan.y + topY(p) + p.crown, p.plan.z))
    }
    const c = b.getCenter(V())
    const r = Math.max(b.getSize(V()).length() / 2, 8)
    const dist =
      (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * (camera.aspect < 1 ? 1.6 : 1.25)
    const dir = camDir.clone()
    if (bias && bias.lengthSq() > 0.01) {
      dir.addScaledVector(V(bias.x, 0, bias.z).normalize(), 2.2).normalize()
      dir.y = Math.max(dir.y, 0.45)
      dir.normalize()
    }
    const pos = c.clone().addScaledVector(dir, dist)
    tl.to(
      controls.target,
      { x: c.x, y: c.y, z: c.z, duration: 1.4, ease: 'sine.inOut', immediateRender: false },
      at,
    )
    tl.to(
      camera.position,
      { x: pos.x, y: pos.y, z: pos.z, duration: 1.4, ease: 'sine.inOut', immediateRender: false },
      at,
    )
  }
  function fadeIn(obj: THREE.Object3D, at: number, dur = 0.3, to = 1) {
    obj.visible = false
    tl.set(obj, { visible: true }, at)
    obj.traverse((o: any) => {
      if (!o.material) return
      o.material.transparent = true
      o.material.opacity = 0
      tl.to(o.material, { opacity: to, duration: dur, immediateRender: false }, at)
    })
  }
  function fadeOut(obj: THREE.Object3D, at: number, dur = 0.3) {
    obj.traverse(
      (o: any) =>
        o.material && tl.to(o.material, { opacity: 0, duration: dur, immediateRender: false }, at),
    )
    tl.set(obj, { visible: false }, at + dur)
  }
  /** Muncul tanpa efek membal: tumbuh pelan dari `from` ke ukuran asli. */
  function popIn(obj: THREE.Object3D, at: number, dur = 0.45, from = 0.001) {
    obj.scale.setScalar(from)
    obj.visible = false
    tl.set(obj, { visible: true }, at)
    tl.to(obj.scale, { x: 1, y: 1, z: 1, duration: dur, ease: 'power2.out', immediateRender: false }, at)
  }
  /** Tanaman tumbuh dari media: naik dari bawah, daun melebar belakangan. */
  function grow(obj: THREE.Object3D, at: number) {
    obj.scale.set(0.5, 0.05, 0.5)
    obj.visible = false
    tl.set(obj, { visible: true }, at)
    tl.to(obj.scale, { y: 1, duration: 0.9, ease: 'power2.out', immediateRender: false }, at)
    tl.to(obj.scale, { x: 1, z: 1, duration: 1.1, ease: 'sine.out', immediateRender: false }, at + 0.15)
  }
  function addTag(
    step: number,
    text: string,
    parent: THREE.Object3D,
    pos: THREE.Vector3,
    kind: Tag['kind'],
    when: Pick<Tag, 'from' | 'to' | 'caption'> = {},
  ) {
    const o = new THREE.Object3D()
    o.position.copy(pos)
    parent.add(o)
    tags.push({ step, text, obj: o, kind, ...when })
  }
  /** Jalankan alat sepanjang kurva (lokal terhadap parent). */
  function runTool(
    tool: THREE.Object3D,
    parent: THREE.Object3D,
    curve: THREE.Curve<THREE.Vector3>,
    outward: (pt: THREE.Vector3) => THREE.Vector3,
    at: number,
    dur: number,
    lean = -0.4,
    onUpdate?: (u: number) => void,
  ) {
    parent.add(tool)
    let uu = 0
    const pr = {
      get u() {
        return uu
      },
      set u(x: number) {
        uu = x
        place()
      },
    }
    const place = () => {
      const u = THREE.MathUtils.clamp(uu, 0, 1)
      const pt = curve.getPointAt(u)
      tool.position.copy(pt)
      orient(tool, curve.getTangentAt(Math.min(u, 0.999)), outward(pt), lean)
      onUpdate?.(u)
    }
    place()
    fadeIn(tool, at - 0.25, 0.2)
    tl.to(pr, { u: 1, duration: dur, ease: 'none', immediateRender: false }, at)
    fadeOut(tool, at + dur, 0.2)
  }
  /** Cincin berdenyut yang menandai titik kerja (lubang untuk tali, area lem). */
  function pulseMark(
    parent: THREE.Object3D,
    pos: THREE.Vector3,
    n: THREE.Vector3,
    color: string,
    at: number,
    until: number,
  ) {
    const g = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.12, 8, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false }),
    )
    ring.renderOrder = 10
    g.add(ring)
    g.position.copy(pos).addScaledVector(n, 0.25)
    g.lookAt(g.position.clone().add(n))
    parent.add(g)
    fadeIn(g, at, 0.25)
    const reps = Math.max(1, Math.floor((until - at) / 0.7))
    tl.fromTo(
      ring.scale,
      { x: 1.5, y: 1.5, z: 1.5 },
      {
        x: 0.85,
        y: 0.85,
        z: 0.85,
        duration: 0.7,
        ease: 'sine.inOut',
        repeat: reps - 1,
        immediateRender: false,
      },
      at,
    )
    fadeOut(g, until, 0.3)
  }
  /** Ujung tali yang dililit selotip, ikut ujung tali yang sedang tumbuh. */
  function ropeTipRider(
    parent: THREE.Object3D,
    curve: THREE.Curve<THREE.Vector3>,
    at: number,
    dur: number,
  ) {
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(ROPE_R * 1.6, ROPE_R * 1.6, 0.9, 12),
      new THREE.MeshStandardMaterial({ color: '#f1ead2', roughness: 0.5 }),
    )
    parent.add(tip)
    const pr = { u: 0.001 }
    const place = () => {
      const u = THREE.MathUtils.clamp(pr.u, 0.001, 1)
      tip.position.copy(curve.getPointAt(u))
      tip.quaternion.setFromUnitVectors(UP, curve.getTangentAt(Math.min(u, 0.999)))
    }
    place()
    fadeIn(tip, at, 0.15)
    tl.to(pr, { u: 1, duration: dur, ease: 'power1.inOut', onUpdate: place, immediateRender: false }, at)
    fadeOut(tip, at + dur + 0.3, 0.3)
  }
  /** Dekatkan kamera ke satu titik; `dir` = arah dari titik itu ke kamera. */
  function camAt(c: THREE.Vector3, r: number, dir: THREE.Vector3, at: number, dur = 1) {
    const dist =
      (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * (camera.aspect < 1 ? 1.35 : 1)
    const pos = c.clone().addScaledVector(dir.clone().normalize(), dist)
    tween(controls.target, { x: c.x, y: c.y, z: c.z }, at, dur)
    tween(camera.position, { x: pos.x, y: pos.y, z: pos.z }, at, dur)
  }
  function tween(o: object, to: Record<string, number>, at: number, dur: number) {
    tl.to(o, { ...to, duration: dur, ease: 'sine.inOut', immediateRender: false }, at)
  }
  /** Tali yang bentuknya dihitung ulang dari `path` setiap kali angka di `state` berubah. */
  function liveRope(
    parent: THREE.Object3D,
    path: () => { path: THREE.Vector3[]; show?: number },
    tint: string,
    fade = 1.6,
  ) {
    const strand = createStrand(ROPE_R)
    const m = ropeMats(0.8)
    const mesh = dual(new THREE.Mesh(strand.geo), m.clay, m.real)
    mesh.frustumCulled = false
    parent.add(mesh)
    // warna penanda memudar ke pangkal, supaya terlihat menyambung dengan tali aslinya
    const mix = { value: 0 }
    const uniforms = { uMix: mix, uMark: { value: new THREE.Color(tint) }, uFade: { value: fade } }
    for (const x of [m.clay, m.real]) {
      x.userData.hook = (sh: any) => {
        Object.assign(sh.uniforms, uniforms)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vAlong;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x * 0.8;')
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying float vAlong;\nuniform float uMix, uFade;\nuniform vec3 uMark;',
          )
          .replace(
            '#include <map_fragment>',
            'diffuseColor.rgb = mix(diffuseColor.rgb, uMark, uMix * smoothstep(0.0, uFade, vAlong));\n#include <map_fragment>',
          )
      }
      x.customProgramCacheKey = () => 'rope-mark'
    }
    const draw = () => {
      const r = path()
      strand.set(r.path, r.show)
    }
    draw()
    return { mesh, draw, color: mix }
  }
  /** Setter per angka: bentuk talinya ikut benar walau timeline digeser dengan seek. */
  function watched<S extends Record<string, number>>(state: S, draw: () => void) {
    const o = {} as S
    for (const key of Object.keys(state))
      Object.defineProperty(o, key, {
        enumerable: true,
        get: () => state[key],
        set: (x: number) => {
          if (state[key] === x) return
          ;(state as Record<string, number>)[key] = x
          draw()
        },
      })
    return o
  }
  type Phase = [text: string, dur: number, run: (at: number, dur: number) => void]
  /** Jalankan gerakan simpul satu per satu, masing-masing dengan petunjuknya. `short`: satu petunjuk untuk semua. */
  function phases(k: number, list: Phase[], at: number, rate: number, short?: string) {
    let t = at
    const note = (text: string, from: number, to: number) =>
      addTag(k, text, root, V(), 'tie', { from: from - 0.01, to: to - 0.01, caption: true })
    list.forEach(([text, d, run], i) => {
      run(t, d * rate)
      const next = t + (d + 0.35) * rate
      if (short === undefined) note(`${i + 1}/${list.length} ${text}`, t, next)
      t = next
    })
    if (short) note(short, at, t)
    return t
  }
  /** Kerangka lokal simpul: x ke kanan, y ke `up`, z ke `out`. */
  function knotFrame(pos: THREE.Vector3, out: THREE.Vector3, up = UP) {
    const g = new THREE.Group()
    g.position.copy(pos)
    g.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(up.clone().cross(out).normalize(), up.clone(), out.clone()),
    )
    root.add(g)
    g.updateMatrixWorld(true)
    return g
  }
  /** Berapa titik lilitan di tiap sisi simpul yang ikut dipakai untuk menyimpul. */
  function reachOf(pts: THREE.Vector3[]) {
    let d = 0,
      i = 0
    while (d < 3.2 && i < 20) d += pts[i].distanceTo(pts[++i])
    return i
  }
  /**
   * Simpul mati atau pita dari dua ujung lilitan `pts`. Satu ujung biru, satu oranye, supaya jelas
   * ujung mana yang lewat atas dan mana yang masuk ke bawah.
   */
  function tieTwo(
    k: number,
    pts: THREE.Vector3[],
    out: THREE.Vector3,
    { bow, sisa }: { bow: boolean; sisa: number },
    at: number,
    rate: number,
    short?: string,
    up = UP,
  ) {
    const a = pts[0],
      z = pts[pts.length - 1],
      span = z.y - a.y
    const pos = V(z.x, span > 1 ? z.y : (a.y + z.y) / 2, z.z)
    const g = knotFrame(pos, out, up)
    const local = (p: THREE.Vector3) => g.worldToLocal(p.clone())
    const n = reachOf(pts)
    const shape: TieShape = {
      bow,
      tail: sisa ? Math.min(sisa / 2.5, 5) : bow ? 2.4 : 1.3,
      left: pts
        .slice(0, n + 1)
        .reverse()
        .map(local),
      right: pts.slice(-n - 1).map(local),
      lift: span > 1 ? 0.42 : 0,
    }
    const state = tieState()
    const blue = liveRope(g, () => tiePath(state, shape, 1), END_A),
      orange = liveRope(g, () => tiePath(state, shape, -1), END_B)
    const q = watched(state, () => {
      blue.draw()
      orange.draw()
    })
    g.visible = false
    tl.set(g, { visible: true }, at)
    for (const r of [blue, orange]) tween(r.color, { value: 1 }, at, 0.3)
    const list: Phase[] = [
      ['Bring both rope ends to the front', 1, (t, d) => tween(q, { a0: 1, b0: 1 }, t, d)],
      [
        'Cross the blue end over the orange end',
        2,
        (t, d) => {
          tween(q, { b1: 1 }, t, d * 0.5)
          tween(q, { a1: 0.28 }, t + d * 0.5, d * 0.5)
        },
      ],
      ['Take blue behind orange and back to the front', 2.2, (t, d) => tween(q, { a1: 1 }, t, d)],
      ['Pull both ends tight', 1.1, (t, d) => tween(q, { tight1: 1 }, t, d)],
    ]
    if (bow)
      list.push(
        ['Fold each end into a loop', 1.6, (t, d) => tween(q, { aFold: 1, bFold: 1 }, t, d)],
        [
          'Cross the blue loop over the orange loop',
          2.4,
          (t, d) => {
            tween(q, { bBend: 1 }, t, d * 0.3)
            tween(q, { b2: 1 }, t + d * 0.25, d * 0.35)
            tween(q, { open: 0.45 }, t + d * 0.4, d * 0.3)
            tween(q, { aBend: 1, a2: 0.16 }, t + d * 0.55, d * 0.45)
          },
        ],
        ['Push the blue loop behind and through the gap', 2.4, (t, d) => tween(q, { a2: 1 }, t, d)],
        ['Pull both loops to tighten the bow', 1.3, (t, d) => tween(q, { tight2: 1, open: 1 }, t, d)],
      )
    else
      list.push(
        [
          'Cross again the other way, blue over orange',
          2.4,
          (t, d) => {
            tween(q, { bBend: 1 }, t, d * 0.3)
            tween(q, { b2: 1 }, t + d * 0.25, d * 0.3)
            tween(q, { aBend: 1, a2: 0.2 }, t + d * 0.5, d * 0.5)
          },
        ],
        ['Take blue behind orange and through the gap', 2.2, (t, d) => tween(q, { a2: 1 }, t, d)],
        ['Pull both ends hard until it locks', 1.1, (t, d) => tween(q, { tight2: 1 }, t, d)],
      )
    const done = phases(k, list, at, rate, short)
    for (const r of [blue, orange]) tween(r.color, { value: 0 }, done, 0.4)
    return { done: done + 0.4, pos }
  }
  /** Siapkan tali di ujung `pos` yang mengarah ke `up`, jalankan gerakannya, lalu kembalikan warnanya. */
  function tieEnd<S extends Record<string, number>>(
    k: number,
    pos: THREE.Vector3,
    up: THREE.Vector3,
    state: S,
    path: (q: S) => { path: THREE.Vector3[]; show: number },
    moves: (q: S) => Phase[],
    fade: number,
    at: number,
    rate: number,
    short?: string,
    out = V(0, 0, 1),
  ) {
    const g = knotFrame(pos, out, up)
    const rope = liveRope(g, () => path(state), END_A, fade)
    const q = watched(state, rope.draw)
    g.visible = false
    tl.set(g, { visible: true }, at)
    tween(rope.color, { value: 1 }, at, 0.3)
    const done = phases(k, moves(q), at, rate, short)
    tween(rope.color, { value: 0 }, done, 0.4)
    return { done: done + 0.4, g }
  }
  const loopMoves = (q: ReturnType<typeof nooseState>): Phase[] => [
    ['Bend the rope end over and down to make a loop', 2.4, (t, d) => tween(q, { bend: 1 }, t, d)],
    ['Wrap the end around both ropes twice', 3, (t, d) => tween(q, { wrap: 1 }, t, d)],
    ['Push the end down through the two wraps', 1.8, (t, d) => tween(q, { tuck: 1 }, t, d)],
    ['Pull the end to tighten the knot', 1.2, (t, d) => tween(q, { tight: 1 }, t, d)],
  ]
  /** Beberapa tali yang bertemu di satu titik: semuanya dilipat jadi lingkaran, tali biru yang mengikatnya. */
  function tieBundle(
    k: number,
    pos: THREE.Vector3,
    n: number,
    at: number,
    rate: number,
    short?: string,
  ) {
    const g = knotFrame(pos, V(0, 0, 1))
    const state = nooseState()
    const ropes = Array.from({ length: n }, (_, r) =>
      liveRope(g, () => bundlePath(state, n, r), END_A, 10),
    )
    const blue = ropes[n - 1].color
    const q = watched(state, () => ropes.forEach((r) => r.draw()))
    g.visible = false
    tl.set(g, { visible: true }, at)
    tween(blue, { value: 1 }, at, 0.3)
    const all = n === 2 ? 'both ropes' : `all ${n} ropes`
    const done = phases(
      k,
      [
        [
          `Hold ${all} together and bend them over into a loop`,
          2.8,
          (t, d) => tween(q, { bend: 1 }, t, d),
        ],
        [`Wrap the blue end around ${all} twice`, 3.2, (t, d) => tween(q, { wrap: 1 }, t, d)],
        ['Push the blue end down through the two wraps', 1.9, (t, d) => tween(q, { tuck: 1 }, t, d)],
        ['Pull the blue end and the loop to tighten', 1.3, (t, d) => tween(q, { tight: 1 }, t, d)],
      ],
      at,
      rate,
      short,
    )
    tween(blue, { value: 0 }, done, 0.4)
    return done + 0.4
  }
  const stopMoves = (q: ReturnType<typeof stopState>): Phase[] => [
    ['Leave a few centimetres of rope free', 0.9, (t, d) => tween(q, { rise: 1 }, t, d)],
    ['Cross the end over the rope', 2, (t, d) => tween(q, { bend: 1, go: STOP_CROSS }, t, d)],
    ['Take the end behind, then out through the hole', 2.4, (t, d) => tween(q, { go: 1 }, t, d)],
    ['Pull to tighten the knot', 1.2, (t, d) => tween(q, { tight: 1 }, t, d)],
  ]
  /** Tali gantungan: dari simpul depan lewat atas, lalu diikat ke lilitan di belakang. */
  function addHandle(
    k: number,
    pts: THREE.Vector3[],
    b: THREE.Box3,
    out: THREE.Vector3,
    front: THREE.Vector3,
    at: number,
    rate: number,
  ) {
    const c = b.getCenter(V())
    const top = V(c.x, b.max.y + 7, c.z)
    // titik lilitan tepat di seberang simpul depan
    const ring = pts.slice(-73)
    const depth = Math.max(...ring.map((p) => c.clone().sub(p).dot(out)))
    const back = V(c.x, pts[pts.length - 1].y, c.z).addScaledVector(out, -depth)
    const frame = knotFrame(back, out.clone().negate())
    // sisi tali gantungan lurus dari puncak ke lilitan, tidak menekuk
    const slope = Math.max(1.1, ((depth + 0.6) * 3) / (top.y - back.y - 3.4))
    const over = [
      front.clone().addScaledVector(out, 0.5),
      front
        .clone()
        .add(V(0, 2, 0))
        .addScaledVector(out, 0.6),
      V(c.x, b.max.y + 4, c.z).addScaledVector(out, slope),
      top,
      V(c.x, b.max.y + 4, c.z).addScaledVector(out, -slope),
    ]
    const state = nooseState()
    const from = over.map((p) => frame.worldToLocal(p.clone()))
    const rope = liveRope(frame, () => hitchPath(state, from), END_A, 14)
    const q = watched(state, rope.draw)
    rope.mesh.visible = false
    tl.set(rope.mesh, { visible: true }, at)
    tween(rope.color, { value: 1 }, at, 0.2)
    const side = UP.clone().cross(out).normalize()
    const r = Math.max(6, (top.y + 1 - back.y) * 0.8, b.getSize(V()).x * 0.6)
    // dari serong samping: ujung depan dan belakangnya terlihat sekaligus
    const wide = (t: number, dur: number) =>
      camAt(
        V(c.x, (back.y + top.y) / 2, c.z),
        r,
        side
          .clone()
          .addScaledVector(out, 0.6)
          .add(V(0, 0.45, 0)),
        t,
        dur,
      )
    wide(at, 1.2)
    const done = phases(
      k,
      [
        [
          'Bring a long end over the top, then tuck it under the rope at the back',
          3.4,
          (t, d) => {
            camAt(
              back.clone().add(V(0, 1.2, 0)),
              5.2,
              side
                .clone()
                .multiplyScalar(0.55)
                .sub(out)
                .add(V(0, 0.2, 0)),
              t + d * 0.45,
              d * 0.35,
            )
            tween(q, { bend: 1 }, t, d)
          },
        ],
        ['Wrap the end around both ropes twice', 3, (t, d) => tween(q, { wrap: 1 }, t, d)],
        ['Push the end up through the two wraps', 1.8, (t, d) => tween(q, { tuck: 1 }, t, d)],
        ['Pull the end to tighten the knot', 1.1, (t, d) => tween(q, { tight: 1 }, t, d)],
      ],
      at + 0.6,
      rate,
    )
    tween(rope.color, { value: 0 }, done, 0.4)
    // kembali lewat samping, tidak menembus bendanya
    wide(done + 0.1, 0.9)
    ropeTop = top
    return done + 1
  }
  /** Gantungan yang menjuntai di samping leher botol. */
  function sideLoop(k: number, b: THREE.Box3, knot: THREE.Vector3, at: number, rate: number) {
    const dir = V(-0.8, -0.5, 0.5).normalize()
    const from = knot.clone().addScaledVector(dir, 1.4)
    camAt(from.clone().addScaledVector(dir, 2.4), 5.4, V(0.15, 0.2, 1), at)
    const { done } = tieEnd(k, from, dir, nooseState(), loopPath, loopMoves, 3, at + 0.7, rate)
    ropeTop = V(b.getCenter(V()).x, b.max.y + 1, knot.z)
    return done
  }
  /** Kaleng direbahkan; dua tali melingkarinya, masing-masing disimpul di atas, lalu bertemu di satu titik. */
  function barrel(k: number, pots: Part[], t: number) {
    const tin = pots[0]
    const r = tin.size.w / 2
    const base = tin.plan.clone()
    const pivot = V(base.x, r, base.z - tin.size.h / 2)
    const all = visibleParts()
    const from = all.map((p) => p.plan.clone().sub(base))
    const tip = {
      _a: 0,
      get a() {
        return this._a
      },
      set a(a: number) {
        this._a = a
        const c = Math.cos(a),
          s = Math.sin(a),
          o = base.clone().lerp(pivot, a / (Math.PI / 2))
        // naik sedikit di tengah gerakan supaya pinggirnya tidak menembus lantai
        o.y = Math.max(o.y, r * s)
        all.forEach((p, i) => {
          const f = from[i]
          p.group.position.set(o.x + f.x, o.y + f.y * c - f.z * s, o.z + f.y * s + f.z * c)
          p.group.rotation.x = a
        })
      },
    }
    addTag(k, 'Lay the tin on its side, rolls facing you', root, V(), 'tie', {
      from: t,
      to: t + 2,
      caption: true,
    })
    tl.fromTo(
      tip,
      { a: 0 },
      { a: Math.PI / 2, duration: 1.6, ease: 'sine.inOut', immediateRender: false },
      t,
    )
    all.forEach((p, i) => {
      const f = from[i]
      p.plan.set(pivot.x + f.x, pivot.y - f.z, pivot.z + f.y)
      p.standing = 'z'
    })
    let tt = t + 2
    const R = r + ROPE_R + 0.03
    const apex = V(pivot.x, r * 2 + 11, pivot.z + tin.size.h / 2)
    ropeTop = apex
    ropeCount = 2
    ;[0.14, 0.86].forEach((f, i) => {
      const z = pivot.z + tin.size.h * f
      const ring = Array.from({ length: 73 }, (_, n) => {
        const a = Math.PI / 2 + (n / 72) * Math.PI * 2
        return V(pivot.x + Math.cos(a) * R, r + Math.sin(a) * R, z)
      })
      const cut = reachOf(ring)
      const tube = ropeTube(ring.slice(cut, ring.length - cut))
      root.add(tube.mesh)
      const dur = i ? 1 : 2
      addTag(
        k,
        i ? 'Wrap the second rope around the front' : 'Wrap one rope around the back of the tin',
        root,
        V(),
        'tie',
        {
          from: tt,
          to: tt + dur + 0.3,
          caption: true,
        },
      )
      tl.to(
        tube.p,
        { t: 1, duration: dur, ease: 'power1.inOut', onUpdate: tube.apply, immediateRender: false },
        tt,
      )
      tt += dur + 0.3
      const top = V(pivot.x, r + R, z)
      if (!i) camAt(top.clone().add(V(0, 0.6, 0)), 4.8, V(0.1, 1, 0.75), tt - 0.5)
      const tied = tieTwo(
        k,
        ring,
        V(0, 1, 0),
        { bow: false, sisa: 0 },
        tt + 0.3,
        i ? 0.32 : 1,
        i ? 'Tie the same knot on top' : undefined,
        V(0, 0, -1),
      )
      tt = tied.done
      if (!i)
        camTo(
          all.map((p) => p.id),
          tt,
          undefined,
          apex,
        )
      // sisa tali yang panjang naik ke titik gantung
      const up = ropeTube([
        top.clone().add(V(0, 0.15, 0)),
        top
          .clone()
          .add(V(0, 1.4, 0))
          .lerp(apex, 0.04),
        apex.clone().add(bundleEnd(2, i)),
      ])
      root.add(up.mesh)
      addTag(k, 'Take one long end up to the hanging point', root, V(), 'tie', {
        from: tt,
        to: tt + 1.7,
        caption: true,
      })
      tl.to(
        up.p,
        { t: 1, duration: 1.4, ease: 'power1.inOut', onUpdate: up.apply, immediateRender: false },
        tt + 0.2,
      )
      tt += 1.8
    })
    addTag(k, 'One rope at each end', root, apex, 'tie', { from: tt })
    return tt + 0.3
  }
  /**
   * Wadah bertingkat: tiap tali masuk lewat lubang di bibir, turun di dalam wadah, keluar lewat lubang dasar,
   * lalu disimpul tepat di bawahnya. Sisa talinya turun ke wadah berikutnya.
   */
  function threadTiers(
    k: number,
    pots: Part[],
    ropeHoles: (p: Part) => Hole[],
    strands: number,
    knotAt: (j: number) => THREE.Vector3,
    at: number,
  ) {
    let t = at
    const from = Array.from({ length: strands }, (_, j) => knotAt(j))
    const two = strands > 1
    pots.forEach((p, i) => {
      const first = !i
      const rim = ropeHoles(p)
      const floors = p.holes.filter((h) => h.floor && h.dia <= 1.2)
      const side = rim.some((h) => Math.abs(h.n.y) < 0.5)
      const b = planBox([p.id])
      const c = b.getCenter(V())
      const ways = from.map((start, j) => {
        const h = rim[j] ?? rim[0]
        const w = h.pos.clone().add(p.plan)
        if (!side) return { pts: [start, w, V(w.x, p.plan.y - 0.35, w.z)], into: 1 }
        const near = [...floors].sort((x, y) => x.pos.distanceTo(h.pos) - y.pos.distanceTo(h.pos))[0]
        const f = (near?.pos ?? h.pos.clone().multiplyScalar(0.7).setY(0)).clone().add(p.plan)
        const inner = w.clone().addScaledVector(h.n, -0.55)
        return {
          pts: [
            start,
            w
              .clone()
              .addScaledVector(h.n, 0.75)
              .add(V(0, 0.75, 0)),
            w,
            inner.clone().add(V(0, -0.5, 0)),
            V(f.x, f.y + 1.2, f.z),
            V(f.x, p.plan.y - 0.35, f.z),
          ],
          into: 2,
        }
      })
      const tubes = ways.map((w) => {
        const tube = ropeTube(bent(w.pts, 0.7))
        root.add(tube.mesh)
        return tube
      })
      const part = ways.map((w) => {
        const d = w.pts.slice(1).map((q, n) => q.distanceTo(w.pts[n]))
        const sum = (l: number[]) => l.reduce((s, x) => s + x, 0)
        return sum(d.slice(0, w.into)) / sum(d)
      })
      const grow = (to: (j: number) => number, when: number, dur: number) =>
        tubes.forEach((tube, j) =>
          tl.to(
            tube.p,
            {
              t: to(j),
              duration: dur,
              ease: 'power1.inOut',
              onUpdate: tube.apply,
              immediateRender: false,
            },
            when,
          ),
        )
      if (first) {
        const r = Math.max(5, b.getSize(V()).length() * 0.56)
        // dari atas supaya lubang di bibir dan bagian dalam wadahnya terlihat
        camAt(c.clone().add(V(0, side ? 2 : 0.5, 0)), r, V(0.35, side ? 0.75 : 0.35, 1), t, 1)
        for (const h of rim) pulseMark(root, h.pos.clone().add(p.plan), h.n, COL.hole, t + 0.4, t + 2.4)
        caption(
          k,
          side
            ? `Push ${two ? 'each rope' : 'the rope'} in through the hole near the rim`
            : 'Push the rope down through the hole',
          t,
          t + 2.6,
        )
        grow((j) => (side ? part[j] : 1), t + 0.8, 1.7)
        t += 2.6
        if (side) {
          for (const h of floors) pulseMark(root, h.pos.clone().add(p.plan), UP, COL.hole, t, t + 2.4)
          caption(k, 'Take it down inside the pot and out through the hole in the base', t, t + 2.8)
          camAt(c.clone().add(V(0, -0.6, 0)), r, V(0.3, 0.5, 1), t + 0.3, 1.6)
          grow(() => 1, t + 0.2, 2)
          t += 2.8
        }
      } else {
        if (i === 1)
          camTo(
            pots.map((q) => q.id),
            t,
            undefined,
            ropeTop ?? undefined,
          )
        caption(
          k,
          side
            ? 'Do the same for the next pot: in at the rim, out at the base'
            : 'Add the next one the same way',
          t,
          t + 1.5,
        )
        grow(() => 1, t + 0.1, 1.3)
        t += 1.5
      }
      let done = t
      from.forEach((_, j) => {
        const pts = ways[j].pts
        const pos = pts[pts.length - 1].clone()
        const slow = first && !j
        if (slow) camAt(pos.clone().add(V(0, -1.1, 0)), 3.5, V(0.18, 0.12, 1), t, 0.9)
        const knot = tieEnd(
          k,
          pos,
          V(0, -1, 0),
          stopState(),
          stopPath,
          stopMoves,
          1.6,
          slow ? t + 0.7 : t,
          slow ? 0.85 : 0.3,
          slow
            ? undefined
            : first
              ? 'Tie the same knot on the other rope'
              : j
                ? ''
                : `Knot ${two ? 'both ropes' : 'the rope'} right underneath`,
        )
        done = Math.max(done, knot.done)
        // di wadah pertama simpulnya dibuat satu per satu, sisanya bersamaan
        if (first) t = knot.done
        // simpul ini sedikit memakan tali: lanjutannya mulai dari ujungnya
        from[j] = pos.add(V(0, -STOP_LENGTH, 0))
      })
      t = done
      if (first) {
        caption(k, `The knot${two ? 's' : ''} underneath hold${two ? '' : 's'} it in place`, t, t + 1.6)
        camAt(
          c.clone().add(V(0, -1, 0)),
          Math.max(5.5, b.getSize(V()).length() * 0.62),
          V(0.3, 0.12, 1),
          t,
          1,
        )
        t += 1.6
      }
    })
    camTo(
      pots.map((q) => q.id),
      t,
      undefined,
      ropeTop ?? undefined,
    )
    return t + 1
  }
  const caption = (k: number, text: string, from: number, to: number) =>
    addTag(k, text, root, V(), 'tie', { from: from - 0.01, to: to - 0.01, caption: true })
  /** Simpul penahan di ujung tali bagian dalam wadah, supaya talinya tidak lolos dari lubang. Mengembalikan lamanya. */
  function stopKnots(k: number, p: Part, holes: Hole[], at: number) {
    if (holes.some((h) => Math.abs(h.n.y) > 0.5)) {
      // wadah tertutup: simpulnya tidak terlihat dari luar
      caption(k, 'Reach in through the door and tie a knot in each end', at, at + 2.4)
      return 2.4
    }
    let t = at
    holes.forEach((h, i) => {
      const end = h.pos.clone().add(p.plan).addScaledVector(h.n, -0.6)
      const into = h.n.clone().negate()
      if (!i) {
        camAt(
          end.clone().addScaledVector(into, 1.2),
          3.7,
          UP.clone()
            .multiplyScalar(0.95)
            .addScaledVector(h.n, 0.35)
            .addScaledVector(UP.clone().cross(h.n), 0.9),
          t,
          1,
        )
        t += 0.8
      }
      const knot = tieEnd(
        k,
        end,
        into,
        stopState(),
        stopPath,
        stopMoves,
        1.6,
        t,
        i ? 0.28 : 0.85,
        i ? 'Tie the same knot in the next end' : undefined,
        UP.clone(),
      )
      t = knot.done
      const slide = knot.g.position.clone().addScaledVector(h.n, 0.75)
      tween(knot.g.position, { x: slide.x, y: slide.y, z: slide.z }, t, i ? 0.3 : 0.8)
      if (!i) {
        caption(k, 'Pull the rope back until the knot stops at the hole', t, t + 1.2)
        t += 1
        camTo([p.id], t, undefined, ropeTop ?? undefined)
      }
      t += 0.3
    })
    return t + 0.8 - at
  }
  /** Rumbai pembatas buku: tali dilipat dua, lipatannya lewat lubang, lalu kedua ujung masuk ke lingkarannya. */
  function tassel(k: number, pots: Part[], t: number) {
    const p = pots[0]
    const h = p.holes[p.holes.length - 1]
    const stack = visibleParts()
    const box = planBox(stack.map((q) => q.id))
    const T = box.max.y - box.min.y
    const hole = h.pos.clone().add(p.plan)
    const edge = V(hole.x, box.max.y, box.min.z)
    const d = hole.z - edge.z
    // diangkat dulu supaya tali bisa lewat bawah
    const LIFT = 3
    for (const q of stack)
      tl.to(
        q.group.position,
        { y: `+=${LIFT}`, duration: 0.8, ease: 'sine.inOut', immediateRender: false },
        t,
      )
    // x ke samping, y ke atas, u keluar dari tepi; urut dari ujung tali ke tengah lipatan
    type K = [number, number, number][]
    const keys: K[] = [
      [
        [0.25, 9, -d],
        [0.25, 6.5, -d],
        [0.25, 4, -d],
        [0.22, 3, -d],
        [0.3, 2.3, -d],
        [0.34, 1.7, -d],
        [0.25, 1.25, -d],
        [0, 1.1, -d],
      ],
      [
        [0.25, 7, -d],
        [0.25, 4.4, -d],
        [0.2, 1.2, -d],
        [0.17, -T / 2, -d],
        [0.2, -T - 0.4, -d],
        [0.4, -T - 1, 0.3 - d],
        [0.35, -T - 1.3, 1 - d],
        [0, -T - 1.35, 1.4 - d],
      ],
      [
        [0.25, 5, -d - 1.5],
        [0.25, 3.4, -d - 0.8],
        [0.2, 1.1, -d],
        [0.17, -T / 2, -d],
        [0.2, -T - 0.3, 0.4 - d],
        [0.5, -T - 0.5, 0.7],
        [0.6, -T - 0.4, 1.8],
        [0, -T - 0.3, 2.5],
      ],
      [
        [0.25, 3, -d - 3.2],
        [0.25, 2.6, -d - 1.4],
        [0.2, 1.2, -d],
        [0.17, -T / 2, -d],
        [0.25, -T - 0.25, 0.5 - d],
        [0.65, -T / 2, 0.45],
        [0.85, 1.4, 0.7],
        [0, 2.7, 0.6],
      ],
      [
        [0.25, 0.2, 6],
        [0.2, 0.75, 1.6],
        [0.2, 0.75, 0.2 - d],
        [0.17, -T / 2, -d],
        [0.25, -T - 0.25, 0.5 - d],
        [0.65, -T / 2, 0.45],
        [0.85, 1.4, 0.7],
        [0, 2.4, 0.6],
      ],
      [
        [0.3, -T + 0.2, 6],
        [0.2, 0.1, 1.2],
        [0.17, 0.26, 0.4 - d],
        [0.15, -T / 2, -d],
        [0.24, -T - 0.2, 0.5 - d],
        [0.42, -T / 2, 0.26],
        [0.42, 0.4, 0.2],
        [0, 0.72, 0.1],
      ],
    ]
    const g = new THREE.Group()
    g.position.copy(edge).add(V(0, LIFT, 0))
    root.add(g)
    const state = { s: 0 }
    const rope = liveRope(
      g,
      () => {
        const i = Math.min(keys.length - 2, Math.floor(state.s)),
          f = THREE.MathUtils.smoothstep(state.s - i, 0, 1)
        const half = keys[i].map((a, j) => V(...a).lerp(V(...keys[i + 1][j]), f))
        const pts = [
          ...half,
          ...half
            .slice(0, -1)
            .reverse()
            .map((q) => V(-q.x, q.y, q.z)),
        ]
        return {
          path: new THREE.CatmullRomCurve3(
            pts.map((q) => V(q.x, q.y, -q.z)),
            false,
            'centripetal',
          ).getPoints(200),
        }
      },
      END_A,
      0.1,
    )
    const q = watched(state, rope.draw)
    g.visible = false
    tl.set(g, { visible: true }, t + 0.8)
    tween(rope.color, { value: 1 }, t + 0.8, 0.2)
    camAt(edge.clone().add(V(0, LIFT + 1.6, 0.2)), 5.2, V(0.85, 0.75, -0.5), t, 1)
    pulseMark(root, hole.clone().setY(edge.y + LIFT), UP, COL.hole, t + 0.8, t + 2.4)
    // ujung tali diurai jadi rumbai
    const fringe = new THREE.Group()
    const mat = ropeMats(0.8)
    for (let i = 0; i < 34; i++) {
      const a = (i * 2.399) % (Math.PI * 2),
        r = 0.25 + 0.6 * Math.sqrt((i + 0.5) / 34)
      const x = i % 2 ? 0.25 : -0.25
      const tube = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          V(x, 0, 0),
          V(x + Math.cos(a) * r * 0.5, Math.abs(Math.sin(a)) * r * 0.35, -1.2),
          V(x + Math.cos(a) * r, Math.abs(Math.sin(a)) * r * 0.2, -2.6 - (i % 5) * 0.1),
        ]),
        10,
        0.05,
        5,
      )
      fringe.add(dual(new THREE.Mesh(tube), mat.clay, mat.real))
    }
    fringe.position.set(0, -T + 0.2, -5.6)
    g.add(fringe)
    fringe.visible = false
    const done = phases(
      k,
      [
        [
          'Fold the rope in half and push the fold down through the hole',
          2.2,
          (at, dur) => tween(q, { s: 1 }, at, dur),
        ],
        ['Bring the loop round the edge and up', 2.2, (at, dur) => tween(q, { s: 3 }, at, dur)],
        ['Put both rope ends through the loop', 2, (at, dur) => tween(q, { s: 4 }, at, dur)],
        [
          'Pull the ends tight',
          1.3,
          (at, dur) => {
            tween(q, { s: 5 }, at, dur)
            camAt(edge.clone().add(V(0, LIFT, -3)), 6, V(0.85, 0.9, -0.35), at, dur)
          },
        ],
        [
          'Untwist the ends with your fingers to make a tassel',
          1.6,
          (at, dur) => {
            tween(rope.color, { value: 0 }, at, 0.3)
            tl.set(fringe, { visible: true }, at + 0.2)
            tl.fromTo(
              fringe.scale,
              { x: 0.25, y: 0.25, z: 0.1 },
              { x: 1, y: 1, z: 1, duration: dur - 0.2, ease: 'sine.inOut', immediateRender: false },
              at + 0.2,
            )
          },
        ],
      ],
      t + 1,
      1,
    )
    for (const o of [...stack.map((x) => x.group), g])
      tl.to(
        o.position,
        { y: `-=${LIFT}`, duration: 0.8, ease: 'sine.inOut', immediateRender: false },
        done,
      )
    camTo(
      stack.map((x) => x.id),
      done,
      undefined,
      edge.clone().add(V(0, 0, -8.5)),
    )
    return done + 1
  }
  /** Jilid buku catatan: tali turun lewat satu lubang, naik lewat lubang lain, lalu diikat pita di atas. */
  function binding(k: number, pots: Part[], t: number) {
    const p = pots[0]
    const [a, b] = p.holes
      .slice(-2)
      .map((h) => h.pos.clone().add(p.plan))
      .sort((m, n) => m.x - n.x)
    const y = a.y + ROPE_R + 0.02,
      low = planBox(visibleParts().map((q) => q.id)).min.y - 0.1
    const mid = V((a.x + b.x) / 2, y, a.z)
    const line = polyCurve(
      [mid, V(a.x, y, a.z), V(a.x, low, a.z), V(b.x, low, b.z), V(b.x, y, b.z), mid.clone()],
      false,
    )
    const pts = line.getSpacedPoints(Math.round(line.getLength() / 0.25))
    const cut = reachOf(pts)
    const tube = ropeTube(pts.slice(cut, pts.length - cut))
    root.add(tube.mesh)
    camAt(mid.clone().add(V(0, 0.3, 1)), 6.4, V(0.12, 1, 0.8), t, 1)
    for (const h of [a, b]) pulseMark(root, h, UP, COL.hole, t + 0.6, t + 3.4)
    tl.to(
      tube.p,
      { t: 1, duration: 2.4, ease: 'power1.inOut', onUpdate: tube.apply, immediateRender: false },
      t + 1,
    )
    caption(k, 'Push the rope down one hole, across the back and up the other', t + 0.8, t + 3.6)
    const tied = tieTwo(k, pts, UP.clone(), { bow: true, sisa: 0 }, t + 3.6, 1, undefined, V(0, 0, -1))
    camTo(
      visibleParts().map((q) => q.id),
      tied.done,
    )
    return tied.done + 1
  }
  /** Garland: kartu digantung berjajar, tali masuk dari depan lubang kiri dan keluar dari lubang kanan. */
  function garland(k: number, pots: Part[], t: number) {
    const all = planBox(visibleParts().map((p) => p.id))
    const { w, d } = pots[0].size
    const gap = w + 4
    const cx = (all.min.x + all.max.x) / 2,
      z = all.max.z + 8
    const mid = (pots.length - 1) / 2
    const done = doMoves(
      pots.map((p, i) => ({
        p,
        to: V(cx + (i - mid) * gap, d / 2 + 5 + Math.abs(i - mid) * 1.4, z),
        standing: 'z' as Standing,
      })),
      t,
    )
    const pts: THREE.Vector3[] = []
    const holes: THREE.Vector3[] = []
    for (const p of pots) {
      const [l, r] = p.holes
        .slice(-2)
        // kartu berdiri: atas lembaran menghadap depan, tepi belakangnya di atas
        .map((h) => p.plan.clone().add(V(h.pos.x, -h.pos.z, h.pos.y)))
        .sort((a, b) => a.x - b.x)
      holes.push(l, r)
      pts.push(
        l.clone().add(V(-0.5, 0.12, 0.45)),
        l.clone(),
        l.clone().add(V(0.6, 0, -0.35)),
        r.clone().add(V(-0.6, 0, -0.35)),
        r.clone(),
        r.clone().add(V(0.5, 0.12, 0.45)),
      )
    }
    const first = pts[0].clone().add(V(-7, 3.2, 0)),
      last = pts[pts.length - 1].clone().add(V(7, 3.2, 0))
    const tube = ropeTube([first, ...pts, last], false, true)
    root.add(tube.mesh)
    for (const h of holes)
      pulseMark(root, h.clone().add(V(0, 0, 0.1)), V(0, 0, 1), COL.hole, done, done + 6.4)
    const c = V(cx, d / 2 + 6, z)
    camAt(V(pots[0].plan.x, holes[0].y - 1, z), 8.5, V(0.35, 0.3, 1), done, 1)
    tl.to(
      tube.p,
      { t: 1, duration: 5.4, ease: 'none', onUpdate: tube.apply, immediateRender: false },
      done + 1,
    )
    ropeTipRider(root, tube.curve, done + 1, 5.4)
    caption(k, 'Go in through the front of one hole and out through the other', done + 0.6, done + 6.4)
    camAt(c, (gap * pots.length) / 2 + 5, V(0.25, 0.22, 1), done + 2.8, 2.6)
    caption(k, 'Pin both rope ends to the wall', done + 6.4, done + 8.2)
    ropeTop = V(cx, first.y, z)
    return done + 8
  }
  function hideRopeCoils(s: Step, at: number) {
    for (const id of s.target) {
      const p = get(id)
      if (!p || !p.isRope || p.hidden) continue
      p.hidden = true
      tl.to(p.group.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.35, immediateRender: false }, at)
      tl.set(p.group, { visible: false }, at + 0.35)
    }
  }

  // ----- pemindahan bagian (tanpa saling tembus) -----
  const STAND_X = new THREE.Euler().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)),
  )
  const STAND_Z = new THREE.Euler().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)),
  )
  type Move = { p: Part; to: THREE.Vector3; standing: Standing }
  function doMoves(moves: Move[], t: number) {
    let tt = t
    for (const m of moves) {
      const others = visibleParts().filter((q) => q !== m.p)
      const obstacle = others.length ? planBox(others.map((q) => q.id)).max.y : 0
      const offset = m.standing ? m.p.size.d / 2 : 0
      const lift = Math.max(obstacle + 2.5 + offset, m.p.plan.y + 2, m.to.y + 2)
      const from = m.p.plan.clone()
      const dist = Math.hypot(m.to.x - from.x, m.to.z - from.z)
      const D = THREE.MathUtils.clamp(0.9 + dist / 60, 1.1, 1.8) // benda jauh dibawa sedikit lebih lama
      // satu gerakan menyambung seperti diangkat tangan: naik, terbawa melengkung, turun pelan, lalu mantap
      const pos = m.p.group.position
      // setter (bukan onUpdate) supaya posisi tetap benar saat timeline di-seek
      const place = (u: number) => {
        const up = Math.sin(Math.min(1, u * 1.35) * Math.PI * 0.5) // naik cepat di awal
        const down = u > 0.72 ? (u - 0.72) / 0.28 : 0
        const yUp = from.y + (lift - from.y) * up
        const h = THREE.MathUtils.smoothstep(u, 0.12, 0.86)
        pos.set(
          from.x + (m.to.x - from.x) * h,
          yUp + (m.to.y - yUp) * (down * down * (3 - 2 * down)),
          from.z + (m.to.z - from.z) * h,
        )
      }
      const arc = {
        _u: 0,
        get u() {
          return this._u
        },
        set u(v: number) {
          this._u = v
          place(v)
        },
      }
      tl.fromTo(arc, { u: 0 }, { u: 1, duration: D, ease: 'sine.inOut', immediateRender: false }, tt)
      const rot = m.standing === 'x' ? STAND_X : m.standing === 'z' ? STAND_Z : new THREE.Euler()
      tl.to(
        m.p.group.rotation,
        { x: rot.x, y: rot.y, z: rot.z, duration: D * 0.6, ease: 'sine.inOut', immediateRender: false },
        tt + D * 0.2,
      )
      m.p.onMove?.(tt, D)
      m.p.plan.copy(m.to)
      m.p.standing = m.standing
      tt += D + 0.25
    }
    return tt
  }
  /** Rencanakan ke mana bagian dipasang (dari step.pasang, atau aturan default untuk lem/gabung). */
  function planPasang(s: Step): { hostIds: string[]; moves: Move[]; posisi: string } | null {
    const solid = (id: string) => {
      const p = get(id)
      return p && !p.isRope && !p.hidden ? p : undefined
    }
    let hostIds: string[] = [],
      guests: Part[] = [],
      posisi = 'atas'
    if (s.pasang) {
      hostIds = s.pasang.ke ? (Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]) : []
      guests = (s.pasang.bagian ?? s.target)
        .filter((id) => !hostIds.includes(id))
        .map(solid)
        .filter(Boolean) as Part[]
      posisi = s.pasang.posisi
    } else if (s.aksi === 'lem') {
      const ps = s.target.map(solid).filter(Boolean) as Part[]
      const host =
        ps.find((p) => p.mat.shape === 'box') ??
        ps.find((p) => p.mat.shape === 'sheet' && (s.lem ?? []).every((g) => g.on !== p.id))
      if (!host) return null
      hostIds = [host.id]
      guests = ps.filter((p) => p !== host)
      const side = (s.lem ?? []).find((g) => g.on === host.id && /sisi_|depan|belakang/.test(g.anchor))
      posisi = side ? side.anchor : host.mat.shape === 'box' ? 'dalam' : 'atas'
    } else if (s.aksi === 'gabung' && s.target.length >= 2) {
      hostIds = [s.target[1]]
      guests = [solid(s.target[0])!].filter(Boolean)
    } else return null
    if (!guests.length) return null

    const moves: Move[] = []
    const host = hostIds.length === 1 ? get(hostIds[0]) : undefined
    const hb = planBox(hostIds)
    const hc = hb.isEmpty() ? V() : hb.getCenter(V())
    const isSheet = (p: Part) => p.mat.shape === 'sheet' && !p.roundNow
    const gap = 0.35
    if (posisi === 'atas' || posisi === 'tumpuk') {
      let y = hb.max.y + (s.aksi === 'lem' ? 0.35 : 0) // beri ruang untuk lapisan lem
      if (posisi === 'tumpuk') {
        for (const g of guests) {
          moves.push({ p: g, to: V(hc.x, y, hc.z), standing: '' })
          y += g.size.h
        }
      } else {
        const total = guests.reduce((a, g) => a + g.size.w, 0) + (guests.length - 1) * gap
        let x = hc.x - total / 2
        for (const g of guests) {
          moves.push({ p: g, to: V(x + g.size.w / 2, y, hc.z), standing: '' })
          x += g.size.w + gap
        }
      }
    } else if (posisi === 'dalam' && host) {
      const floorY = host.plan.y + host.t
      const inner = host.size.w - 2 * host.t
      const sheets = guests.filter(isSheet),
        others = guests.filter((g) => !isSheet(g))
      sheets.forEach((g, i) => {
        const x = host.plan.x - inner / 2 + ((i + 1) / (sheets.length + 1)) * inner - g.size.h / 2
        moves.push({ p: g, to: V(x, floorY + g.size.d / 2 + 0.05, host.plan.z), standing: 'x' })
      })
      const total = others.reduce((a, g) => a + g.size.w, 0) + (others.length - 1) * gap
      let x = host.plan.x - total / 2
      for (const [i, g] of others.entries()) {
        // tujuh tabung: satu di tengah, enam rapat di sekelilingnya
        const a = (i * Math.PI) / 3
        const to =
          others.length === 7
            ? V(
                host.plan.x + (i ? Math.cos(a) * (g.size.w + 0.06) : 0),
                floorY,
                host.plan.z + (i ? Math.sin(a) * (g.size.w + 0.06) : 0),
              )
            : V(x + g.size.w / 2, floorY, host.plan.z)
        moves.push({ p: g, to, standing: '' })
        x += g.size.w + gap
      }
    } else if (/sisi_|depan|belakang/.test(posisi) && host) {
      const e = extents(host)
      for (const g of guests) {
        const y = host.plan.y + (isSheet(g) ? g.size.d / 2 : 0)
        if (posisi.includes('kiri'))
          moves.push({
            p: g,
            to: isSheet(g)
              ? V(e.cx - e.hx - g.size.h - 0.25, y, host.plan.z)
              : V(e.cx - e.hx - g.size.w / 2 - gap, host.plan.y, host.plan.z),
            standing: isSheet(g) ? 'x' : '',
          })
        else if (posisi.includes('kanan'))
          moves.push({
            p: g,
            to: isSheet(g)
              ? V(e.cx + e.hx + 0.25, y, host.plan.z)
              : V(e.cx + e.hx + g.size.w / 2 + gap, host.plan.y, host.plan.z),
            standing: isSheet(g) ? 'x' : '',
          })
        else if (posisi === 'depan')
          moves.push({
            p: g,
            to: isSheet(g)
              ? V(host.plan.x, y, host.plan.z + e.hz + 0.25)
              : V(host.plan.x, host.plan.y, host.plan.z + e.hz + g.size.d / 2 + gap),
            standing: isSheet(g) ? 'z' : '',
          })
        else
          moves.push({
            p: g,
            to: isSheet(g)
              ? V(host.plan.x, y, host.plan.z - e.hz - g.size.h - 0.25)
              : V(host.plan.x, host.plan.y, host.plan.z - e.hz - g.size.d / 2 - gap),
            standing: isSheet(g) ? 'z' : '',
          })
      }
    } else if (posisi === 'rapat') {
      const sp =
        Math.max(...guests.map((g) => (g.mat.shape === 'sheet' ? 0 : g.size.w))) +
        0.15 +
        ((s.params as any).jarak ?? 0)
      const all = planBox(visibleParts().map((p) => p.id))
      const cx = guests.reduce((a, g) => a + g.plan.x, 0) / guests.length
      const cz = all.max.z + sp * 2 + 6
      let spots: [number, number][]
      if ((s.params as any).susun === 'silang')
        // satu di tengah, empat di sekelilingnya; cincin pertama melingkari botol depan, sisanya di lantai
        spots = [
          [0, 0],
          [-sp, 0],
          [sp, 0],
          [0, -sp],
          [0, sp],
          [0, sp],
          [-sp * 0.7, sp * 1.5],
          [sp * 0.7, sp * 1.5],
        ]
      else if (guests.length === 7)
        spots = [
          [0, 0],
          ...Array.from(
            { length: 6 },
            (_, k) =>
              [Math.cos((k * Math.PI) / 3) * sp, Math.sin((k * Math.PI) / 3) * sp] as [number, number],
          ),
        ]
      else {
        const cols = Math.ceil(Math.sqrt(guests.length))
        spots = guests.map((_, i) => [
          ((i % cols) - (cols - 1) / 2) * sp,
          (Math.floor(i / cols) - (Math.ceil(guests.length / cols) - 1) / 2) * sp,
        ])
      }
      guests.forEach((g, i) =>
        moves.push({ p: g, to: V(cx + spots[i][0], 0, cz + spots[i][1]), standing: '' }),
      )
    }
    return { hostIds, moves, posisi }
  }

  // ----- lubang -----
  const holeMat = (p: Part) =>
    new THREE.MeshBasicMaterial({
      color: '#151515',
      clippingPlanes: [p.cut.world],
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.DoubleSide,
    })
  const markMat = () =>
    new THREE.MeshBasicMaterial({
      color: COL.hole,
      transparent: true,
      opacity: 0.9,
    })
  /** Lubang yang menempel melengkung di dinding wadah bulat. */
  function holeOnRound(p: Part, ang: number, y: number, dia: number) {
    const r = radiusAt(p, y) + 0.04
    const disc = new THREE.CircleGeometry(dia / 2, 28)
    const pos = disc.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getY(i)
      const a = ang - u / r
      pos.setXYZ(i, Math.cos(a) * r, y + v, Math.sin(a) * r)
    }
    disc.computeVertexNormals()
    const ring = Array.from({ length: 40 }, (_, i) => {
      const q = (i / 40) * Math.PI * 2
      const rr = dia / 2 + 0.28
      const a = ang - (Math.cos(q) * rr) / r
      return V(Math.cos(a) * (r + 0.05), y + Math.sin(q) * rr, Math.sin(a) * (r + 0.05))
    })
    return {
      disc,
      ring,
      center: V(Math.cos(ang) * r, y, Math.sin(ang) * r),
      n: V(Math.cos(ang), 0, Math.sin(ang)),
    }
  }
  function holeOnFlat(
    center: THREE.Vector3,
    n: THREE.Vector3,
    T: THREE.Vector3,
    dia: number,
    slotLen?: number,
  ) {
    const B = n.clone().cross(T).normalize()
    const geo = slotLen ? new THREE.PlaneGeometry(slotLen, dia) : new THREE.CircleGeometry(dia / 2, 28)
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(T, B, n))
    geo.translate(center.x + n.x * 0.04, center.y + n.y * 0.04, center.z + n.z * 0.04)
    const c = center.clone().addScaledVector(n, 0.06)
    const ring = slotLen
      ? rectPts(
          c,
          T.clone().multiplyScalar(slotLen / 2 + 0.25),
          B.clone().multiplyScalar(dia / 2 + 0.25),
        )
      : Array.from({ length: 40 }, (_, i) => {
          const q = (i / 40) * Math.PI * 2
          return c
            .clone()
            .addScaledVector(T, Math.cos(q) * (dia / 2 + 0.28))
            .addScaledVector(B, Math.sin(q) * (dia / 2 + 0.28))
        })
    return { disc: geo, ring, center: center.clone(), n: n.clone() }
  }

  // ----- isi -----
  function innerLayer(p: Part, y0: number, y1: number) {
    if (p.mat.shape === 'lathe') {
      const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)]
      for (let i = 0; i <= 14; i++) {
        const y = y0 + ((y1 - y0) * i) / 14
        pts.push(new THREE.Vector2(Math.max(radiusAt(p, y) * 0.94 - 0.06, 0.05), y - y0))
      }
      pts.push(new THREE.Vector2(0, y1 - y0))
      return {
        geo: new THREE.LatheGeometry(pts, 48),
        rTop: radiusAt(p, y1) * 0.94,
        box: null as null | [number, number],
      }
    }
    if (round(p)) {
      const r = p.size.w / 2 - 0.15
      const g = new THREE.CylinderGeometry(r, r, y1 - y0, 48)
      g.translate(0, (y1 - y0) / 2, 0)
      return { geo: g, rTop: r, box: null }
    }
    const w = p.size.w - 2 * p.t - 0.1,
      d = p.size.d - 2 * p.t - 0.1
    const g = new THREE.BoxGeometry(w, y1 - y0, d)
    g.translate(0, (y1 - y0) / 2, 0)
    return { geo: g, rTop: Math.min(w, d) / 2, box: [w, d] as [number, number] }
  }
  function makePlant(R: number) {
    const g = new THREE.Group()
    const leaf = new THREE.SphereGeometry(1, 14, 10)
    const rings: [number, number, number, string][] = [
      [9, 0.32, 1, '#5f8f4e'],
      [7, 0.75, 0.78, '#6c9f58'],
      [5, 1.15, 0.55, '#86b86c'],
      [3, 1.4, 0.35, '#9cc982'],
    ]
    rings.forEach(([n, elev, len, color], ri) => {
      for (let i = 0; i < n; i++) {
        const L = R * len
        const pivot = new THREE.Group()
        pivot.rotation.order = 'YXZ'
        pivot.rotation.y = (i / n) * Math.PI * 2 + ri * 0.4
        pivot.rotation.x = -elev
        const m = new THREE.Mesh(
          leaf,
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(color).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06),
            roughness: 0.55,
          }),
        )
        m.scale.set(L * 0.36, L * 0.14, L * 0.62)
        m.position.z = L * 0.55
        m.castShadow = true
        pivot.add(m)
        g.add(pivot)
      }
    })
    return g
  }
  /** Sirih gading mode realistis: daun hati bertangkai yang menyembul di atas bibir wadah. */
  function makePothos(R: number, lift: number) {
    const g = new THREE.Group()
    const stem = new THREE.MeshStandardMaterial({ color: '#50751d', roughness: 0.7 })
    const tones = ['#71a32a', '#9ec538', '#396e13', '#487e0b', '#9dad24'].map(
      (color) => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.5 }),
    )
    const n = 17
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        k = Math.sqrt((i + 0.5) / n)
      const x = Math.sin(a),
        z = Math.cos(a)
      const end = V(x * R * k * 1.15, lift + R * (1.75 - 0.95 * k), z * R * k * 1.15)
      const curve = new THREE.CatmullRomCurve3([
        V(x * R * k * 0.4, 0, z * R * k * 0.4),
        V(x * R * k * 0.62, (lift + R * 0.8) * 0.75, z * R * k * 0.62),
        end,
      ])
      const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, R * 0.022, 6), stem)
      const leaf = new THREE.Mesh(HEART, tones[i % tones.length])
      leaf.position.copy(end)
      leaf.rotation.set(-0.35 - 0.5 * (1 - k), a, (((a * 0.22) % 1.1) - 0.55) * 0.7, 'YXZ')
      leaf.scale.setScalar(R * (0.62 + 0.1 * (i % 4)))
      stalk.castShadow = leaf.castShadow = true
      g.add(stalk, leaf)
    }
    return g
  }
  function makePencils(R: number, h: number) {
    const g = new THREE.Group()
    const cols = ['#e9c46a', '#d1495b', '#2a9d8f', '#3d5a80', '#f4a261']
    const L = Math.min(17, h * 1.55)
    cols.forEach((c, i) => {
      const a = (i / cols.length) * Math.PI * 2 + 0.3
      // pangkal di sisi seberang, miring melewati tengah: di bibir wadah tetap di dalam dinding
      const rr = R * 0.4
      const tilt = Math.min(0.14, Math.atan(Math.max(0, R * 0.8 + rr - 0.45) / Math.max(h, 1)))
      const pivot = new THREE.Group()
      pivot.position.set(-Math.cos(a) * rr, 0, -Math.sin(a) * rr)
      pivot.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt)
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, L, 6),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }),
      )
      shaft.position.y = L / 2
      const wood = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 1.2, 6),
        new THREE.MeshStandardMaterial({ color: '#e8c9a0', roughness: 0.8 }),
      )
      wood.position.y = L + 0.6
      const lead = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.4, 8),
        new THREE.MeshStandardMaterial({ color: '#333' }),
      )
      lead.position.y = L + 1.0
      pivot.add(shaft, wood, lead)
      g.add(pivot)
    })
    return g
  }

  /** Sendok, garpu dan pisau berdiri miring di dalam wadah. */
  function makeCutlery(R: number, h: number) {
    const g = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: '#cfd3d6', metalness: 0.9, roughness: 0.28 })
    const L = Math.min(19, h * 1.7)
    const kinds = ['sendok', 'garpu', 'pisau', 'sendok', 'garpu']
    kinds.forEach((kind, i) => {
      const a = (i / kinds.length) * Math.PI * 2 + 0.5
      const pivot = new THREE.Group()
      const rr = R * 0.4
      const tilt = Math.min(0.14, Math.atan(Math.max(0, R * 0.8 + rr - 0.6) / Math.max(h, 1)))
      pivot.position.set(-Math.cos(a) * rr, 0, -Math.sin(a) * rr)
      pivot.rotation.set(Math.sin(a) * tilt, a, -Math.cos(a) * tilt)
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.9, L * 0.62, 0.22), steel)
      handle.position.y = L * 0.31
      pivot.add(handle)
      const top = L * 0.62
      if (kind === 'sendok') {
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), steel)
        bowl.scale.set(1.5, 2.2, 0.45)
        bowl.position.y = top + 2
        pivot.add(bowl)
      } else if (kind === 'garpu') {
        const neck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.22), steel)
        neck.position.y = top + 0.5
        pivot.add(neck)
        for (let t = 0; t < 4; t++) {
          const tine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.2), steel)
          tine.position.set(-0.66 + t * 0.44, top + 2.7, 0)
          pivot.add(tine)
        }
      } else {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6, 0.12), steel)
        blade.position.y = top + 3
        pivot.add(blade)
      }
      g.add(pivot)
    })
    return g
  }
  /** Lampu tumbler: kawat spiral dengan butir lampu kecil yang menyala satu per satu. */
  function makeLights(R: number, y0: number, y1: number) {
    const g = new THREE.Group()
    const turns = Math.max(3, Math.round((y1 - y0) / 2.2))
    const pts = Array.from({ length: turns * 24 + 1 }, (_, i) => {
      const u = i / (turns * 24)
      const a = u * turns * Math.PI * 2
      const r = R * (0.55 + 0.25 * Math.sin(u * 9.0))
      return V(Math.cos(a) * r, y0 + 0.4 + (y1 - y0 - 0.8) * u, Math.sin(a) * r)
    })
    const curve = new THREE.CatmullRomCurve3(pts)
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, pts.length * 2, 0.06, 5),
        new THREE.MeshStandardMaterial({ color: '#8a7a5a', metalness: 0.6, roughness: 0.4 }),
      ),
    )
    const n = turns * 5
    const bulbs: THREE.Mesh[] = []
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({
          color: '#fff1c9',
          emissive: '#ffc56b',
          emissiveIntensity: 0,
          roughness: 0.3,
        }),
      )
      b.position.copy(curve.getPointAt((i + 0.5) / n))
      g.add(b)
      bulbs.push(b)
    }
    return { g, bulbs }
  }
  /** Lilin teh: mangkuk aluminium kecil, lilin, sumbu dan nyala api. */
  // ----- benda pemakaian di hasil akhir (tisu, ponsel, koin, ...) -----
  /** Mesh benda: abu-abu di mode clay, berwarna di mode lain, ikut garis tinta. */
  function pm(
    geo: THREE.BufferGeometry,
    color: string,
    o: Partial<THREE.MeshStandardMaterialParameters> = {},
  ) {
    const real = new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o })
    const clay = new THREE.MeshStandardMaterial({ color: '#c4c4c4', roughness: 0.75, side: o.side })
    const m = dual(new THREE.Mesh(geo), clay, real)
    m.receiveShadow = true
    return m
  }
  const photoTex = () =>
    canvasTex(256, (g, s) => {
      const sky = g.createLinearGradient(0, 0, 0, s)
      sky.addColorStop(0, '#7fb2e0')
      sky.addColorStop(1, '#f3d9b0')
      g.fillStyle = sky
      g.fillRect(0, 0, s, s)
      g.fillStyle = '#f7c948'
      g.beginPath()
      g.arc(s * 0.7, s * 0.35, s * 0.09, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#4f7d4a'
      g.beginPath()
      g.moveTo(0, s * 0.7)
      g.quadraticCurveTo(s * 0.3, s * 0.45, s * 0.6, s * 0.68)
      g.quadraticCurveTo(s * 0.85, s * 0.58, s, s * 0.66)
      g.lineTo(s, s)
      g.lineTo(0, s)
      g.fill()
      g.fillStyle = '#2f5a35'
      g.fillRect(0, s * 0.85, s, s * 0.15)
    })
  const screenTex = () =>
    canvasTex(256, (g, s) => {
      const bg = g.createLinearGradient(0, 0, s, s)
      bg.addColorStop(0, '#1f3b5c')
      bg.addColorStop(1, '#3f7a5c')
      g.fillStyle = bg
      g.fillRect(0, 0, s, s)
      g.fillStyle = 'rgba(255,255,255,.92)'
      g.font = `600 ${s * 0.2}px sans-serif`
      g.textAlign = 'center'
      g.fillText('9:41', s / 2, s * 0.32)
      g.fillStyle = 'rgba(255,255,255,.75)'
      g.fillRect(s * 0.3, s * 0.4, s * 0.4, s * 0.025)
      g.fillStyle = '#7bd389'
      g.fillRect(s * 0.38, s * 0.62, s * 0.24 * 0.8, s * 0.06)
      g.strokeStyle = 'rgba(255,255,255,.8)'
      g.lineWidth = 3
      g.strokeRect(s * 0.38, s * 0.62, s * 0.24, s * 0.06)
    })
  function makePhone() {
    const g = new THREE.Group()
    const body = pm(new THREE.BoxGeometry(7.2, 15, 0.8), '#1c1d20', { roughness: 0.35, metalness: 0.4 })
    body.position.y = 7.5
    const screen = pm(new THREE.PlaneGeometry(6.7, 14.4), '#ffffff', {
      map: screenTex(),
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.25,
      roughness: 0.15,
    })
    screen.material = screen.userData.mats.real as THREE.MeshStandardMaterial
    screen.userData.mats.real.emissiveMap = screen.userData.mats.real.map
    screen.position.set(0, 7.5, 0.41)
    screen.castShadow = false
    g.add(body, screen)
    return g
  }
  /**
   * Hiasan bermotif. Bahan buram: tekstur bahan diganti motif. Plastik/kaca bening: dibungkus
   * lapisan motif yang buram (seperti cat atau kertas yang menempel), supaya tidak tembus pandang.
   * Mode clay tetap polos; hanya bentuk tambahan (telinga) yang ikut tampil.
   */
  /** Ubah v tekstur menjadi tinggi relatif (0 di dasar, 1 di puncak). Mengembalikan tinggi geometri. */
  function linearUV(geo: THREE.BufferGeometry) {
    geo.computeBoundingBox()
    const b = geo.boundingBox!
    const H = Math.max(b.max.y - b.min.y, 0.01)
    if (!geo.userData.linUV && geo.attributes.uv) {
      const pos = geo.attributes.position,
        uv = geo.attributes.uv
      for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - b.min.y) / H)
      uv.needsUpdate = true
      geo.userData.linUV = true
    }
    return H
  }
  /** Koordinat tekstur v pada ketinggian y (profil botol tidak rata, jadi dicari dari titik geometri). */
  function vAt(p: Part, y: number) {
    const pos = p.mesh.geometry.attributes.position
    const uv = p.mesh.geometry.attributes.uv
    if (!uv) return 0.5
    let best = Infinity,
      v = 0.5
    for (let i = 0; i < pos.count; i++) {
      const d = Math.abs(pos.getY(i) + p.mesh.position.y - y)
      if (d < best) {
        best = d
        v = uv.getY(i)
      }
    }
    return v
  }
  function decorate(p: Part, sp: any, at: number) {
    const c1 = '#' + warnaDari(sp.warna).getHexString()
    const c2 = '#' + warnaDari(sp.warna2 ?? 'cream').getHexString()
    // wajah dan label: hanya di wadah, bukan di lembar tutup/alas yang ikut dicat
    if ((sp.pola === 'wajah' || sp.pola === 'label') && p.mat.shape === 'sheet') {
      const c = warnaDari(sp.warna)
      for (const m of [p.clay, p.real])
        tl.to(m.color, { r: c.r, g: c.g, b: c.b, duration: 1.4, immediateRender: false }, at)
      return
    }
    // titik tengah bagian yang masih ada (botol yang dipotong pendek), dalam koordinat kanvas
    let mid = 0.5,
      ax = 1,
      fs = 1
    if (round(p)) {
      // v dibuat lurus terhadap tinggi supaya motif tidak meregang di leher botol
      const H = linearUV(p.mesh.geometry)
      const vis = topY(p)
      const r = radiusAt(p, vis * 0.5)
      mid = 1 - (vis * 0.55) / H
      ax = H / (2 * Math.PI * r)
      // wajah kira-kira setinggi separuh bagian yang terlihat, tidak lebih lebar dari wadahnya
      fs = Math.min(vis * 0.5, r * 1.6) / (0.22 * H)
    }
    const tex = patternTex(sp.pola, c1, c2, sp.hewan, sp.teks, mid, ax, fs)
    if (p.mat.shape === 'box' && !round(p)) tex.repeat.set(1, 1)
    const glassy = p.real.transparent
    if (glassy) {
      const sleeve = pm(p.mesh.geometry, '#ffffff', {
        map: tex,
        roughness: 0.55,
        transparent: true,
        opacity: 0,
      })
      const real = sleeve.userData.mats.real as THREE.MeshStandardMaterial
      real.clippingPlanes = [p.cut.world]
      ;(sleeve.userData.mats.clay as THREE.MeshStandardMaterial).visible = false
      sleeve.scale.set(1.015, 1, 1.015)
      sleeve.castShadow = false
      sleeve.renderOrder = 1
      p.mesh.add(sleeve)
      // disembunyikan lewat visible: animasi intro kartu memulihkan opacity semua material
      sleeve.visible = false
      tl.set(sleeve, { visible: true }, at + 0.2)
      tl.fromTo(real, { opacity: 0 }, { opacity: 1, duration: 1.2, immediateRender: false }, at + 0.2)
    } else {
      tl.to(p.real.color, { r: 1, g: 1, b: 1, duration: 1.4, immediateRender: false }, at)
      // bahan tanpa tekstur diberi tekstur putih 1x1 dari awal, supaya pergantian peta tidak
      // mengompilasi ulang shader (penyebab patah-patah saat melewati langkah hias)
      if (!p.real.map) {
        p.real.map = WHITE_TEX
        p.real.needsUpdate = true
      }
      const bare = p.real.map
      let cur = 0
      const sw = {
        get v() {
          return cur
        },
        set v(x: number) {
          cur = x
          const want = x > 0.5 ? tex : bare
          if (p.real.map !== want) p.real.map = want
        },
      }
      tl.fromTo(sw, { v: 0 }, { v: 1, duration: 1.4, ease: 'none', immediateRender: false }, at)
      if (p.real.metalness > 0.5)
        tl.to(p.real, { metalness: 0.05, roughness: 0.6, duration: 1.4, immediateRender: false }, at)
    }
    // telinga dari sisa kardus/plastik, ditempel di bibir wadah
    const rimR = round(p) ? radiusAt(p, topY(p) - 0.2) : p.size.w / 2
    const wide = !round(p) || rimR > radiusAt(p, topY(p) * 0.5) * 0.75
    if (sp.pola === 'wajah' && sp.hewan !== 'katak' && wide) {
      const top = topY(p)
      const r = rimR
      const zf = round(p) ? r * 0.25 : p.size.d / 2 - 0.3
      for (const sx of [-1, 1]) {
        const tall = sp.hewan === 'kelinci'
        const geo =
          sp.hewan === 'beruang'
            ? new THREE.CylinderGeometry(r * 0.24, r * 0.24, 0.25, 24)
            : new THREE.ConeGeometry(r * (tall ? 0.16 : 0.26), r * (tall ? 1 : 0.42), tall ? 16 : 3)
        const ear = pm(geo, c1, { roughness: 0.6 })
        if (sp.hewan === 'beruang') ear.rotation.x = Math.PI / 2
        ear.position.set(
          sx * r * 0.55,
          top + (sp.hewan === 'beruang' ? 0.45 + r * 0.12 : r * (tall ? 0.45 : 0.18)),
          zf * 0.2,
        )
        ear.castShadow = true
        p.group.add(ear)
        ear.visible = false
        ear.scale.setScalar(0.01)
        tl.set(ear, { visible: true }, at + 1)
        tl.to(
          ear.scale,
          { x: 1, y: 1, z: 1, duration: 0.45, ease: 'back.out(2)', immediateRender: false },
          at + 1,
        )
      }
    }
  }
  function cable(pts: THREE.Vector3[], color = '#f1f1f1') {
    return pm(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.22, 8), color, {
      roughness: 0.5,
    })
  }
  /** Tampilkan benda di awal segmen hasil akhir; jatuh pelan dari atas. */
  function showProp(obj: THREE.Object3D, at: number, drop = 6) {
    const y = obj.position.y
    obj.visible = false
    obj.position.y = y + drop
    tl.set(obj, { visible: true }, at)
    tl.to(obj.position, { y, duration: 0.7, ease: 'power2.out', immediateRender: false }, at)
  }

  function addProp(r: Recipe, kind: Prop, at: number): number {
    const solid = [...parts.values()].filter((p) => !p.hidden && !p.isRope)
    if (!solid.length) return at
    const vol = (p: Part) => p.size.w * p.size.h * p.size.d
    const main = solid.slice().sort((a, b) => vol(b) - vol(a))[0]
    const cutTop = r.steps.some(
      (s) => s.aksi === 'potong' && s.target.includes(main.id) && !(s.params as any).ukuran,
    )
    const { w, d } = main.size
    const top = topY(main)
    const inner = (main.mat.id === 'kardus_box' ? main.t : 0.05) + 0.05
    let end = at + 1
    switch (kind) {
      case 'tisu': {
        // selembar tisu yang tertarik keluar dari celah: lengkung lembut, ujung atas bergelombang
        const geo = new THREE.PlaneGeometry(11, 9, 24, 18)
        const pos = geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i),
            y = pos.getY(i) + 4.5
          const k = y / 9
          pos.setXYZ(
            i,
            x * (1 - k * 0.35) + Math.sin(y * 0.8) * 0.3,
            y + Math.sin(x * 1.3) * 0.5 * k,
            Math.sin(k * Math.PI) * 1.6 * (1 - (x / 5.5) ** 2) + Math.sin(x * 2.1 + y) * 0.25 * k,
          )
        }
        geo.computeVertexNormals()
        const t = pm(geo, '#fbfbf8', { roughness: 1, side: THREE.DoubleSide })
        t.position.set(0, top - 1.2, 0)
        main.group.add(t)
        t.visible = false
        t.scale.y = 0.02
        tl.set(t, { visible: true }, at)
        tl.to(t.scale, { y: 1, duration: 1.1, ease: 'power2.out', immediateRender: false }, at + 0.1)
        addTag(r.steps.length, 'Pull up the first tissue', main.group, V(0, top + 6, 0), 'fill')
        end = at + 1.4
        break
      }
      case 'hp': {
        const phone = makePhone()
        const lathe = main.mat.shape === 'lathe'
        if (lathe) {
          const R = radiusAt(main, 1)
          phone.position.set(0, 0.6, 0)
          phone.rotation.x = -0.06
          main.group.add(phone)
          main.group.add(
            cable([
              V(0, 0.8, -0.3),
              V(0, 4, -R * 0.75),
              V(0, top + 0.5, -R),
              V(0, top + 3, -R - 1.5),
              V(0, top + 9, -R - 2.5),
            ]),
          )
        } else if (r.id === 'kantong_cas_karton') {
          // kantong menempel di dinding, tepat di bawah stop kontak: HP dibalik, colokan di atas
          const lift = 16
          const wallH = lift + top + 22
          const wall = pm(new THREE.BoxGeometry(30, wallH, 0.6), '#efe9dc', { roughness: 0.9 })
          wall.position.set(0, -lift + wallH / 2, -d / 2 - 0.35)
          main.group.add(wall)
          showProp(wall, at - 0.3, 0)
          tl.to(
            main.group.position,
            {
              y: main.group.position.y + lift,
              duration: 0.8,
              ease: 'power2.inOut',
              immediateRender: false,
            },
            at - 0.3,
          )
          const plate = pm(new THREE.BoxGeometry(7, 7, 0.5), '#fbfbf8', { roughness: 0.4 })
          const sy = top + 12
          plate.position.set(0, sy, -d / 2 + 0.2)
          const sock = pm(new THREE.CylinderGeometry(2.1, 2.1, 0.3, 32), '#e6e4de', { roughness: 0.5 })
          sock.rotation.x = Math.PI / 2
          sock.position.set(0, sy, -d / 2 + 0.55)
          const plug = pm(new THREE.BoxGeometry(2.6, 3, 2.2), '#f4f4f2', { roughness: 0.4 })
          plug.position.set(0, sy, -d / 2 + 1.7)
          main.group.add(plate, sock, plug)
          showProp(plate, at, 0)
          showProp(sock, at, 0)
          showProp(plug, at + 0.3, 2)
          const py = inner + 0.4 + 15
          phone.rotation.z = Math.PI
          phone.rotation.x = 0.05
          phone.position.set(0, py, d * 0.08)
          main.group.add(phone)
          main.group.add(
            cable([
              V(0, py + 0.2, d * 0.08),
              V(0, py + 2.2, d * 0.15),
              V(-1.5, py + 4.5, 0.6),
              V(-1, sy - 3.2, -d / 2 + 1.7),
              V(0, sy - 1.5, -d / 2 + 1.7),
            ]),
          )
        } else {
          // HP berdiri di lantai wadah; kabel dari colokan bawah HP keluar lewat celah belakang
          phone.position.set(0, inner + 0.6, d * 0.12)
          phone.rotation.x = -0.32
          main.group.add(phone)
          main.group.add(
            cable([
              V(0, inner + 0.7, d * 0.12),
              V(0, inner + 0.25, -d * 0.05),
              V(0, 2, -d / 2 + 0.6),
              V(0, 2, -d / 2 - 1.2),
              V(2, 0.25, -d / 2 - 4),
              V(w / 2 + 6, 0.25, -d / 2 - 2),
              V(w / 2 + 14, 0.25, d / 2 + 4),
            ]),
          )
        }
        showProp(phone, at, 8)
        const c = main.group.children.at(-1)!
        c.visible = false
        tl.set(c, { visible: true }, at + 0.6)
        addTag(
          r.steps.length,
          r.id === 'kantong_cas_karton'
            ? 'Phone upside down, cable up to the socket'
            : 'Phone charges here',
          main.group,
          V(0, top, 0),
          'fill',
        )
        end = at + 1.4
        break
      }
      case 'koin': {
        const coin = () => {
          const m = pm(new THREE.CylinderGeometry(1.2, 1.2, 0.22, 32), '#d4a73a', {
            metalness: 0.85,
            roughness: 0.3,
          })
          return m
        }
        for (let i = 0; i < 4; i++) {
          const c = coin()
          c.position.set(w / 2 + 3 + (i % 2) * 0.3, 0.11 + i * 0.22, d * 0.2)
          main.group.add(c)
          showProp(c, at + i * 0.12, 3)
        }
        if (!round(main)) {
          const c = coin()
          c.rotation.x = Math.PI / 2
          c.position.set(0, top + 10, 0)
          main.group.add(c)
          c.visible = false
          tl.set(c, { visible: true }, at + 0.6)
          tl.to(
            c.position,
            { y: top - 1.5, duration: 0.8, ease: 'power2.in', immediateRender: false },
            at + 0.6,
          )
          tl.set(c, { visible: false }, at + 1.4)
        }
        addTag(r.steps.length, 'Coins go in the slot', main.group, V(0, top, 0), 'fill')
        end = at + 1.6
        break
      }
      case 'majalah': {
        const cols = ['#c0392b', '#2e86ab', '#f2b134', '#4b8f63']
        if (main.mat.id === 'kardus_box' && cutTop) {
          const H = Math.min(27, main.h0 * 0.85),
            D = Math.min(20, d * 0.75)
          for (let i = 0; i < 3; i++) {
            const m = pm(new THREE.BoxGeometry(0.9, H, D), cols[i], { roughness: 0.4 })
            m.position.set((i - 1) * 2.2, inner + H / 2, 0)
            m.rotation.z = (i - 1) * 0.05 + 0.08
            main.group.add(m)
            showProp(m, at + i * 0.15, 10)
          }
        } else if (main.mat.shape === 'sheet') {
          const b = new THREE.Group()
          const pages = pm(new THREE.BoxGeometry(13.4, 2, 19.4), '#f3eee2', { roughness: 0.9 })
          pages.position.set(0.3, 1.25, 0)
          const back = pm(new THREE.BoxGeometry(14, 0.25, 20), '#2e6f9e', { roughness: 0.5 })
          back.position.y = 0.125
          // bukan clone(): clone menyalin userData lewat JSON, material clay/real jadi rusak
          const front = pm(new THREE.BoxGeometry(14, 0.25, 20), '#2e6f9e', { roughness: 0.5 })
          front.position.y = 2.375
          const spine = pm(new THREE.BoxGeometry(0.25, 2.5, 20), '#2e6f9e', { roughness: 0.5 })
          spine.position.set(-7, 1.25, 0)
          b.add(pages, back, front, spine)
          b.position.set(main.size.w / 2 + 9, 0, 0)
          main.group.add(b)
          showProp(b, at, 4)
        } else {
          const host = solid.slice().sort((a, b) => topY(b) + b.plan.y - (topY(a) + a.plan.y))[0]
          for (let i = 0; i < 2; i++) {
            const m = pm(new THREE.BoxGeometry(21, 0.8, 28), cols[i], { roughness: 0.45 })
            m.position.set(i * 1.2, topY(host) + 0.4 + i * 0.8, i * 0.8)
            m.rotation.y = i * 0.15
            host.group.add(m)
            showProp(m, at + i * 0.2, 5)
          }
        }
        end = at + 1.3
        break
      }
      case 'buku': {
        // sederet buku berdiri di antara dua benda
        const box = planBox(solid.map((p) => p.id))
        const c = box.getCenter(V())
        const cols = ['#b5483a', '#2e6f9e', '#e3b04b', '#4b7f5c', '#7b5a8c']
        const thick = [2.8, 3.2, 2.2, 3, 2.6]
        let x = c.x - thick.reduce((a, b) => a + b, 0) / 2
        thick.forEach((w, i) => {
          const H = [19, 21, 18, 20.5, 19.5][i]
          const b = new THREE.Group()
          const D = 14
          const pages = pm(new THREE.BoxGeometry(w - 0.5, H - 0.6, D - 0.5), '#f3eee2', {
            roughness: 0.9,
          })
          pages.position.z = -0.3
          const spine = pm(new THREE.BoxGeometry(w, H, 0.25), cols[i], { roughness: 0.5 })
          spine.position.z = D / 2 - 0.12
          const side = (sx: number) => {
            const m = pm(new THREE.BoxGeometry(0.25, H, D), cols[i], { roughness: 0.5 })
            m.position.x = sx * (w / 2 - 0.125)
            return m
          }
          b.add(pages, spine, side(-1), side(1))
          b.position.set(x + w / 2, H / 2, c.z)
          x += w
          root.add(b)
          showProp(b, at + i * 0.2, 8)
        })
        addTag(r.steps.length, 'Books stand between the two tins', root, V(c.x, 22, c.z), 'fill')
        end = at + 1.9
        break
      }
      case 'mainan': {
        if (main.mat.id !== 'kardus_box') {
          // permainan (mis. bowling botol): bola di depan, siap digelindingkan
          const ball = pm(new THREE.SphereGeometry(4, 32, 16), '#d94b4b', { roughness: 0.4 })
          const box = planBox(solid.map((p) => p.id))
          ball.position.set(box.getCenter(V()).x, 4, box.max.z + 14)
          root.add(ball)
          showProp(ball, at, 0)
          tl.fromTo(
            ball.position,
            { z: box.max.z + 30 },
            { z: box.max.z + 14, duration: 0.9, ease: 'power2.out', immediateRender: false },
            at,
          )
          end = at + 1.2
          break
        }
        const items: THREE.Mesh[] = [
          pm(new THREE.SphereGeometry(4, 32, 16), '#d94b4b', { roughness: 0.4 }),
          pm(new THREE.BoxGeometry(4.5, 4.5, 4.5), '#f2b134', { roughness: 0.5 }),
          pm(new THREE.BoxGeometry(4.5, 4.5, 4.5), '#2e86ab', { roughness: 0.5 }),
          pm(new THREE.BoxGeometry(4.5, 4.5, 4.5), '#4b8f63', { roughness: 0.5 }),
          pm(new THREE.TorusGeometry(3, 1, 12, 32), '#8e4ec6', { roughness: 0.45 }),
        ]
        const spots: [number, number, number][] = [
          [-w * 0.2, top - 2.5, d * 0.1],
          [w * 0.12, top - 3.2, -d * 0.15],
          [w * 0.25, top - 4, d * 0.18],
          [-w * 0.02, top - 4.2, -d * 0.05],
          [w * 0.02, top - 2.2, d * 0.22],
        ]
        items.forEach((m, i) => {
          m.position.set(...spots[i])
          m.rotation.set(i * 0.4, i * 0.7, i * 0.2)
          main.group.add(m)
          showProp(m, at + i * 0.12, 12)
        })
        end = at + 1.4
        break
      }
      case 'sikat': {
        const spoons = main.mat.id === 'kaleng'
        const cols = spoons ? ['#c99a62', '#b5854f', '#d8ad73'] : ['#2e86ab', '#d94b4b', '#4b8f63']
        cols.forEach((c, i) => {
          const a = (i / 3) * Math.PI * 2 + 0.4
          const L = main.size.h + (spoons ? 10 : 6)
          const g = new THREE.Group()
          g.position.set(Math.cos(a) * w * 0.15, inner, Math.sin(a) * w * 0.15)
          g.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16)
          const h = pm(new THREE.CylinderGeometry(0.4, 0.45, L, 10), c, {
            roughness: spoons ? 0.8 : 0.3,
          })
          h.position.y = L / 2
          const head = spoons
            ? pm(new THREE.SphereGeometry(1, 20, 12), c, { roughness: 0.8 })
            : pm(new THREE.BoxGeometry(0.9, 2.6, 1.1), c, { roughness: 0.3 })
          if (spoons) head.scale.set(2.2, 3, 0.6)
          head.position.y = L + (spoons ? 2.2 : 1.3)
          g.add(h, head)
          if (!spoons) {
            const br = pm(new THREE.BoxGeometry(0.7, 2.2, 0.9), '#f4f4f4', { roughness: 0.9 })
            br.position.set(0, L + 1.4, 0.85)
            g.add(br)
          }
          main.group.add(g)
          showProp(g, at + i * 0.15, 12)
        })
        end = at + 1.3
        break
      }
      case 'kabel': {
        const rolls = solid.filter((p) => p.mat.id === 'tabung_kertas')
        const cols = ['#222', '#f1f1f1', '#2e86ab', '#d94b4b', '#222']
        if (rolls.length) {
          rolls.forEach((p, i) => {
            const g = new THREE.Group()
            const coil = pm(new THREE.TorusGeometry(1.5, 0.24, 8, 32), cols[i % 5], { roughness: 0.5 })
            coil.rotation.x = Math.PI / 2
            coil.position.y = topY(p) - 0.6
            const plug = pm(new THREE.BoxGeometry(1.1, 2, 0.7), cols[i % 5], { roughness: 0.4 })
            plug.position.set(0.9, topY(p) + 0.8, 0)
            g.add(coil, plug)
            p.group.add(g)
            showProp(g, at + i * 0.12, 6)
          })
        } else {
          main.holes.slice(0, 3).forEach((h, i) => {
            const o = h.pos.clone()
            const out = h.n.clone().setY(0).normalize()
            const c = cable(
              [
                o.clone().addScaledVector(out, -3),
                o.clone().addScaledVector(out, 2),
                o.clone().addScaledVector(out, 6).setY(0.3),
                o
                  .clone()
                  .addScaledVector(out, 16)
                  .add(V((i - 1) * 6, 0, 0))
                  .setY(0.3),
              ],
              cols[i],
            )
            main.group.add(c)
            c.visible = false
            tl.set(c, { visible: true }, at + i * 0.15)
          })
        }
        end = at + 1.2
        break
      }
      case 'foto': {
        const cards = solid.filter((p) => p.mat.id === 'kertas')
        // bingkai: foto di atas jendela bagian depan supaya terlihat di lubangnya
        const hosts = cards.length ? cards : solid.filter((p) => p.id === 'depan')
        hosts.forEach((p, i) => {
          const big = !cards.length
          const ph = pm(new THREE.PlaneGeometry(big ? 10 : 7, big ? 14 : 8.5), '#ffffff', {
            map: photoTex(),
            roughness: 0.3,
            polygonOffset: true,
            polygonOffsetFactor: -6,
          })
          ph.renderOrder = 2
          ph.rotation.x = -Math.PI / 2
          ph.position.set(0, p.size.h + (big ? 0.15 : 0.03), big ? 0 : 0.8)
          ph.castShadow = false
          p.group.add(ph)
          ph.visible = false
          tl.set(ph, { visible: true }, at + i * 0.15)
        })
        end = at + 1
        break
      }
      case 'bumbu': {
        const cols = ['#b5432b', '#d9a21b', '#5d7a2e']
        solid
          .filter((p) => p.mat.id === 'kaleng')
          .forEach((p, i) => {
            const g = new THREE.Group()
            const H = p.size.h + 1.5
            const jar = pm(new THREE.CylinderGeometry(1.7, 1.7, H, 24), cols[i % 3], { roughness: 0.7 })
            jar.position.y = H / 2
            const lid = pm(new THREE.CylinderGeometry(1.8, 1.8, 1, 24), '#2b2b2b', { roughness: 0.4 })
            lid.position.y = H + 0.5
            g.add(jar, lid)
            g.position.set(0, 0.1, 0)
            p.group.add(g)
            showProp(g, at + i * 0.15, 10)
          })
        end = at + 1.3
        break
      }
      case 'gelas': {
        const host = solid.find((p) => p.id === 'tutup_1') ?? main
        const prof = [
          [0.01, 0],
          [3.4, 0],
          [3.6, 0.4],
          [3.8, 9],
          [3.5, 9],
          [3.3, 0.6],
          [0.01, 0.6],
        ].map(([a, b]) => new THREE.Vector2(a, b))
        const g = new THREE.Group()
        const mug = pm(new THREE.LatheGeometry(prof, 48), '#c65d3b', {
          roughness: 0.35,
          side: THREE.DoubleSide,
        })
        const handle = pm(new THREE.TorusGeometry(2, 0.45, 10, 24, Math.PI), '#c65d3b', {
          roughness: 0.35,
        })
        handle.rotation.z = -Math.PI / 2
        handle.position.set(3.8, 4.5, 0)
        const tea = pm(new THREE.CircleGeometry(3.4, 32), '#5a3418', { roughness: 0.1 })
        tea.rotation.x = -Math.PI / 2
        tea.position.y = 7.5
        g.add(mug, handle, tea)
        g.position.y = topY(host) + 0.05
        host.group.add(g)
        showProp(g, at, 8)
        end = at + 1
        break
      }
      case 'bunga': {
        const cols = ['#f2b134', '#e07a9b', '#f4f1ea']
        cols.forEach((c, i) => {
          const a = (i / 3) * Math.PI * 2
          const L = main.size.h + 7 + i * 2
          const g = new THREE.Group()
          g.position.set(Math.cos(a) * 1.2, 1, Math.sin(a) * 1.2)
          g.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18)
          const stem = pm(new THREE.CylinderGeometry(0.15, 0.18, L, 6), '#4b7a3a')
          stem.position.y = L / 2
          g.add(stem)
          for (let k = 0; k < 6; k++) {
            const pet = pm(new THREE.SphereGeometry(0.9, 12, 8), c, { roughness: 0.7 })
            const q = (k / 6) * Math.PI * 2
            pet.scale.set(1, 0.35, 0.6)
            pet.position.set(Math.cos(q) * 1.1, L, Math.sin(q) * 1.1)
            pet.rotation.y = -q
            g.add(pet)
          }
          const mid = pm(new THREE.SphereGeometry(0.6, 12, 8), '#8a5a1a')
          mid.position.y = L + 0.1
          g.add(mid)
          main.group.add(g)
          showProp(g, at + i * 0.15, 10)
        })
        end = at + 1.3
        break
      }
      case 'barang': {
        const iw = main.size.w - 2 * (main.mat.id === 'kardus_box' ? main.t : 0)
        const xs = [-iw / 3, 0, iw / 3]
        const items: THREE.Mesh[] = [
          pm(new THREE.BoxGeometry(7, 1.6, 7), '#f7d046', { roughness: 0.8 }),
          pm(new THREE.TorusGeometry(2.1, 0.8, 12, 28), '#d8cdb8', { roughness: 0.6 }),
          pm(new THREE.BoxGeometry(4.5, 1.2, 2), '#f08a8a', { roughness: 0.7 }),
        ]
        items.forEach((m, i) => {
          if (i === 1) m.rotation.x = Math.PI / 2
          const hh = i === 1 ? 0.8 : i === 0 ? 0.8 : 0.6
          m.position.set(xs[i] ?? 0, inner + hh, (i - 1) * d * 0.12)
          m.rotation.y = i * 0.5
          main.group.add(m)
          showProp(m, at + i * 0.12, 8)
        })
        end = at + 1.2
        break
      }
      default:
        return at
    }
    return end
  }

  function makeTeaLight() {
    const g = new THREE.Group()
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 1.9, 1.5, 28, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#d9dcdf',
        metalness: 0.85,
        roughness: 0.3,
        side: THREE.DoubleSide,
      }),
    )
    cup.position.y = 0.75
    const wax = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 1.3, 28),
      new THREE.MeshStandardMaterial({ color: '#f3eee2', roughness: 0.6 }),
    )
    wax.position.y = 0.65
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6),
      new THREE.MeshStandardMaterial({ color: '#222' }),
    )
    wick.position.y = 1.5
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9 }),
    )
    flame.scale.set(1, 2.2, 1)
    flame.position.y = 2.1
    g.add(cup, wax, wick, flame)
    return { g, flame }
  }

  // ----- library animasi (dibuat tim sekali, dipakai semua resep) -----
  const ANIM: Record<string, (s: Step, k: number, t: number) => number> = {
    potong(s, k, t) {
      let tt = t
      const pr = s.params as any
      s.target.forEach((id, i) => {
        const p = get(id)
        if (!p) return
        // --- lembaran dipotong ke ukuran/bentuk tertentu ---
        if (pr.ukuran && p.mat.shape === 'sheet') {
          const u = pr.ukuran
          const y = p.size.h + 0.05
          const loop = u.bulat
            ? circlePts(V(0, y, 0), u.w / 2, 64)
            : rectPts(V(0, y, 0), V(u.w / 2, 0, 0), V(0, 0, u.d / 2))
          const line = dashed(loop, COL.cut)
          p.group.add(line)
          tl.to(line.material, { opacity: 1, duration: 0.3, immediateRender: false }, tt)
          runTool(makeCutter(), p.group, polyCurve(loop, true), () => UP, tt + 0.5, 1.5)
          if (u.lubang) {
            const inner = circlePts(V(0, y, 0), u.lubang / 2, 48)
            const line2 = dashed(inner, COL.cut)
            p.group.add(line2)
            tl.to(line2.material, { opacity: 1, duration: 0.3, immediateRender: false }, tt)
            runTool(makeCutter(), p.group, polyCurve(inner, true), () => UP, tt + 2.1, 1.1)
            tt += 1.3
            tl.to(line2.material, { opacity: 0, duration: 0.3, immediateRender: false }, tt + 2.5)
          }
          const cutAt = tt + 2.1
          // sisa lembaran memudar, potongan tetap
          const scrapMat = p.clay.clone()
          scrapMat.transparent = true
          scrapMat.polygonOffset = true
          scrapMat.polygonOffsetFactor = -1
          const scrap = new THREE.Mesh(p.mesh.geometry, scrapMat)
          scrap.visible = false
          p.group.add(scrap)
          tl.set(scrap, { visible: true }, cutAt)
          tl.to(scrapMat, { opacity: 0, duration: 0.6, immediateRender: false }, cutAt)
          tl.to(scrap.position, { x: p.size.w * 0.15, duration: 0.6, immediateRender: false }, cutAt)
          tl.set(scrap, { visible: false }, cutAt + 0.6)
          if (u.bulat) {
            const disc = dual(
              new THREE.Mesh(
                u.lubang
                  ? ringGeo(u.w / 2, u.lubang / 2, p.size.h)
                  : new THREE.CylinderGeometry(u.w / 2, u.w / 2, p.size.h, 48).translate(
                      0,
                      p.size.h / 2,
                      0,
                    ),
              ),
              p.clay,
              p.real,
            )
            disc.visible = false
            p.group.add(disc)
            tl.set(p.mesh, { visible: false }, cutAt)
            tl.set(disc, { visible: true }, cutAt)
            p.roundNow = true
          } else {
            tl.set(p.mesh.scale, { x: u.w / p.size.w, z: u.d / p.size.d }, cutAt)
          }
          tl.to(line.material, { opacity: 0, duration: 0.3, immediateRender: false }, cutAt + 0.4)
          if (i === 0)
            addTag(
              k,
              u.lubang
                ? `Ring Ø${u.w} cm, hole Ø${u.lubang} cm`
                : u.bulat
                  ? `Circle Ø${u.w} cm`
                  : `Cut ${u.w} × ${u.d} cm`,
              p.group,
              loop[0],
              'cut',
            )
          p.size = { ...p.size, w: u.w, d: u.d }
          tt = cutAt + 0.9
          return
        }
        // --- potong melingkar / miring pada wadah ---
        const h1 = Math.min(pr.tinggi, p.size.h - 0.3)
        const h2 = pr.miring ? Math.min(pr.miring.tinggiAkhir, p.size.h - 0.3) : h1
        const d = p.size.d
        const nUp = V(0, d, h2 - h1).normalize()
        const P = V(0, h1, d / 2)
        p.cut.n.copy(nUp).negate()
        p.cut.c = nUp.dot(P)
        const yAt = (z: number) => h1 + ((d / 2 - z) / d) * (h2 - h1)
        const loop = round(p)
          ? Array.from({ length: 72 }, (_, j) => {
              const a = (j / 72) * Math.PI * 2 + Math.PI / 2
              const z0 = (Math.sin(a) * p.size.w) / 2
              const y = yAt(z0)
              const r = radiusAt(p, y) + 0.12
              return V(Math.cos(a) * r, y, Math.sin(a) * r)
            })
          : [
              V(-p.size.w / 2 - 0.12, yAt(d / 2), d / 2 + 0.12),
              V(p.size.w / 2 + 0.12, yAt(d / 2), d / 2 + 0.12),
              V(p.size.w / 2 + 0.12, yAt(-d / 2), -d / 2 - 0.12),
              V(-p.size.w / 2 - 0.12, yAt(-d / 2), -d / 2 - 0.12),
            ]
        const line = dashed(loop, COL.cut)
        p.group.add(line)
        tl.to(line.material, { opacity: 1, duration: 0.3, immediateRender: false }, tt)
        const outward = (pt: THREE.Vector3) =>
          V(pt.x, 0, pt.z)
            .normalize()
            .multiplyScalar(1)
            .add(V(0, 0.5, 0))
        runTool(makeCutter(), p.group, polyCurve(loop, true), outward, tt + 0.5, 2)
        const cutAt = tt + 2.6
        // bagian atas: salinan dengan bidang potong terbalik, terangkat lalu hilang
        const topPlane = new THREE.Plane()
        const tc = p.clay.clone(),
          tr = p.real.clone()
        for (const m of [tc, tr]) {
          m.clippingPlanes = [topPlane]
          m.transparent = true
        }
        const top = new THREE.Group()
        top.add(dual(new THREE.Mesh(p.mesh.geometry), tc, tr))
        for (const f of p.flaps) {
          const pv = new THREE.Group()
          pv.position.copy(f.pivot.position)
          const closed = p.flapState === 'semua' || (p.flapState === 'dalam' && f.kind === 'dalam')
          pv.rotation[f.axis] = closed ? f.closed : f.open
          const m = dual(new THREE.Mesh(f.mesh.geometry), tc, tr)
          m.position.copy(f.mesh.position)
          pv.add(m)
          top.add(pv)
        }
        top.visible = false
        top.userData.clip = { n: nUp.clone(), c: -nUp.dot(P), plane: topPlane }
        p.group.add(top)
        tl.set(p.cut, { on: 1 }, cutAt)
        tl.set(top, { visible: true }, cutAt)
        for (const f of p.flaps) tl.set(f.pivot, { visible: false }, cutAt)
        tl.to(
          top.position,
          { y: 5, duration: 0.8, ease: 'power2.out', immediateRender: false },
          cutAt + 0.1,
        )
        tl.to([tc, tr], { opacity: 0, duration: 0.5, immediateRender: false }, cutAt + 0.5)
        tl.set(top, { visible: false }, cutAt + 1)
        tl.to(line.material, { opacity: 0, duration: 0.3, immediateRender: false }, cutAt + 0.2)
        if (i === 0)
          addTag(
            k,
            pr.miring ? `Angled cut ${h1} → ${h2} cm` : `Cut at ${pr.tinggi} cm`,
            p.group,
            loop[0],
            'cut',
          )
        if (p.flaps.length) p.flapState = 'hilang'
        p.size = { ...p.size, h: Math.max(h1, h2) }
        tt = cutAt + 1.1
      })
      return tt
    },

    lubangi(s, k, t) {
      const pr = s.params as any
      const realDia = pr.diameter ?? 0.5
      // lubang kecil (paku) tetap digambar minimal 3,5 mm supaya kelihatan; labelnya tetap ukuran asli
      const dia = Math.max(0.35, realDia)
      const slot = pr.bentuk === 'celah' ? (pr.panjang ?? 4) : undefined
      let tt = t
      const markers: THREE.Object3D[] = []
      for (const id of s.target) {
        const p = get(id)
        if (!p) continue
        const anchors: string[] = Array.isArray(pr.anchor)
          ? pr.anchor
          : [pr.anchor ?? p.mat.anchors[0].id]
        anchors.forEach((aid, ai) => {
          const a = anchorLocal(p, aid)
          const n = a.n
          const jumlah = slot ? 1 : (pr.jumlah ?? 1)
          const made: ReturnType<typeof holeOnFlat>[] = []
          const floorHoles = !(round(p) && Math.abs(n.y) < 0.5) && n.y < -0.5
          if (round(p) && Math.abs(n.y) < 0.5) {
            const y = pr.tinggi ?? Math.min(a.pos.y, p.size.h - 1.5)
            const a0 = pr.arah ?? Math.atan2(n.z, n.x)
            for (let j = 0; j < jumlah; j++)
              made.push(holeOnRound(p, a0 + (j * Math.PI * 2) / jumlah, y, dia))
          } else if (n.y < -0.5) {
            // lubang di dasar: dibuat dari dalam (dari atas)
            const floorY = p.mat.shape === 'box' ? (p.mat.id === 'kardus_box' ? p.t : 0) + 0.02 : 0.02
            const R = round(p)
              ? radiusAt(p, 0.5) * (pr.tepi ?? 0.4)
              : Math.min(p.size.w, p.size.d) * 0.22
            for (let j = 0; j < jumlah; j++) {
              const q = (j / jumlah) * Math.PI * 2
              const c = jumlah === 1 ? V(0, floorY, 0) : V(Math.cos(q) * R, floorY, Math.sin(q) * R)
              made.push(holeOnFlat(c, UP, V(1, 0, 0), dia))
            }
          } else {
            const T = Math.abs(n.y) > 0.5 ? V(1, 0, 0) : UP.clone().cross(n).normalize()
            const base = a.pos.clone()
            if (pr.tinggi !== undefined && Math.abs(n.y) < 0.5) base.y = pr.tinggi
            if (round(p) && n.y > 0.5) {
              const R = radiusAt(p, base.y) * 0.5
              for (let j = 0; j < jumlah; j++) {
                const q = (j / jumlah) * Math.PI * 2
                made.push(
                  holeOnFlat(
                    jumlah === 1 ? base : base.clone().add(V(Math.cos(q) * R, 0, Math.sin(q) * R)),
                    n,
                    T,
                    dia,
                  ),
                )
              }
            } else {
              const faceW = Math.abs(T.x) * p.size.w + Math.abs(T.z) * p.size.d
              const sp = jumlah > 1 ? (pr.jarak ?? Math.min((faceW * 0.6) / (jumlah - 1), 3.2)) : 0
              for (let j = 0; j < jumlah; j++)
                made.push(
                  holeOnFlat(
                    base.clone().addScaledVector(T, (j - (jumlah - 1) / 2) * sp),
                    n,
                    T,
                    dia,
                    slot,
                  ),
                )
            }
          }
          made.forEach((h, j) => {
            const hole = new THREE.Mesh(h.disc, holeMat(p))
            const mark = new THREE.Mesh(
              new THREE.TubeGeometry(polyCurve(h.ring, true), 64, 0.07, 6, true),
              markMat(),
            )
            p.group.add(hole, mark)
            markers.push(mark)
            p.holes.push({
              pos: h.center.clone(),
              n: h.n.clone(),
              floor: floorHoles,
              dia: slot ?? dia,
              step: k,
            })
            const big = slot || dia > 1.2
            if (big) {
              // lubang besar / celah: ditoreh dengan cutter mengikuti garis
              const path = polyCurve(
                h.ring.map((q) => q.clone().addScaledVector(h.n, -0.02)),
                true,
              )
              fadeIn(mark, tt, 0.2)
              runTool(makeCutter(), p.group, path, () => h.n.clone(), tt + 0.35, 1.3, -0.3)
              fadeIn(hole, tt + 1.6, 0.25)
              tt += 2
            } else {
              const nail = makeNail()
              nail.quaternion.setFromUnitVectors(UP, h.n)
              p.group.add(nail)
              const out = h.center.clone().addScaledVector(h.n, 3)
              const into = h.center.clone().addScaledVector(h.n, -0.3)
              nail.position.copy(out)
              fadeIn(nail, tt, 0.15)
              fadeIn(mark, tt, 0.2)
              tl.to(
                nail.position,
                {
                  x: into.x,
                  y: into.y,
                  z: into.z,
                  duration: 0.25,
                  ease: 'power2.in',
                  immediateRender: false,
                },
                tt + 0.2,
              )
              fadeIn(hole, tt + 0.45, 0.1)
              tl.to(
                nail.position,
                { x: out.x, y: out.y, z: out.z, duration: 0.25, immediateRender: false },
                tt + 0.55,
              )
              fadeOut(nail, tt + 0.75, 0.15)
              tt += 0.75
            }
            if (j === 0 && ai === 0 && id === s.target[0])
              addTag(
                k,
                slot
                  ? `Slot ${slot} × ${dia} cm`
                  : `${jumlah} ${jumlah === 1 ? 'hole' : 'holes'} Ø${realDia} cm`,
                p.group,
                h.center,
                'hole',
              )
            else if (j === 0 && ai > 0) addTag(k, `${a.label}`, p.group, h.center, 'hole')
          })
        })
      }
      for (const m of markers) fadeOut(m, tt + 0.4, 0.4)
      return tt + 0.9
    },

    lipat(s, k, t) {
      // semua kardus di target dilipat bersamaan; label cukup di kardus pertama
      const boxes = s.target.map(get).filter((p): p is Part => !!p && p.flaps.length > 0)
      if (!boxes.length) return t
      const which = (s.params as any).flap ?? 'semua'
      const kinds: FlapKind[] =
        which === 'dalam' ? ['dalam'] : which === 'luar' ? ['luar'] : ['dalam', 'luar']
      let tt = t
      for (const kind of kinds) {
        boxes.forEach((p, bi) => {
          const fl = p.flaps.filter((f) => f.kind === kind)
          for (const f of fl) {
            const line = dashed(f.hinge, COL.fold, false)
            p.group.add(line)
            tl.to(line.material, { opacity: 1, duration: 0.3, immediateRender: false }, tt)
            tl.to(
              f.pivot.rotation,
              { [f.axis]: f.closed, duration: 1, ease: 'power2.inOut', immediateRender: false },
              tt + 0.4,
            )
            tl.to(line.material, { opacity: 0, duration: 0.3, immediateRender: false }, tt + 1.5)
          }
          if (bi === 0 && fl.length)
            addTag(
              k,
              kind === 'dalam' ? 'Fold short flaps' : 'Fold long flaps',
              p.group,
              fl[0].hinge[0].clone().lerp(fl[0].hinge[1], 0.5),
              'fold',
            )
          p.flapState = kind === 'dalam' ? 'dalam' : 'semua'
        })
        tt += 1.7
      }
      return tt
    },

    lem(s, k, t) {
      let tt = t
      const glued: THREE.Material[] = []
      const plan = planPasang(s)
      const target = new Map(plan?.moves.map((m) => [m.p.id, m]) ?? [])
      const host = plan && plan.hostIds.length === 1 ? get(plan.hostIds[0]) : undefined
      // area lem yang sama di banyak bagian cukup diberi satu label
      const same = new Map<string, number>()
      for (const g of s.lem ?? [])
        same.set(
          `${g.bentuk}|${g.anchor}|${g.panjang}`,
          (same.get(`${g.bentuk}|${g.anchor}|${g.panjang}`) ?? 0) + 1,
        )
      const tagged = new Set<string>()
      const tagOnce = (
        g: { bentuk: string; anchor: string; panjang?: number },
        text: string,
        parent: THREE.Object3D,
        pos: THREE.Vector3,
      ) => {
        const key = `${g.bentuk}|${g.anchor}|${g.panjang}`
        if (tagged.has(key)) return
        tagged.add(key)
        const n = same.get(key) ?? 1
        addTag(k, n > 1 ? `${text} (×${n})` : text, parent, pos, 'glue')
      }
      for (const g of s.lem ?? []) {
        const p0 = get(g.on)
        if (!p0) continue
        const a0 = anchorLocal(p0, g.anchor)
        let p = p0,
          N = a0.n.clone(),
          base = a0.pos.clone().addScaledVector(a0.n, 0.18),
          ringR = 0
        // alas bagian yang akan ditempel: lem dioles di tempat tujuannya, bukan di bawah benda
        const mv = target.get(p0.id)
        if (a0.n.y < -0.5 && mv && host) {
          p = host
          N = UP.clone()
          const floor = plan!.posisi === 'dalam' ? host.t : topY(host)
          base = mv.to
            .clone()
            .sub(host.plan)
            .setY(floor + 0.18)
          ringR = round(p0) ? radiusAt(p0, 0.3) * 0.8 : 0
        } else if (a0.n.y < -0.5) {
          base.y = 0.25
          N = V(base.x, 0, base.z).normalize()
          if (N.lengthSq() < 0.5) N.set(0, 0, 1)
        }
        const T = g.arah
          ? V(g.arah === 'x' ? 1 : 0, g.arah === 'y' ? 1 : 0, g.arah === 'z' ? 1 : 0)
          : Math.abs(N.y) > 0.9
            ? V(1, 0, 0)
            : UP.clone().cross(N).normalize()
        const B = N.clone().cross(T).normalize()
        const faceW = g.arah === 'y' ? p.size.h : Math.abs(T.x) * p.size.w + Math.abs(T.z) * p.size.d
        // lem di bawah benda tidak boleh lebih lebar dari alas bendanya sendiri
        const under =
          p === p0 ? faceW : ringR ? ringR * 2 : Math.abs(T.x) * p0.size.w + Math.abs(T.z) * p0.size.d
        const L = Math.min(g.panjang ?? faceW * 0.8, faceW * 0.9, under * 0.9)
        let pts: THREE.Vector3[] = []
        let closed = false
        if (g.bentuk === 'garis')
          pts = [base.clone().addScaledVector(T, -L / 2), base.clone().addScaledVector(T, L / 2)]
        if (g.bentuk === 'zigzag') {
          const n = Math.max(6, Math.round(L / 2.5))
          pts = Array.from({ length: n + 1 }, (_, i) =>
            base
              .clone()
              .addScaledVector(T, -L / 2 + (i / n) * L)
              .addScaledVector(B, i % 2 ? 0.9 : -0.9),
          )
        }
        if (g.bentuk === 'keliling') {
          closed = true
          if (ringR) pts = circlePts(base, ringR, 48)
          else if (N.y > 0.9 && round(p)) pts = circlePts(base, radiusAt(p, base.y) - 0.25, 48)
          else if (Math.abs(N.y) > 0.9 || a0.n.y < -0.5) {
            if (round(p)) pts = circlePts(V(0, base.y, 0), radiusAt(p, 0.3) + 0.2, 48)
            else
              pts = rectPts(
                V(0, base.y, 0),
                V(p.size.w / 2 + (a0.n.y < -0.5 ? 0.2 : -0.6), 0, 0),
                V(0, 0, p.size.d / 2 + (a0.n.y < -0.5 ? 0.2 : -0.6)),
              )
          } else {
            const c = V(a0.pos.x, p.size.h / 2, a0.pos.z).addScaledVector(N, 0.18)
            pts = rectPts(c, T.clone().multiplyScalar(faceW * 0.42), V(0, p.size.h * 0.4, 0))
          }
        }
        // lem panas: bening mengkilap saat basah, lalu sedikit buram saat mengering
        const beadMat = new THREE.MeshPhysicalMaterial({
          color: '#f4ecd2',
          roughness: 0.05,
          clearcoat: 1,
          transparent: true,
          opacity: 0.82,
          clippingPlanes: [p.cut.world],
        })
        const approach =
          N.y > 0.5
            ? V(0, 1, 0.35).normalize()
            : N.clone()
                .add(V(0, 0.8, 0))
                .normalize()
        pulseMark(p.group, base, N, COL.glue, tt, tt + 0.6)
        if (g.bentuk === 'titik') {
          const n = g.jumlahTitik ?? 4
          // langkah yang hanya memakai selotip menempelkan potongan selotip, bukan titik lem
          const tape = s.alat?.includes('selotip') && !s.alat.some((t) => /lem/.test(t))
          for (let i = 0; i < n; i++) {
            const dot = new THREE.Mesh(
              tape ? new THREE.BoxGeometry(0.9, 0.14, 0.9) : new THREE.SphereGeometry(0.42, 14, 10),
              beadMat,
            )
            if (tape) dot.quaternion.setFromUnitVectors(V(0, 1, 0), N)
            dot.position
              .copy(base)
              .addScaledVector(N, -0.08)
              .addScaledVector(T, n === 1 ? 0 : -L / 2 + ((i + 0.5) / n) * L)
            p.group.add(dot)
            popIn(dot, tt + 0.2 + i * 0.25, 0.35, 0.2)
          }
          tl.to(
            beadMat,
            { roughness: 0.4, opacity: 1, duration: 1.2, immediateRender: false },
            tt + 0.6 + n * 0.25,
          )
          tagOnce(
            g,
            tape
              ? `Tape ${n} ${n === 1 ? 'square' : 'squares'} · ${a0.label}`
              : `Glue ${n} ${n === 1 ? 'dot' : 'dots'} · ${a0.label}`,
            p.group,
            base,
          )
          tt += 0.4 + n * 0.25
          continue
        }
        const curve = polyCurve(pts, closed)
        const geo = new THREE.TubeGeometry(curve, Math.max(64, pts.length * 8), 0.22, 8, false)
        const bead = new THREE.Mesh(geo, beadMat)
        const gr = growable(geo)
        p.group.add(bead)
        if (!s.pasang) p.beads.push(beadMat)
        glued.push(beadMat)
        const dur = Math.max(1.2, curve.getLength() / 22)
        runTool(
          makeGun(),
          p.group,
          curve,
          () => approach,
          tt + 0.3,
          dur,
          0,
          (u) => {
            gr.p.t = u
            gr.apply()
          },
        )
        tl.to(
          beadMat,
          { roughness: 0.4, opacity: 1, duration: 1.2, immediateRender: false },
          tt + 0.5 + dur,
        )
        const nama = { garis: 'line', zigzag: 'zigzag', keliling: 'around the edge' }[g.bentuk]
        tagOnce(g, `Glue ${nama}${g.panjang ? ` ${g.panjang} cm` : ''} · ${a0.label}`, p.group, pts[0])
        tt += 0.6 + dur
      }
      if (plan) {
        tt = doMoves(plan.moves, tt + 0.2)
        // lem di bawah kertas tipis tidak boleh tembus ke permukaannya
        if (plan.moves.every((m) => m.p.mat.shape === 'sheet' && m.p.size.h < 0.2))
          for (const m of glued)
            tl.to(m, { opacity: 0, duration: 0.2, immediateRender: false }, tt - 0.5)
      }
      return tt + 0.2
    },

    ikat(s, k, t) {
      let tt = t + 0.5
      hideRopeCoils(s, t)
      const list = s.ikat ?? []
      const shown = (ids: string[]) => ids.filter((id) => !get(id)?.hidden || get(id)?.isRope)
      list.forEach((tp, n) => {
        const solids = tp.on.map((id) => get(id)).filter((p) => p && !p.isRope && !p.hidden) as Part[]
        const turns = Math.max(1, tp.lilitan)
        // simpul yang sama berikutnya cukup diulang cepat
        const again = list.slice(0, n).some((q) => q.simpul === tp.simpul)
        const rate = again ? 0.32 : 1
        const short = again ? 'Tie the same knot here' : undefined
        if (!solids.length) {
          const top = ropeTop ?? V(0, 20, 0)
          const many = ropeCount > 1
          camAt(top.clone().add(V(0, many ? 3.6 : 3.3, 0)), many ? 5.6 : 4.9, V(0.12, 0.12, 1), tt)
          tt = many
            ? tieBundle(k, top, ropeCount, tt + 0.8, rate, short)
            : tieEnd(k, top, UP, nooseState(), loopPath, loopMoves, 10, tt + 0.8, rate, short).done
          addTag(k, 'Hanging loop', root, top.clone().add(V(0, 5, 0)), 'tie', { from: tt })
          camTo(shown([...parts.keys()]), tt, undefined, top.clone().add(V(0, 6, 0)))
          tt += 1.4
          return
        }
        const b = planBox(solids.map((p) => p.id))
        const hasA = solids.find((p) => p.mat.anchors.some((a) => a.id === tp.anchor)) ?? solids[0]
        const yA = hasA.plan.y + anchorLocal(hasA, tp.anchor).pos.y
        const span = turns * PITCH
        let y0 = yA - span / 2
        y0 = Math.max(b.min.y + 0.45, Math.min(y0, b.max.y - 0.45 - span))
        const pts = wrapPath(solids, y0, turns)
        const cut = reachOf(pts)
        const tube = ropeTube(pts.slice(cut, pts.length - cut))
        root.add(tube.mesh)
        const dur = Math.min(5, 0.7 + turns * 0.35) * (again ? 0.6 : 1)
        // garis bantu hijau di area ikat
        const guide = dashed(pts.slice(0, 73), COL.tie)
        root.add(guide)
        tl.to(guide.material, { opacity: 1, duration: 0.3, immediateRender: false }, tt)
        tl.to(guide.material, { opacity: 0, duration: 0.3, immediateRender: false }, tt + 0.8)
        tl.to(
          tube.p,
          { t: 1, duration: dur, ease: 'power1.inOut', onUpdate: tube.apply, immediateRender: false },
          tt + 0.3,
        )
        for (const bead of solids.flatMap((p) => p.beads.splice(0)))
          tl.to(bead, { opacity: 0, duration: dur, immediateRender: false }, tt + 0.3)
        const end = pts[pts.length - 1]
        const c = b.getCenter(V())
        const out = V(end.x - c.x, 0, end.z - c.z).normalize()
        const tieAt = tt + 0.3 + dur
        if (!again) {
          const label = hasA.mat.anchors.find((a) => a.id === tp.anchor)?.label ?? tp.anchor
          addTag(k, `Wrap ${turns}× · ${label}`, root, end.clone(), 'tie', { from: tt, to: tieAt })
          camAt(
            // lilitan lebar: kamera ikut memuat ujung tali yang datang dari lilitan paling bawah
            end
              .clone()
              .add(V(0, span > 1 ? 0.9 - span * 0.3 : 0.9, 0))
              .add(out),
            span > 1 ? 4.7 + span * 0.32 : 4.7,
            out.clone().add(V(0.12, 0.3, 0)),
            tieAt - 0.5,
          )
        }
        const hang = tp.simpul === 'gantungan'
        const tied = tieTwo(
          k,
          pts,
          out,
          { bow: tp.simpul === 'pita', sisa: hang ? 0 : (tp.sisaTali ?? 0) },
          tieAt + 0.4,
          rate,
          short,
        )
        tt = tied.done
        if (hang && tp.samping) tt = sideLoop(k, b, tied.pos, tt, rate)
        else if (hang) tt = addHandle(k, pts, b, out, tied.pos, tt, rate)
        if (!again) {
          addTag(k, tp.simpul === 'pita' ? 'Bow' : 'Square knot', root, tied.pos.clone(), 'tie', {
            from: tt,
          })
          camTo(
            shown([...s.target, ...list.flatMap((q) => q.on)]),
            tt,
            undefined,
            hang ? ropeTop! : undefined,
          )
          tt += 1.4
        }
      })
      return tt + 0.4
    },

    ulir(s, k, t) {
      const pots = s.target.map((id) => get(id)).filter((p) => p && !p.isRope) as Part[]
      hideRopeCoils(s, t)
      if (!pots.length) return t
      let tt = t + 0.4
      if ((s.params as any).sumbu) {
        // sumbu air: masuk lewat lubang alas, lalu ikut wadahnya dan terjulur ke dalam air di bawahnya
        const p = pots[0]
        const top = V(0, topY(p) + 11, 0)
        const tube = ropeTube([top, V(0, -0.6, 0)])
        p.group.add(tube.mesh)
        ropeTop = top.clone().add(p.plan)
        pulseMark(p.group, V(0, 0.2, 0), UP, COL.hole, tt, tt + 2)
        tl.to(
          tube.p,
          { t: 1, duration: 2, ease: 'power1.inOut', onUpdate: tube.apply, immediateRender: false },
          tt + 0.5,
        )
        ropeTipRider(p.group, tube.curve, tt + 0.5, 2)
        addTag(k, 'Push the wick through the hole', p.group, V(0, 0.2, 0), 'tie')
        p.onMove = (at, dur) => {
          tl.to(
            tube.mesh.position,
            { y: -13, duration: dur * 0.6, ease: 'sine.inOut', immediateRender: false },
            at,
          )
          ropeTop = null
          p.onMove = undefined
        }
        return tt + 2.7
      }
      const gaya = (s.params as any).gaya as 'rumbai' | 'jilid' | 'garland' | 'barel' | undefined
      if (gaya)
        return { rumbai: tassel, jilid: binding, garland: garland, barel: barrel }[gaya](k, pots, tt)
      if ((s.params as any).terpisah && pots.length > 1) {
        // tiap wadah tergantung terbalik di talinya sendiri, panjang tali berbeda, bertemu di satu titik
        const all = planBox(visibleParts().map((p) => p.id))
        const cx = (all.min.x + all.max.x) / 2
        const z = all.max.z + Math.max(...pots.map((p) => p.size.w)) + 6
        const gapX = Math.max(...pots.map((p) => p.size.w)) + 1.2
        const hMax = Math.max(...pots.map((p) => p.size.h))
        const tops = pots.map((p, i) => {
          const x = cx + (i - (pots.length - 1) / 2) * gapX
          const y = hMax + 2 + ((i + 1) % pots.length) * 4 + 4
          const to = V(x, y, z)
          tl.to(
            p.group.position,
            { x, y, z, duration: 1, ease: 'power2.inOut', immediateRender: false },
            tt,
          )
          tl.to(
            p.group.rotation,
            { x: Math.PI, duration: 1, ease: 'power2.inOut', immediateRender: false },
            tt,
          )
          p.plan.copy(to)
          return to
        })
        tt += 1.2
        const apex = V(cx, Math.max(...tops.map((v) => v.y)) + 12, z)
        ropeTop = apex
        ropeCount = pots.length
        let end = tt
        tops.forEach((top, i) => {
          pulseMark(root, top, UP, COL.hole, end, end + 1)
          // tali masuk lewat lubang alas sampai keluar di bawah, disimpul di sana, lalu ditarik naik
          const low = pots[i].size.h + 1.8
          const state = { down: 0, low }
          const rope = liveRope(
            root,
            () => {
              const path = [
                apex.clone().add(bundleEnd(pots.length, i)),
                top.clone(),
                top.clone().add(V(0, -state.low, 0)),
              ]
              return { path, show: Math.max(0.01, state.down * 2) }
            },
            END_A,
          )
          const q = watched(state, rope.draw)
          rope.mesh.visible = false
          const rate = i ? 0.32 : 1
          tl.set(rope.mesh, { visible: true }, end + 0.4)
          tween(q, { down: 1 }, end + 0.4, i ? 0.8 : 1.8)
          if (!i)
            addTag(k, 'Push a string down through the hole in the base', root, V(), 'tie', {
              from: end,
              to: end + 2.4,
              caption: true,
            })
          end += i ? 1.3 : 2.4
          const at = top.clone().add(V(0, -low, 0))
          if (!i) camAt(at.clone().add(V(0, -0.6, 0)), 6, V(0.1, 0.05, 1), end - 0.6)
          const knot = tieEnd(
            k,
            at,
            V(0, -1, 0),
            stopState(),
            stopPath,
            stopMoves,
            1.6,
            end + 0.3,
            rate,
            i ? 'Tie the same knot on the next string' : undefined,
          )
          end = knot.done
          const up = i ? 0.5 : 1.2
          addTag(k, 'Pull the string up until the knot stops inside the tin', root, V(), 'tie', {
            from: end,
            to: end + up + 0.4,
            caption: true,
          })
          tween(q, { low: 0.5 }, end, up)
          tween(knot.g.position, { y: top.y - 0.5 }, end, up)
          if (!i)
            camTo(
              visibleParts().map((p) => p.id),
              end,
            )
          end += up + (i ? 0 : 0.4)
        })
        addTag(k, 'One string per tin', root, apex, 'tie', { from: end })
        return end + 0.3
      }
      if (pots.length > 1) {
        // susun bergantung (urutan pertama = paling atas), di depan barisan bahan
        const all = planBox(visibleParts().map((p) => p.id))
        const sx = pots.reduce((a, p) => a + p.plan.x, 0) / pots.length
        const sz = all.max.z + Math.max(...pots.map((p) => p.size.w)) + 6
        // cukup longgar untuk simpul di bawah tiap wadah, dan simpul di bawah wadah terakhir
        const gap = Math.max(4.4, Math.min(9, pots[0].size.h * 0.75))
        let y = 3.4
        const moves: Move[] = []
        for (let i = pots.length - 1; i >= 0; i--) {
          moves.push({ p: pots[i], to: V(sx, y, sz), standing: '' })
          y += pots[i].size.h + gap
        }
        tt = doMoves(moves, tt)
      }
      const top = pots[0]
      // selempang drum menjuntai di depan, bukan melengkung di atas
      const drop = !!(s.params as any).turun
      const apex = drop
        ? V(top.plan.x, top.plan.y + 0.3, top.plan.z + top.size.d / 2 + 4)
        : V(top.plan.x, top.plan.y + topY(top) + 11, top.plan.z)
      ropeTop = apex
      ropeCount = 1
      const ropeHoles = (p: Part) => {
        const small = p.holes.filter((h) => !h.floor && h.dia <= 1.2)
        const last = Math.max(...small.map((h) => h.step))
        return small.filter((h) => h.step === last)
      }
      const strands = Math.max(1, ...pots.map((p) => ropeHoles(p).length))
      // tanpa simpul gantung di langkah berikutnya, talinya satu pegangan melengkung
      const next = recipe?.steps[k + 1]
      const loopNext =
        next?.aksi === 'ikat' && next.ikat?.every((q) => q.on.every((id) => get(id)?.isRope))
      const arch = strands === 2 && pots.length === 1 && !loopNext
      if (loopNext) ropeCount = strands
      // tali paling kiri masuk simpul di sisi kiri juga, jadi tidak ada yang bersilangan
      const rank = Array.from({ length: strands }, (_, j) => j).sort((a, b) => {
        const x = (j: number) => ropeHoles(top)[j]?.pos.x ?? 0
        return x(a) - x(b)
      })
      const knotAt = (j: number) =>
        loopNext ? apex.clone().add(bundleEnd(strands, rank.indexOf(j))) : apex.clone()
      if (pots.length > 1) return threadTiers(k, pots, ropeHoles, strands, knotAt, tt)
      let end = tt
      for (let j = 0; j < strands; j++) {
        const pts: THREE.Vector3[] = []
        for (let i = pots.length - 1; i >= 0; i--) {
          const p = pots[i]
          const hs = ropeHoles(p)
          const h = hs[j] ?? hs[0] ?? { pos: V(p.size.w / 2, p.size.h - 1.5, 0), n: V(1, 0, 0) }
          const side = Math.abs(h.n.y) < 0.5
          const w = h.pos
            .clone()
            .add(p.plan)
            .addScaledVector(h.n, side ? 0.45 : 0)
          if (i === pots.length - 1) {
            // ujung tali: di dalam wadah (satu wadah) atau turun ke simpul di dasar wadah terbawah
            if (pots.length === 1)
              pts.push(
                h.pos
                  .clone()
                  .add(p.plan)
                  .addScaledVector(h.n, -0.6)
                  .add(side ? V() : V(0, -0.6, 0)),
              )
            else pts.push(V(w.x, p.plan.y + 0.5, w.z))
          }
          pts.push(w)
          if (i === 0 && side && !drop) pts.push(V(w.x, p.plan.y + topY(p) + 1.2, w.z))
        }
        if (arch) {
          const foot = pts[pts.length - 1].clone()
          const c = V(top.plan.x, foot.y, top.plan.z)
          const arm = foot.clone().sub(c)
          for (let i = 1; i < 24; i++) {
            const a = (i / 24) * (Math.PI / 2)
            pts.push(
              c
                .clone()
                .addScaledVector(arm, Math.cos(a))
                .add(
                  drop
                    ? V(0, (apex.y - foot.y) * Math.sin(a) ** 1.5, (apex.z - c.z) * Math.sin(a))
                    : V(0, (apex.y - foot.y) * Math.sin(a), 0),
                ),
            )
          }
        }
        pts.push(knotAt(j))
        // tumbuh dari atas: tali turun lalu masuk ke lubang, ujungnya berakhir di dalam
        pts.reverse()
        const tube = ropeTube(pts)
        root.add(tube.mesh)
        const dur = 1.4 + pots.length * 1.1
        const t0 = tt + 0.9 + j * (dur + 0.3)
        tl.to(
          tube.p,
          { t: 1, duration: dur, ease: 'power1.inOut', onUpdate: tube.apply, immediateRender: false },
          t0,
        )
        ropeTipRider(root, tube.curve, t0, dur)
        end = t0 + dur
      }
      // tandai setiap lubang dulu, supaya jelas tali masuk ke mana
      let first = true
      for (const p of pots)
        for (const h of ropeHoles(p)) {
          const w = h.pos.clone().add(p.plan)
          pulseMark(root, w, h.n, COL.hole, tt, end + 0.2)
          if (first)
            addTag(
              k,
              'Push the rope in through each hole',
              root,
              w,
              'tie',
              pots.length > 1 ? {} : { from: tt, to: end },
            )
          first = false
        }
      if (first) addTag(k, 'Thread the rope through the holes', root, apex, 'tie')
      if (pots.length > 1 || first) return end + 0.2
      end += 0.2 + stopKnots(k, pots[0], ropeHoles(pots[0]), end + 0.2)
      if (!drop) return end
      // tutup kaleng jadi kulit drumnya
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(top.size.w / 2 + 0.12, top.size.w / 2 + 0.12, 0.9, 64),
      )
      dual(
        lid,
        top.clay,
        new THREE.MeshStandardMaterial({ map: TEX.tin, metalness: 0.9, roughness: 0.36 }),
      )
      const y = topY(top) - 0.2
      lid.position.y = y + 9
      lid.visible = false
      lid.castShadow = true
      top.group.add(lid)
      tl.set(lid, { visible: true }, end + 0.6)
      tween(lid.position, { y }, end + 0.6, 1.2)
      addTag(k, 'Press the lid back on: it is the drum skin', root, V(), 'tie', {
        from: end + 0.4,
        to: end + 2.6,
        caption: true,
      })
      return end + 2.6
    },

    gabung(s, k, t) {
      const plan = planPasang(s)
      if (!plan) return t
      if (plan.posisi === 'rapat')
        addTag(
          k,
          (s.params as any).jarak
            ? 'Leave a gap between them'
            : `Pack ${plan.moves.length} pieces tightly`,
          root,
          plan.moves[0].to.clone().add(V(0, plan.moves[0].p.size.h + 1, 0)),
          'fold',
        )
      else if (plan.hostIds.length)
        addTag(
          k,
          'Place here',
          root,
          planBox(plan.hostIds).getCenter(V()).setY(planBox(plan.hostIds).max.y),
          'fold',
        )
      return doMoves(plan.moves, t)
    },

    isi(s, k, t) {
      const pr = s.params as any
      const txt = String(pr.dengan ?? '').toLowerCase()
      // kata kunci Indonesia dan Inggris; urutan penting ("lilin cair" / "melted wax" bukan air)
      const kind = /tea ?light/.test(txt)
        ? 'teh'
        : /fairy|\blights?\b|\bled\b/.test(txt)
          ? 'lampu'
          : /cutlery|spoon|fork|utensil|sendok|garpu/.test(txt)
            ? 'alat'
            : /kerikil|batu|gravel|pebble|stone/.test(txt)
              ? 'kerikil'
              : /pasir|sand/.test(txt)
                ? 'pasir'
                : /tanah|soil/.test(txt)
                  ? 'tanah'
                  : /lilin|wax|candle/.test(txt)
                    ? 'lilin'
                    : /\bair\b|\bwater\b/.test(txt)
                      ? 'air'
                      : /pensil|alat tulis|pulpen|pencil|\bpens?\b|stationery/.test(txt)
                        ? 'pensil'
                        : /biji|pakan|seed|birdseed/.test(txt)
                          ? 'biji'
                          : /plastik|kresek|plastic|bag/.test(txt)
                            ? 'plastik'
                            : 'lain'
      let end = t
      s.target.forEach((id, i) => {
        const p = get(id)
        if (!p) return
        const t0 = t + i * 0.35
        const h = p.size.h
        const y0 = p.fill
        if (kind === 'lampu') {
          const { rTop, box } = innerLayer(p, y0, y0 + 0.1)
          const R = box ? Math.min(...box) / 2 : rTop
          const { g, bulbs } = makeLights(R, y0, Math.min(h - 0.6, h * ((pr.penuh as number) ?? 0.7)))
          p.group.add(g)
          const glow = new THREE.PointLight('#ffb862', 0, 55, 2)
          glow.position.y = (y0 + Math.min(h - 0.6, h * ((pr.penuh as number) ?? 0.7))) / 2
          glow.position.y += g.position.y
          p.group.add(glow)
          const halo = makeHalo(R * 5, '#ffb862')
          halo.position.copy(glow.position)
          g.add(halo)
          glows.push({
            light: glow,
            power: 1500,
            halo,
            bulbs: bulbs.map((b) => b.material as THREE.Material),
          })
          g.visible = false
          tl.set(g, { visible: true }, t0)
          // lampu menyala bergantian dari bawah ke atas, lalu tetap menyala
          bulbs.forEach((b, j) =>
            tl.to(
              b.material,
              { emissiveIntensity: 1.1, duration: 0.25, ease: 'sine.out', immediateRender: false },
              t0 + 0.4 + (j / bulbs.length) * 1.4,
            ),
          )
          if (i === 0) addTag(k, 'Add the lights', p.group, V(0, h * 0.6, 0), 'fill')
          end = Math.max(end, t0 + 2.2)
          return
        }
        if (kind === 'teh') {
          const { g, flame } = makeTeaLight()
          g.position.y = y0
          p.group.add(g)
          const fromY = y0 + h + 8
          g.position.y = fromY
          g.visible = false
          tl.set(g, { visible: true }, t0)
          tl.to(g.position, { y: y0, duration: 0.9, ease: 'power2.inOut', immediateRender: false }, t0)
          flame.visible = false
          tl.set(flame, { visible: true }, t0 + 1.1)
          const glow = new THREE.PointLight('#ff9a3c', 0, 45, 2)
          glow.position.y = y0 + 3
          p.group.add(glow)
          const halo = makeHalo(9, '#ff9a3c')
          halo.position.y = 2.4
          g.add(halo)
          glows.push({ light: glow, power: 900, halo, bulbs: [] })
          if (i === 0) addTag(k, 'Place a tea light', p.group, V(0, y0 + 2, 0), 'fill')
          end = Math.max(end, t0 + 1.5)
          return
        }
        if (kind === 'pensil' || kind === 'alat') {
          const { rTop } = innerLayer(p, y0, y0 + 0.1)
          const pen = kind === 'alat' ? makeCutlery(rTop, h) : makePencils(rTop, h)
          pen.position.y = y0
          p.group.add(pen)
          pen.children.forEach((c, j) => {
            const fromY = c.position.y + h + 12
            const toY = c.position.y
            c.position.y = fromY
            c.visible = false
            tl.set(c, { visible: true }, t0 + j * 0.15)
            tl.to(
              c.position,
              { y: toY, duration: 0.45, ease: 'power2.in', immediateRender: false },
              t0 + j * 0.15,
            )
          })
          if (i === 0)
            addTag(
              k,
              kind === 'alat' ? 'Add the cutlery' : 'Add your pencils',
              p.group,
              V(0, h, 0),
              'fill',
            )
          end = Math.max(end, t0 + 1.4)
          return
        }
        const frac = pr.penuh as number | undefined
        const y1 = Math.min(
          h - 0.4,
          {
            kerikil: y0 + 2,
            pasir: frac ? h * frac : y0 + 3,
            tanah: Math.max(y0 + 2, h * (frac ?? 0.8)),
            air: h * (frac ?? 0.7),
            lilin: h * (frac ?? 0.78),
            biji: h * (frac ?? 0.3),
            plastik: h * (frac ?? 0.93),
            lain: h * (frac ?? 0.5),
          }[kind]!,
        )
        if (y1 <= y0) return
        const { geo, rTop, box } = innerLayer(p, y0, y1)
        const mat = {
          kerikil: new THREE.MeshStandardMaterial({ color: '#77736c', roughness: 0.95 }),
          pasir: new THREE.MeshStandardMaterial({ color: '#fff', map: TEX.sand, roughness: 1 }),
          tanah: new THREE.MeshStandardMaterial({ color: '#fff', map: TEX.soil, roughness: 1 }),
          air: new THREE.MeshStandardMaterial({
            color: '#4f9fd8',
            roughness: 0.05,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
          }),
          lilin: new THREE.MeshStandardMaterial({ color: '#efe5cf', roughness: 0.5 }),
          biji: new THREE.MeshStandardMaterial({ color: '#fff', map: TEX.seeds, roughness: 0.9 }),
          plastik: new THREE.MeshStandardMaterial({ color: '#fff', map: TEX.plastic, roughness: 0.6 }),
          lain: new THREE.MeshStandardMaterial({ color: '#a08a70', roughness: 0.9 }),
        }[kind]
        const layer = new THREE.Mesh(geo, mat)
        layer.position.y = y0
        layer.scale.y = 0.001
        layer.receiveShadow = true
        p.group.add(layer)
        if (kind === 'kerikil') {
          for (let j = 0; j < 26; j++) {
            const r = 0.3 + rand() * 0.35
            const peb = new THREE.Mesh(
              new THREE.IcosahedronGeometry(r, 1),
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#8a857c').offsetHSL(0, 0, (rand() - 0.5) * 0.25),
                roughness: 0.9,
              }),
            )
            const a = rand() * Math.PI * 2,
              rr = Math.sqrt(rand()) * (box ? 1 : rTop - r - 0.2)
            peb.position.set(
              box ? (rand() - 0.5) * (box[0] - 1) : Math.cos(a) * rr,
              y1 - y0,
              box ? (rand() - 0.5) * (box[1] - 1) : Math.sin(a) * rr,
            )
            peb.scale.y = 0.7
            layer.add(peb)
          }
        }
        // tersembunyi sampai langkah isi dimulai (kalau tidak, terlihat sebagai piringan gepeng di dasar)
        layer.visible = false
        tl.set(layer, { visible: true }, t0)
        tl.to(layer.scale, { y: 1, duration: 1.1, ease: 'power2.out', immediateRender: false }, t0)
        end = Math.max(end, t0 + 1.2)
        if (kind === 'tanah' && /tanam|bibit|plant|seedling|succulent/.test(txt)) {
          const inner = box
            ? Math.min(...box) / 2
            : Math.min(rTop, p.mat.shape === 'lathe' ? radiusAt(p, p.size.h) * 0.94 : rTop)
          const plant = new THREE.Group()
          const rosette = makePlant(Math.max(1.2, inner * 0.72))
          plant.add(rosette)
          // sukulen (terarium) tetap roset; tanaman lain memakai daun sirih gading di mode realistis
          if (!/succulent/.test(txt)) {
            // wadah berleher sempit yang belum dipotong: tanaman tetap di dalam
            const shut = inner < rTop * 0.7
            const leafy = shut
              ? makePothos(rTop * 0.6, 0)
              : makePothos(Math.max(1.4, inner), Math.max(0, topY(p) - y1))
            if (!shut) p.crown = Math.max(1.4, inner) * 1.8
            rosette.userData.only = 'clay'
            leafy.userData.only = 'real'
            plant.add(leafy)
          }
          plant.position.y = y1
          p.group.add(plant)
          grow(plant, t0 + 1.1)
          end = Math.max(end, t0 + 1.8)
        }
        if (kind === 'lilin') {
          const wick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6),
            new THREE.MeshStandardMaterial({ color: '#2b2b2b' }),
          )
          wick.position.y = y1 + 0.3
          p.group.add(wick)
          popIn(wick, t0 + 1.1)
        }
        if (i === 0) addTag(k, `Fill with ${pr.dengan}`, p.group, V(0, y1, 0), 'fill')
        p.fill = y1
      })
      return end
    },

    cat(s, k, t) {
      const c = warnaDari((s.params as any).warna)
      let tt = t
      s.target.forEach((id) => {
        const p = get(id)
        if (!p) return
        // kuas menyapu bolak-balik di permukaan yang paling lebar, warna berubah mengikuti
        let zz: THREE.Vector3[], out: THREE.Vector3
        if (p.mat.shape === 'sheet') {
          zz = Array.from({ length: 6 }, (_, j) =>
            V((j / 5 - 0.5) * p.size.w * 0.7, p.size.h + 0.3, (j % 2 ? 0.35 : -0.35) * p.size.d),
          )
          out = V(0, 1, 0.3)
        } else {
          const r = round(p) ? radiusAt(p, p.size.h * 0.5) : 0
          const front = (round(p) ? r : p.size.d / 2) + 0.35
          const ww = round(p) ? r * 1.3 : p.size.w * 0.7
          zz = Array.from({ length: 6 }, (_, j) =>
            V((j / 5 - 0.5) * ww, (j % 2 ? 0.85 : 0.15) * p.size.h, front),
          )
          out = V(0, 0.4, 1)
        }
        runTool(makeBrush(), p.group, polyCurve(zz), () => out, tt + 0.2, 1.4, 0.5)
        const sp = s.params as any
        if (sp.pola) {
          decorate(p, sp, tt + 0.2)
          addTag(k, HIAS_TAG[sp.pola as Pola] ?? 'Decorate', p.group, zz[1], 'paint')
          tt += 1.8
          return
        }
        for (const m of [p.clay, p.real])
          tl.to(m.color, { r: c.r, g: c.g, b: c.b, duration: 1.4, immediateRender: false }, tt + 0.2)
        // logam yang dicat tidak lagi mengkilap seperti logam
        if (p.real.metalness > 0.5)
          tl.to(
            p.real,
            { metalness: 0.05, roughness: 0.55, duration: 1.4, immediateRender: false },
            tt + 0.2,
          )
        // cat menutupi cetakan dan serat: tekstur diganti lapisan cat di tengah sapuan
        const bare = p.real.map
        if (bare && bare !== TEX.paint) {
          let cur = 0
          const sw = {
            get v() {
              return cur
            },
            set v(x: number) {
              cur = x
              p.real.map = x > 0.5 ? TEX.paint : bare
            },
          }
          tl.fromTo(
            sw,
            { v: 0 },
            { v: 1, duration: 1.4, ease: 'none', immediateRender: false },
            tt + 0.2,
          )
        }
        addTag(k, `Paint ${(s.params as any).warna ?? ''}`, p.group, zz[1], 'paint')
        tt += 1.8
      })
      return tt
    },
  }

  // ----- memuat resep -----
  let current = -1
  let recipe: Recipe | null = null
  let player: gsap.core.Tween | null = null
  /** `sizes`: ukuran asli bahan milik pengguna per part id, menggantikan varian standar resep. */
  function load(r: Recipe, sizes: Record<string, Ukuran> = {}) {
    recipe = r
    glows = []
    night.v = 0
    applyNight()
    intro?.kill()
    intro = null
    player?.kill()
    player = null
    tl.kill()
    tl = gsap.timeline({ paused: true })
    scene.remove(root)
    root = new THREE.Group()
    scene.add(root)
    parts = new Map()
    tags = []
    ropeTop = null
    seed = 7

    const folded = new Set(r.steps.filter((s) => s.aksi === 'lipat').flatMap((s) => s.target))
    let x = 0
    for (const pd of r.parts) {
      const p = makePart(pd.id, pd.bahan, pd.ukuran, folded.has(pd.id), sizes[pd.id])
      p.plan.set(x + p.size.w / 2, 0, 0)
      x += p.size.w + 6
      parts.set(p.id, p)
    }
    const off = x / 2 - 3
    parts.forEach((p) => {
      p.plan.x -= off
      p.group.position.copy(p.plan)
    })
    const startBox = planBox([...parts.keys()])

    labels = [0]
    // tali yang sudah terpakai tetap dihitung supaya gantungan di atas ikut terlihat kamera
    const all = () => [...parts.values()].filter((p) => !p.hidden || p.isRope).map((p) => p.id)
    camTo(all(), 0)
    tl.set({}, {}, 1.2)
    r.steps.forEach((s, k) => {
      const start = tl.duration()
      const end = ANIM[s.aksi]?.(s, k, start + 1) ?? start + 1
      // kamera diarahkan ke sisi tempat aksi terjadi
      const bias = V()
      const add = (pid: string, aid: string) => {
        const p = get(pid)
        const a = p?.mat.anchors.find((x) => x.id === aid)
        if (p && a && !p.standing && Math.abs(a.normal[1]) < 0.5 && !round(p)) bias.add(V(...a.normal))
      }
      for (const g of s.lem ?? []) add(g.on, g.anchor)
      const anc = (s.params as any).anchor
      if (s.aksi === 'lubangi' && anc)
        (Array.isArray(anc) ? anc : [anc]).forEach((a: string) => add(s.target[0], a))
      if (s.pasang && /sisi_|depan|belakang/.test(s.pasang.posisi)) {
        const n = {
          sisi_kiri: V(-1, 0, 0),
          sisi_kanan: V(1, 0, 0),
          depan: V(0, 0, 1),
          belakang: V(0, 0, -1),
        }[s.pasang.posisi as 'depan']
        if (n) bias.add(n)
      }
      // tali yang sudah dipakai tetap ikut, supaya titik gantung (ropeTop) masuk bingkai kamera
      const ids = s.target
        .filter((id) => !get(id)?.hidden || get(id)?.isRope)
        .concat(s.lem?.map((g) => g.on) ?? [])
        .concat(s.ikat?.flatMap((q) => q.on) ?? [])
      if (s.pasang?.ke) ids.push(...(Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]))
      camTo(ids.length ? ids : all(), start, bias)
      tl.set({}, {}, Math.max(end, start + 1.5) + 0.5)
      labels.push(tl.duration())
    })
    {
      const end = planBox([...parts.values()].filter((p) => !p.isRope && !p.hidden).map((p) => p.id))
      fitGrid(end.isEmpty() ? startBox : end)
    }
    camTo(all(), tl.duration())
    // hasil akhir: benda yang dipakai bersama produknya (tisu, ponsel, koin, ...)
    const t0 = tl.duration()
    if (glows.length)
      // setter, bukan onUpdate: timeline digeser dengan callback dimatikan
      tl.fromTo(
        {
          get v() {
            return night.v
          },
          set v(x: number) {
            night.v = x
            applyNight()
          },
        },
        { v: 0 },
        { v: 1, duration: 1.8, ease: 'sine.inOut', immediateRender: false },
        t0 + 0.2,
      )
    const prop = USE[r.id]?.prop
    const endProp = prop ? addProp(r, prop, t0 + 0.5) : t0
    tl.set({}, {}, Math.max(t0 + (glows.length ? 2.2 : 1.2), endProp + 0.6))
    labels.push(tl.duration())
    tl.seek(tl.duration())
    tl.seek(0)
    tl.pause()
    root.traverse((o) => {
      if (o.userData.only) o.visible = o.userData.only === shading
    })
    applyLook()
  }

  function goStep(k: number, play = true) {
    current = k
    player?.kill()
    player = null
    const from = labels[k],
      to = labels[k + 1]
    if (play) {
      tl.seek(from)
      player = tl.tweenFromTo(from, to)
    } else tl.seek(to)
  }
  /** Dekatkan (f > 1) atau jauhkan (f < 1) kamera dari titik fokus. */
  function zoom(f: number) {
    camera.position
      .sub(controls.target)
      .multiplyScalar(1 / f)
      .add(controls.target)
  }
  /** Putar kamera mengelilingi titik fokus: `a` ke samping, `rise` ke atas (radian). */
  function orbit(a = Math.PI / 4, rise = 0) {
    const at = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    at.theta += a
    at.phi = THREE.MathUtils.clamp(at.phi - rise, 0.05, Math.PI - 0.05)
    camera.position.setFromSpherical(at).add(controls.target)
  }
  /** Kembalikan kamera ke sudut pandang langkah yang sedang aktif. */
  function resetView() {
    const t = tl.time()
    tl.seek(0)
    tl.seek(t)
  }
  /** Lompat ke posisi tertentu: langkah k, f = 0..1 di dalam langkah itu. */
  function seek(k: number, f: number) {
    current = k
    player?.kill()
    player = null
    const from = labels[k],
      to = labels[k + 1] ?? from
    tl.seek(from + (to - from) * Math.min(1, Math.max(0, f)))
  }
  // ----- gaya tampilan -----
  let look: LookName = 'studio'
  const hemiLight = scene.children.find((o: any) => o.isHemisphereLight) as THREE.HemisphereLight
  const base = { sun: sun.intensity, hemi: hemiLight.intensity }
  // mode malam di hasil akhir lampu/lilin: ruangan meredup, cahaya lampu menerangi sekitarnya
  const night = { v: 0 }
  let glows: { light: THREE.PointLight; power: number; halo: THREE.Sprite; bulbs: THREE.Material[] }[] =
    []
  function applyNight() {
    const L = LOOKS[look],
      v = night.v
    sun.intensity = base.sun * L.sun * (1 - 0.92 * v)
    hemiLight.intensity = base.hemi * L.hemi * (1 - 0.82 * v)
    scene.backgroundIntensity = 1 - 0.9 * v
    scene.environmentIntensity = L.env * (1 - 0.94 * v)
    grid.material.opacity = 0.45 * (1 - 0.8 * v)
    GU.uLift.value = L.lift * (1 - v) - 0.06 * v
    glows.forEach((g) => {
      g.light.intensity = v * g.power
      ;(g.halo.material as THREE.SpriteMaterial).opacity = v * 0.9
      g.bulbs.forEach((m: any) => (m.emissiveIntensity = 1.1 + 2.4 * v))
    })
  }
  let haloTex: THREE.Texture | null = null
  /** Pendar lembut di sekitar sumber cahaya (tampak seperti cahaya yang menyebar di ruangan gelap). */
  function makeHalo(size: number, color: string) {
    haloTex ??= canvasTex(128, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
      r.addColorStop(0, 'rgba(255,255,255,1)')
      r.addColorStop(0.25, 'rgba(255,255,255,.45)')
      r.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = r
      g.fillRect(0, 0, s, s)
    })
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex,
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    sp.scale.setScalar(size)
    return sp
  }
  let hulls: { hull: THREE.Mesh; src: THREE.Mesh }[] = []
  const inkMat = (src: any, w: number) => {
    const m = new THREE.MeshBasicMaterial({
      color: '#2f2a24',
      side: THREE.BackSide,
      clippingPlanes: src.clippingPlanes,
      transparent: true,
    })
    m.onBeforeCompile = (sh: any) => {
      Object.assign(sh.uniforms, GU)
      sh.vertexShader = sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize(normal) * ${w.toFixed(3)};`,
      )
    }
    return m
  }
  function applyLook() {
    const L = LOOKS[look]
    GU.uSat.value = L.sat
    GU.uWarm.value = L.warm
    GU.uLift.value = L.lift
    GU.uCon.value = L.con
    GU.uInk.value = L.ink ? 1 : 0
    renderer.toneMappingExposure = L.exp
    applyNight()
    const mats = (o: any) => [
      ...(Array.isArray(o.material) ? o.material : [o.material]),
      ...(o.userData.mats ? [o.userData.mats.clay, o.userData.mats.real] : []),
    ]
    root.traverse((o: any) => o.isMesh && !o.userData.ink && mats(o).forEach(graded))
    hulls.forEach(({ hull }) => hull.parent?.remove(hull))
    hulls = []
    if (!L.ink) return
    const src: THREE.Mesh[] = []
    root.traverse((o: any) => {
      if (o.isMesh && !o.userData.ink && o.geometry?.attributes?.normal && o.castShadow) src.push(o)
    })
    for (const s of src) {
      s.geometry.computeBoundingSphere()
      const r = s.geometry.boundingSphere?.radius ?? 1
      const hull = new THREE.Mesh(s.geometry, inkMat(s.material, Math.min(L.ink, r * 0.04)))
      hull.userData.ink = true
      hull.raycast = () => {}
      s.add(hull)
      hulls.push({ hull, src: s })
    }
  }
  function syncInk() {
    for (const { hull, src } of hulls) {
      const m = src.material as THREE.Material & { opacity: number }
      const im = hull.material as THREE.MeshBasicMaterial
      im.visible = m.visible !== false && (!m.transparent || m.opacity > 0.6)
      im.opacity = m.transparent ? Math.min(1, m.opacity * 1.4) : 1
    }
  }
  /**
   * Tampilan model: "clay" abu-abu polos seperti editor 3D, "real" bahan realistis dengan latar
   * dan cahaya yang sama dengan Bottle planter.
   */
  let view: View = 'clay'
  function setShading(v: View) {
    view = v
    shading = v
    look = v === 'clay' ? 'blender' : 'studio'
    root.traverse((o: any) => {
      if (o.userData.mats) o.material = o.userData.mats[v]
      if (o.userData.only) o.visible = o.userData.only === v
    })
    applyLook()
    const real = v === 'real'
    // cahaya dari kiri seperti Bottle planter, jadi bayangannya jatuh ke kanan dan terlihat
    if (real) sun.position.set(-62, 84, 44)
    else sun.position.set(40, 90, 60)
    sun.color.set(real ? '#fff1cf' : THEME.light.sun)
    const shade = floor.material as THREE.ShadowMaterial
    shade.color.set(real ? '#1d3009' : THEME.shadow.color)
    shade.opacity = real ? 0.36 : THEME.shadow.opacity
    clayEnv.forEach((o) => (o.visible = !real))
    grid.visible = false
    if (real) setStage(stage)
    else scene.background = CLAY_BG
  }

  /** Bingkai kamera gambar kartu galeri: dibingkai menurut tinggi, jadi sama di kotak selebar apa pun. */
  function heroFrame(step = false) {
    // bingkai hanya bagian yang benar-benar terlihat (potongan yang dibuang sudah transparan)
    const box = new THREE.Box3()
    root.updateMatrixWorld(true)
    root.traverseVisible((o: any) => {
      if (!o.isMesh && !o.isLine) return
      const ms = Array.isArray(o.material) ? o.material : [o.material]
      if (ms.every((m: any) => m.visible === false || (m.transparent && m.opacity < 0.05))) return
      if (!step) {
        box.expandByObject(o)
        return
      }
      const p = [...parts.values()].find((q) => q.mesh === o)
      // gulungan tali yang menunggu di samping boleh keluar bingkai supaya bendanya cukup besar
      if (p?.isRope) return
      // bagian di atas garis potong mendatar tidak terlihat lagi, jadi tidak ikut dibingkai
      const b = new THREE.Box3().setFromObject(o)
      if (p?.cut.on) {
        tmp.set(p.cut.n, p.cut.c).applyMatrix4(p.group.matrixWorld)
        if (tmp.normal.y < -0.99) b.max.y = Math.min(b.max.y, tmp.constant)
      }
      if (b.max.y > b.min.y) box.union(b)
    })
    if (box.isEmpty()) visibleParts().forEach((p) => box.expandByObject(p.group))
    const c = box.getCenter(V()),
      size = box.getSize(V())
    const r = Math.max(size.length() / 2, 4)
    const dist =
      (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * (shading === 'real' ? 0.98 : 1.08)
    // agak dari atas supaya bukaan, tutup dan isi bendanya terlihat
    const dir = V(0.7, 0.8, 1.25).normalize()
    camera.position.copy(c).addScaledVector(dir, dist)
    camera.lookAt(c)
    // realistis: ukur tampilan bendanya, lalu geser dan dekatkan supaya pas dan terpusat di kotak persegi
    if (shading === 'real' || step)
      for (let pass = 0, d = dist; pass < 4; pass++) {
        camera.updateMatrixWorld()
        const lo = V(9, 9, 9),
          hi = V(-9, -9, -9)
        for (let i = 0; i < 8; i++) {
          const q = V(
            i & 1 ? box.max.x : box.min.x,
            i & 2 ? box.max.y : box.min.y,
            i & 4 ? box.max.z : box.min.z,
          )
          q.project(camera).setX(q.x * camera.aspect)
          lo.min(q)
          hi.max(q)
        }
        const half = d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const right = V().setFromMatrixColumn(camera.matrixWorld, 0),
          up = V().setFromMatrixColumn(camera.matrixWorld, 1)
        c.addScaledVector(right, ((lo.x + hi.x) / 2) * half).addScaledVector(
          up,
          ((lo.y + hi.y) / 2) * half,
        )
        // gambar langkah boleh memakai lebar penuh; kartu galeri selalu menurut kotak persegi
        d *= Math.max((hi.x - lo.x) / (step ? camera.aspect : 1), hi.y - lo.y) / 2 / (step ? 0.76 : 0.8)
        camera.position.copy(c).addScaledVector(dir, d)
        camera.lookAt(c)
      }
    controls.target.copy(c)
  }

  // ----- render loop -----
  const tmp = new THREE.Plane()
  let onRules: (rules: Rule[]) => void = () => {}
  let onFrame: (tags: { tag: Tag; x: number; y: number; vis: boolean }[]) => void = () => {}
  let raf = 0
  function frame() {
    raf = requestAnimationFrame(frame)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (
      canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(h * renderer.getPixelRatio()) ||
      // kanvas bisa sudah berukuran benar dari engine sebelumnya
      Math.abs(camera.aspect - w / h) > 1e-3
    ) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      fitBackdrop()
      wake()
    }
    // tween apa pun yang berjalan (timeline langkah, kamera, intro kartu) membuat viewer tetap merender
    if (gsap.globalTimeline.getChildren(true, true, true).some((t) => t.isActive())) wake(300)
    controls.update()
    if (performance.now() > awakeUntil) return
    scene.updateMatrixWorld()
    parts.forEach((p) => {
      tmp.set(p.cut.n, p.cut.on ? p.cut.c : 1e4).applyMatrix4(p.group.matrixWorld)
      p.cut.world.copy(tmp)
      p.group.traverse((o) => {
        const c = o.userData.clip
        if (c) c.plane.set(c.n, c.c).applyMatrix4(o.matrixWorld)
      })
    })
    syncInk()
    renderer.render(scene, camera)
    onRules(measure())
    const t = tl.time()
    onFrame(
      tags.map((tag) => {
        const p = tag.obj.getWorldPosition(V()).project(camera)
        const vis =
          tag.step === current &&
          t > (tag.from ?? labels[tag.step] + 0.8) &&
          t <= (tag.to ?? Infinity) &&
          (tag.caption || p.z < 1)
        return { tag, x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, vis }
      }),
    )
  }
  // ---------- transisi foto → model 3D ----------
  let intro: gsap.core.Timeline | null = null
  /** ukuran asli bahan yang sedang tampil */
  let shown: Ukuran | null = null
  frame()

  const PARTICLE_VS = `
    attribute vec3 aEnd; attribute vec3 aColor; attribute float aDelay; attribute vec3 aSwirl;
    uniform float uT; uniform float uSize; uniform vec3 uClay;
    varying vec3 vColor; varying float vE;
    void main() {
      float t = clamp((uT - aDelay) / 0.55, 0.0, 1.0);
      float e = t * t * (3.0 - 2.0 * t);
      vec3 p = mix(position, aEnd, e) + aSwirl * sin(e * 3.14159);
      vColor = mix(aColor, uClay, smoothstep(0.8, 1.0, e));
      vE = e;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = uSize * (1.0 - 0.35 * sin(e * 3.14159)) / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`
  const PARTICLE_FS = `
    uniform float uFade; varying vec3 vColor; varying float vE;
    void main() {
      vec2 d = gl_PointCoord - 0.5;
      float r = dot(d, d);
      if (r > 0.25) discard;
      gl_FragColor = vec4(vColor, uFade * (1.0 - smoothstep(0.16, 0.25, r)));
      #include <colorspace_fragment>
    }`
  function loadImage(src: string) {
    return new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = rej
      img.src = src
    })
  }
  /** Urutkan titik ke pita baris lalu kolom, supaya bagian atas foto mendarat di bagian atas model. */
  function bandOrder(xy: [number, number][], bands: number) {
    const idx = xy.map((_, i) => i).sort((a, b) => xy[b][1] - xy[a][1])
    const per = Math.ceil(idx.length / bands)
    const out: number[] = []
    for (let b = 0; b < bands; b++)
      out.push(...idx.slice(b * per, (b + 1) * per).sort((i, j) => xy[i][0] - xy[j][0]))
    return out
  }
  /**
   * Tampilkan satu bahan dengan ukuran milik pengguna. Kalau ada foto, foto itu pecah menjadi
   * partikel berwarna yang terbang menempel ke permukaan model, lalu modelnya muncul.
   */
  async function materialize(
    matId: MaterialId,
    size: Ukuran,
    photo?: string,
    /** tempelkan foto ke modelnya, atau bentuk model dari siluet foto */
    skin?: { photo: string; look: Look },
    /** warna utama benda di foto, untuk bahan polos yang tidak ditempeli foto */
    tint?: string,
    /** pertahankan arah pandang yang sedang dipakai */
    keep = false,
  ) {
    player?.kill()
    player = null
    intro?.kill()
    intro = null
    shown = size
    tl.kill()
    tl = gsap.timeline({ paused: true })
    scene.remove(root)
    root = new THREE.Group()
    scene.add(root)
    parts = new Map()
    tags = []
    labels = [0]
    const mat = MATERIAL_BY_ID[matId] as Material
    const p = makePart('bahan', matId, Object.keys(mat.ukuran)[0], !!size.terbuka, size)
    parts.set(p.id, p)
    if (p.isRope) p.group.position.y = 0
    let tone: THREE.Color | null = null
    if (tint && !skin && !p.real.map) {
      p.real.color.set(tint)
      tone = p.real.color.clone()
    }
    if (skin) {
      p.group.visible = false
      const face = await loadImage(skin.photo).catch(() => null)
      if (parts.get('bahan') !== p) return
      p.group.visible = true
      if (face) {
        const made = photoModel(face, skin.look, size, p.roundNow ? p.mesh.geometry : undefined)
        p.group.clear()
        p.group.add(dual(made.mesh, made.material, made.material))
        if (made.extra) p.group.add(dual(made.extra, made.extra.material, made.extra.material))
        // sisi yang difoto menghadap kamera
        p.group.rotation.y = Math.atan2(camDir.x, camDir.z) + (skin.look.pose?.yaw ?? -0.25)
        tone = made.color
      }
    }
    const box = new THREE.Box3().setFromObject(p.group)
    const c = box.getCenter(V())
    const r = Math.max(box.getSize(V()).length() / 2, 6)
    const dir = keep ? camera.position.clone().sub(controls.target).normalize() : camDir
    const { dist, shift } = room(p, Math.asin(dir.y))
    c.y += shift
    controls.target.copy(c)
    camera.position.copy(c).addScaledVector(dir, dist)
    camera.lookAt(c)
    camera.updateMatrixWorld()
    root.updateMatrixWorld(true)
    if (!photo) return

    const img = await loadImage(photo).catch(() => null)
    if (!img || !parts.has('bahan') || parts.get('bahan') !== p) return
    // titik awal: piksel foto di bidang yang menghadap kamera
    const N = 16000
    const aspect = img.width / img.height
    const cols = Math.round(Math.sqrt(N * aspect)),
      rows = Math.round(N / cols)
    const cv = document.createElement('canvas')
    cv.width = cols
    cv.height = rows
    const g = cv.getContext('2d')!
    g.drawImage(img, 0, 0, cols, rows)
    const px = g.getImageData(0, 0, cols, rows).data
    const viewH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    let H = viewH * 0.78,
      W = H * aspect
    const viewW = viewH * camera.aspect
    if (W > viewW * 0.85) {
      W = viewW * 0.85
      H = W / aspect
    }
    const right = V().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = V().setFromMatrixColumn(camera.matrixWorld, 1)
    // warna latar = rata-rata piksel di tepi foto; piksel yang mirip latar tidak ikut terbang
    const edge = [0, 0, 0]
    let ec = 0
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (x > 1 && x < cols - 2 && y > 1 && y < rows - 2) continue
        const k = (y * cols + x) * 4
        edge[0] += px[k]
        edge[1] += px[k + 1]
        edge[2] += px[k + 2]
        ec++
      }
    const bg = edge.map((v) => v / ec)
    const isBg = (k: number) => Math.hypot(px[k] - bg[0], px[k + 1] - bg[1], px[k + 2] - bg[2]) < 48
    let fg = 0
    for (let k = 0; k < px.length; k += 4) if (!isBg(k)) fg++
    // foto tanpa latar polos (mis. difoto di lantai): pakai semua piksel
    const keepAll = fg < cols * rows * 0.06
    const starts: THREE.Vector3[] = [],
      startXY: [number, number][] = [],
      colors: THREE.Color[] = []
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const u = x / (cols - 1) - 0.5,
          v = 0.5 - y / (rows - 1)
        if (!keepAll && isBg((y * cols + x) * 4)) continue
        starts.push(
          c
            .clone()
            .addScaledVector(right, u * W)
            .addScaledVector(up, v * H),
        )
        startXY.push([u, v])
        const k = (y * cols + x) * 4
        colors.push(
          new THREE.Color().setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace),
        )
      }
    const n = starts.length
    // titik akhir: sampel acak di permukaan model
    const meshes: THREE.Mesh[] = []
    p.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh))
    const areas = meshes.map((m) => {
      const b = new THREE.Box3().setFromObject(m).getSize(V())
      return b.x * b.y + b.y * b.z + b.x * b.z + 1e-3
    })
    const total = areas.reduce((a, b) => a + b, 0)
    const ends: THREE.Vector3[] = []
    meshes.forEach((m, i) => {
      const k = i === meshes.length - 1 ? n - ends.length : Math.round((areas[i] / total) * n)
      const sm = new MeshSurfaceSampler(m).build()
      const tmp = V()
      for (let j = 0; j < k; j++) {
        sm.sample(tmp)
        ends.push(tmp.clone().applyMatrix4(m.matrixWorld))
      }
    })
    const endXY = ends.map((e) => {
      const q = e.clone().project(camera)
      return [q.x, q.y] as [number, number]
    })
    const bands = Math.max(8, Math.round(Math.sqrt(n) / 2))
    const so = bandOrder(startXY, bands),
      eo = bandOrder(endXY, bands)
    const pos = new Float32Array(n * 3),
      end = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      delay = new Float32Array(n),
      swirl = new Float32Array(n * 3)
    const toCam = camera.position.clone().sub(c).normalize()
    for (let i = 0; i < n; i++) {
      const a = so[i],
        b = eo[i]
      starts[a].toArray(pos, i * 3)
      ends[b].toArray(end, i * 3)
      colors[a].toArray(col, i * 3)
      // menyapu dari atas ke bawah foto, dengan sedikit acak supaya tidak kaku
      delay[i] = (0.5 - startXY[a][1]) * 0.35 + rand() * 0.1
      V(rand() - 0.5, rand() * 0.6, rand() - 0.5)
        .multiplyScalar(r * 0.25)
        .addScaledVector(toCam, r * 0.15 * rand())
        .toArray(swirl, i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1))
    geo.setAttribute('aSwirl', new THREE.BufferAttribute(swirl, 3))
    const pxSize = (H / rows) * 1.25 * (canvas.clientHeight / viewH) * dist * renderer.getPixelRatio()
    const um = {
      uT: { value: 0 },
      uFade: { value: 1 },
      uSize: { value: pxSize },
      uClay: {
        value: tone ?? new THREE.Color(shading === 'real' ? (mat.warnaAsli ?? '#cccccc') : '#bdbdbd'),
      },
    }
    const pts = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: um,
        vertexShader: PARTICLE_VS,
        fragmentShader: PARTICLE_FS,
        transparent: true,
        depthWrite: false,
      }),
    )
    pts.frustumCulled = false
    root.add(pts)
    // foto utuh dulu sebentar, lalu baru pecah
    const tex = new THREE.Texture(img)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      // foto tinggi menembus lantai: gambar di depan semuanya supaya tetap utuh
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false }),
    )
    plane.renderOrder = 10
    plane.position.copy(c)
    plane.quaternion.copy(camera.quaternion)
    root.add(plane)
    pts.visible = false
    // model disembunyikan dulu
    const fades: { m: THREE.Material & { opacity: number }; o: number; t: boolean }[] = []
    // panel kardus berbagi material: catat tiap material sekali, sebelum opacity-nya dinolkan
    const seen = new Set<THREE.Material>()
    p.group.traverse((o: any) => {
      if (!o.userData.mats) return
      for (const m of Object.values(o.userData.mats) as any[]) {
        if (seen.has(m)) continue
        seen.add(m)
        fades.push({ m, o: m.opacity, t: m.transparent })
        m.transparent = true
        m.opacity = 0
      }
    })
    // tidak digambar sama sekali sampai titiknya mendarat, supaya tidak memotong foto atau berbayang
    p.group.visible = false
    intro = gsap.timeline()
    intro
      .timeScale(1.4)
      .to({}, { duration: 0.7 })
      .set(pts, { visible: true })
      .to(plane.material, { opacity: 0, duration: 0.35, ease: 'sine.out' })
      .to(um.uT, { value: 1.45, duration: 2.6, ease: 'none' }, '<')
      .add('land', '-=0.7')
      .set(p.group, { visible: true }, 'land')
      .to(um.uFade, { value: 0, duration: 0.7, ease: 'sine.in' }, 'land+=0.2')
    fades.forEach((f) => intro!.to(f.m, { opacity: f.o, duration: 0.8, ease: 'sine.out' }, 'land'))
    await new Promise<void>((res) =>
      intro!.eventCallback('onComplete', () => {
        fades.forEach((f) => (f.m.transparent = f.t))
        root.remove(pts, plane)
        geo.dispose()
        tex.dispose()
        res()
      }),
    )
  }

  /** Kotak bahan dalam ruangnya sendiri. Kardus terbuka diukur badannya, tanpa tutup yang mengembang. */
  function extent(p: NonNullable<ReturnType<typeof parts.get>>) {
    p.group.updateWorldMatrix(true, true)
    const local = p.group.matrixWorld.clone().invert()
    const box = new THREE.Box3()
    p.group.traverse((o) => {
      const { geometry: g } = o as THREE.Mesh
      if (!g) return
      if (!g.boundingBox) g.computeBoundingBox()
      box.union(g.boundingBox!.clone().applyMatrix4(local.clone().multiply(o.matrixWorld)))
    })
    const c = box.getCenter(V()),
      full = box.getSize(V()).multiplyScalar(0.5),
      half = full.clone()
    if (shown?.terbuka && !p.roundNow) {
      half.min(V(shown.w, shown.h, shown.d).multiplyScalar(0.5))
      c.y += half.y - full.y
    }
    const gap = Math.max(half.x, half.y, half.z) * 0.16 + Math.max(full.x - half.x, full.z - half.z)
    return { local, c, half, full, gap }
  }
  /** Jarak kamera supaya benda dan garis ukurannya muat dari samping mana pun, dan pusat bingkainya. */
  function room(p: NonNullable<ReturnType<typeof parts.get>>, tilt: number) {
    const { half, full, gap } = extent(p)
    const { x: X, y: Y, z: Z } = half
    // [ke samping, ke arah kamera, ke atas] dari tengah benda
    const pts: [number, number, number][] = []
    if (p.roundNow) {
      const R = Math.max(X, Z)
      pts.push([R, R + gap, -Y], [R + gap, 0, -Y], [R + gap, 0, Y], [0, R, Y], [0, -R, Y])
    } else
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12)
        for (const [x, z, y] of [
          [X, Z + gap, -Y],
          [X + gap, Z, -Y],
          [full.x, full.z, 2 * full.y - Y],
        ]) {
          const far = Math.hypot(x, z)
          pts.push([far * Math.sin(a), far * Math.cos(a), y])
        }
    const body: typeof pts = []
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12)
      for (const y of [-Y, 2 * full.y - Y]) {
        const far = p.roundNow ? Math.max(X, Z) : Math.hypot(full.x, full.z)
        body.push([far * Math.sin(a), far * Math.cos(a), y])
      }
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1,
      tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    // ruang untuk angka di tepi panel
    const side = tall * camera.aspect * Math.max(0.4, 1 - 108 / w),
      [top, low] = [32, 46].map((px) => tall * Math.max(0.5, 1 - px / h))
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)]
    let best = { dist: Infinity, shift: 0 }
    for (let k = -10; k <= 10; k++) {
      const shift = (k / 10) * Math.max(X, Y, Z)
      let dist = 8
      for (const [x, f, y0] of pts) {
        const y = y0 - shift
        const up = y * cos - f * sin
        dist = Math.max(dist, f * cos + y * sin + Math.max(Math.abs(x) / side, up / top, -up / low))
      }
      // diputar sampai dilihat dari atas pun bendanya tidak terpotong
      for (const [x, f, y] of body)
        dist = Math.max(
          dist,
          f * 0.45 + (y - shift) * 0.89 + Math.abs(x) / tall / camera.aspect,
          f * 0.45 + (y - shift) * 0.89 + Math.abs((y - shift) * 0.45 - f * 0.89) / tall,
        )
      if (dist < best.dist) best = { dist, shift }
    }
    // shift dihitung dari tengah badan benda, sedangkan kamera menghadap tengah seluruhnya
    return { dist: best.dist, shift: best.shift + half.y - full.y }
  }
  /** Garis ukuran bahan yang sedang tampil: selalu di sisi yang menghadap kamera, jadi ikut berpindah saat diputar. */
  function measure(): Rule[] {
    const p = parts.get('bahan')
    // tunggu sampai modelnya mendarat
    if (!p?.group.visible) return []
    camera.updateMatrixWorld()
    const { local, c, half, gap } = extent(p)
    const eye = camera.position.clone().applyMatrix4(local).sub(c)
    const flat = (x: number, y: number, z: number): Spot => {
      const v = V(x, y, z).add(c).applyMatrix4(p.group.matrixWorld).project(camera)
      return [(v.x + 1) / 2, (1 - v.y) / 2]
    }
    const rule = (axis: Rule['axis'], a: number[], b: number[], out: number[]): Rule => {
      const at = (q: number[], k: number) =>
        flat(q[0] + out[0] * k, q[1] + out[1] * k, q[2] + out[2] * k)
      return {
        axis,
        size: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
        line: [at(a, gap), at(b, gap)],
        edge: [at(a, 0), at(b, 0)],
      }
    }
    const { x: X, y: Y, z: Z } = half
    if (p.roundNow) {
      const far = Math.hypot(eye.x, eye.z) || 1,
        f = [eye.x / far, eye.z / far],
        R = Math.max(X, Z),
        side = [f[1] * R, -f[0] * R]
      return [
        rule(
          'x',
          [-side[0], -Y, -side[1]],
          [side[0], -Y, side[1]],
          [f[0] * (1 + R / gap), 0, f[1] * (1 + R / gap)],
        ),
        rule('y', [side[0], -Y, side[1]], [side[0], Y, side[1]], [f[1], 0, -f[0]]),
      ]
    }
    const sx = eye.x < 0 ? -1 : 1,
      sz = eye.z < 0 ? -1 : 1
    // tingginya di rusuk paling kanan di layar
    const right = flat(sx * X, 0, -sz * Z)[0] > flat(-sx * X, 0, sz * Z)[0]
    const [hx, hz] = right ? [sx * X, -sz * Z] : [-sx * X, sz * Z]
    return [
      rule('x', [-X, -Y, sz * Z], [X, -Y, sz * Z], [0, 0, sz]),
      rule('z', [sx * X, -Y, -Z], [sx * X, -Y, Z], [sx, 0, 0]),
      rule('y', [hx, -Y, hz], [hx, Y, hz], right ? [0, 0, -sz] : [-sx, 0, 0]),
    ]
  }

  const api = {
    load,
    measure,
    /** Dipanggil tiap frame dengan garis ukurannya. */
    onRules(fn: typeof onRules) {
      onRules = fn
    },
    materialize,
    goStep,
    seek,
    zoom,
    orbit,
    resetView,
    /** durasi animasi tiap langkah (detik), termasuk langkah "hasil akhir" */
    get durations() {
      return labels.slice(1).map((t, i) => t - labels[i])
    },
    dispose() {
      cancelAnimationFrame(raf)
      intro?.kill()
      player?.kill()
      tl.kill()
      controls.dispose()
      renderer.dispose()
    },
    setShading,
    /** Kamera ke bingkai gambar kartu (dipakai saat transisi dari galeri). */
    hero: () => heroFrame(),
    /** Salin frame saat ini ke kanvas 2D (untuk crossfade saat gaya tampilan berganti). */
    freezeTo(out: HTMLCanvasElement) {
      controls.update()
      syncInk()
      renderer.render(scene, camera)
      out.width = canvas.width
      out.height = canvas.height
      out.getContext('2d')?.drawImage(canvas, 0, 0)
    },
    /** Render satu frame sekarang dan kembalikan gambarnya (untuk pratinjau dan pengecekan). */
    snapshot(type = 'image/jpeg') {
      controls.update()
      renderer.render(scene, camera)
      return canvas.toDataURL(type, 0.85)
    },
    setStage,
    /**
     * Foto produk jadi untuk kartu galeri, kamera dibingkai ke model.
     * Dengan `stepH`, hasilnya gambar kecil langkah yang sedang aktif (px × stepH).
     * Kondisi viewer dikembalikan seperti semula setelahnya.
     */
    portrait(px = 640, v: View = 'real', stepH = 0) {
      const keep = {
        view,
        stage,
        pos: camera.position.clone(),
        target: controls.target.clone(),
        aspect: camera.aspect,
      }
      // kartu galeri selalu dengan latar biasa: mode malam lampu hanya untuk tutorial
      const nightV = night.v
      night.v = 0
      stage = stepH ? 'grid' : 'wall'
      setShading(v)
      const high = stepH || px
      renderer.setSize(px / renderer.getPixelRatio(), high / renderer.getPixelRatio(), false)
      camera.aspect = px / high
      camera.updateProjectionMatrix()
      fitBackdrop()
      heroFrame(!!stepH)
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      parts.forEach((p) => {
        tmp.set(p.cut.n, p.cut.on ? p.cut.c : 1e4).applyMatrix4(p.group.matrixWorld)
        p.cut.world.copy(tmp)
        p.group.traverse((o) => {
          const cl = o.userData.clip
          if (cl) cl.plane.set(cl.n, cl.c).applyMatrix4(o.matrixWorld)
        })
      })
      renderer.setClearColor(0x000000, 0)
      syncInk()
      renderer.render(scene, camera)
      const url = canvas.toDataURL('image/webp', 0.9)
      camera.position.copy(keep.pos)
      controls.target.copy(keep.target)
      camera.aspect = keep.aspect
      camera.updateProjectionMatrix()
      fitBackdrop()
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
      night.v = nightV
      stage = keep.stage
      setShading(keep.view)
      return url
    },
    get steps() {
      return labels.length - 2
    },
    onTags(fn: typeof onFrame) {
      onFrame = fn
    },
    tagColor: COL,
    get timeline() {
      return tl
    },
    get labels() {
      return labels
    },
  }
  // setiap perintah dari luar (pindah langkah, ganti mode, zoom, ...) membangunkan render
  for (const k of Object.keys(api) as (keyof typeof api)[]) {
    const d = Object.getOwnPropertyDescriptor(api, k)!
    if (typeof d.value === 'function') {
      const fn = d.value
      ;(api as any)[k] = (...a: unknown[]) => {
        wake(1500)
        return fn(...a)
      }
    }
  }
  return api
}
