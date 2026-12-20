import type { Recipe, Step } from './types'

/**
 * Hiasan tiap resep, diambil dari pola kerajinan daur ulang yang umum di tutorial asli
 * (wajah hewan di pot botol, lilitan tali rami di kaleng, washi tape dan kertas motif di kardus).
 * Langkah cat yang sudah ada diberi motif; resep tanpa langkah cat mendapat langkah hias baru.
 */
type Decor = {
  judul: string
  pola: 'garis' | 'polkadot' | 'kotak' | 'washi' | 'tali' | 'wajah' | 'bunga' | 'label'
  warna: string
  warna2?: string
  hewan?: 'kucing' | 'katak' | 'kelinci' | 'beruang'
  teks?: string
  target?: string[]
}

export const DECOR: Record<string, Decor> = {
  tempat_pensil_botol: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'pink', warna2: 'teal' },
  celengan_botol: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'pink', warna2: 'white' },
  tempat_sikat_botol: { judul: 'Paint stripes', pola: 'garis', warna: 'teal', warna2: 'white' },
  kantong_cas_karton: { judul: 'Paint stripes', pola: 'garis', warna: 'cream', warna2: 'terracotta' },
  marakas_botol: { judul: 'Paint stripes', pola: 'garis', warna: 'orange', warna2: 'yellow' },
  bowling_botol: { judul: 'Paint the pins', pola: 'garis', warna: 'white', warna2: 'red' },
  pot_gantung_botol: {
    judul: 'Paint stripes',
    pola: 'garis',
    warna: 'green',
    warna2: 'white',
    target: ['botol_A', 'botol_B', 'botol_C'],
  },
  bangku_ecobrick: { judul: 'Cover the seat', pola: 'kotak', warna: 'green' },
  celengan_kaleng: { judul: 'Paint and label it', pola: 'label', warna: 'red', teks: 'SAVE' },
  pot_gantung_kaleng: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'teal', warna2: 'white' },
  pot_herbal_kaleng: { judul: 'Paint and label it', pola: 'label', warna: 'green', teks: 'BASIL' },
  organizer_meja_kaleng: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'navy', warna2: 'mustard' },
  egrang_kaleng: { judul: 'Paint stripes', pola: 'garis', warna: 'red', warna2: 'white' },
  pot_kaleng_tutup: { judul: 'Wrap the tin in twine', pola: 'tali', warna: 'green' },
  rak_bumbu_kaleng: { judul: 'Paint and label the tins', pola: 'label', warna: 'terracotta', teks: 'SPICE' },
  tempat_pensil_kaleng: {
    judul: 'Wrap the tins in twine',
    pola: 'tali',
    warna: 'red',
    target: ['kaleng_1', 'kaleng_2', 'kaleng_3'],
  },
  tempat_spatula_kaleng: { judul: 'Wrap the tin in twine', pola: 'tali', warna: 'teal', target: ['kaleng'] },
  tempat_alat_makan_kaleng: {
    judul: 'Cover the tins with gingham paper',
    pola: 'kotak',
    warna: 'red',
    target: ['kaleng_1', 'kaleng_2'],
  },
  lilin_kaleng: { judul: 'Wrap the tin in twine', pola: 'tali', warna: 'cream', target: ['kaleng'] },
  kotak_tisu: { judul: 'Cover with flower paper', pola: 'bunga', warna: 'pink', warna2: 'cream' },
  keranjang_mainan: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'yellow', warna2: 'white' },
  rak_buku_kardus: { judul: 'Cover with checked paper', pola: 'kotak', warna: 'blue' },
  rumah_kucing_kardus: { judul: 'Paint stripes', pola: 'garis', warna: 'cream', warna2: 'brown' },
  kotak_kabel_kardus: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'grey', warna2: 'teal' },
  celengan_kardus: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'red', warna2: 'white' },
  keranjang_sepatu: { judul: 'Cover with checked paper', pola: 'kotak', warna: 'green' },
  organizer_meja_kardus: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'teal', warna2: 'mustard' },
  meja_samping_kardus: { judul: 'Paint stripes', pola: 'garis', warna: 'white', warna2: 'navy' },
  tempat_remot_kardus: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'grey', warna2: 'mustard' },
  kotak_organizer_box: { judul: 'Cover with flower paper', pola: 'bunga', warna: 'pink', warna2: 'cream', target: ['box'] },
  organizer_laci_kardus: { judul: 'Cover with checked paper', pola: 'kotak', warna: 'blue', target: ['box'] },
  organizer_campuran: { judul: 'Cover with checked paper', pola: 'kotak', warna: 'navy' },
  rumah_burung_karton: { judul: 'Paint stripes', pola: 'garis', warna: 'yellow', warna2: 'white' },
  tempat_pensil_karton: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'mustard', warna2: 'white' },
  pot_gantung_karton: { judul: 'Paint stripes', pola: 'garis', warna: 'terracotta', warna2: 'cream' },
  laci_karton: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'mustard', warna2: 'teal' },
  tempat_pensil_tabung: { judul: 'Paint and add washi tape', pola: 'washi', warna: 'teal', warna2: 'mustard' },
  celengan_tabung: { judul: 'Paint stripes', pola: 'garis', warna: 'red', warna2: 'white' },
  garland_foto: { judul: 'Paint polka dots', pola: 'polkadot', warna: 'mustard', warna2: 'white' },
  bingkai_foto_kardus: { judul: 'Cover with flower paper', pola: 'bunga', warna: 'pink', warna2: 'navy' },
  buku_catatan: { judul: 'Cover with checked paper', pola: 'kotak', warna: 'teal', target: ['sampul_2'] },
}

const LATER = ['ikat', 'isi', 'ulir']

export function withDecor(r: Recipe): Recipe {
  const d = DECOR[r.id]
  if (!d) return r
  const { judul, target, ...params } = d
  const i = r.steps.findIndex((s) => s.aksi === 'cat')
  if (i >= 0) {
    const s = r.steps[i]
    const steps = r.steps.slice()
    // tutup kaleng celengan dsb. tetap dicat polos, wadah utamanya diberi motif
    steps[i] = { ...s, judul, params: { ...s.params, ...params }, tips: s.tips }
    return { ...r, steps }
  }
  const step: Step = {
    id: 'hias',
    judul,
    aksi: 'cat',
    target: target ?? [],
    params,
    tunggu: 900,
  }
  let at = r.steps.findIndex((s) => LATER.includes(s.aksi))
  // garis lem untuk menahan lilitan tali dibuat sesudah menghias, tepat sebelum talinya dililit
  if (at > 0 && r.steps[at].aksi === 'ikat' && r.steps[at - 1].aksi === 'lem' && !r.steps[at - 1].pasang) at--
  const steps = r.steps.slice()
  steps.splice(at < 0 ? steps.length : at, 0, step)
  return { ...r, steps, alat: r.alat.includes('kuas') ? r.alat : [...r.alat, 'kuas'] }
}
