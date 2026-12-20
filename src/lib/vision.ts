import type { Kind } from './catalog'
import type { Cut, Estimate } from './measure'

/** Topeng satu benda pada kisi kecil yang menutupi seluruh foto. */
export type Outline = Cut & { width: number; height: number }
/** `photo` = potongan foto di sekitar benda itu, kalau bendanya hanya sebagian kecil dari foto. */
export type Sized = Estimate & { photo?: string }
export type Seen = { kind: Kind; name: string; outline?: Outline; estimate?: Sized }
/** `missed` = barang yang terlihat terpisah di foto tetapi jenisnya tidak jelas. */
export type Scan = { items: Seen[]; missed: number }
export type Ask =
  | { task: 'prepare'; site: string; wasm: string }
  | { task: 'scan'; photo: Blob }
  | { task: 'size'; photo: Blob; kind: Kind; name: string; outline?: Outline }

let worker: Worker | undefined
let count = 0
const waiting = new Map<number, { done: (v: never) => void; fail: (e: Error) => void }>()

function send<T>(ask: Ask) {
  if (!worker) {
    worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error) job?.fail(Error(data.error))
      else job?.done(data.value as never)
    }
    worker.onerror = () => {
      for (const job of waiting.values()) job.fail(Error('The scanner could not start.'))
      waiting.clear()
      worker?.terminate()
      worker = undefined
    }
  }
  const id = ++count
  return new Promise<T>((done, fail) => {
    waiting.set(id, { done, fail })
    worker!.postMessage({ id, ask })
  })
}

/** Unduh model lebih awal. Aman dipanggil berulang. */
export const prepare = () =>
  send<void>({
    task: 'prepare',
    site: location.origin,
    wasm: new URL(
      new URL('onnxruntime-web/ort-wasm-simd-threaded.wasm', import.meta.url).href,
      location.href,
    ).href,
  })
const blob = async (photo: string) => (await fetch(photo)).blob()

/** Semua benda di foto, sepenuhnya di perangkat pengguna. Fotonya tidak dikirim ke mana pun. */
export async function scanPhoto(photo: string) {
  await prepare()
  return send<Scan>({ task: 'scan', photo: await blob(photo) })
}
/** Ukur ulang satu benda sebagai jenis lain. */
export async function sizePhoto(photo: string, kind: Kind, name = '', outline?: Outline) {
  return send<Sized | undefined>({ task: 'size', photo: await blob(photo), kind, name, outline })
}
