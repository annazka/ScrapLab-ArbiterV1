import type { Kind } from './catalog'
import type { Cut } from './measure'

/** Foto berisi beberapa benda: satu topeng per benda, dihitung dari titik-titik yang ditanyakan ke model pemisah. */
export type Picture = { data: ArrayLike<number>; width: number; height: number }
/** Topeng 0/1 pada kisi kecil; `score` keyakinan model, `steady` seberapa tegas tepinya. */
export type Piece = { mask: Uint8Array; area: number; edge: number; score: number }
export type Grid = { width: number; height: number }

/** Bagian yang tumpang tindih. */
export function overlap(a: Uint8Array, b: Uint8Array) {
  let n = 0
  for (let i = 0; i < a.length; i++) n += a[i] & b[i]
  return n
}

/** Ubah keluaran model (256×256 per topeng) menjadi potongan yang tegas. */
export function pieces(logits: Float32Array, scores: ArrayLike<number>, { width: W, height: H }: Grid) {
  const out: Piece[] = []
  for (let m = 0; m < scores.length; m++) {
    if (scores[m] < 0.8) continue
    const mask = new Uint8Array(W * H)
    let area = 0,
      sure = 0,
      maybe = 0,
      rim = 0
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = logits[m * 65536 + y * 256 + x]
        if (v > 1) sure++
        if (v > -1) maybe++
        if (v <= 0) continue
        mask[y * W + x] = 1
        area++
        if (!x || !y || x === W - 1 || y === H - 1) rim++
      }
    if (sure < maybe * 0.8 || area < W * H * 0.003) continue
    out.push({ mask, area, edge: rim / (2 * (W + H)), score: (scores[m] * sure) / maybe })
  }
  return out
}

/** Buang potongan yang hampir sama, simpan yang paling meyakinkan. */
export function distinct(list: Piece[]) {
  const keep: Piece[] = []
  for (const p of [...list].sort((a, b) => b.score - a.score))
    if (
      !keep.some((k) => {
        const n = overlap(p.mask, k.mask)
        return n > 0.8 * (p.area + k.area - n)
      })
    )
      keep.push(p)
  return keep
}

export const SIDE = 224
export const MEAN = [0.48145466, 0.4578275, 0.40821073]
export const STD = [0.26862954, 0.26130258, 0.27577711]

/** Dua gambar kecil untuk dikenali: benda dengan sekitarnya, dan benda saja di atas abu-abu. */
export function portraits(img: Picture, mask: Uint8Array, { width: W, height: H }: Grid) {
  const channels = img.data.length / (img.width * img.height)
  let x0 = W,
    x1 = 0,
    y0 = H,
    y1 = 0
  mask.forEach((v, i) => {
    if (!v) return
    const x = i % W,
      y = Math.floor(i / W)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x + 1)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y + 1)
  })
  const kx = img.width / W,
    ky = img.height / H
  const size = Math.max((x1 - x0) * kx, (y1 - y0) * ky) * 1.12
  const left = ((x0 + x1) / 2) * kx - size / 2,
    top = ((y0 + y1) / 2) * ky - size / 2
  const area = SIDE * SIDE
  const out = new Float32Array(2 * 3 * area)
  const step = size / SIDE,
    n = Math.max(1, Math.min(4, Math.round(step)))
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const sum = [0, 0, 0, 0, 0, 0]
      for (let a = 0; a < n; a++)
        for (let b = 0; b < n; b++) {
          const px = Math.floor(left + (x + (b + 0.5) / n) * step),
            py = Math.floor(top + (y + (a + 0.5) / n) * step)
          const inside = px >= 0 && py >= 0 && px < img.width && py < img.height
          const own =
            inside &&
            mask[Math.min(H - 1, Math.floor(py / ky)) * W + Math.min(W - 1, Math.floor(px / kx))]
          for (let c = 0; c < 3; c++) {
            const v = inside ? img.data[(py * img.width + px) * channels + c] : 128
            sum[c] += v
            sum[c + 3] += own ? v : 128
          }
        }
      for (let c = 0; c < 6; c++)
        out[c * area + y * SIDE + x] = (sum[c] / (n * n) / 255 - MEAN[c % 3]) / STD[c % 3]
    }
  return out
}

