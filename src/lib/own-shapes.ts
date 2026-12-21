'use client'
import { useEffect, useState } from 'react'
import type { Kind, Material } from './catalog'
import type { Store } from './store'
import { sizePhoto } from './vision'

/** Garis luar dan warna benda milik pengguna, dibaca dari foto yang disimpannya. */
export type OwnShape = { profil?: [number, number][]; warna?: string }

const KINDS: Kind[] = ['Plastic bottle', 'Cardboard', 'Tin can', 'Carton', 'Glass jar', 'Plastic container']
const KEY = 'scraplab-own-shapes'
const memo = new Map<string, OwnShape>()

function stored(): Record<string, OwnShape> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}
/** Foto di penyimpanan perlu alamat bertanda tangan; foto lokal dan bawaan langsung dipakai. */
export async function address(s: Store, photo: string) {
  if (photo.startsWith('data:') || photo.startsWith('/') || photo.startsWith('blob:')) return photo
  if (!s.db || !/^[-a-f0-9]+\/[-a-f0-9]+\.jpg$/.test(photo)) return ''
  const { data } = await s.db.storage.from('scrap-photos').createSignedUrl(photo, 600)
  return data?.signedUrl || ''
}
const round = (v: number) => Math.round(v * 1000) / 1000
const tidy = (profile?: [number, number][]) =>
  profile?.map(([r, y]) => [round(r), round(y)] as [number, number])
/** Rata-rata jari-jari pada rentang tinggi 0..1. */
function band(p: [number, number][], from: number, to: number) {
  const own = p.filter(([, y]) => y >= from && y <= to)
  return own.length ? own.reduce((n, [r]) => n + r, 0) / own.length : 0
}
/**
 * Garis luar yang dibaca ulang dari foto tanpa potongan pemindai bisa ikut latar belakang. Pakai hanya
 * kalau bentuknya masuk akal untuk jenisnya; kalau tidak, model memakai bentuk standar dengan ukuran pengguna.
 */
export function plausible(kind: Kind, p?: [number, number][]) {
  if (!p || p.length < 6) return false
  const wide = Math.max(...p.map(([r]) => r))
  const q = p.map(([r, y]) => [r / wide, y] as [number, number])
  if (kind === 'Plastic bottle') return band(q, 0, 0.45) > 0.8 && band(q, 0.8, 1) < 0.65
  if (kind === 'Glass jar') return band(q, 0, 0.7) > 0.8 && band(q, 0.9, 1) > 0.5
  if (kind === 'Plastic container') return band(q, 0, 0.2) > 0.45 && band(q, 0.8, 1) > 0.75
  return false
}
/** Simpan bentuk yang terbaca saat memindai (dengan potongan bendanya), untuk dipakai di panduan 3D. */
export function rememberShape(id: string, kind: Kind, shape: OwnShape) {
  const saved = stored()
  saved[id + ':' + kind] = { ...(shape.profil && { profil: tidy(shape.profil) }), ...(shape.warna && { warna: shape.warna }) }
  memo.set(id + ':' + kind, saved[id + ':' + kind])
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {}
}

/**
 * Baca bentuk tiap benda sekali saja (hasilnya disimpan di perangkat ini), lalu kirim semuanya sekaligus
 * supaya model 3D hanya dibangun ulang satu kali.
 */
export function useOwnShapes(s: Store, items: Material[]) {
  const [shapes, set] = useState<Record<string, OwnShape>>({})
  const want = items.filter((m) => m.photo && KINDS.includes(m.category))
  const key = want.map((m) => m.id + ':' + m.category + ':' + m.photo).join('|')
  useEffect(() => {
    let live = true
    void (async () => {
      const saved = stored()
      const found: Record<string, OwnShape> = {}
      for (const m of want) {
        const k = m.category + ':' + m.photo
        let got = memo.get(m.id + ':' + m.category) ?? saved[m.id + ':' + m.category] ?? memo.get(k) ?? saved[k]
        if (!got) {
          const url = await address(s, m.photo).catch(() => '')
          const e = url ? await sizePhoto(url, m.category).catch(() => undefined) : undefined
          if (!live) return
          const profile = e?.fitted && plausible(m.category, e.look?.profile) ? e.look?.profile : undefined
          got = {
            ...(profile && { profil: tidy(profile) }),
            ...(e?.tint && { warna: e.tint }),
          }
          memo.set(k, got)
          saved[k] = got
        }
        found[m.id] = got
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(saved))
      } catch {}
      if (live && Object.keys(found).length) set(found)
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return shapes
}
