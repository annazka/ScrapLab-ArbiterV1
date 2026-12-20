import type { Kind } from './catalog'

export type Size = { l: number; w: number; h: number }
/** fitted: proporsinya dibaca dari foto. Kalau tidak, hanya ukuran umum jenis benda itu. */
export type Estimate = { size: Size; fitted: boolean; look?: Look; tint?: string; open?: boolean }
/** Benda yang sudah dipisahkan dari fotonya. `cover` = bagian yang tertutup tangan atau benda lain. */
export type Cut = { mask: Uint8Array; wider?: Uint8Array; cover: Uint8Array }
/** Letak benda terhadap kamera. l, w, h = panjang sumbu x, z, y pada satuan yang sama dengan dist. */
export type Pose = {
  pitch: number
  yaw: number
  roll: number
  focal: number
  dist: number
  tx: number
  ty: number
  l: number
  w: number
  h: number
}
/** Yang diperlukan untuk menempelkan foto ke model 3D. Tanpa pose, modelnya dibentuk dari siluet. */
export type Look = {
  mask: Uint8Array
  width: number
  height: number
  pose?: Pose
  gable?: boolean
  /** garis luar benda bulat dari dasar ke atas: [jari-jari, tinggi], keduanya 0..1 */
  profile?: [number, number][]
  /** sedotan yang menjulur keluar; posisi dinormalisasi terhadap lebar dan tinggi benda */
  straw?: { from: [number, number]; to: [number, number]; thick: number; color: string }
}
/** Tinggi karton susu sampai mulai mengerucut menjadi atap. */
export const EAVES = 0.8

/** Titik benda (berpusat di tengah, y ke atas) ke piksel foto, dihitung dari tengah foto. */
function project(p: Omit<Pose, 'l' | 'w' | 'h'>, x: number, y: number, z: number): [number, number] {
  const a = x * Math.cos(p.yaw) + z * Math.sin(p.yaw),
    b = z * Math.cos(p.yaw) - x * Math.sin(p.yaw)
  const up = y * Math.cos(p.pitch) - b * Math.sin(p.pitch),
    near = y * Math.sin(p.pitch) + b * Math.cos(p.pitch)
  const depth = Math.max(p.dist - near, p.dist * 0.1)
  const px = (p.focal * a) / depth,
    py = (-p.focal * up) / depth
  return [
    px * Math.cos(p.roll) - py * Math.sin(p.roll) + p.tx,
    px * Math.sin(p.roll) + py * Math.cos(p.roll) + p.ty,
  ]
}

/**
 * Bagian foto (0..1, y ke bawah) untuk satu titik permukaan. Posisi dinormalisasi -0.5..0.5 terhadap ukuran benda.
 * Sisi yang tidak terlihat di foto memakai sisi seberangnya.
 */
export function photoAt(
  { pose, width, height }: Look,
  at: [number, number, number],
  normal: [number, number, number],
  round: boolean,
): [number, number] {
  const p = pose!
  const size = [p.l, p.h, p.w]
  const q = at.map((v, i) => v * size[i])
  const eye = [
    -Math.sin(p.yaw) * Math.cos(p.pitch) * p.dist,
    Math.sin(p.pitch) * p.dist,
    Math.cos(p.yaw) * Math.cos(p.pitch) * p.dist,
  ]
  const n = normal.map((v, i) => v / size[i])
  if (round) {
    // dinding belakang dicerminkan ke depan, dasar memakai warna atas
    const cx = -Math.sin(p.yaw),
      cz = Math.cos(p.yaw)
    const back = q[0] * cx + q[2] * cz
    if (Math.abs(normal[1]) < 0.7 && back < 0) {
      q[0] -= 2 * back * cx
      q[2] -= 2 * back * cz
    }
    if (normal[1] < -0.7) q[1] = -q[1]
  } else if (n.reduce((s, v, i) => s + v * (eye[i] - q[i]), 0) <= 0) {
    const axis = normal.reduce((best, v, i) => (Math.abs(v) > Math.abs(normal[best]) ? i : best), 0)
    q[axis] = -q[axis]
  }
  const [x, y] = project(p, q[0], q[1], q[2])
  return [x / width + 0.5, y / height + 0.5]
}
export type Pixels = { data: ArrayLike<number>; width: number; height: number }

const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

function lab({ data, width, height }: Pixels) {
  const out = new Float32Array(width * height * 3)
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  for (let i = 0; i < width * height; i++) {
    const r = lin(data[i * 4]),
      g = lin(data[i * 4 + 1]),
      b = lin(data[i * 4 + 2])
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047),
      y = f(0.2126 * r + 0.7152 * g + 0.0722 * b),
      z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
    // terang diberi bobot kecil: bayangan di lantai tetap dihitung lantai
    out[i * 3] = (116 * y - 16) * 0.6
    out[i * 3 + 1] = 500 * (x - y)
    out[i * 3 + 2] = 200 * (y - z)
  }
  return out
}

type Cluster = { c: number[]; w: number; s: number }
/** Kelompok warna dari piksel terpilih (k-means). */
function palette(px: Float32Array, pick: number[], k: number): Cluster[] {
  const next = rand(7)
  const centers = Array.from({ length: k }, () => {
    const i = pick[Math.floor(next() * pick.length)]
    return [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]
  })
  let groups: Cluster[] = []
  for (let round = 0; round < 8; round++) {
    const sum = centers.map(() => [0, 0, 0, 0, 0])
    for (const i of pick) {
      let best = 0,
        near = Infinity
      centers.forEach((c, j) => {
        const d = (px[i * 3] - c[0]) ** 2 + (px[i * 3 + 1] - c[1]) ** 2 + (px[i * 3 + 2] - c[2]) ** 2
        if (d < near) {
          near = d
          best = j
        }
      })
      const s = sum[best]
      for (let a = 0; a < 3; a++) s[a] += px[i * 3 + a]
      s[3]++
      s[4] += near
    }
    groups = []
    sum.forEach((s, j) => {
      if (!s[3]) return
      centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]
      groups.push({ c: centers[j], w: s[3] / pick.length, s: Math.max(s[4] / s[3] / 3, 9) })
    })
  }
  return groups
}
function cost(groups: Cluster[], px: Float32Array, i: number) {
  let p = 1e-9
  for (const { c, w, s } of groups) {
    const d = (px[i * 3] - c[0]) ** 2 + (px[i * 3 + 1] - c[1]) ** 2 + (px[i * 3 + 2] - c[2]) ** 2
    p += (w * Math.exp(-d / (2 * s))) / s ** 1.5
  }
  return -Math.log(p)
}

