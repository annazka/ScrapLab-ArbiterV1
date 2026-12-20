import * as ort from 'onnxruntime-web/wasm'
import { classify, weigh, type Label } from './recognize'
import {
  collect,
  crop,
  group,
  MEAN,
  pieces,
  portraits,
  separate,
  SIDE,
  skin,
  STD,
  tone,
  type Grid,
} from './items'
import { measure } from './measure'
import type { Ask, Outline, Scan, Seen } from './vision'

/** Sisi terpanjang foto untuk model pemisah. */
const LONG = 1024
/** Foto utuh dibingkai beberapa cara, termasuk diputar untuk benda yang rebah. */
const VIEWS = [
  { fit: 'cover', turn: 0 },
  { fit: 'contain', turn: 0 },
  { fit: 'fill', turn: 0 },
  { fit: 'contain', turn: 90 },
  { fit: 'contain', turn: 270 },
] as const

/** Unduh sekali saja; kalau gagal, percobaan berikutnya mengunduh lagi. */
function once<T>(make: () => Promise<T>) {
  let value: Promise<T> | undefined
  return () =>
    (value ??= make().catch((e) => {
      value = undefined
      throw e
    }))
}
let site = ''
const open = async (file: string) => {
  const r = await fetch(`${site}/ai/${file}`)
  if (!r.ok) throw Error(`${file}: ${r.status}`)
  return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()))
}
const naming = once(async () => {
  const [session, labels] = await Promise.all([
    open('objects.onnx'),
    fetch(`${site}/ai/labels.json`).then((r) => r.json() as Promise<Label[]>),
  ])
  return { session, labels }
})
const cutting = once(async () => {
  const [outline, cut] = await Promise.all([open('outline.onnx'), open('cut.onnx')])
  return { outline, cut }
})

