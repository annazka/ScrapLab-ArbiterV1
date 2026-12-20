import type { Outline } from './vision'

/** Kotak di sekeliling benda, 0..1 dari lebar dan tinggi foto. */
export type Box = [left: number, top: number, right: number, bottom: number]

/** Kotak satu benda. Bintik yang terpisah dan jauh lebih kecil dari bendanya tidak ikut dihitung. */
export function boxOf({
  mask,
  width,
  height,
}: Pick<Outline, 'mask' | 'width' | 'height'>): Box | undefined {
  const seen = new Uint8Array(mask.length)
  const bits: { area: number; box: Box }[] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    let [l, t, r, b] = [width, height, -1, -1]
    const todo = [start]
    seen[start] = 1
    let area = 0
    for (let i = todo.pop(); i !== undefined; i = todo.pop()) {
      const x = i % width,
        y = (i - x) / width
      area++
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
      for (const [n, inside] of [
        [i - 1, x > 0],
        [i + 1, x < width - 1],
        [i - width, y > 0],
        [i + width, y < height - 1],
      ] as const)
        if (inside && mask[n] && !seen[n]) {
          seen[n] = 1
          todo.push(n)
        }
    }
    bits.push({ area, box: [l, t, r + 1, b + 1] })
  }
  if (!bits.length) return
  const most = Math.max(...bits.map((x) => x.area))
  const real = bits.filter((x) => x.area >= most * 0.05).map((x) => x.box)
  const edge = (k: number, pick: typeof Math.min) => pick(...real.map((x) => x[k]))
  return [
    edge(0, Math.min) / width,
    edge(1, Math.min) / height,
    edge(2, Math.max) / width,
    edge(3, Math.max) / height,
  ]
}

/** Urutan membaca: baris demi baris dari atas, tiap baris dari kiri. Yang tanpa kotak di belakang. */
export function inOrder<T>(list: T[], box: (x: T) => Box | undefined): T[] {
  const placed = list.flatMap((x) => {
    const b = box(x)
    return b ? [{ x, b, mid: (b[1] + b[3]) / 2 }] : []
  })
  placed.sort((a, b) => a.mid - b.mid)
  const rows: (typeof placed)[] = []
  for (const p of placed) {
    const row = rows.at(-1)
    // masih sebaris selama tengahnya di atas sisi bawah barang pertama di baris itu
    if (row && p.mid < row[0].b[3]) row.push(p)
    else rows.push([p])
  }
  return [
    ...rows.flatMap((row) => row.sort((a, b) => a.b[0] - b.b[0]).map((p) => p.x)),
    ...list.filter((x) => !box(x)),
  ]
}

/**
 * Bagian foto untuk foto satu benda: kotaknya ditambah sedikit ruang, lalu diperlebar supaya
 * tidak lebih sempit dari 3:4 atau lebih lebar dari 4:3. Hasilnya dalam piksel foto.
 * Kosong kalau bendanya sudah hampir memenuhi foto.
 */
export function zoomTo(box: Box, width: number, height: number) {
  let [l, t, r, b] = [box[0] * width, box[1] * height, box[2] * width, box[3] * height]
  if ((r - l) * (b - t) > 0.6 * width * height) return
  const pad = 0.12 * Math.max(r - l, b - t)
  ;[l, t, r, b] = [l - pad, t - pad, r + pad, b + pad]
  const w = r - l,
    h = b - t
  const grow = (from: number, to: number, size: number, want: number) => {
    const extra = Math.max(0, want - (to - from)) / 2
    let a = from - extra,
      z = to + extra
    if (a < 0) [a, z] = [0, z - a]
    if (z > size) [a, z] = [Math.max(0, a - (z - size)), size]
    return [Math.max(0, a), Math.min(size, z)]
  }
  ;[l, r] = grow(l, r, width, h * 0.75)
  ;[t, b] = grow(t, b, height, w * 0.75)
  return { x: Math.round(l), y: Math.round(t), w: Math.round(r - l), h: Math.round(b - t) }
}