/** Benda utama di tengah foto: 1 untuk benda, 0 untuk latar. Null kalau tidak terpisah dengan jelas. */
export function segment(img: Pixels, gap = 0, generous = 1.2): Uint8Array | null {
  const { width: W, height: H } = img
  const n = W * H
  const px = lab(img)
  const edge: number[] = [],
    core: number[] = []
  const rim = Math.max(2, Math.round(Math.min(W, H) * 0.04))
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (x < rim || y < rim || x >= W - rim || y >= H - rim) edge.push(y * W + x)
      if (Math.hypot((x / W - 0.5) / 0.22, (y / H - 0.5) / 0.22) < 1) core.push(y * W + x)
    }
  // tepi yang lemah warnanya mudah dilewati, tepi yang tajam menahan batas benda
  const diff = (a: number, b: number) =>
    (px[a * 3] - px[b * 3]) ** 2 +
    (px[a * 3 + 1] - px[b * 3 + 1]) ** 2 +
    (px[a * 3 + 2] - px[b * 3 + 2]) ** 2
  let mean = 0
  for (let i = 0; i < n - W - 1; i++) mean += diff(i, i + 1) + diff(i, i + W)
  mean = mean / (2 * n) + 1e-3
  const right = new Float32Array(n),
    down = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (i % W < W - 1) right[i] = 3 * Math.exp(-diff(i, i + 1) / (2 * mean))
    if (i < n - W) down[i] = 3 * Math.exp(-diff(i, i + W) / (2 * mean))
  }
  const fixed = new Uint8Array(n)
  edge.forEach((i) => (fixed[i] = 1))
  // awal benda: bagian tengah yang warnanya tidak lazim di tepi foto, supaya lantai tidak ikut dihitung
  const floor = palette(px, edge, 6)
  const usual = edge.map((i) => cost(floor, px, i)).sort((a, b) => a - b)[Math.floor(edge.length * 0.9)]
  let back = edge,
    front = core.filter((i) => cost(floor, px, i) > usual + 1)
  if (front.length < core.length * 0.1) return null
  // benda yang memenuhi bagian tengah dipakai utuh, termasuk bagian yang warnanya mirip latar
  if (front.length > core.length * 0.6) front = core
  const p = new Float32Array(n).fill(0.5)
  let mask = new Uint8Array(n)
  for (let round = 0; round < 5; round++) {
    const A = palette(px, front, 5),
      B = palette(px, back, 6)
    const u = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const x = (i % W) / W - 0.5,
        y = Math.floor(i / W) / H - 0.5
      // benda biasanya di tengah
      u[i] = Math.max(-6, Math.min(6, cost(B, px, i) - cost(A, px, i))) + generous - 6 * (x * x + y * y)
    }
    for (let it = 0; it < 60; it++)
      for (let odd = 0; odd < 2; odd++)
        for (let i = 0; i < n; i++) {
          if (((i % W) + Math.floor(i / W)) % 2 !== odd) continue
          let m = u[i]
          if (i % W) m += right[i - 1] * (2 * p[i - 1] - 1)
          if (i % W < W - 1) m += right[i] * (2 * p[i + 1] - 1)
          if (i >= W) m += down[i - W] * (2 * p[i - W] - 1)
          if (i < n - W) m += down[i] * (2 * p[i + W] - 1)
          p[i] = 1 / (1 + Math.exp(-m))
        }
    mask = biggest(p, W, H, gap)
    front = []
    back = []
    for (let i = 0; i < n; i++) (mask[i] ? front : back).push(i)
    if (front.length < n * 0.02 || back.length < n * 0.05) return null
  }
  return mask
}

/** Seberapa kuat garis warna di tiap piksel (0..1): rusuk kotak biasanya tampak sebagai garis. */
export function ridges(img: Pixels, mask: Uint8Array) {
  const { width: W, height: H } = img
  const px = lab(img)
  let map = new Float32Array(W * H)
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      let g = 0
      for (let a = 0; a < 3; a++)
        g +=
          (px[(i + 1) * 3 + a] - px[(i - 1) * 3 + a]) ** 2 +
          (px[(i + W) * 3 + a] - px[(i - W) * 3 + a]) ** 2
      map[i] = Math.sqrt(g)
    }
  // dibandingkan dengan garis terkuat pada benda itu sendiri, supaya bintik dan tekstur tidak dianggap rusuk
  // pita di sepanjang tepi siluet ditandai -1: garis batas benda bukan rusuk
  const band = Math.max(3, Math.round(Math.max(W, H) * 0.022))
  const deep = mask.map((v, i) => {
    if (!v) return 0
    const x = i % W,
      y = Math.floor(i / W)
    for (let dy = -band; dy <= band; dy++)
      for (let dx = -band; dx <= band; dx++) {
        if (dx * dx + dy * dy > band * band) continue
        const j = x + dx,
          k = y + dy
        if (j < 0 || k < 0 || j >= W || k >= H || !mask[k * W + j]) return 0
      }
    return 1
  })
  const inside = map.filter((_, i) => deep[i]).sort()
  const strong = Math.max(inside[Math.floor(inside.length * 0.94)] ?? 0, 5)
  map = map.map((g) => Math.min(1, g / strong) ** 2)
  // sedikit dikaburkan supaya garis yang hampir tepat tetap dihargai
  for (let pass = 0; pass < 2; pass++) {
    const soft = new Float32Array(W * H)
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x
        soft[i] = Math.max(map[i], 0.7 * Math.max(map[i - 1], map[i + 1], map[i - W], map[i + W]))
      }
    map = soft
  }
  return map.map((v, i) => (deep[i] ? v : -1))
}

