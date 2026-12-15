/**
 * Gambar kartu galeri. Dibuat dengan model FLUX.1 [schnell] (lisensi Apache-2.0), lalu warnanya
 * disamakan supaya semua kartu berlatar krem yang sama dan fokus ke bendanya.
 * Ini gambar AI, bukan foto hasil pengguna, jadi halaman workshop menyebutnya terang-terangan.
 * Resep tanpa gambar memakai render 3D di public/recipes.
 */
const GENERATED = new Set<string>([])

/** Warna latar gambar kartu (sama dengan latar hasil normalisasi). */
export const PHOTO_BG = '#ece5d9'
export const PHOTO_MODEL = 'https://huggingface.co/black-forest-labs/FLUX.1-schnell'
export const hasPhoto = (id: string) => GENERATED.has(id)
export const photoFor = (id: string) => (hasPhoto(id) ? '/projects/' : '/recipes/') + id + '.webp'
