import * as THREE from 'three'

/**
 * Bentuk tali saat disimpul, dihitung ulang tiap frame dari beberapa angka (silang, masuk, tarik).
 * Semua titik lokal terhadap simpul: x ke kanan, y ke atas, z ke arah penonton.
 */
type P = THREE.Vector3
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const mix = THREE.MathUtils.lerp
const ease = (x: number) => x * x * (3 - 2 * x)
const TURNS = Math.PI * 3 // setengah simpul = dua tali saling melilit tiga kali setengah putaran

function bezier(a: P, b: P, c: P, d: P, n: number): P[] {
  const k = new THREE.CubicBezierCurve3(a, b, c, d)
  return Array.from({ length: n }, (_, i) => k.getPoint(i / (n - 1)))
}
function lengths(p: P[]) {
  const s = [0]
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + p[i].distanceTo(p[i - 1]))
  return s
}
/** Titik pada jarak d sepanjang garis, beserta indeks ruasnya. */
function along(p: P[], s: number[], d: number, hint = 0): [P, number] {
  let i = hint
  while (i < p.length - 2 && s[i + 1] < d) i++
  const seg = s[i + 1] - s[i] || 1
  return [p[i].clone().lerp(p[i + 1], THREE.MathUtils.clamp((d - s[i]) / seg, 0, 1)), i]
}
/** n titik berjarak sama dari pangkal sampai jarak `to`. */
function resample(p: P[], n: number, to?: number): P[] {
  const s = lengths(p)
  const end = to ?? s[s.length - 1]
  let h = 0
  return Array.from({ length: n }, (_, i) => {
    const [q, k] = along(p, s, (end * i) / (n - 1), h)
    h = k
    return q
  })
}

/** Tali yang bentuknya boleh berubah tiap frame; `show` = indeks titik terakhir yang terlihat (boleh pecahan). */
export function createStrand(r: number) {
  const M = 260,
    S = 10
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array((M + 1) * (S + 1) * 3),
    nor = new Float32Array(pos.length),
    uv = new Float32Array((M + 1) * (S + 1) * 2)
  const idx: number[] = []
  for (let i = 0; i < M; i++)
    for (let j = 0; j < S; j++) {
      const a = i * (S + 1) + j,
        b = a + S + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  geo.setIndex(idx)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const CAP = [0, 0.25, 0.7]
  function set(path: P[], show = path.length - 1) {
    const s = lengths(path)
    const k = THREE.MathUtils.clamp(Math.floor(show), 0, path.length - 2)
    const total = Math.max(0.01, s[k] + (s[k + 1] - s[k]) * THREE.MathUtils.clamp(show - k, 0, 1))
    const tip = Math.min(r, total / 4)
    const pts: P[] = [],
      ds: number[] = []
    let h = 0
    for (let i = 0; i <= M; i++) {
      // cincin dirapatkan di kedua ujung supaya ujung talinya membulat
      const d =
        i < 3
          ? CAP[i] * tip
          : i > M - 3
            ? total - CAP[M - i] * tip
            : mix(tip, total - tip, (i - 3) / (M - 6))
      const [q, n] = along(path, s, d, h)
      h = n
      pts.push(q)
      ds.push(d)
    }
    const t = v(0, 0, 0),
      n = v(0, 0, 0),
      b = v(0, 0, 0),
      o = v(0, 0, 0)
    for (let i = 0; i <= M; i++) {
      t.copy(pts[Math.min(M, i + 2)]).sub(pts[Math.max(0, i - 2)])
      if (t.lengthSq() < 1e-10) t.set(0, 1, 0)
      t.normalize()
      if (!i) n.set(Math.abs(t.y) < 0.9 ? 0 : 1, Math.abs(t.y) < 0.9 ? 1 : 0, 0)
      n.addScaledVector(t, -n.dot(t)).normalize()
      b.crossVectors(t, n)
      const end = Math.min(ds[i], total - ds[i]) / r
      const rad = end >= 1 ? r : r * Math.sqrt(Math.max(0, 1 - (1 - end) ** 2))
      for (let j = 0; j <= S; j++) {
        const g = (j / S) * Math.PI * 2,
          w = i * (S + 1) + j
        o.copy(n).multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g))
        o.toArray(nor, w * 3)
        pos[w * 3] = pts[i].x + o.x * rad
        pos[w * 3 + 1] = pts[i].y + o.y * rad
        pos[w * 3 + 2] = pts[i].z + o.z * rad
        uv[w * 2] = ds[i] / 0.8
        uv[w * 2 + 1] = j / S
      }
    }
    for (const a of ['position', 'normal', 'uv']) geo.attributes[a].needsUpdate = true
    geo.boundingBox = null
    geo.boundingSphere = null
  }
  return { geo, set }
}