/** Bagian tersambung terbesar dengan bobot ke tengah, lubangnya ditutup. */
function biggest(p: Float32Array, W: number, H: number, gap = 0) {
  const n = W * H
  const flood = (inside: (i: number) => boolean, seen: Uint8Array, from: number) => {
    const list = [from]
    seen[from] = 1
    for (let q = 0; q < list.length; q++) {
      const i = list[q],
        x = i % W
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
        if (j >= 0 && j < n && !seen[j] && inside(j)) {
          seen[j] = 1
          list.push(j)
        }
    }
    return list
  }
  // leher bening memutus tutup dari botolnya: celah sempit dianggap tersambung
  const near = new Uint8Array(n)
  for (let i = 0; i < n; i++)
    if (p[i] >= 0.5)
      for (let dy = -gap; dy <= gap; dy++)
        for (let dx = -gap; dx <= gap; dx++) {
          const x = (i % W) + dx,
            y = Math.floor(i / W) + dy
          if (x >= 0 && y >= 0 && x < W && y < H) near[y * W + x] = 1
        }
  const seen = new Uint8Array(n)
  let best: number[] = [],
    top = 0
  for (let i = 0; i < n; i++) {
    if (seen[i] || p[i] < 0.5) continue
    const part = flood((j) => near[j] === 1, seen, i).filter((j) => p[j] >= 0.5)
    const score = part.reduce(
      (s, j) => s + Math.exp(-8 * (((j % W) / W - 0.5) ** 2 + (Math.floor(j / W) / H - 0.5) ** 2)),
      0,
    )
    if (score > top) {
      top = score
      best = part
    }
  }
  const mask = new Uint8Array(n)
  best.forEach((i) => (mask[i] = 1))
  const outside = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const x = i % W
    if ((x === 0 || x === W - 1 || i < W || i >= n - W) && !mask[i] && !outside[i])
      flood((j) => !mask[j], outside, i)
  }
  // lubang besar yang jelas berisi latar (di bawah pegangan tali) tetap lubang
  for (let i = 0; i < n; i++) {
    if (outside[i] || mask[i]) continue
    const hole = flood((j) => !mask[j] && !outside[j], new Uint8Array(outside), i)
    const open =
      hole.length > best.length * 0.05 && hole.reduce((s, j) => s + p[j], 0) / hole.length < 0.1
    hole.forEach((j) => (open ? (outside[j] = 1) : (mask[j] = 1)))
  }
  return outside.map((o) => (o ? 0 : 1))
}

/** Ukuran umum (cm) tiap jenis benda yang dikenali. Benda bulat: l = w = diameter. */
const TYPICAL: Partial<Record<Kind, Record<string, [number, number, number]>>> = {
  'Plastic bottle': {
    '': [6.5, 6.5, 22],
    'a soda bottle': [9, 9, 31],
    'a shampoo bottle': [7, 7, 20],
  },
  Cardboard: {
    '': [40, 30, 30],
    'a shoe box': [33, 21, 12],
    'a product box': [20, 15, 8],
    'a sheet of cardboard': [42, 29.7, 0.4],
    'a stack of cardboard': [42, 29.7, 3],
  },
  'Tin can': {
    '': [7.4, 7.4, 10.5],
    'an aluminium soda can': [6.6, 6.6, 12.2],
    'a round cookie tin': [20, 20, 8],
  },
  'Plastic container': { '': [9.5, 9.5, 12], 'a plastic tub': [11, 11, 8], 'a yogurt cup': [7, 7, 8] },
  'Bottle cap': { '': [3, 3, 1.2] },
  'Glass jar': { '': [9, 9, 14], 'a glass bottle': [7, 7, 25] },
  Carton: { '': [9.5, 6.3, 19.5], 'an egg carton': [30, 11, 7] },
  Paper: { '': [29.7, 21, 0.1] },
  Wood: { '': [40, 12, 2], 'a wooden pallet': [120, 80, 14.5] },
  // benda lentur: hanya sisi terpanjangnya yang dipakai, bentuknya diambil dari siluet
  Fabric: {
    '': [45, 4, 45],
    'a t-shirt': [65, 3, 65],
    'a pair of jeans': [100, 4, 100],
    'a towel': [70, 3, 70],
  },
  Rope: { '': [20, 4, 20] },
  Other: { '': [20, 5, 20] },
}
const NECK: Kind[] = ['Plastic bottle', 'Glass jar']
/** Bentuknya beragam, jadi garis luarnya dibaca dari foto. */
const LATHE: Kind[] = ['Plastic bottle', 'Glass jar', 'Plastic container']
const SOFT: Kind[] = ['Fabric', 'Rope', 'Other']
/** Garis luar benda bulat: pasangan [jari-jari, tinggi] relatif terhadap badan dan tinggi penuh. */
const PROFILE: Partial<Record<Kind, [number, number][]>> = {
  'Plastic bottle': [
    [1, 0],
    [1, 0.68],
    [0.45, 0.9],
    [0.45, 1],
  ],
  'Tin can': [
    [1, 0],
    [1, 1],
  ],
  'Plastic container': [
    [0.74, 0],
    [1, 1],
  ],
  'Bottle cap': [
    [1, 0],
    [1, 1],
  ],
  'Glass jar': [
    [1, 0],
    [1, 0.8],
    [0.82, 1],
  ],
}

/** Seberapa jauh proporsi nyata biasa menyimpang dari ukuran umum. */
const SPREAD: Partial<Record<Kind, number>> = {
  'Plastic bottle': 0.15,
  'Glass jar': 0.25,
  'Plastic container': 0.25,
  Carton: 0.2,
  Wood: 0.7,
}

export function typical(kind: Kind, name = ''): Size | null {
  const t = TYPICAL[kind]
  if (!t) return null
  const [l, w, h] = t[name] ?? t['']
  return { l, w, h }
}

/** Buang bagian tipis seperti tali dan kabel: susutkan siluet, lalu kembangkan lagi. */
function trim(mask: Uint8Array, W: number, H: number, gap: number) {
  const r = Math.max(2, Math.round(Math.sqrt(mask.reduce((s, v) => s + v, 0)) * 0.05))
  const grow = (from: Uint8Array, value: number, r: number) => {
    const out = from.slice()
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (from[y * W + x] !== value) continue
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const i = x + dx,
              j = y + dy
            if (dx * dx + dy * dy <= r * r && i >= 0 && j >= 0 && i < W && j < H) out[j * W + i] = value
          }
      }
    return out
  }
  // dikembangkan sedikit lebih lebar lalu dibatasi siluet asli, supaya sudut kotak tidak ikut tumpul
  const p = Float32Array.from(grow(grow(mask, 0, r), 1, Math.ceil(r * 1.5)), (v, i) => v * mask[i])
  return biggest(p, W, H, gap)
}

