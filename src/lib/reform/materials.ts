import type { Material } from './types'

// Library bahan. Anchor pakai koordinat 0..1: x kiri→kanan, y bawah→atas, z belakang→depan.

export const MATERIALS: Material[] = [
  {
    id: 'botol_plastik',
    nama: 'Plastic bottle (PET)',
    shape: 'lathe',
    ukuran: {
      '600ml': { w: 6.5, h: 22, d: 6.5, tebal: 0.03 },
      '1500ml': { w: 9, h: 31, d: 9, tebal: 0.04 },
    },
    warnaClay: '#a6a6a6',
    warnaAsli: '#bfe0ef',
    bisa: ['potong', 'lubangi', 'lem', 'ikat', 'ulir', 'gabung', 'isi', 'cat'],
    anchors: [
      { id: 'leher', label: 'Bottle neck', pos: [0.5, 0.85, 0.5], normal: [0, 1, 0] },
      { id: 'badan_atas', label: 'Upper body', pos: [0.5, 0.65, 0.5], normal: [0, 0, 1] },
      { id: 'badan_tengah', label: 'Middle body', pos: [0.5, 0.45, 0.5], normal: [0, 0, 1] },
      { id: 'badan_bawah', label: 'Lower body', pos: [0.5, 0.25, 0.5], normal: [0, 0, 1] },
      { id: 'dasar', label: 'Bottle base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
      { id: 'tutup', label: 'Cap', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
    ],
    labelGemini: ['plastic bottle', 'water bottle', 'PET bottle', 'botol'],
    catatanKeamanan: 'Cut edges are sharp. Sand them or cover them with tape.',
  },
  {
    id: 'kardus_box',
    nama: 'Cardboard box',
    shape: 'box',
    ukuran: {
      kecil: { w: 20, h: 15, d: 15, tebal: 0.4 },
      sepatu: { w: 32, h: 12, d: 20, tebal: 0.4 },
      mie: { w: 40, h: 30, d: 30, tebal: 0.5 },
    },
    warnaClay: '#a6a6a6',
    warnaAsli: '#9c6b38',
    bisa: ['potong', 'lubangi', 'lipat', 'lem', 'ikat', 'gabung', 'cat'],
    anchors: [
      { id: 'flap_atas_1', label: 'Front top flap', pos: [0.5, 1, 1], normal: [0, 1, 0] },
      { id: 'flap_atas_2', label: 'Back top flap', pos: [0.5, 1, 0], normal: [0, 1, 0] },
      { id: 'flap_dalam_kiri', label: 'Left inner flap', pos: [0.2, 1, 0.5], normal: [0, 1, 0] },
      { id: 'flap_dalam_kanan', label: 'Right inner flap', pos: [0.8, 1, 0.5], normal: [0, 1, 0] },
      { id: 'tutup_atas', label: 'Top', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'sisi_kiri', label: 'Left side', pos: [0, 0.5, 0.5], normal: [-1, 0, 0] },
      { id: 'sisi_kanan', label: 'Right side', pos: [1, 0.5, 0.5], normal: [1, 0, 0] },
      { id: 'depan', label: 'Front', pos: [0.5, 0.5, 1], normal: [0, 0, 1] },
      { id: 'belakang', label: 'Back', pos: [0.5, 0.5, 0], normal: [0, 0, -1] },
      { id: 'alas', label: 'Base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
      { id: 'sudut_depan_kiri', label: 'Front left corner', pos: [0, 0.5, 1], normal: [-0.7, 0, 0.7] },
    ],
    labelGemini: ['cardboard box', 'carton', 'shipping box', 'kardus'],
  },
  {
    id: 'lembar_kardus',
    nama: 'Cardboard sheet',
    shape: 'sheet',
    ukuran: { a4: { w: 21, h: 0.4, d: 29.7 }, a3: { w: 29.7, h: 0.4, d: 42 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#9c6b38',
    bisa: ['potong', 'lubangi', 'lipat', 'lem', 'gabung', 'cat'],
    anchors: [
      { id: 'tengah', label: 'Centre', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'tepi_depan', label: 'Front edge', pos: [0.5, 0.5, 1], normal: [0, 0, 1] },
      { id: 'tepi_belakang', label: 'Back edge', pos: [0.5, 0.5, 0], normal: [0, 0, -1] },
      { id: 'tepi_kiri', label: 'Left edge', pos: [0, 0.5, 0.5], normal: [-1, 0, 0] },
      { id: 'tepi_kanan', label: 'Right edge', pos: [1, 0.5, 0.5], normal: [1, 0, 0] },
    ],
    labelGemini: ['cardboard', 'cardboard sheet'],
  },
  {
    id: 'karton_susu',
    nama: 'Milk or juice carton',
    shape: 'box',
    ukuran: {
      '1L': { w: 9.5, h: 19.5, d: 6.3, tebal: 0.05 },
      '200ml': { w: 6, h: 10.5, d: 4, tebal: 0.05 },
    },
    warnaClay: '#a6a6a6',
    warnaAsli: '#f1efe8',
    bisa: ['potong', 'lubangi', 'lem', 'ikat', 'gabung', 'isi', 'cat'],
    anchors: [
      { id: 'atas', label: 'Top', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'depan', label: 'Front', pos: [0.5, 0.6, 1], normal: [0, 0, 1] },
      { id: 'belakang', label: 'Back', pos: [0.5, 0.6, 0], normal: [0, 0, -1] },
      { id: 'sisi_kiri', label: 'Left side', pos: [0, 0.5, 0.5], normal: [-1, 0, 0] },
      { id: 'sisi_kanan', label: 'Right side', pos: [1, 0.5, 0.5], normal: [1, 0, 0] },
      { id: 'alas', label: 'Base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
    ],
    labelGemini: ['milk carton', 'juice box', 'tetra pak', 'carton', 'kotak susu'],
    catatanKeamanan: 'Wash and dry it first so it does not grow mould.',
  },
  {
    id: 'kaleng',
    nama: 'Drink or milk tin',
    shape: 'cylinder',
    ukuran: {
      '330ml': { w: 6.6, h: 12.2, d: 6.6 },
      susu: { w: 7.4, h: 10.5, d: 7.4, terbuka: true },
      biskuit: { w: 15, h: 9, d: 15, terbuka: true },
    },
    warnaClay: '#a6a6a6',
    warnaAsli: '#c9ccd1',
    bisa: ['lubangi', 'lem', 'ikat', 'gabung', 'isi', 'cat'],
    anchors: [
      { id: 'bibir', label: 'Tin rim', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'dekat_bibir', label: 'Near the rim', pos: [0.5, 0.85, 1], normal: [0, 0, 1] },
      { id: 'badan', label: 'Body', pos: [0.5, 0.5, 1], normal: [0, 0, 1] },
      { id: 'alas', label: 'Base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
    ],
    labelGemini: ['can', 'tin can', 'aluminum can', 'kaleng'],
    catatanKeamanan:
      'Tin rims are sharp. Never cut a tin; make holes with a nail and hammer, with an adult present.',
  },
  {
    id: 'gelas_plastik',
    nama: 'Plastic cup',
    shape: 'lathe',
    ukuran: { standar: { w: 9.5, h: 12, d: 9.5 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#e6eef2',
    bisa: ['potong', 'lubangi', 'lem', 'ikat', 'gabung', 'isi', 'cat'],
    anchors: [
      { id: 'bibir', label: 'Cup rim', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'badan', label: 'Body', pos: [0.5, 0.5, 1], normal: [0, 0, 1] },
      { id: 'alas', label: 'Base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
    ],
    labelGemini: ['plastic cup', 'cup', 'gelas'],
  },
  {
    id: 'tutup_botol',
    nama: 'Bottle cap',
    shape: 'disc',
    ukuran: { standar: { w: 3, h: 1.2, d: 3 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#2f7bd6',
    bisa: ['lubangi', 'lem', 'gabung', 'cat'],
    anchors: [
      { id: 'atas', label: 'Top surface', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'bawah', label: 'Inside', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
    ],
    labelGemini: ['bottle cap', 'cap', 'tutup botol'],
  },
  {
    id: 'tali_rafia',
    nama: 'Rope or twine',
    shape: 'rope',
    ukuran: { '1m': { w: 0.5, h: 100, d: 0.5 }, '3m': { w: 0.5, h: 300, d: 0.5 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#bfa77a',
    bisa: ['potong', 'ikat', 'ulir'],
    anchors: [
      { id: 'ujung_a', label: 'End A', pos: [0, 0.5, 0.5], normal: [-1, 0, 0] },
      { id: 'ujung_b', label: 'End B', pos: [1, 0.5, 0.5], normal: [1, 0, 0] },
    ],
    labelGemini: ['rope', 'string', 'twine', 'raffia', 'tali'],
  },
  {
    id: 'toples_kaca',
    nama: 'Glass jar',
    shape: 'lathe',
    ukuran: { kecil: { w: 7, h: 9, d: 7 }, sedang: { w: 9, h: 14, d: 9 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#d7ece4',
    bisa: ['lem', 'ikat', 'isi', 'cat', 'gabung'],
    anchors: [
      { id: 'leher', label: 'Neck', pos: [0.5, 0.9, 0.5], normal: [0, 0, 1] },
      { id: 'badan', label: 'Body', pos: [0.5, 0.5, 1], normal: [0, 0, 1] },
      { id: 'alas', label: 'Base', pos: [0.5, 0, 0.5], normal: [0, -1, 0] },
    ],
    labelGemini: ['glass jar', 'jar', 'glass bottle', 'toples'],
    catatanKeamanan: 'Never cut or drill glass.',
  },
  {
    id: 'koran',
    nama: 'Newspaper',
    shape: 'sheet',
    ukuran: { lembar: { w: 58, h: 0.01, d: 40 } },
    warnaClay: '#a6a6a6',
    warnaAsli: '#ddd8cc',
    bisa: ['potong', 'lipat', 'lem', 'cat'],
    anchors: [
      { id: 'tengah', label: 'Centre', pos: [0.5, 1, 0.5], normal: [0, 1, 0] },
      { id: 'tepi', label: 'Edge', pos: [0, 0.5, 0.5], normal: [-1, 0, 0] },
    ],
    labelGemini: ['newspaper', 'paper', 'koran'],
  },
]

export const MATERIAL_BY_ID = Object.fromEntries(MATERIALS.map((m) => [m.id, m]))

/** Petakan label Gemini → bahan. */
export function bahanDariLabel(label: string) {
  const l = label.toLowerCase()
  return MATERIALS.find((m) => m.labelGemini.some((g) => l.includes(g.toLowerCase())))
}
