// Tipe data inti REFORM. Satuan panjang: cm. Sudut: derajat.

export type MaterialId =
  | 'botol_plastik'
  | 'kardus_box'
  | 'lembar_kardus'
  | 'karton_susu'
  | 'kaleng'
  | 'gelas_plastik'
  | 'tutup_botol'
  | 'tali_rafia'
  | 'toples_kaca'
  | 'koran'
  | 'kertas'
  | 'tabung_kertas'
  | 'kayu'
  | 'kain'

export type Shape = 'lathe' | 'box' | 'sheet' | 'cylinder' | 'rope' | 'disc'

/** Titik di permukaan bahan, dinormalisasi 0..1 agar bisa dipakai untuk ukuran apa pun. */
export type Anchor = {
  id: string // contoh: "atas", "sisi_kiri", "flap_dalam_kiri"
  label: string // teks yang ditampilkan ke pengguna
  pos: [number, number, number] // 0..1 relatif terhadap bounding box (x, y, z)
  normal: [number, number, number]
}

export type Ukuran = {
  w: number
  h: number
  d: number
  tebal?: number
  /** Wadah yang sudah terbuka bagian atasnya (mis. kaleng susu yang sudah dibuka). */
  terbuka?: boolean
  /** Garis luar benda bulat milik pengguna, dari foto: [jari-jari relatif badan, tinggi 0..1] dari dasar. */
  profil?: [number, number][]
  /** Warna utama benda milik pengguna (tanpa gambar labelnya). */
  warna?: string
}

export type Material = {
  id: MaterialId
  nama: string
  shape: Shape
  /** Varian ukuran standar, dipakai juga untuk estimasi kedalaman dari foto. */
  ukuran: Record<string, Ukuran>
  warnaClay: string
  warnaAsli: string
  /** Aksi yang aman untuk bahan ini. */
  bisa: ActionType[]
  anchors: Anchor[]
  labelGemini: string[] // label deteksi yang dipetakan ke bahan ini
  catatanKeamanan?: string
}

export type ActionType =
  | 'potong'
  | 'lubangi'
  | 'lipat'
  | 'lem'
  | 'ikat'
  | 'ulir' // memasukkan tali lewat lubang
  | 'gabung' // menumpuk / menyusun
  | 'isi' // isi tanah, pasir, dll
  | 'cat'

export type Tool =
  | 'gunting'
  | 'cutter'
  | 'paku_panas'
  | 'paku_palu'
  | 'lem_tembak'
  | 'lem_putih'
  | 'selotip'
  | 'penggaris'
  | 'kuas'

/** Area lem: di mana tepatnya lem dioleskan. */
export type GlueArea = {
  on: string // part id, mis. "kardus_1"
  anchor: string // anchor id
  bentuk: 'titik' | 'garis' | 'zigzag' | 'keliling'
  panjang?: number // cm, untuk garis/zigzag
  jumlahTitik?: number // untuk "titik"
  arah?: 'x' | 'y' | 'z' // arah garis/zigzag; default mengikuti permukaan
}

/** Titik ikatan: di mana tali melilit dan jenis simpulnya. */
export type TiePoint = {
  on: string[] // part yang diikat bersama
  anchor: string
  lilitan: number // berapa kali tali dililitkan
  simpul: 'mati' | 'pita' | 'jangkar' | 'gantungan'
  sisaTali?: number // cm
  samping?: boolean // gantungan menjuntai di samping, bukan melengkung di atas
}

/** Ke mana bagian dipasang setelah dilem / disusun. */
export type Pasang = {
  bagian?: string[] // part yang dipindah; default: semua target selain `ke`
  ke?: string | string[] // part induk
  posisi: 'atas' | 'dalam' | 'sisi_kiri' | 'sisi_kanan' | 'depan' | 'belakang' | 'rapat' | 'tumpuk'
}

export type Step = {
  id: string
  judul: string
  aksi: ActionType
  alat?: Tool[]
  target: string[] // part id yang terlibat
  params: Record<string, unknown>
  lem?: GlueArea[] // wajib ada kalau aksi === "lem"
  ikat?: TiePoint[] // wajib ada kalau aksi === "ikat"
  pasang?: Pasang
  tunggu?: number // detik, mis. lem kering
  tips?: string
  peringatan?: string
  /** Urutan kerja tulisan tangan; kalau kosong dibuat otomatis dari params (lihat guide.ts). */
  cara?: string[]
}

export type Part = {
  id: string // "botol_A"
  bahan: MaterialId
  ukuran: string // kunci di Material.ukuran
}

export type Recipe = {
  id: string
  nama: string
  deskripsi: string
  kesulitan: 1 | 2 | 3
  menit: number
  parts: Part[]
  alat: Tool[]
  steps: Step[]
  sumber: 'tim' | 'ai' | 'komunitas'
  terverifikasi: boolean
}

/** Benda yang dipakai bersama produk jadi, ditampilkan di langkah terakhir. */
export type Prop =
  | 'tisu'
  | 'hp'
  | 'majalah'
  | 'buku'
  | 'koin'
  | 'mainan'
  | 'sikat'
  | 'kabel'
  | 'foto'
  | 'bunga'
  | 'kucing'
  | 'barang'
  | 'sepatu'
  | 'bumbu'
  | 'gelas'