/** Tali dilipat dua mengikuti garis c sampai jarak p: jalur pergi, ujung lingkaran, lalu jalur pulang. */
function fold(c: P[], s: number[], p: number, ear: number, width: number, until: number) {
  const N = 110
  const z = v(0, 0, 1)
  const total = s[s.length - 1]
  const side = (d: number, k: number) => {
    const [q] = along(c, s, d)
    const [a] = along(c, s, Math.max(0, d - 0.15)),
      [b] = along(c, s, Math.min(total, d + 0.15))
    const n = b.sub(a).normalize().cross(z)
    if (n.lengthSq() < 0.05) n.set(1, 0, 0)
    n.normalize()
    const left = Math.max(0, p - d)
    const open = left < ear ? Math.sin(Math.PI * (left / ear) ** 0.7) : 0
    const w = 0.21 * Math.min(1, Math.sqrt(left / 0.3)) + width * open
    return q.addScaledVector(n, k * w)
  }
  const go = Array.from({ length: N }, (_, i) => side((p * i) / (N - 1), 1))
  const back = Array.from({ length: N }, (_, i) => side(p - ((p - until) * (i + 1)) / N, -1))
  return { go, back }
}

/** Keadaan simpul dua ujung, 0..1 tiap gerakan. Awalan a = ujung biru, b = ujung oranye. */
export const tieState = () => ({
  a0: 0, // dibawa ke depan
  b0: 0,
  a1: 0, // lilitan pertama
  b1: 0,
  tight1: 0,
  aFold: 0, // pita: ujung dilipat jadi telinga
  bFold: 0,
  aBend: 0, // ujung dibelokkan balik
  bBend: 0,
  a2: 0, // lilitan kedua
  b2: 0,
  open: 1, // lebar telinga pita
  tight2: 0,
})
export type TieState = ReturnType<typeof tieState>
export type TieShape = {
  bow: boolean
  tail: number
  /** tali dari lilitan menuju simpul, dari jauh ke dekat */
  left: P[]
  right: P[]
  /** jarak ekstra dari benda, kalau simpul melewati lilitan lain */
  lift: number
}