/** Hasil pengenalan satu potongan: jenis paling mungkin, seberapa yakin, dan kemungkinan itu tangan. */
export type Verdict = { kind: Kind; name: string; sure: number; hand: number; tone: number[] }
export type Item = {
  kind: Kind
  name: string
  mask: Uint8Array
  /** tangan atau benda lain yang mungkin menutupi benda ini */
  cover: Uint8Array
  /** siluet cadangan yang lebih luas, dipakai kalau yang utama tidak pas */
  wider?: Uint8Array
  /** topeng sebelum bagian yang tertutup dikurangi */
  whole: Uint8Array
}
/** `whole` = potongan yang dinilai, sebelum tutupnya ditambahkan. */
type Judged = Piece & Verdict & { whole?: Uint8Array }

/** Kumpulan sel tersambung, dari yang terbesar. Bagian tipis diputus dulu supaya noda tidak ikut menempel. */
function islands(mask: Uint8Array, { width: W, height: H }: Grid) {
  const near = (from: Uint8Array, value: number, r: number) => {
    const out = from.slice()
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (from[y * W + x] !== value) continue
        for (let b = Math.max(0, y - r); b <= Math.min(H - 1, y + r); b++)
          for (let a = Math.max(0, x - r); a <= Math.min(W - 1, x + r); a++) out[b * W + a] = value
      }
    return out
  }
  const core = near(mask, 0, 2)
  const seen = new Uint8Array(W * H)
  const out: Uint8Array[] = []
  for (let i = 0; i < core.length; i++) {
    if (!core[i] || seen[i]) continue
    const part = new Uint8Array(W * H)
    const queue = [i]
    seen[i] = 1
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q],
        x = k % W
      part[k] = 1
      for (const j of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W])
        if (j >= 0 && j < core.length && core[j] && !seen[j]) {
          seen[j] = 1
          queue.push(j)
        }
    }
    out.push(near(part, 1, 3).map((v, j) => v & mask[j]))
  }
  return out
    .map((m) => ({ mask: m, area: m.reduce((s, v) => s + v, 0) }))
    .sort((a, b) => b.area - a.area)
}

/** Bagian keliling `a` yang menempel pada `b`. */
function contact(a: Uint8Array, b: Uint8Array, { width: W, height: H }: Grid) {
  let rim = 0,
    hit = 0
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!a[y * W + x]) continue
      let open = false,
        near = false
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const at = (n: number) => {
          const i = x + dx * n,
            j = y + dy * n
          return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1
        }
        if (at(1) >= 0 && a[at(1)]) continue
        open = true
        for (let n = 1; n <= 4; n++) if (at(n) >= 0 && b[at(n)]) near = true
      }
      if (open) rim++
      if (near) hit++
    }
  return rim ? hit / rim : 0
}

/** Titik tengah, arah memanjang, dan panjang sebuah potongan. */
function axis(mask: Uint8Array, W: number) {
  let n = 0,
    x = 0,
    y = 0
  const pts: number[] = []
  mask.forEach((v, i) => {
    if (!v) return
    pts.push(i % W, Math.floor(i / W))
    x += i % W
    y += Math.floor(i / W)
    n++
  })
  x /= n
  y /= n
  let xx = 0,
    xy = 0,
    yy = 0
  for (let i = 0; i < pts.length; i += 2) {
    const a = pts[i] - x,
      b = pts[i + 1] - y
    xx += a * a
    xy += a * b
    yy += b * b
  }
  const turn = Math.atan2(2 * xy, xx - yy) / 2
  const dx = Math.cos(turn),
    dy = Math.sin(turn)
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < pts.length; i += 2) {
    const t = (pts[i] - x) * dx + (pts[i + 1] - y) * dy
    low = Math.min(low, t)
    high = Math.max(high, t)
  }
  return { x, y, dx, dy, long: high - low + 1 }
}
/** Garis tipis: jauh lebih panjang daripada lebarnya. */
const strip = (p: Piece, { width }: Grid) => p.area < 0.14 * axis(p.mask, width).long ** 2
const atRim = (mask: Uint8Array, { width: W, height: H }: Grid) =>
  mask.some((v, i) => v && (i % W === 0 || i % W === W - 1 || i < W || i >= W * (H - 1)))
