import { ACTIONS } from './actions'
import { MATERIAL_BY_ID } from './materials'
import type { Recipe } from './types'

/** Cek resep (dari tim atau Gemini) sebelum dirender. Mengembalikan daftar error. */
export function validateRecipe(r: Recipe): string[] {
  const err: string[] = []
  const parts = new Map(r.parts.map((p) => [p.id, p]))
  if (parts.size !== r.parts.length) err.push('Ada id part yang dobel')

  for (const p of r.parts) {
    const m = MATERIAL_BY_ID[p.bahan]
    if (!m) err.push(`Bahan tidak dikenal: ${p.bahan}`)
    else if (!m.ukuran[p.ukuran]) err.push(`Ukuran ${p.ukuran} tidak ada untuk ${p.bahan}`)
  }

  const anchorAda = (partId: string, anchor: string) => {
    const p = parts.get(partId)
    return !!p && !!MATERIAL_BY_ID[p.bahan]?.anchors.some((a) => a.id === anchor)
  }
  const partAda = (id: string, where: string) => {
    if (!parts.has(id)) err.push(`${where}: part ${id} tidak ada`)
  }

  for (const s of r.steps) {
    const def = ACTIONS[s.aksi]
    if (!def) {
      err.push(`${s.id}: aksi ${s.aksi} tidak dikenal`)
      continue
    }
    for (const k of def.wajib) if (!(k in s.params)) err.push(`${s.id}: param "${k}" wajib`)
    const pr = s.params as any

    for (const t of s.target) {
      const p = parts.get(t)
      if (!p) {
        err.push(`${s.id}: part ${t} tidak ada`)
        continue
      }
      const m = MATERIAL_BY_ID[p.bahan]
      if (m && !m.bisa.includes(s.aksi) && s.aksi !== 'ulir' && s.aksi !== 'ikat')
        err.push(`${s.id}: ${m.nama} tidak boleh di-${s.aksi}`)
    }

    if (s.aksi === 'potong' && pr.tinggi === undefined && !pr.ukuran)
      err.push(`${s.id}: potong butuh "tinggi" atau "ukuran"`)
    if (s.aksi === 'lubangi') {
      const anchors: string[] = Array.isArray(pr.anchor) ? pr.anchor : pr.anchor ? [pr.anchor] : []
      for (const t of s.target)
        for (const a of anchors) if (!anchorAda(t, a)) err.push(`${s.id}: anchor ${a} tidak ada di ${t}`)
      if (pr.bentuk === 'celah' && !pr.panjang) err.push(`${s.id}: celah butuh "panjang"`)
    }
    if (s.aksi === 'lem') {
      if (!s.lem?.length) err.push(`${s.id}: aksi lem wajib punya area lem`)
      s.lem?.forEach((g) => {
        if (!anchorAda(g.on, g.anchor)) err.push(`${s.id}: anchor lem ${g.on}.${g.anchor} tidak ada`)
      })
    }
    if (s.aksi === 'ikat') {
      if (!s.ikat?.length) err.push(`${s.id}: aksi ikat wajib punya titik ikat`)
      s.ikat?.forEach((t) => {
        t.on.forEach((id) => partAda(id, s.id))
        if (!t.on.some((id) => anchorAda(id, t.anchor)))
          err.push(`${s.id}: anchor ikat ${t.anchor} tidak ada di ${t.on.join(',')}`)
      })
    }
    if (s.pasang) {
      const ke = s.pasang.ke ? (Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]) : []
      ;[...ke, ...(s.pasang.bagian ?? [])].forEach((id) => partAda(id, `${s.id} pasang`))
      if (s.pasang.posisi !== 'rapat' && !ke.length)
        err.push(`${s.id}: pasang "${s.pasang.posisi}" butuh "ke"`)
    }
  }
  return err
}