/** Jalur satu ujung tali. m = 1 ujung kiri (biru, yang melilit), m = -1 ujung kanan (oranye, diam). */
export function tiePath(q: TieState, shape: TieShape, m: 1 | -1) {
  const first = m === 1
  const { bow } = shape
  const t1 = ease(q.tight1),
    t2 = ease(q.tight2)
  const a1 = mix(first ? 1.05 : 0.22, 0.23, t1),
    w1 = mix(2.5, 0.72, t1),
    z1 = mix(2.6, 0.5 + shape.lift, t1),
    y1 = mix(0, -0.3, t1)
  const thick = bow ? 0.34 : 0.23
  const a2 = mix(first ? (bow ? 1.2 : 1.05) : bow ? 0.4 : 0.22, thick, t2),
    w2 = mix(bow ? 2.2 : 2.3, 0.72, t2),
    z2 = mix(2.4, thick + 0.32 + shape.lift, t2),
    y2 = y1 + mix(bow ? 2.4 : 2.3, 0.78, t2)
  const twist = (dir: number, y: number, z: number, w: number, a: number) =>
    Array.from({ length: 90 }, (_, i) => {
      const u = i / 89,
        f = u * TURNS
      return v(dir * (2 * w * u - w), y - Math.cos(f) * a, z + m * Math.sin(f) * a)
    })

  // tali dari lilitan ke simpul; makin kencang makin dekat ke tengah
  const raw = first ? shape.left : shape.right
  const s = lengths(raw)
  const far = s[s.length - 1]
  const cut = mix(Math.min(0.2, far * 0.2), Math.max(0.2, far - 0.9), t1)
  const stand = raw.filter((_, i) => s[i] < cut).map((p) => p.clone())
  const [anchor, ai] = along(raw, s, cut)
  const dir = raw[Math.min(raw.length - 1, ai + 1)].clone().sub(raw[ai]).normalize()
  const tw1 = twist(m, y1, z1, w1, a1)
  const gap = anchor.distanceTo(tw1[0])
  stand.push(
    ...bezier(
      anchor,
      anchor
        .clone()
        .addScaledVector(dir, gap * 0.4)
        .add(v(0, 0, shape.lift * 0.8)),
      tw1[0].clone().add(v(-m * gap * 0.4, 0, 0)),
      tw1[0],
      24,
    ),
  )
  const path = [...resample(stand, 40), ...tw1.slice(1)]
  const at1 = path.length - 1

  // garis sesudah lilitan pertama: membelok balik, melilit ke arah sebaliknya, lalu keluar
  const out = tw1[tw1.length - 1]
  const tw2 = twist(-m, y2, z2, w2, a2)
  const bend = v(m * mix(1.5, 0.45, t2), 0, 0)
  const exit = tw2[tw2.length - 1]
  const ear = 3.6
  const end = exit
    .clone()
    .add(
      bow
        ? v(-m * ear, mix(0.9, -0.1, t2), mix(0.5, 0.1, t2))
        : v(-m * mix(2, 0.55, t2), mix(1.2, -shape.tail, t2), 0.25),
    )
  const line = resample(
    [
      ...bezier(out, out.clone().add(bend), tw2[0].clone().add(bend), tw2[0], 24),
      ...tw2.slice(1),
      ...bezier(
        exit,
        exit.clone().add(v(-m * (bow ? 1.4 : 0.8), 0, 0)),
        end.clone().add(bow ? v(m * 1.2, 0.3, 0) : v(0, mix(-0.5, shape.tail * 0.5, t2), 0)),
        end,
        24,
      ).slice(1),
    ],
    170,
  )
  const len = lengths(line)
  const total = len[len.length - 1]
  // sebelum dibelokkan, sisa ujungnya bebas mengarah ke luar
  const b = ease(first ? q.aBend : q.bBend)
  const free = v(m * 0.62, 0.75, first ? 0.34 : 0.1).normalize()
  if (b < 1)
    line.forEach((p, i) => {
      const d = len[i]
      const f = out.clone().addScaledVector(free, d)
      f.x += m * 0.3 * (1 - Math.exp(-d / 0.4))
      p.lerpVectors(f, p.clone(), b)
      p.z += Math.sin(Math.PI * b) * (first ? 1 : 0.4) * Math.min(1, d)
    })
  const ls = lengths(line)
  const reach = mix(bow ? ear + 0.4 : 2.6, total, first ? q.a2 : q.b2) * (ls[ls.length - 1] / total)
  const folded = first ? q.aFold : q.bFold
  const N = bow ? 109 : 149
  let show: number
  if (bow) {
    const f = fold(line, ls, reach, ear, 0.75 * q.open * Math.min(1, folded * 1.5), 0.5)
    const from = f.back[f.back.length - 1]
    const tip = v(m * 0.55, y1 - shape.tail, z1 + 0.35)
    path.push(
      ...f.go.slice(1),
      ...f.back,
      ...bezier(
        from,
        from.clone().add(v(-m * 0.5, 0, 0.5)),
        tip.clone().add(v(0, shape.tail * 0.55, 0.15)),
        tip,
        30,
      ).slice(1),
    )
    show = at1 + N + folded * (path.length - 1 - at1 - N)
  } else {
    path.push(...resample(line, N + 1, reach).slice(1))
    show = path.length - 1
  }
  // ujung bebas baru ikut terlihat sesudah lilitan pertama selesai
  const g0 = first ? q.a0 : q.b0,
    g1 = first ? q.a1 : q.b1
  if (g0 < 1) show = Math.max(0.5, g0 * 39)
  else if (g1 < 1) show = g1 < 0.8 ? mix(39, at1, g1 / 0.8) : at1 + ((g1 - 0.8) / 0.2) * N
  return { path, show }
}