/** Tutup botol sering menjadi potongan sendiri: cari potongan kecil tepat di ujung benda berleher. */
function caps(item: Piece, pieces: Piece[], grid: Grid) {
  const a = axis(item.mask, grid.width)
  return pieces.filter((p) => {
    if (p.area > item.area * 0.15 || overlap(p.mask, item.mask) > 0.5 * p.area) return false
    const b = axis(p.mask, grid.width)
    const along = Math.abs((b.x - a.x) * a.dx + (b.y - a.y) * a.dy),
      aside = Math.abs((b.y - a.y) * a.dx - (b.x - a.x) * a.dy)
    return along > a.long * 0.4 && aside < along * 0.22 && contact(p.mask, item.mask, grid) > 0.12
  })
}

/** `a` mengelilingi `b` tanpa memuatnya: ubin atau alas tempat `b` berdiri, dengan lubang seukuran `b`. */
function around(a: Uint8Array, b: Piece, { width: W, height: H }: Grid) {
  if (overlap(a, b.mask) > 0.3 * b.area) return false
  const left = new Array<number>(H).fill(W),
    right = new Array<number>(H).fill(-1),
    top = new Array<number>(W).fill(H),
    bottom = new Array<number>(W).fill(-1)
  a.forEach((v, i) => {
    if (!v) return
    const x = i % W,
      y = Math.floor(i / W)
    left[y] = Math.min(left[y], x)
    right[y] = Math.max(right[y], x)
    top[x] = Math.min(top[x], y)
    bottom[x] = Math.max(bottom[x], y)
  })
  let n = 0
  b.mask.forEach((v, i) => {
    const x = i % W,
      y = Math.floor(i / W)
    // tiga sisi cukup: leher botol sering menonjol keluar dari ubinnya
    if (v && +(x > left[y]) + +(x < right[y]) + +(y > top[x]) + +(y < bottom[x]) > 2) n++
  })
  return n > 0.7 * b.area
}

/** Bahan yang hampir selalu hanya bagian atau hiasan kalau menempel pada benda lain. */
const FLAT: Kind[] = ['Cardboard', 'Paper', 'Fabric', 'Wood']
const TRIM: Kind[] = ['Rope', 'Paper', 'Fabric', 'Bottle cap']
/** Paling banyak benda dari satu foto. */
export const MOST = 16
const BOTTLE: Kind[] = ['Plastic bottle', 'Glass jar']
export const group = (k: Kind) => (k === 'Carton' ? 'Cardboard' : k)

/**
 * Pilih benda utuh dari semua potongan: latar dan tangan dibuang, bagian dari benda yang sama digabung,
 * dan benda lain yang berdiri di depannya menjadi benda sendiri.
 */
