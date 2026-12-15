import type { Key, Kind } from '@/lib/catalog'
import { ACTIONS, SIMPUL_INFO, WAKTU_KERING } from './actions'
import { MATERIAL_BY_ID } from './materials'
import { RECIPES } from './recipes'
import type { MaterialId, Recipe, Step, Tool, Ukuran } from './types'

export { RECIPES, MATERIAL_BY_ID }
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
}
/** Bahan pelengkap yang biasanya ada di rumah: tidak dihitung saat mencocokkan stok. */
export const SUPPLIES: Kind[] = ['Rope', 'Paper']

/**
 * Jumlah sampah yang dibutuhkan resep, per jenis. Lembaran kardus bisa dipotong dari satu kardus,
 * jadi lembaran hanya menambah satu kardus kalau resep tidak memakai kotak kardus.
 */
export function needsOf(r: Recipe) {
  const out: Partial<Record<Kind, number>> = {}
  let sheets = 0
  for (const p of r.parts) {
    if (p.bahan === 'lembar_kardus') {
      sheets++
      continue
    }
    const k = KIND_OF[p.bahan]
    out[k] = (out[k] ?? 0) + 1
  }
  if (sheets && !out.Cardboard) out.Cardboard = 1
  return out
}
/** Jenis sampah utama resep (bagian pertama). */
export const mainKind = (r: Recipe) => KIND_OF[r.parts[0].bahan]
/** Kekurangan bahan untuk resep ini dibanding stok; kosong berarti bisa dibuat. */
export function missingFor(r: Recipe, have: Partial<Record<Kind, number>>) {
  // setiap botol datang dengan tutupnya sendiri
  const stock = { ...have, 'Bottle cap': (have['Bottle cap'] ?? 0) + (have['Plastic bottle'] ?? 0) }
  return Object.entries(needsOf(r))
    .filter(([k]) => !SUPPLIES.includes(k as Kind))
    .map(([k, n]) => ({ kind: k as Kind, n: (n as number) - (stock[k as Kind] ?? 0) }))
    .filter((x) => x.n > 0)
}
/** Proyek katalog (dengan pencatatan dampak) yang memakai resep ini, kalau ada. */
export const projectFor = (rid: string) =>
  (Object.keys(RECIPE_FOR) as Key[]).find((k) => RECIPE_FOR[k] === rid)

/** Resep yang bahan utamanya cocok dengan kategori proyek. */
export function variantsFor(kind: Kind) {
  const ok = KIND_MATERIALS[kind] ?? []
  return RECIPES.filter((r) => ok.includes(r.parts[0].bahan))
}

const POSISI: Record<string, string> = {
  atas: 'on top of',
  dalam: 'inside',
  sisi_kiri: 'on the left side of',
  sisi_kanan: 'on the right side of',
  depan: 'on the front of',
  belakang: 'on the back of',
  rapat: 'packed tightly together',
  tumpuk: 'stacked on',
}

/** Nama bagian untuk ditampilkan: "botol_A" → "bottle A", "sekat_1" → "divider 1". */
const PART_WORD: Record<string, string> = {
  botol: 'bottle',
  kaleng: 'tin',
  sekat: 'divider',
  dudukan: 'seat',
  alas: 'base',
  karton: 'carton',
  toples: 'jar',
  gelas: 'cup',
  tutup: 'lid',
  tali: 'rope',
  eco: 'ecobrick',
}
const partName = (id: string) =>
  id
    .split('_')
    .map((w) => PART_WORD[w] ?? w)
    .join(' ')

const TOOL_NAME: Record<Tool, string> = {
  gunting: 'scissors',
  cutter: 'craft knife',
  paku_panas: 'heated nail and pliers',
  paku_palu: 'nail and hammer',
  lem_tembak: 'hot glue gun',
  lem_putih: 'white craft glue',
  selotip: 'tape',
  penggaris: 'ruler',
  kuas: 'paintbrush',
}

const SIZE_NAME: Record<string, string> = {
  '1500ml': '1.5 L',
  sepatu: 'shoebox',
  mie: 'large',
  kecil: 'small',
  sedang: 'medium',
  susu: 'milk tin',
  biskuit: 'biscuit tin',
  standar: 'standard',
  lembar: 'sheet',
  a4: 'A4',
  a3: 'A3',
}