/** Simpul tunggal penahan di ujung tali. */
export const stopState = () => ({ rise: 0, bend: 0, go: 0, tight: 0 })
export type StopState = ReturnType<typeof stopState>
/** Nilai `go` saat ujungnya baru saja menyilang di depan. */
export const STOP_CROSS = 0.42
/** Panjang simpul penahan yang sudah kencang, dari pangkal sampai ujungnya. */
export const STOP_LENGTH = 2.1
export function stopPath(q: StopState) {
  const t = ease(q.tight)
  const sc = mix(0.6, 0.2, t),
    za = mix(0.75, 0.22, t)
  const y = 2.3 * sc + 0.1
  const ear = mix(1.6, 1.1, t)
  const base = 0.2
  const pts = [v(0, -base, 0), v(0, 0.1 - base * 0.5, 0)]
  const c = 0.35
  // saat kencang, simpulnya duduk di tengah tali
  const aside = mix(3, 1.3, t)
  for (let i = 0; i <= 40; i++) {
    const u = Math.PI + c + (i / 40) * (Math.PI * 2 - 2 * c)
    // simpul trefoil yang diputar seperempat, dibuka di sisi kanan
    pts.push(
      v(
        (2 * Math.cos(2 * u) - Math.cos(u) - aside) * sc,
        y + (Math.sin(u) + 2 * Math.sin(2 * u)) * sc,
        Math.sin(3 * u) * za,
      ),
    )
  }
  const top = y + 2.4 * sc
  pts.push(v(0, top, za * 0.4), v(0, top + ear * 0.5, 0), v(0, top + ear, 0))
  const line = resample(smooth(pts), 240)
  const len = lengths(line)
  const total = len[len.length - 1]
  const b = ease(q.bend)
  if (b < 1)
    line.forEach((p, i) => {
      p.lerpVectors(v(0, len[i] - base, 0), p.clone(), b)
      p.z += Math.sin(Math.PI * b) * 1.1 * Math.min(1, len[i] / 5)
    })
  const ls = lengths(line)
  const reach = mix(mix(base, 2.2, q.rise), total, q.go) * (ls[ls.length - 1] / total)
  return { path: resample(line, 200, reach), show: 199 }
}

const smooth = (pts: P[], n = 360) => new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(n)

/**
 * Simpul jerat dari satu utas: ujungnya turun di samping talinya sendiri, melilit keduanya dua kali,
 * lalu masuk ke dalam lilitan. `stand` = tali sebelum simpul, sampai tepat di sisi lilitan yang jauh.
 * Lilitan mulai di tinggi y0 dan bergerak ke arah `dir`; cz = jarak porosnya ke depan.
 * w = lebar tambahan kalau yang dililit beberapa tali berjajar.
 */
function noose(tight: number, y0: number, dir: 1 | -1, cz: number, w = 0) {
  const t = ease(tight)
  const R = mix(1.2, 0.62, t),
    H = NOOSE_TURNS * mix(0.8, 0.42, t),
    s = mix(0.36, 0.22, t)
  const at = (x: number, d: number, z: number) => v(x, y0 + dir * d, cz + z)
  const coil = [
    // berbalik di ujung bawah lilitan
    at(-s - 0.04 - w, -mix(0.55, 0.3, t), -0.16),
    at(-mix(0.85, 0.45, t) - w, -mix(0.72, 0.42, t), -0.3),
  ]
  const N = 48
  for (let i = 0; i <= N; i++) {
    const g = Math.PI * 1.08 - (i / N) * (NOOSE_TURNS * Math.PI * 2 + Math.PI * 0.08)
    coil.push(at(Math.cos(g) * (R + w), (i / N) * H, Math.sin(g) * (R + w * 0.2)))
  }
  const tuck = [
    at(R * 0.45, H + mix(0.4, 0.2, t), R * 0.72),
    at(0.2, H + mix(0.6, 0.34, t), mix(0.42, 0.32, t)),
    at(0.02, H * 0.75, mix(0.34, 0.25, t)),
    at(0.02, 0, mix(0.34, 0.25, t)),
    at(0, -mix(0.9, 0.7, t), 0.42),
    at(-0.12, -mix(1.7, 1.3, t), 0.75),
  ]
  return { H, s, back: -0.14, coil, tuck, at }
}
const NOOSE_TURNS = 2.25

/** Angka gerakan jerat: bend = melengkung lalu turun di samping tali, wrap = melilit, tuck = masuk lilitan. */
export const nooseState = () => ({ bend: 0, wrap: 0, tuck: 0, tight: 0 })
export type NooseState = ReturnType<typeof nooseState>

/** Gabungkan bagian-bagian jalur jadi satu kurva mulus dan hitung sampai mana ujungnya sudah berjalan. */
function walk(stand: P[], k: ReturnType<typeof noose>, q: NooseState) {
  const ctrl = [...stand, ...k.coil, ...k.tuck]
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal')
  const path = curve.getPoints((ctrl.length - 1) * 6)
  const a = stand.length * 6,
    b = a + (k.coil.length - 1) * 6,
    c = path.length - 1
  // bagian tali lebih renggang daripada lilitan: jalankan menurut jarak, bukan menurut nomor titik
  const s = lengths(path)
  const d = q.tuck > 0 ? mix(s[b], s[c], q.tuck) : q.wrap > 0 ? mix(s[a], s[b], q.wrap) : s[a] * q.bend
  let i = 0
  while (i < c - 1 && s[i + 1] < d) i++
  return { path, show: Math.max(0.02, i + (d - s[i]) / (s[i + 1] - s[i] || 1)) }
}