export async function separate(
  found: Piece[],
  grid: Grid,
  judge: (masks: Uint8Array[]) => Promise<Verdict[]>,
): Promise<{ items: Item[]; missed: number }> {
  const cells = grid.width * grid.height
  const verdicts = await judge(found.map((p) => p.mask))
  const all: Judged[] = found.map((p, i) => ({ ...p, ...verdicts[i] }))
  const hands = all.filter((p) => p.hand > 0.6 && p.area < cells * 0.5 && p.edge < 0.3)
  // jari sering terpisah dari telapak: warnanya sama dan tidak jelas berupa bahan apa pun
  const palm = [...hands].sort((a, b) => b.area - a.area)[0]
  if (palm)
    for (const p of all) {
      if (hands.includes(p) || p.area > palm.area * 0.6 || (p.kind !== 'Other' && p.sure > 0.6)) continue
      // kulit terlihat menembus botol bening: bagian botol itu tetap botol
      if (
        BOTTLE.includes(p.kind) &&
        all.some(
          (q) =>
            q.kind === p.kind &&
            q.sure > 0.85 &&
            q.area > p.area &&
            overlap(p.mask, q.mask) > 0.7 * p.area,
        )
      )
        continue
      if (Math.hypot(...p.tone.map((v, c) => v - palm.tone[c])) < 45) hands.push(p)
    }
  const floor = all.filter(
    (p) =>
      !hands.includes(p) &&
      (p.edge > 0.12 || (p.edge > 0.03 && (p.sure < 0.7 || TRIM.includes(p.kind)))),
  )
  // ubin dan papan lantai yang utuh di dalam foto: warnanya sama dengan lantai di sekelilingnya
  for (const p of all)
    if (
      !hands.includes(p) &&
      !floor.includes(p) &&
      FLAT.includes(p.kind) &&
      p.sure < 0.9 &&
      floor.some(
        (q) =>
          q.edge > 0.12 &&
          Math.hypot(...p.tone.map((v, c) => v - q.tone[c])) < 14 &&
          contact(p.mask, q.mask, grid) > 0.2,
      )
    )
      floor.push(p)
  const rest = new Uint8Array(cells).fill(1)
  for (const p of [...floor, ...hands]) p.mask.forEach((v, i) => v && (rest[i] = 0))
  const hand = new Uint8Array(cells)
  for (const p of hands) p.mask.forEach((v, i) => v && (hand[i] = 1))

  // sisa foto setelah latar dan tangan dibuang: menangkap benda bening yang potongannya tidak pernah utuh
  const solid = all.filter((p) => !floor.includes(p) && !hands.includes(p))
  const spots = islands(rest, grid).filter((c) => c.area > cells * 0.004)
  const chunks = spots
    .filter((c) => c.area > cells * 0.015)
    .slice(0, 6)
    .filter((c) => !solid.some((p) => overlap(p.mask, c.mask) > 0.85 * Math.max(p.area, c.area)))
  const chunkVerdicts = chunks.length ? await judge(chunks.map((c) => c.mask)) : []
  const good = (p: Judged) =>
    p.kind !== 'Other' &&
    p.hand < 0.4 &&
    (p.area > cells * 0.012 || (p.area > cells * 0.01 && !atRim(p.mask, grid))) &&
    p.sure > (TRIM.includes(p.kind) ? 0.7 : 0.45)
  const sharp = solid.filter((p) => good(p) && p.score > 0.8)
  // benda bening yang digenggam: potongan rapinya hanya label atau satu bagian, potongan utuhnya kurang tegas
  const fuller = solid.filter((p) => {
    if (!BOTTLE.includes(p.kind) || !good(p) || p.sure < 0.85 || p.score > 0.8 || p.score < 0.7)
      return false
    const parts = sharp.filter((q) => overlap(p.mask, q.mask) > 0.7 * q.area && q.area < p.area)
    return parts.length > 0 && parts.every((q) => q.kind !== p.kind || q.sure < p.sure - 0.1)
  })
  const whole = sharp.length ? [...sharp, ...fuller] : solid.filter((p) => good(p) && p.score > 0.75)
  const extra: Judged[] = chunks
    .map((c, i) => ({ ...c, edge: 0, score: 0.8, ...chunkVerdicts[i] }))
    .filter((c) => {
      // tanpa potongan utuh, sisa foto inilah bendanya: cukup lebih mirip bahan daripada yang lain
      if (!good({ ...c, sure: c.sure + 0.15 })) return false
      const same = (p: Judged) =>
        group(p.kind) === group(c.kind) && overlap(p.mask, c.mask) > 0.8 * p.area
      // potongan yang sudah mewakili bendanya lebih rapi daripada sisa foto, yang bisa memuat lantai
      if (whole.some((p) => same(p) && p.area > c.area * 0.3)) return false
      if (solid.some((p) => p.sure > 0.45 && same(p) && p.area > c.area * 0.5)) return false
      // beberapa benda utuh yang berdempetan bukan satu benda besar
      const inside = whole.filter(
        (p) => overlap(p.mask, c.mask) > 0.8 * p.area && p.area > c.area * 0.12,
      )
      const apart = inside.filter(
        (p) => !inside.some((q) => q.area > p.area && overlap(p.mask, q.mask) > 0.5 * p.area),
      )
      return apart.length < 2 || apart.reduce((s, p) => s + p.area, 0) < c.area * 0.6
    })

  let items: Judged[] = []
  for (const p of [...whole, ...extra].sort((a, b) => b.area - a.area)) {
    const host = items.find((q) => overlap(p.mask, q.mask) > 0.5 * p.area)
    const touches = items.some((q) => overlap(p.mask, q.mask) > 0)
    if (host) {
      const other = group(host.kind) !== group(p.kind) && !TRIM.includes(p.kind)
      // label botol sering mirip kaleng; benda lain di depannya akan memotong topeng botolnya
      if (host.kind === 'Plastic bottle' && overlap(p.mask, host.mask) > 0.85 * p.area) continue
      if (!other || p.sure < 0.8 || p.score < 0.85 || p.area > host.area * 0.5) continue
    } else if (touches && TRIM.includes(p.kind)) continue
    // sisi gelap atau bayangan yang menempel panjang pada benda lain bukan benda sendiri
    // benda lain yang jelas, misalnya botol yang berdiri di atas kardus, tetap benda sendiri
    const clear = (q: Judged) => group(q.kind) !== group(p.kind) && p.sure >= 0.8 && p.score >= 0.85
    if (
      (p.sure < 0.85 || strip(p, grid)) &&
      items.some((q) => contact(p.mask, q.mask, grid) > 0.25 && (strip(p, grid) || !clear(q)))
    )
      continue
    if (BOTTLE.includes(p.kind)) {
      const lids = caps(p, solid, grid)
      if (lids.length) {
        const mask = p.mask.map((v, i) => v | +lids.some((l) => l.mask[i]))
        items.push({ ...p, mask, whole: p.mask })
        continue
      }
    }
    items.push(p)
  }

  // ubin di sekeliling benda dikenali sebagai benda itu juga: buang ubinnya
  const bare = (list: Judged[]) =>
    list.filter(
      (p) => !list.some((q) => q !== p && group(q.kind) === group(p.kind) && around(p.mask, q, grid)),
    )
  items = bare(items)

  // benda-benda terpisah di atas latar yang jelas: tiap pulau yang belum terwakili adalah satu benda juga
  let missed = 0
  if (spots.length > 1 && floor.some((p) => p.edge > 0.3 && p.score > 0.8)) {
    const free = spots
      .slice(0, 24)
      .filter((c) => !items.some((p) => overlap(p.mask, c.mask) > 0.3 * Math.min(c.area, p.area)))
      // kabel, bayangan, dan celah lantai: tipis panjang, atau terpotong tepi foto
      .filter((c) => c.area > 0.1 * axis(c.mask, grid.width).long ** 2 && !atRim(c.mask, grid))
    const known = (c: { mask: Uint8Array }) => chunks.findIndex((k) => k.mask === c.mask)
    const fresh = free.filter((c) => known(c) < 0)
    const answers = fresh.length ? await judge(fresh.map((c) => c.mask)) : []
    for (const c of free) {
      const own = known(c)
      const verdict = own < 0 ? answers[fresh.indexOf(c)] : chunkVerdicts[own]
      const parts = solid.filter((p) => p.area > c.area * 0.6 && overlap(p.mask, c.mask) > 0.8 * p.area)
      const best = [{ ...c, edge: 0, score: 0.8, ...verdict }, ...parts]
        .filter(
          (p) => p.kind !== 'Other' && p.hand < 0.4 && p.sure > (TRIM.includes(p.kind) ? 0.85 : 0.35),
        )
        .sort((a, b) => b.sure - a.sure)[0]
      if (best) items.push(best)
      else if (items.length > 1 && !hands.length && c.area > cells * 0.008) missed++
    }
  }
  items = bare(items)
  // sisi atau sayap kotak yang terpotong sendiri: berada di dalam, atau mencuat dari, garis luar benda sejenis yang jauh lebih besar
  const frame = (m: Uint8Array) => {
    let x0 = grid.width,
      x1 = -1,
      y0 = grid.height,
      y1 = -1
    m.forEach((v, i) => {
      if (!v) return
      const x = i % grid.width,
        y = Math.floor(i / grid.width)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    })
    return [x0, y0, x1 + 1, y1 + 1] as const
  }
  const inside = (p: Judged, q: Judged) => {
    let [x0, y0, x1, y1] = frame(q.mask)
    // sayap kotak yang terbuka mencuat ke luar badan kotak
    if (p.area < q.area * 0.2) {
      const dx = (x1 - x0) * 0.4,
        dy = (y1 - y0) * 0.6
      ;[x0, y0, x1, y1] = [x0 - dx, y0 - dy, x1 + dx, y1 + dy]
    }
    let n = 0
    p.mask.forEach((v, i) => {
      const x = i % grid.width,
        y = Math.floor(i / grid.width)
      if (v && x >= x0 && x < x1 && y >= y0 && y < y1) n++
    })
    return n > 0.8 * p.area
  }
  items = items.filter(
    (p) =>
      BOTTLE.includes(p.kind) ||
      !items.some((q) => q !== p && q.area > p.area && group(q.kind) === group(p.kind) && inside(p, q)),
  )
  missed += Math.max(0, items.length - MOST)
  const list = items.slice(0, MOST).map((p) => {
    const cover = hand.slice()
    // yang lebih kecil dan menindih berada di depan
    for (const q of items)
      if (
        q !== p &&
        q.area < p.area &&
        (overlap(q.mask, p.mask) > 0.5 * q.area || contact(q.mask, p.mask, grid) > 0.25)
      )
        q.mask.forEach((v, i) => v && (cover[i] = 1))
    const seen = (mask: Uint8Array) => mask.map((v, i) => (cover[i] ? 0 : v))
    // sisa foto di tempat yang sama memuat sisi yang terlewat, misalnya bagian bawah kotak yang gelap
    const wider = chunks.find(
      (c) => c.mask !== p.mask && c.area < p.area * 1.5 && overlap(c.mask, p.mask) > 0.8 * p.area,
    )
    return {
      kind: p.kind,
      name: p.name,
      mask: seen(p.mask),
      wider: wider && seen(wider.mask),
      cover,
      whole: p.whole ?? p.mask,
    }
  })
  return { items: list, missed }
}