/** Benda bulat simetris terhadap sumbunya: buang bayangan atau noda yang tidak punya pasangan di sisi seberang. */
function mirrorLine(mask: Uint8Array, W: number, H: number, lying: boolean) {
  const pts: number[] = []
  mask.forEach((v, i) => v && pts.push(i % W, Math.floor(i / W)))
  const total = pts.length / 2
  const mirror = (a: number, c: number, x: number, y: number, from = mask) => {
    const d = 2 * (x * Math.cos(a) + y * Math.sin(a) - c)
    const mx = Math.round(x - d * Math.cos(a)),
      my = Math.round(y - d * Math.sin(a))
    return mx >= 0 && my >= 0 && mx < W && my < H ? from[my * W + mx] : 0
  }
  // botol penyok tanpa leher juga hampir simetris melintang: sumbunya harus mengikuti arah panjangnya
  let mx = 0,
    my = 0,
    xx = 0,
    xy = 0,
    yy = 0
  for (let i = 0; i < pts.length; i += 2) {
    mx += pts[i] / total
    my += pts[i + 1] / total
  }
  for (let i = 0; i < pts.length; i += 2) {
    xx += (pts[i] - mx) ** 2
    xy += (pts[i] - mx) * (pts[i + 1] - my)
    yy += (pts[i + 1] - my) ** 2
  }
  const spread = Math.hypot(xx - yy, 2 * xy),
    main = Math.atan2(2 * xy, xx - yy) / 2
  const long = lying && xx + yy + spread > 3 * (xx + yy - spread)
  let best = { n: 0, a: 0, c: 0 }
  const look = (a: number, c: number, step: number) => {
    let n = 0
    for (let i = 0; i < pts.length; i += 2 * step) n += mirror(a, c, pts[i], pts[i + 1])
    n *= step
    if (n > best.n) best = { n, a, c }
  }
  for (let k = 0; k < 18; k++) {
    const a = ((k - 9) * Math.PI) / 18
    if (!lying && Math.abs(a) > 0.6) continue
    if (long && Math.abs(Math.sin(a - main)) < 0.7) continue
    let mid = 0
    for (let i = 0; i < pts.length; i += 2) mid += pts[i] * Math.cos(a) + pts[i + 1] * Math.sin(a)
    mid /= total
    for (let d = -20; d <= 20; d += 2) look(a, mid + d, 5)
  }
  const { a, c } = best
  best.n = 0
  for (let da = -0.09; da <= 0.09; da += 0.03) for (let d = -2; d <= 2; d += 0.5) look(a + da, c + d, 1)
  return { mirror, ...best, share: best.n / (total || 1) }
}
function symmetric(mask: Uint8Array, W: number, H: number, lying: boolean, cover?: Uint8Array) {
  const { mirror, share, ...best } = mirrorLine(mask, W, H, lying)
  if (share < 0.55) return mask
  // bagian yang tertutup tangan dilengkapi dari sisi seberangnya
  if (cover)
    return mask.map((v, i) => {
      const x = i % W,
        y = Math.floor(i / W)
      const other = mirror(best.a, best.c, x, y)
      return v ? other | mirror(best.a, best.c, x, y, cover) : cover[i] & other
    })
  if (share > 0.96) return mask
  return mask.map((v, i) => (v ? mirror(best.a, best.c, i % W, Math.floor(i / W)) : 0))
}

/** Sisi balok dalam urutan titik sudut `solid`, semua diputar ke arah yang sama dilihat dari luar. */
const FACES = [
  [0, 1, 3, 2],
  [4, 6, 7, 5],
  [0, 4, 5, 1],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 5, 7, 3],
]
/** Rusuk yang diapit dua sisi yang terlihat kamera: letaknya di dalam siluet. */
function innerEdges(p: ArrayLike<number>) {
  const seen = new Map<number, number>()
  for (const f of FACES) {
    let area = 0
    f.forEach((a, i) => {
      const b = f[(i + 1) % 4]
      area += p[a * 2] * p[b * 2 + 1] - p[b * 2] * p[a * 2 + 1]
    })
    if (area >= 0) continue
    f.forEach((a, i) => {
      const b = f[(i + 1) % 4],
        key = Math.min(a, b) * 8 + Math.max(a, b)
      seen.set(key, (seen.get(key) ?? 0) + 1)
    })
  }
  return [...seen].filter(([, n]) => n === 2).map(([k]) => [Math.floor(k / 8), k % 8])
}

const RAYS = Array.from({ length: 48 }, (_, i) => {
  const a = (i / 48) * 2 * Math.PI
  return [Math.cos(a), Math.sin(a)]
})
/** Jarak terluar siluet ke tiap arah: cukup untuk membandingkan dua bentuk cembung. */
function reach(points: ArrayLike<number>, out: Float64Array) {
  for (let r = 0; r < RAYS.length; r++) {
    const [cx, cy] = RAYS[r]
    let far = -Infinity
    for (let i = 0; i < points.length; i += 2) {
      const d = points[i] * cx + points[i + 1] * cy
      if (d > far) far = d
    }
    out[r] = far
  }
  return out
}

/** Titik-titik bentuk di ruang benda untuk ukuran tertentu, berpusat di tengah, y ke atas. */
function solid(kind: Kind, l: number, w: number, h: number) {
  const pts: number[] = []
  const round = PROFILE[kind]
  const gable = kind === 'Carton' && h > l
  if (round)
    for (const [r, y] of round)
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 2 * Math.PI
        pts.push((l / 2) * r * Math.cos(a), (y - 0.5) * h, (l / 2) * r * Math.sin(a))
      }
  else
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, gable ? EAVES - 0.5 : 0.5])
        for (const z of [-0.5, 0.5]) pts.push(x * l, y * h, z * w)
  if (gable) for (const x of [-0.5, 0.5]) pts.push(x * l, h / 2, 0)
  return pts
}

/** Cari titik terendah fungsi tanpa turunan (Nelder-Mead). */
function minimise(f: (x: number[]) => number, start: number[], step: number[], rounds: number) {
  const pts = [start, ...start.map((_, i) => start.map((v, j) => (i === j ? v + step[i] : v)))].map(
    (x) => ({ x, y: f(x) }),
  )
  const order = () => pts.sort((a, b) => a.y - b.y)
  for (let k = 0; k < rounds; k++) {
    order()
    const worst = pts[pts.length - 1]
    const mid = start.map((_, j) => pts.slice(0, -1).reduce((s, p) => s + p.x[j], 0) / start.length)
    const at = (t: number) => {
      const x = mid.map((m, j) => m + t * (worst.x[j] - m))
      return { x, y: f(x) }
    }
    let next = at(-1)
    if (next.y < pts[0].y) {
      const far = at(-2)
      if (far.y < next.y) next = far
    } else if (next.y >= pts[pts.length - 2].y) next = at(next.y < worst.y ? -0.5 : 0.5)
    if (next.y < worst.y) pts[pts.length - 1] = next
    else
      for (let i = 1; i < pts.length; i++) {
        const x = pts[i].x.map((v, j) => (v + pts[0].x[j]) / 2)
        pts[i] = { x, y: f(x) }
      }
  }
  return order()[0]
}

