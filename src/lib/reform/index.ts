import type { Key, Kind } from '@/lib/catalog'
import { ACTIONS, WAKTU_KERING } from './actions'
import { MATERIAL_BY_ID } from './materials'
import { RECIPES } from './recipes'
import type { MaterialId, Recipe, Step, Ukuran } from './types'
import { TOOL_NAME, allNeeds, howTo, needsFor, sizeName, type Need } from './guide'
import { USE } from './use'

export { RECIPES, MATERIAL_BY_ID }
export type { Need }
export type { Recipe }

/** Resep 3D default untuk tiap proyek di katalog ScrapLab. */
export const RECIPE_FOR: Record<Key, string> = {
  planter: 'pot_gantung_botol',
  organizer: 'kotak_organizer_box',
  holder: 'tempat_pensil_kaleng',
}

/** Bahan REFORM yang termasuk kategori bahan ScrapLab. */
const KIND_MATERIALS: Partial<Record<Kind, MaterialId[]>> = {
  'Plastic bottle': ['botol_plastik'],
  Cardboard: ['kardus_box', 'lembar_kardus'],
  'Tin can': ['kaleng'],
}

export const recipeById = (id: string) => RECIPES.find((r) => r.id === id)

/** Semua resep dikelompokkan per bahan utama; kelompok kategori proyek ditaruh paling atas. */
export function recipeGroups(kind: Kind) {
  const first = new Set(KIND_MATERIALS[kind] ?? [])
  const groups = new Map<string, Recipe[]>()
  for (const r of RECIPES) {
    const label = MATERIAL_BY_ID[r.parts[0].bahan].nama
    groups.set(label, [...(groups.get(label) ?? []), r])
  }
  return [...groups.entries()]
    .map(([label, list]) => ({ label, list, mine: first.has(list[0].parts[0].bahan) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine))
}

/** Jenis sampah ScrapLab untuk tiap bahan 3D. */
export const KIND_OF: Record<MaterialId, Kind> = {
  botol_plastik: 'Plastic bottle',
  kardus_box: 'Cardboard',
  lembar_kardus: 'Cardboard',
  karton_susu: 'Carton',
  kaleng: 'Tin can',
  gelas_plastik: 'Plastic container',
  tutup_botol: 'Bottle cap',
  tali_rafia: 'Rope',
  toples_kaca: 'Glass jar',
  koran: 'Paper',
  kertas: 'Paper',
  tabung_kertas: 'Paper',
  kayu: 'Wood',
  kain: 'Fabric',
}
/**
 * Sampah yang dibutuhkan resep, per jenis. Semua bahan dihitung; hanya alat dan bahan isian
 * (cat, tanah, lem) yang tidak. Tiap lembar kardus dihitung satu kardus lagi, karena kotak yang
 * dirakit tidak bisa sekaligus dipotong. Tali yang hanya dililitkan sebagai hiasan juga dihitung.
 */
export function needsOf(r: Recipe) {
  const out: Partial<Record<Kind, number>> = {}
  for (const p of r.parts) {
    const k = KIND_OF[p.bahan]
    out[k] = (out[k] ?? 0) + 1
  }
  if (!out.Rope && allNeeds(r).some((n) => n.icon === 'rope' && /rope|twine|cord/i.test(n.name)))
    out.Rope = 1
  return out
}
/** Jenis sampah utama resep (bagian pertama). */
export const mainKind = (r: Recipe) => KIND_OF[r.parts[0].bahan]
/** Panduan botol tunggal: satu botol dan tali untuk menggantungnya. */
export const BOTTLE_NEEDS: Partial<Record<Kind, number>> = { 'Plastic bottle': 1, Rope: 1 }
/** Kekurangan dibanding stok; kosong berarti cukup. */
export function missingStock(needs: Partial<Record<Kind, number>>, have: Partial<Record<Kind, number>>) {
  // setiap botol datang dengan tutupnya sendiri
  const stock = { ...have, 'Bottle cap': (have['Bottle cap'] ?? 0) + (have['Plastic bottle'] ?? 0) }
  return Object.entries(needs)
    .map(([k, n]) => ({ kind: k as Kind, n: (n as number) - (stock[k as Kind] ?? 0) }))
    .filter((x) => x.n > 0)
}
/** Kekurangan bahan untuk resep ini dibanding stok; kosong berarti bisa dibuat. */
export const missingFor = (r: Recipe, have: Partial<Record<Kind, number>>) =>
  missingStock(needsOf(r), have)
/** Proyek katalog (dengan pencatatan dampak) yang memakai resep ini, kalau ada. */
export const projectFor = (rid: string) =>
  (Object.keys(RECIPE_FOR) as Key[]).find((k) => RECIPE_FOR[k] === rid)

/** Resep yang bahan utamanya cocok dengan kategori proyek. */
export function variantsFor(kind: Kind) {
  const ok = KIND_MATERIALS[kind] ?? []
  return RECIPES.filter((r) => ok.includes(r.parts[0].bahan))
}

const fmt = (sec: number) =>
  sec >= 3600 ? `${Math.round(sec / 3600)} h` : sec >= 60 ? `${Math.round(sec / 60)} min` : `${sec} s`

export type StepInfo = {
  title: string
  action: string
  color: string
  /** Ringkasan satu kalimat. */
  text: string
  /** Urutan kerja bernomor. */
  how: string[]
  /** Bahan dan alat untuk langkah ini (di hasil akhir: semua yang dipakai). */
  need: Need[]
  tools: string
  wait?: string
  tips?: string
  warning?: string
}

/** Peringatan bawaan untuk alat yang berbahaya, kalau resep tidak menulis sendiri. */
function safety(s: Step, alat: string[]): string | undefined {
  const p = s.params as any
  if (s.aksi === 'lubangi' && alat.includes('paku_panas'))
    return 'The nail gets very hot. Hold it with pliers, never with your fingers, and ask an adult to help.'
  if (s.aksi === 'lubangi' && alat.includes('paku_palu'))
    return 'Hold the nail low down and tap gently. Keep your other fingers well away from the hammer.'
  if (alat.includes('cutter') && (s.aksi === 'potong' || s.aksi === 'lubangi'))
    return 'Always cut away from your hand, and retract the blade when you put the knife down.'
  if (s.aksi === 'lem' && alat.includes('lem_tembak'))
    return 'The nozzle and fresh glue are hot. Do not touch them until the glue turns cloudy.'
  if (s.aksi === 'isi' && /wax|tea ?light|candle/i.test(String(p.dengan)))
    return 'Hot wax and open flames: an adult must be present.'
  return undefined
}

/** Teks panduan untuk langkah ke-i. i === steps.length berarti hasil akhir. */
export function stepInfo(r: Recipe, i: number): StepInfo {
  const s = r.steps[i]
  if (!s) {
    const use = USE[r.id]
    return {
      title: 'Finished product',
      action: 'Done',
      color: 'var(--green)',
      text: r.deskripsi,
      how: use?.teks ?? [r.deskripsi],
      need: use?.butuh?.map((name) => ({ name, icon: 'part' as const })) ?? [],
      tools: '',
      tips: use?.tips,
      warning: r.parts.map((p) => MATERIAL_BY_ID[p.bahan].catatanKeamanan).find(Boolean),
    }
  }
  const a = ACTIONS[s.aksi]
  const alat = s.alat ?? a.alatDefault
  const tunggu = s.tunggu ?? (s.aksi === 'lem' ? WAKTU_KERING[alat[0]] : undefined)
  return {
    title: s.judul,
    action: a.nama,
    color: a.visual.highlight,
    text: a.teksDefault(s.params as never),
    how: howTo(r, s),
    need: needsFor(r, s),
    tools: alat.map((x) => TOOL_NAME[x]).join(', '),
    wait: tunggu ? fmt(tunggu) : undefined,
    tips: s.tips,
    warning: s.peringatan ?? safety(s, alat),
  }
}

/** Semua bahan dan alat resep, untuk ringkasan di atas panduan. */
export const recipeNeeds = allNeeds

/** Daftar bahan, mis. "3 × Plastic bottle (PET), 600ml". */
export function bahanList(r: Recipe) {
  const count = new Map<string, number>()
  for (const p of r.parts) {
    const k = `${MATERIAL_BY_ID[p.bahan].nama}, ${sizeName(p.ukuran)}`
    count.set(k, (count.get(k) ?? 0) + 1)
  }
  return [...count].map(([k, n]) => (n > 1 ? `${n} × ${k}` : k))
}

// ---------- ukuran asli dari pengguna ----------
export type Dims = { l: number; w: number; h: number }
/** Kategori yang diukur dengan diameter × tinggi, bukan panjang × lebar × tinggi. */
export const ROUND_KINDS: Kind[] = [
  'Plastic bottle',
  'Tin can',
  'Bottle cap',
  'Plastic container',
  'Glass jar',
]
/** Bahan 3D yang dipakai untuk pratinjau tiap kategori. */
const PREVIEW: Partial<Record<Kind, MaterialId>> = {
  'Plastic bottle': 'botol_plastik',
  Cardboard: 'kardus_box',
  'Tin can': 'kaleng',
  'Plastic container': 'gelas_plastik',
  'Bottle cap': 'tutup_botol',
  Rope: 'tali_rafia',
  'Glass jar': 'toples_kaca',
  Carton: 'karton_susu',
  Paper: 'kertas',
  Wood: 'kayu',
  Fabric: 'kain',
}

/** "9 × 9 × 31 cm" → {l:9, w:9, h:31}. Dua angka pada wadah bulat dibaca sebagai diameter × tinggi. */
export function parseDims(text: string, kind?: Kind): Dims | null {
  const n = (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => +x.replace(',', '.')).filter((x) => x > 0)
  if (n.length >= 3) return { l: n[0], w: n[1], h: n[2] }
  if (n.length === 2 && kind && ROUND_KINDS.includes(kind)) return { l: n[0], w: n[0], h: n[1] }
  return null
}
export function formatDims(d: Partial<Dims>, kind: Kind) {
  const f = (x?: number) => (x ? String(+x.toFixed(1)) : '')
  if (!d.l && !d.w && !d.h) return ''
  return ROUND_KINDS.includes(kind)
    ? `${f(d.l)} × ${f(d.l)} × ${f(d.h)} cm`
    : `${f(d.l)} × ${f(d.w)} × ${f(d.h)} cm`
}

/** Ukuran 3D dari ukuran pengguna. Dibatasi ke rentang wajar supaya langkah resep tetap masuk akal. */
/** exact: pakai ukuran pengguna apa adanya (pratinjau). Tanpa exact: dibatasi 0,5–2× supaya langkah resep tetap pas. */
function toUkuran(mat: MaterialId, d: Dims | null, exact = false): Ukuran {
  const m = MATERIAL_BY_ID[mat]
  const base = Object.values(m.ukuran).at(-1)!
  if (!d) return base
  const c = (v: number, b: number) =>
    exact ? Math.min(Math.max(v, 0.2), 200) : Math.min(Math.max(v, b * 0.5), b * 2)
  if (m.shape === 'lathe' || m.shape === 'cylinder' || m.shape === 'disc')
    return { ...base, w: c(d.l, base.w), d: c(d.l, base.w), h: c(d.h, base.h) }
  return { ...base, w: c(d.l, base.w), d: c(d.w, base.d), h: c(d.h, base.h) }
}

/** Bahan dan ukuran untuk pratinjau foto → 3D. Kardus tipis dianggap lembaran. */
export function previewFor(
  kind: Kind,
  dims: string,
  /** bentuknya diambil dari siluet foto, jadi jenis apa pun bisa ditampilkan */
  shaped = false,
): { mat: MaterialId; size: Ukuran } | null {
  let mat = shaped && (kind === 'Rope' || kind === 'Other') ? 'kain' : PREVIEW[kind]
  if (!mat) return null
  const d = parseDims(dims, kind)
  if (mat === 'kardus_box' && d && d.h <= 1.5) mat = 'lembar_kardus'
  const size = toUkuran(mat, d, true)
  if (mat === 'kaleng') size.terbuka = true
  return { mat, size }
}

/**
 * Ukuran part resep yang diganti dengan bahan milik pengguna. Hanya untuk bahan yang di resep
 * dipakai dalam satu ukuran saja, supaya resep dengan dua ukuran botol tidak tertukar.
 */
export function sizesFor(r: Recipe, stock: { category: Kind; dimensions: string }[]) {
  const out: Record<string, Ukuran> = {}
  for (const [kind, mats] of Object.entries(KIND_MATERIALS) as [Kind, MaterialId[]][]) {
    const d = stock
      .map((m) => (m.category === kind ? parseDims(m.dimensions, kind) : null))
      .find(Boolean)
    if (!d) continue
    for (const mat of mats) {
      const used = r.parts.filter((p) => p.bahan === mat)
      if (!used.length || new Set(used.map((p) => p.ukuran)).size > 1) continue
      if (mat === 'lembar_kardus' || (mat === 'kardus_box' && d.h <= 1.5)) continue
      const std = MATERIAL_BY_ID[mat].ukuran[used[0].ukuran]
      const size = { ...toUkuran(mat, d), tebal: std.tebal, terbuka: std.terbuka }
      used.forEach((p) => (out[p.id] = size))
    }
  }
  return out
}
