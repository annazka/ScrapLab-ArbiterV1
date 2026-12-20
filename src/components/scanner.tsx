import { useEffect, useRef, useState, type PointerEvent } from 'react'
import dynamic from 'next/dynamic'
import {
  ArrowLeft,
  Box as Box3d,
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Plus,
  Ruler,
  Sun,
  Trash2,
} from 'lucide-react'
import { canAutoSave, kinds, recipes, usable, type Key, type Kind, type Material } from '@/lib/catalog'
import { go, type Store } from '@/lib/store'
import type { Detection } from '@/lib/ai'
import { prepare, scanPhoto, sizePhoto, type Outline, type Sized } from '@/lib/vision'
import { typical } from '@/lib/measure'
import { estimateWeight } from '@/lib/weight'
import { formatDims, parseDims, previewFor } from '@/lib/reform'
import { CameraScan } from './camera'
import { CropPhoto } from './crop'
import { fresh, MaterialTabs } from './materials'
import { boxOf, Details, Spotlight, type Box } from './scan-details'
import { DropPhoto, Heading, Modal, Submit } from './ui'

const Morph = dynamic(() => import('./material-morph'), { ssr: false })
const SIZE_NOTE = { high: 'close estimate', medium: 'rough estimate', low: 'guess' }
const count = (n: number, what: string) => n + ' ' + what + (n === 1 ? '' : 's')

