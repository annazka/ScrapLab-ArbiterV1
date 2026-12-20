import type { Rule, Spot } from './engine'

type Side = 'l' | 'w' | 'h'
export type Label = { side: Side; width: number; height: number }
export type Rect = [x: number, y: number, width: number, height: number]

const ORDERS: [Side, Side, Side][] = [
  ['l', 'w', 'h'],
  ['l', 'h', 'w'],
  ['w', 'l', 'h'],
  ['h', 'w', 'l'],
  ['w', 'h', 'l'],
  ['h', 'l', 'w'],
]
const AXES = ['x', 'z', 'y'] as const
/** titik-titik di sepanjang garis, untuk mengecek apakah tertutup */
const dots = Array.from({ length: 13 }, (_, i) => i / 12)

/** Sisi mana yang diukur tiap sumbu. Lembaran bisa berdiri di 3D, jadi dicocokkan lewat panjangnya. */
function sidesOf(rules: Rule[], size: Record<Side, number>) {
  let best = ORDERS[0],
    least = Infinity
  for (const order of ORDERS) {
    let off = 0
    for (const r of rules)
      off += Math.abs(Math.log(r.size / Math.max(size[order[AXES.indexOf(r.axis)]], 0.1)))
    if (off < least - 0.05) [best, least] = [order, off]
  }
  return (r: Rule) => best[AXES.indexOf(r.axis)]
}

const at = (a: Spot, u: Spot, t: number): Spot => [a[0] + u[0] * t, a[1] + u[1] * t]
const path = (...p: Spot[]) => 'M' + p.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')
function unit(a: Spot, b: Spot) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const u: Spot = length ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [1, 0]
  return { u, length }
}
const middle = (a: Spot, b: Spot): Spot => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

/**
 * Garis panah di sekitar model dan letak angkanya, dalam piksel panel. Angkanya duduk di atas garis
 * kalau muat, kalau tidak di sisi luarnya, dan tidak pernah menutupi angka atau tombol lain.
 */
export function layRules(
  rules: Rule[],
  size: Record<Side, number>,
  labels: Label[],
  [W, H]: [number, number],
  taken: Rect[] = [],
) {
  const sideOf = sidesOf(rules, size)
  const px = (p: Spot): Spot => [p[0] * W, p[1] * H]
  let lines = '',
    ends = '',
    tips = ''
  const put = rules.map((rule) => {
    const [a, b] = rule.line.map(px),
      [ea, eb] = rule.edge.map(px)
    const { u, length } = unit(a, b)
    const mid = middle(a, b),
      from = middle(ea, eb)
    let out: Spot = [-u[1], u[0]]
    const away: Spot = [mid[0] - from[0], mid[1] - from[1]]
    if (out[0] * away[0] + out[1] * away[1] < 0) out = [-out[0], -out[1]]
    for (const [edge, end] of [
      [ea, a],
      [eb, b],
    ]) {
      const g = unit(edge, end)
      if (g.length > 4) ends += path(at(edge, g.u, 4), at(end, g.u, 5))
    }
    const head = Math.min(9, length / 2.6)
    lines += path(at(a, u, head * 0.7), at(b, u, -head * 0.7))
    for (const [end, way] of [
      [a, 1],
      [b, -1],
    ] as const) {
      const back = at(end, u, head * way)
      tips += path(end, at(back, out, head * 0.46), at(back, out, -head * 0.46)) + 'Z'
    }
    return { side: sideOf(rule), a, b, u, mid, out, length }
  })
  const busy = [...taken]
  const spots: Partial<Record<Side, Spot>> = {}
  for (const q of put.sort((a, b) => b.length - a.length)) {
    const label = labels.find((x) => x.side === q.side)
    if (!label) continue
    const { width: w, height: h } = label
    const clear = ([x, y]: Spot) =>
      !busy.some(
        (o) => x < o[0] + o[2] + 4 && x + w + 4 > o[0] && y < o[1] + o[3] + 3 && y + h + 3 > o[1],
      )
    /** tidak menutupi garis mana pun */
    const bare = ([x, y]: Spot) =>
      !put.some((l) =>
        dots.some((k) => {
          const [px, py] = at(l.a, l.u, k * l.length)
          return px > x - 3 && px < x + w + 3 && py > y - 3 && py < y + h + 3
        }),
      )
    const inside = ([x, y]: Spot): Spot => [
      Math.max(6, Math.min(W - w - 6, x)),
      Math.max(6, Math.min(H - h - 6, y)),
    ]
    // ruang yang dipakai angkanya di sepanjang garis
    const along = Math.abs(q.out[1]) * w + Math.abs(q.out[0]) * h
    const reach = (Math.abs(q.out[0]) * w + Math.abs(q.out[1]) * h) / 2
    const center = ([x, y]: Spot) => inside([x - w / 2, y - h / 2])
    const tries: Spot[] = []
    if (q.length > along + 30) tries.push(center(q.mid))
    const beside: Spot[] = []
    for (let t = 4; t < 60; t += 6) beside.push(center(at(q.mid, q.out, reach + t)))
    // melewati ujung garisnya, seperti di gambar teknik
    const past = (Math.abs(q.u[0]) * w + Math.abs(q.u[1]) * h) / 2 + 6
    beside.push(center(at(q.a, q.u, -past)), center(at(q.b, q.u, past)))
    tries.push(...beside.filter(bare), ...beside)
    let spot = tries.find(clear)
    // tidak ada tempat di dekat garisnya: cari sela terdekat
    if (!spot) {
      let near = Infinity
      spot = tries[0]
      for (let y = 6; y <= H - h - 6; y += 8)
        for (let x = 6; x <= W - w - 6; x += 8) {
          const d = Math.hypot(x + w / 2 - q.mid[0], y + h / 2 - q.mid[1])
          if (d < near && clear([x, y])) [near, spot] = [d, [x, y]]
        }
    }
    busy.push([...spot, w, h])
    spots[q.side] = spot
  }
  return { lines, ends, tips, spots }
}
