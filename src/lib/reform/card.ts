import type { View } from './engine'

/** Gambar kartu galeri: render 3D tiap resep, dibuat oleh scripts/render-thumbnails.mjs. */
export const cardImage = (id: string, v: View = 'real') => '/recipes/' + v + '/' + id + '.webp'

/** Gambar kecil langkah ke-n (mulai dari 1) di bawah layar tutorial, dibuat oleh skrip yang sama. */
export const stepImage = (id: string, n: number, v: View = 'real') =>
  '/recipes/steps/' + v + '/' + id + '-' + n + '.webp'

/** Mode tampilan yang dipilih di galeri; workshop yang dibuka dari kartu mulai dengan mode yang sama. */
let chosen: View = 'real'
export const cardView = () => chosen
export function setCardView(v: View) {
  chosen = v
}
export const VIEWS: [View, string][] = [
  ['real', 'Realistic'],
  ['clay', 'Clay'],
]