function anchorLabel(r: Recipe, partId: string, anchor: string) {
  const p = r.parts.find((x) => x.id === partId)
  const m = p && MATERIAL_BY_ID[p.bahan]
  return (m?.anchors.find((a) => a.id === anchor)?.label ?? anchor).toLowerCase()
}

export type Detail = { kind: 'glue' | 'tie' | 'join'; title: string; where: string; note?: string }

function details(r: Recipe, s: Step): Detail[] {
  const rows: Detail[] = []
  for (const g of s.lem ?? []) {
    const bentuk =
      g.bentuk === 'titik'
        ? `${g.jumlahTitik ?? 4} ${(g.jumlahTitik ?? 4) === 1 ? 'dot' : 'dots'}`
        : { garis: 'line', zigzag: 'zigzag', keliling: 'around the edge' }[g.bentuk] +
          (g.panjang ? ` ${g.panjang} cm` : '')
    rows.push({
      kind: 'glue',
      title: `Glue ${bentuk}`,
      where: `${anchorLabel(r, g.on, g.anchor)} · ${partName(g.on)}`,
    })
  }
  for (const t of s.ikat ?? []) {
    const solid = t.on.find((id) => r.parts.find((p) => p.id === id)?.bahan !== 'tali_rafia')
    const who = t.on.filter((id) => id !== 'tali')
    const whoTxt = who.length > 3 ? `${who.length} pieces` : who.map(partName).join(' + ')
    rows.push({
      kind: 'tie',
      title: `Wrap ${t.lilitan}×`,
      where: (solid ? anchorLabel(r, solid, t.anchor) : 'rope end') + (whoTxt ? ` · ${whoTxt}` : ''),
      note: SIMPUL_INFO[t.simpul] + (t.sisaTali ? ` Leave about ${t.sisaTali} cm spare.` : ''),
    })
  }
  if (s.pasang) {
    const ke = s.pasang.ke ? (Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]) : []
    const keTxt = ke.length > 2 ? `${ke.length} pieces` : ke.map(partName).join(' + ')
    const bagian = (s.pasang.bagian ?? s.target).filter((id) => !ke.includes(id))
    const what = bagian.length > 3 ? `${bagian.length} pieces` : bagian.map(partName).join(', ')
    rows.push({
      kind: 'join',
      title: 'Place',
      where: `${what} ${POSISI[s.pasang.posisi]}${keTxt ? ` ${keTxt}` : ''}`,
    })
  }
  return rows
}

const fmt = (sec: number) =>
  sec >= 3600 ? `${Math.round(sec / 3600)} h` : sec >= 60 ? `${Math.round(sec / 60)} min` : `${sec} s`

export type StepInfo = {
  title: string
  action: string
  color: string
  text: string
  details: Detail[]
  tools: string
  wait?: string
  tips?: string
  warning?: string
}

/** Teks panduan untuk langkah ke-i. i === steps.length berarti hasil akhir. */
export function stepInfo(r: Recipe, i: number): StepInfo {
  const s = r.steps[i]
  if (!s)
    return {
      title: 'Finished product',
      action: 'Done',
      color: 'var(--green)',
      text: r.deskripsi,
      details: [],
      tools: '',
      warning: r.parts.map((p) => MATERIAL_BY_ID[p.bahan].catatanKeamanan).find(Boolean),
    }
  const a = ACTIONS[s.aksi]
  const alat = s.alat ?? a.alatDefault
  const tunggu = s.tunggu ?? (s.aksi === 'lem' ? WAKTU_KERING[alat[0]] : undefined)
  return {
    title: s.judul,
    action: a.nama,
    color: a.visual.highlight,
    text: a.teksDefault(s.params as never),
    details: details(r, s),
    tools: alat.map((x) => TOOL_NAME[x]).join(', '),
    wait: tunggu ? fmt(tunggu) : undefined,
    tips: s.tips,
    warning: s.peringatan,
  }
}

/** Daftar bahan, mis. "3 × Plastic bottle (PET), 600ml". */
export function bahanList(r: Recipe) {
  const count = new Map<string, number>()
  for (const p of r.parts) {
    const k = `${MATERIAL_BY_ID[p.bahan].nama}, ${SIZE_NAME[p.ukuran] ?? p.ukuran}`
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
  Paper: 'koran',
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
export function previewFor(kind: Kind, dims: string): { mat: MaterialId; size: Ukuran } | null {
  let mat = PREVIEW[kind]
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