/** Warna rata-rata satu potongan. */
export function tone(img: Picture, mask: Uint8Array, { width: W, height: H }: Grid) {
  const channels = img.data.length / (img.width * img.height)
  const sum = [0, 0, 0]
  let n = 0
  mask.forEach((v, i) => {
    if (!v) return
    const x = Math.floor((((i % W) + 0.5) / W) * img.width),
      y = Math.floor(((Math.floor(i / W) + 0.5) / H) * img.height)
    for (let c = 0; c < 3; c++) sum[c] += img.data[(y * img.width + x) * channels + c]
    n++
  })
  return sum.map((v) => v / (n || 1))
}
/** Warna kulit apa pun lebih merah daripada hijau; logo hitam dan bercak cahaya matahari tidak. */
export const skin = ([red, green, blue]: number[]) =>
  red > green * 1.15 && green > blue * 0.85 && blue > red * 0.3

/** Titik tanya: dulu di tepi foto untuk mengenali latar, lalu merata di bagian yang bukan latar. */
export async function collect(
  width: number,
  height: number,
  ask: (points: [number, number][]) => Promise<Piece[]>,
) {
  const inset = 14
  const across = [inset, width / 2, width - inset],
    down = [inset, height / 2, height - inset]
  const rim = down.flatMap((y, j) => across.map((x, i) => [x, y, i, j] as const))
  const first = await ask(rim.filter(([, , i, j]) => i !== 1 || j !== 1).map(([x, y]) => [x, y]))
  const back = first.filter((p) => p.edge > 0.12)
  const grid = { width: Math.round(width / 4), height: Math.round(height / 4) }
  const n = 7
  const points: [number, number][] = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * width,
        y = ((j + 0.5) / n) * height
      const cell =
        Math.min(grid.height - 1, Math.floor(y / 4)) * grid.width +
        Math.min(grid.width - 1, Math.floor(x / 4))
      if (!back.some((p) => p.mask[cell])) points.push([x, y])
    }
  const rest: Piece[] = []
  for (let k = 0; k < points.length; k += 8) rest.push(...(await ask(points.slice(k, k + 8))))
  // barang kecil bisa berada di antara titik-titik tadi: tanyakan lagi tempat yang belum terwakili
  const m = 12
  const gaps: [number, number][] = []
  const taken = [...back, ...rest]
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const x = ((i + 0.5) / m) * width,
        y = ((j + 0.5) / m) * height
      const cell =
        Math.min(grid.height - 1, Math.floor(y / 4)) * grid.width +
        Math.min(grid.width - 1, Math.floor(x / 4))
      if (!taken.some((p) => p.mask[cell])) gaps.push([x, y])
    }
  const more = gaps.length > 24 ? gaps.filter((_, i) => i % Math.ceil(gaps.length / 24) === 0) : gaps
  for (let k = 0; k < more.length; k += 8) rest.push(...(await ask(more.slice(k, k + 8))))
  return {
    pieces: distinct([...first, ...rest]),
    grid,
    asked: 8 + points.length + more.length,
  }
}

