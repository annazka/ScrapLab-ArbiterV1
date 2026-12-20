import type { ActionType, Tool } from './types'

/**
 * Library aksi: cara setiap aksi ditampilkan di 3D.
 * `visual` dibaca oleh engine Three.js/GSAP untuk memilih animasi yang sudah dibuat tim.
 */
export type ActionDef = {
  type: ActionType
  nama: string
  alatDefault: Tool[]
  /** Parameter wajib di step.params. */
  wajib: string[]
  visual: {
    highlight: string // warna penanda area
    penanda: 'garis_putus' | 'titik' | 'lingkaran' | 'area_lem' | 'lilitan' | 'panah'
    animasi: string // nama fungsi animasi di engine
    durasi: number // detik
  }
  teksDefault: (p: Record<string, any>) => string
}

export const ACTIONS: Record<ActionType, ActionDef> = {
  potong: {
    type: 'potong',
    nama: 'Cut',
    alatDefault: ['gunting', 'cutter'],
    wajib: [],
    visual: { highlight: '#e5484d', penanda: 'garis_putus', animasi: 'animCut', durasi: 2.5 },
    teksDefault: (p) =>
      p.ukuran
        ? p.ukuran.bulat
          ? `Draw a circle Ø${p.ukuran.w} cm and cut it out.`
          : `Mark a ${p.ukuran.w} × ${p.ukuran.d} cm rectangle and cut it out.`
        : p.miring
          ? `Cut at an angle: ${p.tinggi} cm high at the front, rising to ${p.miring.tinggiAkhir} cm at the back.`
          : `Cut all the way around, ${p.tinggi} cm up from the bottom.`,
  },
  lubangi: {
    type: 'lubangi',
    nama: 'Pierce',
    alatDefault: ['paku_panas'],
    wajib: ['diameter'],
    visual: { highlight: '#f5a524', penanda: 'lingkaran', animasi: 'animPierce', durasi: 2 },
    teksDefault: (p) =>
      p.bentuk === 'celah'
        ? `Cut a ${p.panjang} × ${p.diameter} cm slot.`
        : `Make ${p.jumlah} ${p.jumlah === 1 ? 'hole' : 'holes'}, ${p.diameter} cm across.`,
  },
  lipat: {
    type: 'lipat',
    nama: 'Fold',
    alatDefault: ['penggaris'],
    wajib: [],
    visual: { highlight: '#3e9bff', penanda: 'garis_putus', animasi: 'animFold', durasi: 2 },
    teksDefault: (p) =>
      p.flap === 'dalam'
        ? 'Fold the two short flaps (left and right) inward.'
        : p.flap === 'luar'
          ? 'Fold the two long flaps (front and back) down over the top.'
          : 'Fold all the flaps down over the top.',
  },
  lem: {
    type: 'lem',
    nama: 'Glue',
    alatDefault: ['lem_tembak'],
    wajib: [],
    // Area lem berkedip kuning, lalu nozzle bergerak mengikuti bentuk (titik/garis/zigzag/keliling).
    visual: { highlight: '#ffd60a', penanda: 'area_lem', animasi: 'animGlue', durasi: 3 },
    teksDefault: () => 'Apply glue to the marked area, then press the parts together until they hold.',
  },
  ikat: {
    type: 'ikat',
    nama: 'Tie',
    alatDefault: [],
    wajib: [],
    // Tali tumbuh melilit sesuai jumlah lilitan, lalu simpul terbentuk di ujungnya.
    visual: { highlight: '#46a758', penanda: 'lilitan', animasi: 'animTie', durasi: 3.5 },
    teksDefault: () => 'Wrap the rope around the marked area, then tie it off.',
  },
  ulir: {
    type: 'ulir',
    nama: 'Thread',
    alatDefault: [],
    wajib: ['lewat'],
    visual: { highlight: '#46a758', penanda: 'panah', animasi: 'animThread', durasi: 3 },
    teksDefault: (p) => `Thread the rope through ${p.lewat}.`,
  },
  gabung: {
    type: 'gabung',
    nama: 'Assemble',
    alatDefault: [],
    wajib: [],
    visual: { highlight: '#8e4ec6', penanda: 'panah', animasi: 'animJoin', durasi: 2.5 },
    teksDefault: () => 'Fit each part into place.',
  },
  isi: {
    type: 'isi',
    nama: 'Fill',
    alatDefault: [],
    wajib: ['dengan'],
    visual: { highlight: '#b08968', penanda: 'panah', animasi: 'animFill', durasi: 2.5 },
    teksDefault: (p) => `Fill with ${p.dengan}.`,
  },
  cat: {
    type: 'cat',
    nama: 'Paint',
    alatDefault: ['kuas'],
    wajib: ['warna'],
    visual: { highlight: '#ff6f91', penanda: 'area_lem', animasi: 'animPaint', durasi: 3 },
    teksDefault: (p) => `Paint it ${p.warna}.`,
  },
}

/** Waktu kering default per jenis lem (detik). */
export const WAKTU_KERING: Partial<Record<Tool, number>> = {
  lem_tembak: 30,
  lem_putih: 600,
  selotip: 0,
}

const CROSS = 'Cross one end over the other, take it behind, bring it back to the front and pull tight.'
const LOCK = 'Cross again the opposite way, push the end through the gap and pull hard until it locks.'
/** Cara menyimpul, urut seperti peragaan 3D-nya. */
export const SIMPUL_INFO = {
  mati: [CROSS, LOCK],
  pita: [CROSS, 'Fold each end into a loop, cross the loops, push one through the gap and pull both.'],
  jangkar: [CROSS, LOCK],
  gantungan: [
    CROSS,
    LOCK,
    'Take a long end over the top and tuck it under the rope at the back.',
    'Wrap that end around both ropes twice, push it up through the two wraps and pull tight.',
  ],
}
