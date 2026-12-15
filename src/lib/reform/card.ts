import picked from './card-mats.json'
import type { View } from './engine'

/**
 * Gambar kartu galeri: render 3D gaya sketch (public/recipes/<id>.webp) di atas cutting mat.
 * Warna mat dipilih per proyek oleh scripts/render-thumbnails.mjs supaya tidak senada dengan bendanya.
 */
export const MATS = { green: '#3f7a5c', blue: '#2f5f8a', red: '#9b4a3f' } as const
export type Mat = keyof typeof MATS
export const matFor = (id: string) => MATS[(picked as Record<string, Mat>)[id] ?? 'green']
/** Sketch di root (dengan cutting mat dari CSS); Clay dan Realistic membawa latarnya sendiri. */
export const cardImage = (id: string, v: View = 'sketch') =>
  '/recipes/' + (v === 'sketch' ? '' : v + '/') + id + '.webp'

/** Mode tampilan yang dipilih di galeri; workshop yang dibuka dari kartu mulai dengan mode yang sama. */
let chosen: View = 'sketch'
export const cardView = () => chosen
export function setCardView(v: View) {
  chosen = v
}
export const VIEWS: [View, string][] = [
  ['clay', 'Clay'],
  ['sketch', 'Sketch'],
  ['real', 'Realistic'],
]