/**
 * Cocokkan balok atau tabung ke siluet benda. Satu foto hanya memberi proporsi, bukan skala,
 * jadi skalanya diambil dari ukuran umum jenis benda itu.
 */
function fit(mask: Uint8Array, W: number, H: number, kind: Kind, name = '', lines?: Float32Array) {
  const base = typical(kind, name)
  if (!base) return null
  mask = trim(mask, W, H, NECK.includes(kind) ? 4 : 0)
  const edge: number[] = []
  let n = 0
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    const x = i % W,
      y = Math.floor(i / W)
    n++
    if (
      !x ||
      !y ||
      x === W - 1 ||
      y === H - 1 ||
      !mask[i - 1] ||
      !mask[i + 1] ||
      !mask[i - W] ||
      !mask[i + W]
    )
      edge.push(x + 0.5 - W / 2, y + 0.5 - H / 2)
  }
  if (!n) return null
  const goal = reach(edge, new Float64Array(RAYS.length))
  const span = Math.sqrt(n)
  // lensa utama ponsel: setara 26 mm
  const wide = 0.6 * Math.hypot(W, H)
  const round = PROFILE[kind]
  const flat = base.h <= 1.5 && !round
  // kotak bisa difoto berdiri di sisi mana pun; benda bulat hanya punya satu sumbu
  const poses =
    round || flat
      ? [[0, 1, 2]]
      : [
          [0, 1, 2],
          [2, 1, 0],
          [0, 2, 1],
        ]
  const logs = [base.l, base.w, base.h].map(Math.log)
  const loose = name === 'a shoe box' ? 0.22 : (SPREAD[kind] ?? 0.4)
  const got = new Float64Array(RAYS.length)
  type Point = { x: number[]; y: number }
  const tries: (Point & {
    refine: (x: number[], rounds: number) => Point
    result: (x: number[]) => { miss: number; size: Size; pose: Pose; drawn: number[] }
  })[] = []
  for (const pose of poses) {
    const dims = (x: number[]) => {
      const d = [Math.exp(logs[0] + x[5]), Math.exp(logs[1] + x[round ? 5 : 6]), 0]
      d[2] = flat ? base.h : Math.exp(logs[2] + x[7 - (round ? 1 : 0)])
      return d
    }
    const size = Math.hypot(base.l, base.w, base.h)
    // orang memotret dari jarak wajar; foto yang penuh berarti di-zoom atau dipotong, bukan menempel ke benda
    const close = Math.max(30, 2 * size)
    let drawn: number[] = []
    let last: Pose
    /** 0 kalau semua rusuk dalam jatuh tepat di garis warna pada foto, 1 kalau tidak ada yang cocok */
    const unseen = () => {
      if (!lines) return 0
      if (round) {
        if (kind === 'Plastic bottle') return 0
        // busur bibir atas yang menghadap kamera; dari samping busur itu menyatu dengan tepi siluet
        let hit = 0,
          seen = 0
        const { yaw, l, h } = last
        for (let a = -1; a <= 1; a += 0.1) {
          const rim = round[round.length - 1][0] * (l / 2)
          const [px, py] = project(last, rim * Math.sin(a - yaw), h / 2, rim * Math.cos(a - yaw))
          const x = Math.floor(px + W / 2),
            y = Math.floor(py + H / 2)
          if (x >= 0 && y >= 0 && x < W && y < H && lines[y * W + x] >= 0) {
            hit += lines[y * W + x]
            seen++
          }
        }
        return seen > 8 ? 0.7 * (1 - hit / seen) : 0.45
      }
      let hit = 0,
        all = 0
      for (const [a, b] of innerEdges(drawn))
        for (let t = 0.1; t < 0.95; t += 0.1) {
          const x = Math.floor(drawn[a * 2] + (drawn[b * 2] - drawn[a * 2]) * t + W / 2),
            y = Math.floor(drawn[a * 2 + 1] + (drawn[b * 2 + 1] - drawn[a * 2 + 1]) * t + H / 2)
          if (x < 0 || y < 0 || x >= W || y >= H || lines[y * W + x] < 0) continue
          all++
          hit += lines[y * W + x]
        }
      return all > 6 ? 1 - hit / all : 0.6
    }
    const miss = (x: number[]) => {
      const d = dims(x)
      const pts = solid(kind, d[pose[0]], d[pose[1]], d[pose[2]])
      const focal = wide * Math.exp(x[3])
      const view = {
        pitch: x[0],
        yaw: x[1],
        roll: x[2],
        focal,
        dist: ((size * focal) / span) * Math.exp(x[4]),
        tx: 0,
        ty: 0,
      }
      const flatPts = new Float64Array((pts.length / 3) * 2)
      for (let i = 0, j = 0; i < pts.length; i += 3, j += 2) {
        const at = project(view, pts[i], pts[i + 1], pts[i + 2])
        flatPts[j] = at[0]
        flatPts[j + 1] = at[1]
      }
      reach(flatPts, got)
      // geser model ke siluet: selisih rata-rata tiap pasang arah berlawanan
      let tx = 0,
        ty = 0
      for (let r = 0; r < RAYS.length; r++) {
        tx += (goal[r] - got[r]) * RAYS[r][0]
        ty += (goal[r] - got[r]) * RAYS[r][1]
      }
      tx *= 2 / RAYS.length
      ty *= 2 / RAYS.length
      last = { ...view, tx, ty, l: d[pose[0]], w: d[pose[1]], h: d[pose[2]] }
      drawn = Array.from(flatPts, (v, i) => v + (i % 2 ? ty : tx))
      let e = 0
      for (let r = 0; r < RAYS.length; r++)
        e += (goal[r] - got[r] - tx * RAYS[r][0] - ty * RAYS[r][1]) ** 2
      return Math.sqrt(e / RAYS.length) / span
    }
    const full = (x: number[]) => {
      const e = miss(x)
      const grow = round ? [x[5], x[5], x[6]] : flat ? [x[5], x[6]] : [x[5], x[6], x[7]]
      const tilt = x[0] < 0.03 ? (0.03 - x[0]) ** 2 : x[0] > 1.54 ? (x[0] - 1.54) ** 2 : 0
      // foto biasanya tegak, kecuali dipotret dari atas; botol memang sering rebah
      const above = kind === 'Carton' ? 0 : Math.min(1, Math.max(0, (x[0] - 1) / 0.2))
      const lean =
        kind === 'Plastic bottle'
          ? 0
          : round
            ? 8 * (1 - Math.cos(x[2] * 2)) * Math.cos(x[0])
            : 8 * (1 - Math.cos(x[2])) * (1 - 0.95 * above)
      return (
        (e / 0.007) ** 2 +
        6 * unseen() +
        grow.reduce((s, g) => s + (g / loose) ** 2, 0) +
        tilt * 400 +
        // barang biasanya dipotret sedikit dari atas
        1.5 * (Math.max(0, 0.2 - x[0]) / 0.2) ** 2 +
        (Math.max(0, Math.log(close / last.dist)) / 0.3) ** 2 +
        lean +
        // bulat dan terbalik jarang terjadi, tapi siluetnya bisa sama persis
        (round ? 1.5 * (1 - Math.cos(x[2])) : 0) +
        (kind === 'Carton' || kind === 'Plastic bottle' ? 12 * Math.max(0, x[0] - 0.5) ** 2 : 0) +
        (x[4] / 0.8) ** 2 +
        (x[3] / (x[3] > 0 ? 1 : 0.15)) ** 2 +
        (pose === poses[0] ? 0 : kind === 'Carton' ? 10 : 2.5)
      )
    }
    const free = round ? 7 : flat ? 7 : 8
    const zoom = Math.max(0.2, Math.log((close * span) / (size * wide)))
    const steps = (k: number[]) => k.slice(0, free)
    for (const pitch of [0.2, 0.6, 1, 1.35])
      for (const turn of round ? [0] : [-1.2, -0.7, -0.2, 0.3, 0.8, 1.35])
        for (const roll of round
          ? [0, 0.8, 1.57, 2.35, 3.14, -0.8, -1.57, -2.35]
          : pitch > 0.9
            ? [0, 1.57, 3.14, -1.57]
            : [0]) {
          const x0 = steps([pitch, turn, roll, zoom, 0.1, 0, 0, 0])
          const first = minimise(full, x0, steps([0.25, 0.3, 0.2, 0.3, 0.2, 0.2, 0.2, 0.2]), 110)
          tries.push({
            ...first,
            refine: (x, rounds) =>
              minimise(full, x, steps([0.1, 0.1, 0.05, 0.15, 0.1, 0.1, 0.1, 0.1]), rounds),
            result: (x) => {
              const d = dims(x)
              const k = Math.exp(
                (flat ? [0, 1] : [0, 1, 2]).reduce(
                  (s, i, _, all) => s + (logs[i] - Math.log(d[i])) / all.length,
                  0,
                ),
              )
              return {
                miss: miss(x),
                // l × w × h seperti berdirinya di foto
                size: {
                  l: d[pose[0]] * k,
                  w: d[pose[1]] * k,
                  h: flat ? base.h : d[pose[2]] * k,
                },
                pose: last!,
                drawn,
              }
            },
          })
        }
  }
  // semua posisi dicoba sebentar, hanya yang menjanjikan dicari sampai tuntas
  const lead = tries
    .sort((a, b) => a.y - b.y)
    .slice(0, 20)
    .map((t) => ({ ...t, ...t.refine(t.x, 90) }))
    .sort((a, b) => a.y - b.y)
    .slice(0, 5)
    .map((t) => ({ ...t, ...t.refine(t.x, 260) }))
    .sort((a, b) => a.y - b.y)[0]
  return { cost: lead.y, solid: n / hull(edge), ...lead.result(lead.x) }
}

