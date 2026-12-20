import type { InferenceSession } from 'onnxruntime-web/wasm'
import type { Kind } from './catalog'

/** Contoh benda per kategori beserta vektor teksnya (int8, base64), dihitung sekali di luar aplikasi. */
export type Label = { kind: Kind; name: string; v: string }
type Vector = ArrayLike<number>

const SIDE = 224
const MEAN = [0.48145466, 0.4578275, 0.40821073]
const STD = [0.26862954, 0.26130258, 0.27577711]
/** Di bawah ini tebakannya terlalu ragu: lebih baik bertanya. */
const SURE = 0.35
/** Cara foto dibingkai: dipotong, utuh, ditarik penuh, lalu utuh diputar untuk benda yang rebah. */
const VIEWS = [
  { fit: 'cover', turn: 0 },
  { fit: 'contain', turn: 0 },
  { fit: 'fill', turn: 0 },
  { fit: 'contain', turn: 90 },
  { fit: 'contain', turn: 270 },
] as const

function unit(v: Vector) {
  const a = Float64Array.from(v)
  const n = Math.hypot(...a) || 1
  return a.map((x) => x / n)
}

export type Found = { kind: Kind; name: string }

/** Kategori dan contoh benda yang paling cocok dengan foto, atau null kalau tidak yakin atau bukan bahan. */
export function classify(views: Vector[], labels: Label[]): Found | null {
  const sum = new Float64Array(views[0].length)
  for (const v of views) unit(v).forEach((x, i) => (sum[i] += x))
  const image = unit(sum)
  const scores = labels.map((l) => {
    const text = unit(Int8Array.from(atob(l.v), (c) => c.charCodeAt(0)))
    return 100 * text.reduce((s, x, i) => s + x * image[i], 0)
  })
  const top = Math.max(...scores)
  const share = new Map<Kind, number>()
  let total = 0
  labels.forEach((l, i) => {
    const p = Math.exp(scores[i] - top)
    total += p
    share.set(l.kind, (share.get(l.kind) ?? 0) + p)
  })
  const [kind, p] = [...share].sort((a, b) => b[1] - a[1])[0]
  if (kind === 'Other' || p / total < SURE) return null
  // lembaran atau kotak: putuskan dari jumlah semua contohnya, baru pilih contoh yang paling mirip
  const own = labels.map((l, i) => ({ ...l, s: scores[i] })).filter((l) => l.kind === kind)
  const flat = (l: Label) => /sheet|stack/.test(l.name)
  const weight = (l: { s: number }) => Math.exp(l.s - top)
  const lean = own.reduce((s, l) => s + (flat(l) ? weight(l) : -weight(l)), 0)
  const group = own.filter((l) => flat(l) === lean > 0)
  return { kind, name: group.sort((a, b) => b.s - a.s)[0].name }
}

async function load() {
  const [ort, labels] = await Promise.all([
    import('onnxruntime-web/wasm'),
    fetch('/ai/labels.json').then((r) => r.json() as Promise<Label[]>),
  ])
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = {
    wasm: new URL('onnxruntime-web/ort-wasm-simd-threaded.wasm', import.meta.url).href,
  }
  const session: InferenceSession = await ort.InferenceSession.create('/ai/objects.onnx')
  return { ort, labels, session }
}
let model: ReturnType<typeof load> | undefined

/** Unduh model sekali saja. Kalau gagal, percobaan berikutnya mengunduh lagi. */
export function prepare() {
  model ??= load().catch((e) => {
    model = undefined
    throw e
  })
  return model
}

function pixels(img: ImageBitmap) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  const area = SIDE * SIDE
  const out = new Float32Array(VIEWS.length * 3 * area)
  VIEWS.forEach(({ fit, turn }, n) => {
    const scale = (fit === 'cover' ? Math.max : Math.min)(SIDE / img.width, SIDE / img.height)
    const w = fit === 'fill' ? SIDE : img.width * scale
    const h = fit === 'fill' ? SIDE : img.height * scale
    ctx.resetTransform()
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, SIDE, SIDE)
    ctx.translate(SIDE / 2, SIDE / 2)
    ctx.rotate((turn * Math.PI) / 180)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    const { data } = ctx.getImageData(0, 0, SIDE, SIDE)
    for (let i = 0; i < area; i++)
      for (let c = 0; c < 3; c++)
        out[(n * 3 + c) * area + i] = (data[i * 4 + c] / 255 - MEAN[c]) / STD[c]
  })
  return out
}

/** Kenali satu benda utama di foto, sepenuhnya di perangkat pengguna. Fotonya tidak dikirim ke mana pun. */
export async function recognize(photo: string): Promise<Found | null> {
  const { ort, labels, session } = await prepare()
  const img = await createImageBitmap(await (await fetch(photo)).blob())
  const input = new ort.Tensor('float32', pixels(img), [VIEWS.length, 3, SIDE, SIDE])
  img.close()
  const { image_embeds } = await session.run({ pixel_values: input })
  const data = image_embeds.data as Float32Array
  const size = data.length / VIEWS.length
  return classify(
    VIEWS.map((_, i) => data.subarray(i * size, (i + 1) * size)),
    labels,
  )
}