function paint(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

async function embed(input: Float32Array) {
  const { session } = await naming()
  const n = input.length / (3 * SIDE * SIDE)
  const out = await session.run({ pixel_values: new ort.Tensor('float32', input, [n, 3, SIDE, SIDE]) })
  const data = out.image_embeds.data as Float32Array
  const size = data.length / n
  return Array.from({ length: n }, (_, i) => data.slice(i * size, (i + 1) * size))
}

function framed(img: ImageBitmap) {
  const { ctx } = paint(SIDE, SIDE)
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

/** Pisahkan benda-benda di foto: satu topeng per benda. */
async function split(img: ImageBitmap) {
  const { outline, cut } = await cutting()
  const { labels } = await naming()
  const k = LONG / Math.max(img.width, img.height)
  const width = Math.round(img.width * k),
    height = Math.round(img.height * k)
  const { ctx } = paint(width, height)
  ctx.drawImage(img, 0, 0, width, height)
  const picture = ctx.getImageData(0, 0, width, height)
  const mean = [123.675, 116.28, 103.53],
    std = [58.395, 57.12, 57.375]
  const input = new Float32Array(3 * LONG * LONG)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (let c = 0; c < 3; c++)
        input[(c * LONG + y) * LONG + x] = (picture.data[(y * width + x) * 4 + c] - mean[c]) / std[c]
  const features = await outline.run({
    pixel_values: new ort.Tensor('float32', input, [1, 3, LONG, LONG]),
  })
  const small = { width: Math.round(width / 4), height: Math.round(height / 4) }
  const found = await collect(width, height, async (points) => {
    const n = points.length
    const out = await cut.run({
      input_points: new ort.Tensor('float32', new Float32Array(points.flat()), [1, n, 1, 2]),
      input_labels: new ort.Tensor('int64', new BigInt64Array(n).fill(BigInt(1)), [1, n, 1]),
      image_embeddings: features.image_embeddings,
      image_positional_embeddings: features.image_positional_embeddings,
    })
    return pieces(out.pred_masks.data as Float32Array, out.iou_scores.data as Float32Array, small)
  })
  const views = new Map<Uint8Array, Float32Array[]>()
  const { items, missed } = await separate(found.pieces, found.grid, async (masks) => {
    const out = []
    for (const mask of masks) {
      const v = await embed(portraits(picture, mask, found.grid))
      views.set(mask, v)
      const verdict = weigh(v, labels)
      const color = tone(picture, mask, found.grid)
      out.push({ ...verdict, tone: color, hand: skin(color) ? verdict.hand : 0 })
    }
    return out
  })
  return {
    items: items.map((i) => ({ ...i, views: views.get(i.whole)! })),
    missed,
    grid: found.grid,
  }
}

/** Potong foto di sekitar satu benda, beserta topengnya, pada ukuran yang dipakai untuk mengukur. */
async function frame(img: ImageBitmap, outline?: Outline) {
  const { x, y, w, h, width, height, cut } = crop(img, outline)
  const { ctx } = paint(width, height)
  ctx.drawImage(img, x, y, w, h, 0, 0, width, height)
  const pixels = ctx.getImageData(0, 0, width, height)
  let photo: string | undefined
  if (w < img.width || h < img.height) {
    const s = Math.min(1, 900 / Math.max(w, h))
    const { canvas, ctx } = paint(Math.round(w * s), Math.round(h * s))
    ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    photo = await new Promise((done, fail) => {
      const r = new FileReader()
      r.onload = () => done(r.result as string)
      r.onerror = () => fail(r.error)
      r.readAsDataURL(blob)
    })
  }
  return { pixels, cut, photo }
}

async function size(img: ImageBitmap, kind: Seen['kind'], name: string, outline?: Outline) {
  const { pixels, cut, photo } = await frame(img, outline)
  const estimate = measure(pixels, kind, name, cut)
  return estimate ? { ...estimate, photo } : undefined
}

async function scan(img: ImageBitmap): Promise<Scan> {
  const { labels } = await naming()
  const whole = await embed(framed(img))
  // tanpa model pemisah, foto tetap dikenali sebagai satu benda
  const { items, missed, grid } = await split(img).catch(() => ({
    items: [],
    missed: 0,
    grid: { width: 1, height: 1 } as Grid,
  }))
  if (items.length < 2) {
    const only = items[0]
    const own = only?.views ?? []
    const even = classify([...whole, ...own], labels)
    // hiasan di sekitar benda (tali, isi) bisa menggeser jenisnya: kalau bendanya sendiri jelas lain, ikuti bendanya
    const lean = own.length ? classify([...whole, ...own, ...own], labels) : null
    const found = (lean && lean.kind !== even?.kind ? lean : even) ?? only ?? classify(whole, labels)
    if (!found) return { items: [], missed }
    const { kind, name } = found
    // potongan yang jenisnya lain dari fotonya biasanya hanya label atau tutupnya
    const outline =
      only && group(only.kind) === group(kind)
        ? { mask: only.mask, wider: only.wider, cover: only.cover, ...grid }
        : undefined
    return { items: [{ kind, name, outline, estimate: await size(img, kind, name, outline) }], missed }
  }
  const out: Seen[] = []
  for (const { kind, name, mask, wider, cover } of items) {
    const outline = { mask, wider, cover, ...grid }
    out.push({ kind, name, outline, estimate: await size(img, kind, name, outline) })
  }
  return { items: out, missed }
}

// satu pekerjaan pada satu waktu: sesi model tidak bisa dipakai bersamaan
let queue: Promise<unknown> = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<{ id: number; ask: Ask }>) => {
  const { id, ask } = data
  queue = queue.then(async () => {
    try {
      let value: unknown
      if (ask.task === 'prepare') {
        site = ask.site
        ort.env.wasm.numThreads = 1
        ort.env.wasm.wasmPaths = { wasm: ask.wasm }
        await Promise.all([naming(), cutting().catch(() => {})])
      } else {
        const img = await createImageBitmap(ask.photo)
        try {
          value =
            ask.task === 'scan' ? await scan(img) : await size(img, ask.kind, ask.name, ask.outline)
        } finally {
          img.close()
        }
      }
      self.postMessage({ id, value })
    } catch (e) {
      self.postMessage({ id, error: e instanceof Error ? e.message : String(e) })
    }
  })
}
