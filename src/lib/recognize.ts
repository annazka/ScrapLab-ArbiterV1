import type { Kind } from './catalog'

/** Contoh benda per kategori beserta vektor teksnya (int8, base64), dihitung sekali di luar aplikasi. */
export type Label = { kind: Kind; name: string; v: string; part?: 'hand' }
type Vector = ArrayLike<number>

/** Di bawah ini tebakannya terlalu ragu: lebih baik bertanya. */
const SURE = 0.35
function unit(v: Vector) {
  const a = Float64Array.from(v)
  const n = Math.hypot(...a) || 1
  return a.map((x) => x / n)
}

export type Found = { kind: Kind; name: string }

/** Jenis paling mungkin, seberapa yakin, dan seberapa mungkin gambar itu hanya tangan yang memegang benda. */
export function weigh(views: Vector[], labels: Label[]): Found & { sure: number; hand: number } {
  const sum = new Float64Array(views[0].length)
  for (const v of views) unit(v).forEach((x, i) => (sum[i] += x))
  const image = unit(sum)
  const scores = labels.map((l) => {
    const text = unit(Int8Array.from(atob(l.v), (c) => c.charCodeAt(0)))
    return 100 * text.reduce((s, x, i) => s + x * image[i], 0)
  })
  const top = Math.max(...scores)
  const share = new Map<Kind, number>()
  let total = 0,
    hand = 0
  labels.forEach((l, i) => {
    const p = Math.exp(scores[i] - top)
    if (l.part) return (hand += p)
    total += p
    share.set(l.kind, (share.get(l.kind) ?? 0) + p)
  })
  const [kind, p] = [...share].sort((a, b) => b[1] - a[1])[0]
  // lembaran atau kotak: putuskan dari jumlah semua contohnya, baru pilih contoh yang paling mirip
  const own = labels.map((l, i) => ({ ...l, s: scores[i] })).filter((l) => l.kind === kind && !l.part)
  const flat = (l: Label) => /sheet|stack/.test(l.name)
  const weight = (l: { s: number }) => Math.exp(l.s - top)
  // kardus yang tutupnya terbuka mirip tumpukan: sebut lembaran hanya kalau jelas lebih mirip
  const lean = own.reduce((s, l) => s + (flat(l) ? weight(l) : -3 * weight(l)), 0)
  const group = own.filter((l) => flat(l) === lean > 0).sort((a, b) => b.s - a.s)
  // botol soda jauh lebih besar: kalau bedanya tipis, anggap botol minum biasa supaya ukurannya tidak melompat
  const water = group.find((l) => l.name === 'a plastic water bottle')
  const best = water && group[0].name === 'a soda bottle' && group[0].s - water.s < 1 ? water : group[0]
  return {
    kind,
    name: best.name,
    sure: p / total,
    hand: hand / (hand + total),
  }
}

/** Kategori dan contoh benda yang paling cocok dengan foto, atau null kalau tidak yakin atau bukan bahan. */
export function classify(views: Vector[], labels: Label[]): Found | null {
  const { kind, name, sure } = weigh(views, labels)
  return kind === 'Other' || sure < SURE ? null : { kind, name }
}