/** Lingkaran gantung di ujung tali: talinya naik, melengkung, lalu diikat ke dirinya sendiri. */
export function loopPath(q: NooseState) {
  const y0 = mix(1.6, 1.1, ease(q.tight))
  const k = noose(q.tight, y0, 1, 0)
  const top = y0 + k.H
  const { s, back } = k
  return walk(
    [
      v(0, 0, 0),
      v(0, 0.3, 0),
      v(s, y0 - 0.1, back),
      v(s, y0 + k.H * 0.5, back),
      v(s, top + 0.2, back),
      v(1.25, top + 1.9, 0),
      v(0.95, top + 3.3, 0),
      v(0, top + 3.9, 0),
      v(-0.95, top + 3.3, 0),
      v(-1.25, top + 1.9, 0),
      v(-s, top + 0.2, back),
      v(-s, y0 + k.H * 0.5, back),
      v(-s, y0, back),
    ],
    k,
    q,
  )
}

/**
 * Lingkaran gantung dari `n` tali sekaligus: semua ujungnya dijajarkan, dilipat bersama jadi lingkaran,
 * lalu tali terluar (nomor n - 1) melilit semuanya dua kali. `r` = nomor tali, dari kiri ke kanan.
 */
export function bundlePath(q: NooseState, n: number, r: number) {
  const t = ease(q.tight)
  const y0 = mix(1.9, 1.5, t)
  const g = mix(0.4, 0.32, t)
  const k = noose(q.tight, y0, 1, 0, g * (n - 1))
  const top = y0 + k.H
  const x = k.s + g * r,
    z = k.back + (r % 2 ? 0.14 : -0.12),
    out = 0.43 * r
  const start = bundleEnd(n, r)
  const stand = [
    start,
    start.clone().add(v(0, 0.3, 0)),
    v(x, y0 - 0.1, z),
    v(x, y0 + k.H * 0.5, z),
    v(x, top + 0.2, z),
    v(1.25 + out, top + 1.9, 0),
    v(0.95 + out * 0.75, top + 3.3 + out * 0.5, 0),
    v(0, top + 3.9 + out, 0),
    v(-0.95 - out * 0.75, top + 3.3 + out * 0.5, 0),
    v(-1.25 - out, top + 1.9, 0),
    v(-x, top + 0.2, z),
    v(-x, y0 + k.H * 0.5, z),
    v(-x, y0, z),
  ]
  if (r === n - 1) return walk(stand, k, q)
  // tali lain hanya ikut dilipat; ujungnya tersisa sedikit di bawah lilitan
  stand.push(v(-x - 0.05, y0 - 0.6, z), v(-x - 0.3, y0 - 1.2 - 0.25 * r, 0.1))
  const path = new THREE.CatmullRomCurve3(stand, false, 'centripetal').getPoints(150)
  const s = lengths(path)
  const d = s[150] * q.bend
  let i = 0
  while (i < 149 && s[i + 1] < d) i++
  return { path, show: Math.max(0.02, i + (d - s[i]) / (s[i + 1] - s[i] || 1)) }
}
/** Letak tali nomor `r` tepat di bawah simpul: berjajar, tidak menumpuk di satu titik. */
export const bundleEnd = (n: number, r: number) => v((r - (n - 1) / 2) * 0.42, 0, 0)

/** Tali gantungan di belakang: masuk ke bawah lilitan, naik lagi, lalu diikat ke dirinya sendiri. */
export function hitchPath(q: NooseState, from: P[]) {
  const z = 0.75
  const y1 = mix(3.5, 2.3, ease(q.tight))
  const k = noose(q.tight, y1, -1, z)
  const low = y1 - k.H
  const { s, back } = k
  return walk(
    [
      ...from,
      v(s, y1 + 0.4, z + back),
      v(s, y1 - k.H * 0.5, z + back),
      v(s, low - 0.1, z + back),
      v(0.12, 0.35, 0.16),
      v(0.02, -0.25, 0.02),
      v(-0.16, mix(-0.75, -0.5, ease(q.tight)), 0.36),
      v(-s - 0.1, 0.1, z * 0.9),
      v(-s, low - 0.1, z + back),
      v(-s, y1 - k.H * 0.5, z + back),
      v(-s, y1, z + back),
    ],
    k,
    q,
  )
}