/**
 * Benda bulat dibentuk seperti di meja bubut: jari-jari tiap ketinggian dibaca dari siluetnya sendiri,
 * jadi gelas bertutup cembung atau botol penyok tidak dipaksa masuk ke satu cetakan.
 * Null kalau siluetnya tidak simetris atau dipotret terlalu dari atas.
 */
function turned(outline: Uint8Array, mask: Uint8Array, img: Pixels, kind: Kind, base: Size) {
  const { width: W, height: H } = img
  const body = trim(mask, W, H, NECK.includes(kind) ? 4 : 0)
  const { a, c, share } = mirrorLine(body, W, H, kind === 'Plastic bottle')
  if (share < 0.86) return null
  const cos = Math.cos(a),
    sin = Math.sin(a)
  /** s = jarak dari sumbu, t = letak sepanjang sumbu (positif ke bawah foto) */
  const spot = (s: number, t: number) => {
    const x = Math.round((c + s) * cos - t * sin),
      y = Math.round((c + s) * sin + t * cos)
    return x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1
  }
  const reachT = W + H
  const R = Math.ceil(Math.hypot(W, H) / 2)
  const half = (t: number) => {
    let left = 0,
      right = 0
    for (let s = 0; s <= R; s += 0.5) {
      const i = spot(s, t),
        j = spot(-s, t)
      if (i >= 0 && body[i]) right = s
      if (j >= 0 && body[j]) left = s
    }
    return (left + right) / 2 + 0.5
  }
  const rows: number[] = []
  let t0 = Infinity,
    t1 = -Infinity
  for (let t = -reachT; t <= reachT; t++) {
    const w = half(t)
    if (w < 1) continue
    t0 = Math.min(t0, t)
    t1 = Math.max(t1, t)
    rows[t + reachT] = w
  }
  if (t1 - t0 < 12) return null
  const at = (t: number) => rows[Math.max(t0, Math.min(t1, Math.round(t))) + reachT] ?? 0
  // ujung yang lebih sempit adalah leher botol; gelas dan toples selalu dianggap berdiri
  const third = (t1 - t0) / 4
  const mean = (from: number) => {
    let sum = 0
    for (let i = 0; i < third; i++) sum += at(from + i)
    return sum / third
  }
  const flipped = kind === 'Plastic bottle' && Math.abs(a) > 0.5 && mean(t1 - third) < mean(t0) * 0.85
  const foot = flipped ? t0 : t1,
    crown = flipped ? t1 : t0,
    dir = flipped ? -1 : 1
  // lengkung dasar menunjukkan seberapa jauh kamera melihat dari atas
  let k = 0.3
  for (let pass = 0; pass < 6; pass++) {
    const rb = at(foot - dir * at(foot - dir * k * 10) * k)
    let up = 0,
      down = 0
    for (let s = -0.8; s <= 0.8; s += 0.1) {
      let t = foot
      while (t !== crown) {
        const i = spot(s * rb, t)
        if (i >= 0 && body[i]) break
        t -= dir
      }
      const g = rb * (1 - Math.sqrt(1 - s * s))
      up += Math.abs(foot - t) * g
      down += g * g
    }
    k = Math.max(0.05, Math.min(0.9, down ? up / down : 0.3))
  }
  // sudut dasar gelas yang membulat terbaca seperti dipotret dari atas sekali: pakai sudut foto yang umum
  if (k > 0.5 && kind === 'Plastic container') k = 0.3
  if (k > 0.62) return null
  const settleAt = (end: number, toward: number) => {
    let t = end
    while (Math.abs(t - end) < at(t) * k && Math.abs(t - end) < (t1 - t0) * 0.3) t += toward
    return t
  }
  const low = settleAt(foot, -dir),
    high = settleAt(crown, dir)
  const tall = Math.abs(low - high)
  if (tall < 8) return null
  const n = 48
  const radii = Array.from({ length: n + 1 }, (_, i) => {
    const t = low - dir * (i / n) * tall
    const near = [at(t - 1), at(t), at(t + 1)].sort((x, y) => x - y)
    return near[1]
  })
  const wide = Math.max(...radii)
  // gambar ulang bentuk itu dan bandingkan dengan siluetnya
  let both = 0,
    either = 0
  for (let t = t0; t <= t1; t++)
    for (let s = -Math.ceil(wide) - 2; s <= wide + 2; s++) {
      const i = spot(s, t)
      const real = i >= 0 && body[i] === 1
      let made = false
      for (let j = 0; j <= n && !made; j++) {
        const off = Math.abs(t - (low - dir * (j / n) * tall))
        // dari samping lingkarannya hampir berupa garis: isi juga celah antar lingkaran
        made =
          (off <= tall / n / 2 && Math.abs(s) <= radii[j]) ||
          (off / (radii[j] * k || 1)) ** 2 + (s / radii[j]) ** 2 <= 1
      }
      if (real && made) both++
      if (real || made) either++
    }
  if (both / either < 0.9) return null
  const pitch = Math.asin(k)
  const h = tall / Math.cos(pitch)
  const mid = (low + high) / 2
  const dist = 8 * Math.max(h, 2 * wide)
  const pose: Pose = {
    pitch,
    yaw: 0,
    roll: flipped ? a + Math.PI : a,
    focal: dist,
    dist,
    tx: c * cos - mid * sin + 0.5 - W / 2,
    ty: c * sin + mid * cos + 0.5 - H / 2,
    l: 2 * wide,
    w: 2 * wide,
    h,
  }
  const scale = Math.exp((2 * Math.log(base.l / (2 * wide)) + Math.log(base.h / h)) / 3)
  const straw = kind === 'Plastic container' ? strawOn() : undefined
  function strawOn(): Look['straw'] {
    // bagian tipis yang hilang waktu siluet dirapikan dan menonjol di atas bibir gelas
    const bits = outline.map((v, i) => (v && !body[i] ? 1 : 0))
    const pts: [number, number, number][] = []
    for (let t = t0 - (t1 - t0); t < t0 - 1; t++)
      for (let s = -wide * 1.5; s <= wide * 1.5; s++) {
        const i = spot(s, t)
        if (i >= 0 && bits[i]) pts.push([s, t, i])
      }
    if (!pts.length) return
    const tip = Math.min(...pts.map((p) => p[1])),
      root = Math.max(...pts.map((p) => p[1]))
    const long = root - tip + 1,
      thick = pts.length / long
    if (long < tall * 0.08 || thick > wide * 0.35 || long < thick * 1.5) return
    const middle = (from: number, to: number) => {
      const own = pts.filter((p) => p[1] >= from && p[1] <= to)
      return own.reduce((s, p) => s + p[0], 0) / (own.length || 1)
    }
    const step = long / 4
    const upper = middle(tip, tip + step),
      lower = middle(root - step, root)
    const lean = (upper - lower) / (long - step)
    const level = (t: number) => (low - t) / tall - 0.5
    const inner = root + wide * k * 2
    const color = [0, 1, 2].map((ch) => {
      const all = pts.map((p) => img.data[p[2] * 4 + ch]).sort((x, y) => x - y)
      return all[Math.floor(all.length / 2)]
    })
    return {
      from: [(lower - lean * (inner - root + step / 2)) / (2 * wide), level(inner)],
      to: [(upper + lean * (step / 2)) / (2 * wide), level(tip)],
      thick: thick / (2 * wide),
      color: `rgb(${color.join(', ')})`,
    }
  }
  return {
    size: { l: 2 * wide * scale, w: 2 * wide * scale, h: h * scale },
    pose,
    profile: radii.map((v, i) => [v / wide, i / n] as [number, number]),
    straw,
  }
}