/** Bagian foto di sekitar satu benda, dan topengnya pada ukuran yang dipakai untuk mengukur. */
export function crop(photo: Grid, outline?: Cut & Grid) {
  let x = 0,
    y = 0,
    w = photo.width,
    h = photo.height
  if (outline) {
    const { mask, width: W, height: H } = outline
    let x0 = W,
      x1 = 0,
      y0 = H,
      y1 = 0
    mask.forEach((v, i) => {
      if (!v) return
      x0 = Math.min(x0, i % W)
      x1 = Math.max(x1, (i % W) + 1)
      y0 = Math.min(y0, Math.floor(i / W))
      y1 = Math.max(y1, Math.floor(i / W) + 1)
    })
    const kx = w / W,
      ky = h / H
    const pad = 0.16 * Math.max((x1 - x0) * kx, (y1 - y0) * ky)
    const left = Math.max(0, x0 * kx - pad),
      top = Math.max(0, y0 * ky - pad)
    const cw = Math.min(w, x1 * kx + pad) - left,
      ch = Math.min(h, y1 * ky + pad) - top
    // benda yang sudah memenuhi foto tidak perlu dipotong
    if (cw > 0 && ch > 0 && cw * ch < 0.6 * w * h) [x, y, w, h] = [left, top, cw, ch].map(Math.round)
  }
  const k = 160 / Math.max(w, h)
  const width = Math.max(1, Math.round(w * k)),
    height = Math.max(1, Math.round(h * k))
  if (!outline) return { x, y, w, h, width, height }
  const { width: W, height: H } = outline
  const sample = (from: Uint8Array) => {
    const at = (p: number, q: number) =>
      from[Math.min(H - 1, Math.max(0, q)) * W + Math.min(W - 1, Math.max(0, p))]
    const out = new Uint8Array(width * height)
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const u = ((x + ((i + 0.5) / width) * w) / photo.width) * W - 0.5,
          v = ((y + ((j + 0.5) / height) * h) / photo.height) * H - 0.5
        const a = Math.floor(u),
          b = Math.floor(v)
        const mix =
          (at(a, b) * (a + 1 - u) + at(a + 1, b) * (u - a)) * (b + 1 - v) +
          (at(a, b + 1) * (a + 1 - u) + at(a + 1, b + 1) * (u - a)) * (v - b)
        out[j * width + i] = mix >= 0.5 ? 1 : 0
      }
    return out
  }
  const cut: Cut = {
    mask: sample(outline.mask),
    wider: outline.wider && sample(outline.wider),
    cover: sample(outline.cover),
  }
  return { x, y, w, h, width, height, cut }
}
