import type { Key, Kind } from '@/lib/catalog'
import { ACTIONS, SIMPUL_INFO, WAKTU_KERING } from './actions'
import { MATERIAL_BY_ID } from './materials'
import { RECIPES } from './recipes'
import type { MaterialId, Recipe, Step, Tool } from './types'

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