/** Di atas ini bentuknya tidak cocok dengan siluet: siluetnya salah, atau bendanya bukan balok/tabung. */
const FIT = 0.028

/**
 * Ukuran benda di foto dalam cm. `fitted` berarti proporsinya dibaca dari foto;
 * selain itu yang dikembalikan hanya ukuran umum jenis benda tersebut.
 */
export function measure(img: Pixels, kind: Kind, name = '', cut?: Cut): Estimate | null {
  const size = typical(kind, name)
  if (!size) return null
  const neck = NECK.includes(kind) ? 4 : 0
  const hidden = !!cut?.cover.some((v) => v)
  // siluet dari model pemisah dulu, lalu dua siluet dari warna; berhenti begitu ada yang pas
  const outlines = [
    ...(cut ? [() => cut.mask] : []),
    ...(cut?.wider ? [() => cut.wider!] : []),
    ...(hidden ? [] : [() => segment(img, neck), () => segment(img, neck, -0.6)]),
  ]
  let best: ReturnType<typeof attempt> = null
  for (const [i, outline] of outlines.entries()) {
    const mask = outline()
    // siluet warna yang menunjuk ke tempat lain (latar, bayangan) tidak boleh menggantikan bendanya
    if (cut && mask && mask !== cut.mask && mask !== cut.wider && shared(mask, cut.mask) < 0.6) continue
    const got = mask && attempt(img, kind, name, size, mask, hidden ? cut!.cover : undefined)
    if (got && (!best || (got.fit && best.fit && got.fit.cost < best.fit.cost))) best = got
    if (!best && i === 0 && !cut) break
    if (best && (!best.fit || best.turn)) break
    // topeng model pemisah lebih bisa dipercaya daripada siluet warna, terutama untuk benda bening
    if (best?.fit && best.fit.miss < (cut && i === 0 ? 0.024 : 0.011)) break
  }
  return settle(best, kind, size, hidden)
}