export function Scanner({ s, back }: { s: Store; back?: Key }) {
  const [photos, setPhotos] = useState<string[]>([])
  const [automatic, setAutomatic] = useState(true)
  const [pending, setPending] = useState('')
  /** foto yang baru diambil atau diunggah, menunggu dipotong */
  const [draft, setDraft] = useState('')
  const [items, set] = useState<Material[]>([])
  const [detections, detect] = useState<Record<string, Detection>>({})
  const [skip, exclude] = useState<string[]>([])
  /** ukuran yang diperkirakan dari foto, per kartu */
  const [estimates, setEstimates] = useState<Record<string, Sized | undefined>>({})
  /** letak tiap benda di fotonya: untuk menyorotnya, dan mengukur ulang kalau jenisnya diganti */
  const [places, setPlaces] = useState<Record<string, { outline: Outline; box?: Box }>>({})
  /** nama hasil kenali per kartu (misalnya kaleng aluminium), untuk memperkirakan berat */
  const named = useRef<Record<string, string>>({})
  /** kartu yang beratnya diketik pengguna atau datang dari Gemini: jangan dihitung ulang */
  const weighed = useRef(new Set<string>())
  const [shooting, setShooting] = useState(true)
  /** pop-up sesudah dibaca: berapa barang yang dikenali dan yang tidak */
  const [unclear, setUnclear] = useState<{ found: number; missed: number }>()
  const [large, setLarge] = useState(false)
  const [from, setFrom] = useState<'next' | 'prev' | ''>('')
  const [sel, setSel] = useState(0)

  const at = Math.max(0, Math.min(sel, items.length - 1))
  const cur = items[at] as Material | undefined
  const included = items.filter((m) => !skip.includes(m.id))
  const quantity = included.reduce((n, m) => n + m.quantity, 0)
  const grams = included.reduce((n, m) => n + m.quantity * m.weight, 0)
  // foto yang isinya belum diketahui: sedang dibaca, atau (AI gagal, tidak menemukan apa-apa) perlu ditanya
  const unread = pending || photos.find((p) => !items.some((m) => m.photo === p))
  const reading = !!pending || s.busy

  /** Ubah sebagian isi kartu lewat id: unggah foto selesai belakangan, jadi jangan timpa isian terbaru. */
  const patch = (id: string, change: Partial<Material>) =>
    set((all) => all.map((x) => (x.id === id ? { ...x, ...change } : x)))
  /** Isi berat dari jenis dan ukurannya, kecuali beratnya sudah diketahui. */
  function weigh(m: Material): Material {
    if (weighed.current.has(m.id)) return m
    const size = parseDims(m.dimensions, m.category)
    return { ...m, weight: size ? estimateWeight(m.category, size, named.current[m.id]) : 0 }
  }
  function add(made: Material[]) {
    setSel(items.length)
    setFrom('')
    setLarge(false)
    setShooting(false)
    set((all) => [...all, ...made])
  }
  function show(i: number) {
    if (i === at || !items[i]) return
    setFrom(i > at ? 'next' : 'prev')
    setSel(i)
  }
  function remove(m: Material) {
    const left = items.filter((x) => x.id !== m.id)
    set(left)
    // foto yang semua bendanya dihapus ikut hilang
    if (!left.some((x) => x.photo === m.photo)) setPhotos((all) => all.filter((p) => p !== m.photo))
    setFrom('')
    setSel(Math.min(at, Math.max(0, left.length - 1)))
    if (!left.length) setShooting(true)
  }
  function shoot() {
    setPhotos((all) => all.filter((p) => items.some((m) => m.photo === p)))
    setShooting(true)
  }

  function receivePhoto(photo: string) {
    setDraft('')
    setPhotos((all) => [...all, photo])
    setPending(photo)
  }
  async function saveBatch(batch: Material[]) {
    await s.materials(batch)
    go(
      back && batch.some((x) => x.category === recipes[back].kind && usable(x))
        ? 'workshop/' + back
        : 'materials',
    )
  }

  async function scan(photo: string) {
    const answer = s.ai ? await s.ask({ task: 'scan' }, photo).catch(() => null) : null
    if (!answer) return guess(photo)
    const found = answer.items
    if (!found.length) return setUnclear({ found: 0, missed: 0 })
    const notes: Record<string, Detection> = {}
    const made = found.map((item) => {
      const { length, width, height } = item.size
      const n: Material = {
        ...fresh(item.category),
        name: item.name.slice(0, 100),
        quantity: item.quantity,
        condition: item.reusable ? item.condition : ('Unsafe' as const),
        weight: Math.round(item.weight * 100) / 100,
        dimensions:
          length > 0 && height > 0
            ? formatDims({ l: length, w: width || length, h: height }, item.category)
            : '',
        photo,
      }
      notes[n.id] = item
      if (n.weight) weighed.current.add(n.id)
      return n
    })
    detect((d) => ({ ...d, ...notes }))
    if (automatic && !items.length && canAutoSave(made)) {
      try {
        return await saveBatch(made)
      } catch (error) {
        add(made)
        throw error
      }
    }
    exclude((old) => [...old, ...made.filter((m) => m.condition === 'Unsafe').map((m) => m.id)])
    add(made.map(weigh))
  }
  /** Ukuran benda dari fotonya. Kalau tidak ada foto atau tidak jelas: ukuran umum jenis benda itu. */
  async function size(id: string, photo: string, kind: Kind) {
    const estimate = photo
      ? await sizePhoto(photo, kind, '', places[id]?.outline).catch(() => undefined)
      : undefined
    setEstimates((all) => ({ ...all, [id]: estimate }))
    const best = estimate?.size ?? (kind === 'Other' ? null : typical(kind))
    return best ? formatDims(best, kind) : ''
  }
  /** Tanpa Gemini: cari dan kenali tiap benda di perangkat ini. Kalau tidak yakin, halaman bertanya. */
  async function guess(photo: string) {
    const { items: found, missed } = await scanPhoto(photo).catch(() => ({ items: [], missed: 0 }))
    const measured: typeof estimates = {}
    const placed: typeof places = {}
    const made = found.map(({ kind, name, outline, estimate }) => {
      const best = estimate?.size ?? (kind === 'Other' ? null : typical(kind, name))
      const m: Material = {
        ...fresh(kind),
        name: kind,
        photo,
        dimensions: best ? formatDims(best, kind) : '',
      }
      named.current[m.id] = name
      measured[m.id] = estimate
      if (outline) placed[m.id] = { outline, box: boxOf(outline) }
      return weigh(m)
    })
    if (!made.length) return setUnclear({ found: 0, missed })
    if (missed) setUnclear({ found: made.length, missed })
    setEstimates((all) => ({ ...all, ...measured }))
    setPlaces((all) => ({ ...all, ...placed }))
    add(made)
  }
  /** Jenis dipilih pengguna: untuk foto yang tidak dikenali, atau bahan tanpa foto. */
  async function choose(kind: Kind, photo = '') {
    const made = { ...fresh(kind), name: kind === 'Other' ? '' : kind, photo }
    made.dimensions = await size(made.id, photo, kind)
    add([weigh(made)])
  }
  /** Ganti jenis satu kartu: nama hasil tebakan ikut berganti, ukuran dan beratnya dihitung ulang. */
  function recast(m: Material, category: Kind) {
    const name = m.name === m.category ? (category === 'Other' ? '' : category) : m.name
    delete named.current[m.id]
    weighed.current.delete(m.id)
    void s.run(async () => {
      const dimensions = await size(m.id, m.photo, category)
      patch(m.id, weigh({ ...m, category, name, dimensions }))
    })
  }
  function update(next: Material) {
    if (!cur) return
    if (next.category !== cur.category) return recast(cur, next.category)
    if (next.weight !== cur.weight) weighed.current.add(cur.id)
    patch(cur.id, next.dimensions !== cur.dimensions ? weigh(next) : next)
  }
  function save() {
    void s.run(async () => {
      // isian kartu lain tidak ada di layar, jadi periksa semuanya di sini
      const bad = included.find(
        (m) => !m.name.trim() || !(m.weight > 0) || !Number.isInteger(m.quantity) || m.quantity < 1,
      )
      if (bad) {
        const i = items.indexOf(bad)
        show(i)
        throw Error('Check the name, weight and quantity of material ' + (i + 1) + '.')
      }
      await saveBatch(included)
    })
  }
  useEffect(() => {
    // unduh lebih awal supaya foto pertama cepat dikenali; kegagalan ditangani saat foto dibaca
    if (!s.ai) void prepare().catch(() => {})
  }, [s.ai])
  // unggahan berjalan di dalam s.run sendiri; deteksi menunggu sampai unggahan selesai
  useEffect(() => {
    if (!pending || s.busy) return
    const photo = pending
    setPending('')
    void s.run(() => scan(photo))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, s.busy])

  // ---------- geser ke samping untuk pindah bahan ----------
  const view = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const follow = (dx: number) => view.current?.style.setProperty('--dx', dx + 'px')
  function down(e: PointerEvent) {
    // mouse di kolom isian berarti memilih teks; jari di mana pun boleh menggeser
    const own = e.pointerType === 'mouse' ? 'button, canvas, select, input' : 'button, canvas, select'
    if (items.length < 2 || e.button || (e.target as HTMLElement).closest(own)) return
    swipe.current = { x: e.clientX, y: e.clientY, on: false }
  }
  function move(e: PointerEvent) {
    const p = swipe.current
    if (!p) return
    const dx = e.clientX - p.x
    if (!p.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - p.y)) return
      p.on = true
      view.current?.setPointerCapture(e.pointerId)
      view.current?.setAttribute('data-drag', '')
    }
    // di ujung daftar, gesernya terasa berat
    follow(items[at + (dx < 0 ? 1 : -1)] ? dx : dx / 4)
  }
  function up(e: PointerEvent) {
    const p = swipe.current
    swipe.current = null
    if (!p?.on) return
    view.current?.removeAttribute('data-drag')
    follow(0)
    const dx = e.clientX - p.x
    if (e.type !== 'pointercancel' && Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1))
  }

  const popup = unclear && (
    <Modal
      title={unclear.found ? 'Some items were not recognised' : 'No materials recognised'}
      close={() => setUnclear(undefined)}
    >
      <p>
        {unclear.found
          ? `${count(unclear.found, 'material')} added. ${count(unclear.missed, 'item')} in this photo ${unclear.missed === 1 ? 'was' : 'were'} not clear enough.`
          : 'This photo was not clear enough to identify a material.'}
      </p>
      <p className="muted">Move closer, use good light and leave a small gap between items.</p>
      <div className="shootActions">
        <button
          type="button"
          className="btn hot"
          onClick={() => {
            setUnclear(undefined)
            shoot()
          }}
        >
          <Camera /> {unclear.found ? 'Scan the rest' : 'Try another photo'}
        </button>
        <button type="button" className="btn secondary" onClick={() => setUnclear(undefined)}>
          {unclear.found ? 'Continue' : 'Choose the material'}
        </button>
      </div>
    </Modal>
  )

  if (draft)
    return (
      <section className="scan">
        <header className="scanTop">
          <h1>Scan your materials</h1>
        </header>
        <CropPhoto src={draft} onDone={receivePhoto} onCancel={() => setDraft('')} />
      </section>
    )

  if (unread)
    return (
      <section className="scan">
        <header className="scanTop">
          <h1>Scan your materials</h1>
        </header>
        <div className="scanView">
          <Spotlight src={unread} reading={reading} />
          {reading ? (
            <div className="scanCard scanWait">
              <div className="scanWho" role="status">
                <h2>Reading your photo…</h2>
                <p>Finding each item and its size.</p>
              </div>
              {/* kerangka isian di tempat yang sama dengan hasilnya, supaya tata letaknya tidak bergeser */}
              <div className="scanNums" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="scanNums" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p className="muted">
                {s.ai
                  ? 'This usually takes a few seconds.'
                  : 'The first scan downloads the scanner and can take a minute.'}
              </p>
              <div className="scan3d" aria-hidden="true">
                <Box3d />
              </div>
            </div>
          ) : (
            <section className="scanCard scanAsk" aria-labelledby="photo-question">
              <h2 id="photo-question">What is in this photo?</h2>
              <p className="muted">It could not be recognised for sure. Choose the closest material.</p>
              <div className="kindPick">
                {kinds.map((c) => (
                  <button type="button" key={c} onClick={() => void s.run(() => choose(c, unread))}>
                    {c}
                  </button>
                ))}
              </div>
              <button type="button" className="scanStep" onClick={shoot}>
                <Camera /> Try another photo
              </button>
            </section>
          )}
        </div>
        {popup}
      </section>
    )

  if (shooting || !cur)
    return (
      <section className="scan">
        <header className="scanTop">
          <Heading>Materials</Heading>
          {items.length > 0 ? (
            <button type="button" className="scanStep" onClick={() => setShooting(false)}>
              <ArrowLeft /> Back to {items.length === 1 ? 'your material' : items.length + ' materials'}
            </button>
          ) : (
            <MaterialTabs s={s} scanning />
          )}
        </header>
        <CameraScan
          onPhoto={setDraft}
          disabled={s.busy}
          upload={<DropPhoto s={s} set={setDraft} />}
          more={
            <button
              type="button"
              className="link"
              disabled={s.busy}
              onClick={() => void s.run(() => choose(back ? recipes[back].kind : 'Plastic bottle'))}
            >
              <Plus /> Add without a photo
            </button>
          }
        >
          <h2>{items.length ? 'Scan more materials' : 'Scan your materials'}</h2>
          <p>
            <Sun /> Use good light and space items apart.
          </p>
          <p>
            <Ruler /> Include a ruler to help estimate size.
          </p>
          {s.ai && !items.length && (
            <label className="check">
              <input
                type="checkbox"
                checked={automatic}
                disabled={s.busy}
                onChange={(e) => setAutomatic(e.target.checked)}
              />{' '}
              Save clean items automatically
            </label>
          )}
        </CameraScan>
      </section>
    )

  const d = detections[cur.id] as Detection | undefined
  const estimate = estimates[cur.id]
  const preview = previewFor(cur.category, cur.dimensions, !!estimate?.look)
  const big = large || !cur.photo
  const checked = !skip.includes(cur.id)
  return (
    <form
      className="scan"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <header className="scanTop paged">
        {items[at - 1] ? (
          <button type="button" className="scanStep" onClick={() => show(at - 1)}>
            <ChevronLeft /> Material {at}
          </button>
        ) : (
          <span />
        )}
        <h1 aria-live="polite">Material {at + 1}</h1>
        {items[at + 1] ? (
          <button type="button" className="scanStep" onClick={() => show(at + 1)}>
            Material {at + 2} <ChevronRight />
          </button>
        ) : (
          <span />
        )}
      </header>
      <div
        className="scanView"
        ref={view}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {cur.photo ? (
          <Spotlight
            key={cur.photo}
            src={cur.photo}
            box={places[cur.id]?.box}
            still={items.filter((m) => m.photo === cur.photo).length < 2}
          />
        ) : (
          <div className="scanFrame noPhoto">
            {!preview && <p>No 3D model for this material yet. You can still add it.</p>}
          </div>
        )}
        {preview && (
          <div className={'scan3d' + (big ? ' big' : '')}>
            <Morph
              mat={preview.mat}
              size={{ ...preview.size, terbuka: preview.size.terbuka || estimate?.open }}
              photo={estimate?.photo ?? cur.photo}
              look={estimate?.look}
              tint={estimate?.tint}
              label={'Material ' + (at + 1) + ' · ' + (cur.name.trim() || cur.category)}
              compact={!big}
            />
            {cur.photo && (
              <button
                type="button"
                className="icon"
                aria-label={large ? 'Show the photo' : 'Enlarge the 3D model'}
                onClick={() => setLarge(!large)}
              >
                {large ? <Minimize2 /> : <Maximize2 />}
              </button>
            )}
          </div>
        )}
        <fieldset className={'scanCard ' + from} key={cur.id} disabled={s.busy}>
          <legend className="sr-only">Details of material {at + 1}</legend>
          <Details m={cur} update={update} estimate={estimate} />
          <p className="muted">
            {d
              ? 'Estimated by Gemini. Change anything that looks wrong.'
              : estimate?.fitted
                ? 'Estimated from your photo. Change one side and the others follow.'
                : 'Typical size and weight for this material. Change them if yours differs.'}
          </p>
        </fieldset>
      </div>
      {d && (
        <div className={'scanNote' + (d.reusable ? '' : ' safety')}>
          <label className="check">
            <input
              type="checkbox"
              aria-label={'Include ' + cur.name}
              checked={checked}
              onChange={() => exclude(checked ? [...skip, cur.id] : skip.filter((id) => id !== cur.id))}
            />
            Add this one
          </label>
          <p>
            {d.reusable ? '' : 'Do not reuse. '}
            {d.hazards} {d.applications}
            {cur.dimensions && <> Size is a {SIZE_NOTE[d.size.confidence]}.</>}
          </p>
        </div>
      )}
      {cur.condition !== 'Clean' && (
        <p className="safety">
          This item will stay out of recommendations. Only use clean, uncontaminated materials.
        </p>
      )}
      <footer className="scanFoot">
        <button type="button" className="scanStep" disabled={s.busy} onClick={shoot}>
          <Camera /> Scan more
        </button>
        <button
          type="button"
          className="scanStep"
          aria-label={'Remove material ' + (at + 1)}
          disabled={s.busy}
          onClick={() => remove(cur)}
        >
          <Trash2 />
        </button>
        <p>
          <b>
            {quantity} {quantity === 1 ? 'item' : 'items'}
          </b>
          <span>
            about {grams >= 1000 ? +(grams / 1000).toFixed(1) + ' kg' : Math.round(grams) + ' g'}
          </span>
        </p>
        <Submit s={s} disabled={!included.length}>
          <span>
            Save<span className="wide"> to inventory</span>
          </span>
        </Submit>
      </footer>
      {popup}
    </form>
  )
}