/** Irisan dibagi gabungan dua topeng. */
function shared(a: Uint8Array, b: Uint8Array) {
  let both = 0,
    either = 0
  a.forEach((v, i) => {
    both += v & b[i]
    either += v | b[i]
  })
  return either ? both / either : 0
}

function attempt(
  img: Pixels,
  kind: Kind,
  name: string,
  size: Size,
  outline: Uint8Array,
  cover?: Uint8Array,
) {
  const { width, height } = img
  let mask = outline
  if (PROFILE[kind] && kind !== 'Bottle cap')
    mask = symmetric(mask, width, height, kind === 'Plastic bottle', cover)
  // bentuk dihitung dari siluet lengkap, warna hanya dari bagian yang benar-benar terlihat
  const seen = cover ? mask.map((v, i) => (cover[i] ? 0 : v & outline[i])) : mask
  const look: Look = { mask: seen, width, height }
  const tint = mainColor(img, mask)
  // benda lentur dan lembaran: bentuknya siluet itu sendiri
  const loose = SOFT.includes(kind) || (kind === 'Cardboard' && /sheet|stack/.test(name))
  const shape = PROFILE[kind] ? null : cutout(look, size)
  if (loose && shape) return { look, tint, shape, turn: null, fit: null }
  if (SOFT.includes(kind)) return null
  const turn = LATHE.includes(kind) ? turned(outline, mask, img, kind, size) : null
  if (turn) return { look, tint, shape, turn, fit: null }
  const lines = ridges(img, mask)
  // nama dari pengenal gambar sering tertukar antar jenis kardus: bandingkan, pilih yang paling pas
  const options: [string, number][] =
    kind === 'Cardboard'
      ? [
          ['', 0.7],
          ['a shoe box', 0],
        ]
      : [[name, 0]]
  const best = options
    .map(([n, extra]) => {
      const f = fit(mask, width, height, kind, n, lines)
      return f && { ...f, cost: f.cost + extra }
    })
    .filter((f) => !!f)
    .sort((a, b) => a.cost - b.cost)[0]
  return { look, tint, shape, turn: null, fit: best ?? null }
}

function settle(got: ReturnType<typeof attempt>, kind: Kind, size: Size, hidden: boolean): Estimate {
  if (!got) return { size, fitted: false }
  const { look, tint, shape, turn, fit } = got
  if (turn) {
    const { size, ...form } = turn
    return { size, fitted: true, tint, look: { ...look, ...form } }
  }
  // beberapa tutup sekaligus punya lekukan di antaranya: bukan satu tutup besar
  const many = kind === 'Bottle cap' && fit && fit.solid < 0.9
  // bukan balok yang rapi (tumpukan lembaran, ranting): ikuti siluetnya
  if (!fit || many || fit.miss >= FIT) return shape ?? { size, fitted: false, tint }
  // kotak dengan tutup terbuka: ukurannya terbaca, tapi fotonya tidak bisa dibungkuskan ke balok
  if (kind === 'Cardboard' && !hidden && fit.solid < 0.95)
    return { size: fit.size, fitted: true, tint, open: true }
  const gable = kind === 'Carton' && fit.size.h > fit.size.l
  return { size: fit.size, fitted: true, tint, look: { ...look, pose: fit.pose, gable } }
}

/** Warna yang paling banyak muncul pada benda, untuk model yang tidak memakai fotonya. */
function mainColor({ data }: Pixels, mask: Uint8Array) {
  const bins = new Map<number, number[]>()
  mask.forEach((v, i) => {
    if (!v) return
    const c = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]
    const key = (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5)
    const b = bins.get(key) ?? [0, 0, 0, 0]
    c.forEach((x, a) => (b[a] += x))
    b[3]++
    bins.set(key, b)
  })
  const top = [...bins.values()].sort((a, b) => b[3] - a[3])[0]
  return `rgb(${top
    .slice(0, 3)
    .map((x) => Math.round(x / top[3]))
    .join(', ')})`
}

/** Luas bentuk cembung di sekeliling titik-titik. */
function hull(p: number[]) {
  const at = p.length / 2
  let area = 0,
    i = 0
  for (let k = 1; k < at; k++) if (p[k * 2] < p[i * 2]) i = k
  const start = i
  for (let step = 0; step < at; step++) {
    let j = i ? 0 : 1
    for (let k = 0; k < at; k++)
      if (
        (p[j * 2] - p[i * 2]) * (p[k * 2 + 1] - p[i * 2 + 1]) <
        (p[j * 2 + 1] - p[i * 2 + 1]) * (p[k * 2] - p[i * 2])
      )
        j = k
    area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
    i = j
    if (i === start) break
  }
  return Math.abs(area) / 2
}

/** Ukuran benda yang modelnya dibentuk dari siluet. Null kalau siluetnya terpotong tepi foto atau terlalu kecil. */
function cutout(look: Look, base: Size): Estimate | null {
  const { mask, width: W, height: H } = look
  let x0 = W,
    x1 = -1,
    y0 = H,
    y1 = -1,
    n = 0,
    cut = 0
  mask.forEach((v, i) => {
    if (!v) return
    const x = i % W,
      y = Math.floor(i / W)
    n++
    if (!x || !y || x === W - 1 || y === H - 1) cut++
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  })
  if (n < W * H * 0.03 || cut > (W + H) * 0.3) return null
  const w = x1 - x0 + 1,
    h = y1 - y0 + 1
  const k = Math.max(base.l, base.w, base.h) / Math.max(w, h)
  const thick = Math.min(base.l, base.w, base.h, (Math.min(w, h) * k) / 2)
  return { size: { l: w * k, w: Math.max(thick, 0.5), h: h * k }, fitted: true, look }
}
