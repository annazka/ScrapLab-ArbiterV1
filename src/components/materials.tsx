import { CameraScan } from './camera'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowRight, Minus, Check, Clock3, Pencil, Plus, Trash2, Weight, X } from 'lucide-react'
import {
  canAutoSave,
  alternatives,
  conditions,
  defaults,
  kinds,
  rank,
  recipes,
  usable,
  type Key,
  type Material,
  type Preferences,
} from '@/lib/catalog'
import { go, money, read, uid, type Store } from '@/lib/store'
import { Heading, Cta, Feedback, Modal, Photo, Submit, UploadPhoto } from './ui'
import type { Detection } from '@/lib/ai'
import { prepare, scanPhoto, sizePhoto, type Outline, type Sized } from '@/lib/vision'
import type { Size } from '@/lib/measure'
import { formatDims, parseDims, previewFor, ROUND_KINDS } from '@/lib/reform'

const Morph = dynamic(() => import('./material-morph'), {
  ssr: false,
  loading: () => <p role="status">Preparing 3D preview…</p>,
})

/** Ukuran asli bahan. Wadah bulat: diameter × tinggi. Lainnya: panjang × lebar × tinggi. */
function DimsField({
  m,
  update,
  shape,
}: {
  m: Material
  update: (m: Material) => void
  /** proporsi dari foto: sisi yang belum diketik mengikuti sisi pertama yang diukur */
  shape?: Size
}) {
  const round = ROUND_KINDS.includes(m.category)
  const d = parseDims(m.dimensions, m.category)
  const [draft, setDraft] = useState({ l: d?.l ?? 0, w: d?.w ?? 0, h: d?.h ?? 0 })
  const [typed, setTyped] = useState<(keyof Size)[]>([])
  const put = (k: keyof Size, v: number) => {
    const next = { ...draft, [k]: v }
    if (shape && v && typed.every((x) => x === k))
      for (const other of ['l', 'w', 'h'] as const)
        if (other !== k) next[other] = Math.round(((shape[other] * v) / shape[k]) * 10) / 10
    if (!typed.includes(k)) setTyped([...typed, k])
    setDraft(next)
    update({ ...m, dimensions: formatDims(next, m.category) })
  }
  const field = (k: 'l' | 'w' | 'h', label: string) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min="0.1"
        max="500"
        step="0.1"
        placeholder="cm"
        value={draft[k] || ''}
        onChange={(e) => put(k, +e.target.value)}
      />
    </label>
  )
  return (
    <fieldset className="dims">
      <legend>{shape ? 'Size from your photo (cm)' : 'Measured size (cm)'}</legend>
      {round ? field('l', 'Diameter') : field('l', 'Length')}
      {!round && field('w', 'Width')}
      {field('h', 'Height')}
      {shape && (
        <p className="muted">For an exact size, measure one side and type it in. The others follow.</p>
      )}
    </fieldset>
  )
}

function fresh(category: Material['category'] = 'Plastic bottle'): Material {
  return {
    id: uid(),
    name: '',
    category,
    quantity: 1,
    weight: 0,
    dimensions: '',
    condition: 'Clean',
    photo: '',
    available: true,
  }
}
function MaterialFields({
  m,
  update,
  estimate,
}: {
  m: Material
  update: (m: Material) => void
  estimate?: Sized
}) {
  return (
    <div className="fields">
      <label>
        Material name
        <input
          required
          value={m.name}
          maxLength={100}
          placeholder="e.g. Water bottle"
          onChange={(e) => update({ ...m, name: e.target.value })}
        />
      </label>
      <label>
        Category
        <select
          value={m.category}
          onChange={(e) => update({ ...m, category: e.target.value as Material['category'] })}
        >
          {kinds.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Quantity
        <input
          required
          type="number"
          min={1}
          max={10000}
          value={m.quantity || ''}
          onChange={(e) => update({ ...m, quantity: +e.target.value })}
        />
      </label>
      <label>
        Weight per item (g)
        <input
          type="number"
          required
          min=".01"
          step=".01"
          max="1000000"
          placeholder="Weigh one item"
          value={m.weight || ''}
          onChange={(e) => update({ ...m, weight: +e.target.value })}
        />
      </label>
      <label>
        Condition
        <select
          value={m.condition}
          onChange={(e) => update({ ...m, condition: e.target.value as Material['condition'] })}
        >
          {conditions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={m.available}
          onChange={(e) => update({ ...m, available: e.target.checked })}
        />
        Available for projects
      </label>
      <DimsField
        key={m.category + JSON.stringify(estimate?.size)}
        m={m}
        update={update}
        shape={estimate?.fitted ? estimate.size : undefined}
      />
    </div>
  )
}
const SIZE_NOTE = { high: 'close estimate', medium: 'rough estimate', low: 'guess' }

function MaterialTabs({ s, scanning = false }: { s: Store; scanning?: boolean }) {
  return (
    <nav className="tabs" aria-label="Materials">
      <a href="#materials" aria-current={!scanning ? 'page' : undefined}>
        Inventory ({s.data.materials.reduce((n, m) => n + m.quantity, 0)})
      </a>
      <a href="#scanner" aria-current={scanning ? 'page' : undefined}>
        Scan results
      </a>
    </nav>
  )
}
function ItemRow({
  name,
  index,
  detail,
  quantity,
  checked,
  expanded,
  onToggle,
  adjust,
  onEdit,
}: {
  name: string
  index: number
  detail: string
  quantity: number
  checked: boolean
  expanded?: boolean
  onToggle: () => void
  adjust: (quantity: number) => void
  onEdit: () => void
}) {
  return (
    <div className="detected">
      <input type="checkbox" aria-label={'Include ' + name} checked={checked} onChange={onToggle} />
      <span className="dot">{index + 1}</span>
      <div>
        <h3>{name}</h3>
        <small>{detail}</small>
      </div>
      <div className="stepper">
        <button
          type="button"
          disabled={quantity <= 1}
          aria-label={'Decrease ' + name}
          onClick={() => adjust(quantity - 1)}
        >
          <Minus />
        </button>
        {quantity}
        <button
          type="button"
          disabled={quantity >= 10000}
          aria-label={'Increase ' + name}
          onClick={() => adjust(quantity + 1)}
        >
          <Plus />
        </button>
      </div>
      <button type="button" aria-label={'Edit ' + name} aria-expanded={expanded} onClick={onEdit}>
        <Pencil />
      </button>
    </div>
  )
}
const sample = [
  { name: 'Plastic bottle', detail: 'PET', x: 27, y: 45 },
  { name: 'Cardboard', detail: 'Corrugated board', x: 71, y: 25 },
  { name: 'Tin can', detail: 'Steel', x: 68, y: 73 },
] as const
export function Scanner({ s, back }: { s: Store; back?: Key }) {
  const kind = back && recipes[back].kind
  const [photos, setPhotos] = useState<string[]>([])
  const [automatic, setAutomatic] = useState(true)
  const [pending, setPending] = useState('')
  const [items, set] = useState<Material[]>([])
  const [detections, detect] = useState<Record<string, Detection>>({})
  const [skip, exclude] = useState<string[]>([])
  const [expanded, edit] = useState<string[]>([])
  /** kartu yang jenisnya ditebak di perangkat dan belum diganti pengguna */
  const [guessed, setGuessed] = useState<string[]>([])
  /** ukuran yang diperkirakan dari foto, per kartu */
  const [estimates, setEstimates] = useState<Record<string, Sized | undefined>>({})
  /** letak tiap benda di fotonya, supaya bisa diukur ulang kalau jenisnya diganti */
  const outlines = useRef<Record<string, Outline | undefined>>({})
  const result = useRef<HTMLElement>(null)
  useEffect(() => {
    // tombol unggah ada di bawah foto: bawa hasil 3D terbaru ke layar
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (guessed.length)
      result.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [guessed.length])
  const included = items.filter((m) => !skip.includes(m.id))
  const quantity = included.reduce((n, m) => n + m.quantity, 0)
  const [examples, updateExamples] = useState(() =>
    sample.map((item) => ({ ...item, quantity: 1, checked: true })),
  )
  const chosen = examples.filter((item) => item.checked)
  const count = chosen.reduce((n, m) => n + m.quantity, 0)
  function enterWeights(selected: typeof examples) {
    add(selected.map((item) => ({ ...fresh(item.name), name: item.name, quantity: item.quantity })))
  }
  const [sel, setSel] = useState(0)
  const at = Math.min(sel, items.length - 1)
  const cur = items[at]
  // foto yang isinya belum diketahui (AI mati, gagal, atau tidak menemukan apa-apa): tanya, jangan menebak
  const unknown = pending || s.busy ? undefined : photos.find((p) => !items.some((m) => m.photo === p))
  const currentPhoto = unknown || cur?.photo || photos.at(-1)
  const example = !s.ai && !photos.length && !items.length
  const markers = example
    ? sample.map((point, i) => ({ point, i }))
    : items.map((m, i) => ({
        point: currentPhoto && m.photo === currentPhoto ? detections[m.id]?.center : undefined,
        i,
      }))
  const preview = cur && previewFor(cur.category, cur.dimensions, !!estimates[cur.id]?.look)
  const reading = !!currentPhoto && s.busy && !items.some((m) => m.photo === currentPhoto)
  // foto berubah menjadi model di tempat yang sama, kecuali foto itu masih memuat penanda dari Gemini
  const morph = !unknown && !reading && !!cur?.photo
  const marked = markers.some((m) => m.point)
  const together = items.filter((m) => cur?.photo && m.photo === cur.photo)
  /** Ubah sebagian isi kartu lewat id: unggah foto selesai belakangan, jadi jangan timpa isian terbaru. */
  const patch = (id: string, change: Partial<Material>) =>
    set((all) => all.map((x) => (x.id === id ? { ...x, ...change } : x)))
  function add(made: Material[]) {
    setSel(items.length)
    set((all) => [...all, ...made])
  }

  function receivePhoto(photo: string) {
    if (!photo) return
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
    if (!found.length)
      throw Error('No materials found in this photo. Try a clearer photo or enter the details yourself.')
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
      return n
    })
    if (automatic && !items.length && canAutoSave(made)) {
      try {
        await saveBatch(made)
        return
      } catch (error) {
        detect((d) => ({ ...d, ...notes }))
        add(made)
        throw error
      }
    }
    exclude((old) => [...old, ...made.filter((m) => m.condition === 'Unsafe').map((m) => m.id)])
    detect((d) => ({ ...d, ...notes }))
    add(made)
  }
  /** Ukuran benda dari fotonya. Kalau fotonya tidak jelas: ukuran umum jenis benda itu. */
  async function size(id: string, photo: string, kind: Material['category']) {
    const estimate = await sizePhoto(photo, kind, '', outlines.current[id]).catch(() => undefined)
    setEstimates((all) => ({ ...all, [id]: estimate }))
    return estimate ? formatDims(estimate.size, kind) : ''
  }
  /** Tanpa Gemini: cari dan kenali tiap benda di perangkat ini. Kalau tidak yakin, halaman bertanya. */
  async function guess(photo: string) {
    const found = await scanPhoto(photo).catch(() => [])
    const measured: typeof estimates = {}
    const made = found.map(({ kind, outline, estimate }) => {
      const m: Material = {
        ...fresh(kind),
        name: kind,
        photo,
        dimensions: estimate ? formatDims(estimate.size, kind) : '',
      }
      measured[m.id] = estimate
      outlines.current[m.id] = outline
      return m
    })
    if (!made.length) return
    setEstimates((all) => ({ ...all, ...measured }))
    setGuessed((all) => [...all, ...made.map((m) => m.id)])
    add(made)
  }
  /** Jenis dipilih pengguna untuk foto yang tidak dikenali. */
  async function choose(kind: Material['category'], photo: string) {
    const made = { ...fresh(kind), name: kind === 'Other' ? '' : kind, photo }
    made.dimensions = await size(made.id, photo, kind)
    add([made])
  }
  /** Ganti jenis satu kartu: nama hasil tebakan ikut berganti dan fotonya diukur ulang. */
  function recast(m: Material, category: Material['category']) {
    setGuessed((all) => all.filter((id) => id !== m.id))
    const name = m.name === m.category ? (category === 'Other' ? '' : category) : m.name
    if (!m.photo) return patch(m.id, { category, name })
    void s.run(async () =>
      patch(m.id, { category, name, dimensions: await size(m.id, m.photo, category) }),
    )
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

  return (
    <>
      <Heading>Materials</Heading>
      <p className="subtitle">
        {' '}
        {s.ai
          ? 'Take one photo of your materials. AI sorts them by type, counts them and estimates their weight and size.'
          : 'Review your scan before adding items.'}
      </p>
      <MaterialTabs s={s} scanning />
      <div className="scanLayout">
        <aside className="stack">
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
          <div className="flex flex-wrap gap-2">
            {!s.busy && <CameraScan onPhoto={receivePhoto} />}
            <UploadPhoto s={s} src="" set={receivePhoto} uploadOnly />
          </div>
          {(example || (currentPhoto && (marked || !morph || !preview))) && (
            <div className="scanPhoto">
              <img
                src={currentPhoto || '/studio/sample.webp'}
                alt={
                  example ? 'Example with a bottle, corrugated board and a can' : 'Selected waste photo'
                }
              />
              <i />
              <i />
              <i />
              <i />
              {markers.map(
                ({ point, i }) =>
                  point && (
                    <span
                      aria-hidden
                      className="dot"
                      key={i}
                      style={{ left: point.x + '%', top: point.y + '%' }}
                    >
                      {i + 1}
                    </span>
                  ),
              )}
            </div>
          )}
          {reading && (
            <p role="status">
              Looking at your photo…
              {!s.ai && ' The first scan downloads the scanner and can take a minute.'}
            </p>
          )}
          {morph && (
            <section className="stack" aria-label="Photo to 3D" ref={result}>
              <h2>From photo to 3D</h2>
              {together.length > 1 && (
                <div className="foundPick" role="group" aria-label="Items found in this photo">
                  <p>{together.length} items found in this photo</p>
                  {together.map((m) => {
                    const i = items.indexOf(m)
                    return (
                      <button type="button" key={m.id} aria-pressed={i === at} onClick={() => setSel(i)}>
                        <span className="dot" aria-hidden>
                          {i + 1}
                        </span>
                        {m.name.trim() || m.category}
                      </button>
                    )
                  })}
                </div>
              )}
              {preview ? (
                <Morph
                  mat={preview.mat}
                  size={{ ...preview.size, terbuka: preview.size.terbuka || estimates[cur.id]?.open }}
                  photo={estimates[cur.id]?.photo ?? cur.photo}
                  look={estimates[cur.id]?.look}
                  tint={estimates[cur.id]?.tint}
                  label={'Material ' + (at + 1) + ' · ' + (cur.name.trim() || cur.category)}
                />
              ) : (
                <p className="muted">No 3D model for this material yet. You can still add it.</p>
              )}
              <label>
                {together.length > 1 ? 'What is item ' + (at + 1) + '?' : 'What is in the photo?'}
                <select
                  value={cur.category}
                  disabled={s.busy}
                  onChange={(e) => recast(cur, e.target.value as Material['category'])}
                >
                  {kinds.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              {guessed.includes(cur.id) && (
                <p className="muted">
                  Recognised on this device. Not right? Choose another material.{' '}
                  {estimates[cur.id]?.fitted
                    ? 'The shape follows your photo. The scale is an estimate.'
                    : 'The size shown is typical for this material.'}
                </p>
              )}
            </section>
          )}
          {photos.length > 0 && (
            <ul className="photo-strip">
              {photos.map((p, i) => (
                <li key={i}>
                  <button
                    className="thumb"
                    onClick={() =>
                      setSel(
                        Math.max(
                          0,
                          items.findIndex((m) => m.photo === p),
                        ),
                      )
                    }
                  >
                    <Photo s={s} src={p} alt={'Waste photo ' + (i + 1)} />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    disabled={s.busy}
                    aria-label={'Remove photo ' + (i + 1) + ' and its materials'}
                    onClick={() => {
                      setPhotos((all) => all.filter((_, j) => j !== i))
                      set((all) => all.filter((m) => m.photo !== p))
                    }}
                  >
                    <X />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {unknown && (
            <section className="stack" aria-labelledby="photo-question">
              <h2 id="photo-question">What is in this photo?</h2>
              <p className="muted">It could not be recognised for sure. Choose the closest material.</p>
              <div className="kindPick">
                {kinds.map((c) => (
                  <button type="button" key={c} onClick={() => void s.run(() => choose(c, unknown))}>
                    {c}
                  </button>
                ))}
              </div>
            </section>
          )}
          {!s.ai && (
            <p className="muted">
              Photos are read on your device. Several items in one photo become separate 3D models.
              {s.db && !s.session && (
                <>
                  {' '}
                  <a className="link" href="#signin">
                    Sign in
                  </a>{' '}
                  to use the Gemini scanner.
                </>
              )}
            </p>
          )}
        </aside>
        <form
          className="scanResults"
          onSubmit={(e) => {
            e.preventDefault()
            void s.run(async () => {
              if (!included.length || included.some((m) => !m.name.trim()))
                throw Error('Enter a name for each material.')
              await saveBatch(included)
            })
          }}
        >
          {s.ai && !items.length ? (
            <section className="stack" aria-live="polite">
              <h2>
                {s.busy
                  ? 'Sorting materials…'
                  : photos.length
                    ? 'Try another photo'
                    : 'Scan your materials'}
              </h2>
              <p>Spread items apart in good light. Include a ruler for a better size estimate.</p>
              <p className="muted">
                {automatic
                  ? 'If any item needs review, you can check the entire scan before saving.'
                  : 'Review each item before saving.'}
              </p>
            </section>
          ) : example ? (
            <section>
              <h2>Example scan</h2>
              {examples.map((item, i) => (
                <ItemRow
                  key={i}
                  index={i}
                  {...item}
                  onToggle={() =>
                    updateExamples(examples.map((x) => (x === item ? { ...x, checked: !x.checked } : x)))
                  }
                  adjust={(quantity) =>
                    updateExamples(examples.map((x) => (x === item ? { ...x, quantity } : x)))
                  }
                  onEdit={() => enterWeights([item])}
                />
              ))}
              <p className="mt-4 muted">
                Upload your photo or use these labels for matching materials you have at home.
              </p>
            </section>
          ) : (
            <h2>
              {s.busy && !items.length
                ? 'Reading photo…'
                : Object.keys(detections).length
                  ? items.length + (items.length === 1 ? ' item to review' : ' items to review')
                  : 'Material details'}
            </h2>
          )}
          {items.map((m, i) => {
            const d = detections[m.id]
            const checked = !skip.includes(m.id)
            const show = !d || expanded.includes(m.id) || !m.weight
            return (
              <section key={m.id} onFocusCapture={() => setSel(i)}>
                {d && (
                  <ItemRow
                    name={m.name}
                    index={i}
                    detail={m.category + ' · ' + (m.weight || '?') + ' g each'}
                    quantity={m.quantity}
                    checked={checked}
                    expanded={show}
                    onToggle={() =>
                      exclude(checked ? [...skip, m.id] : skip.filter((id) => id !== m.id))
                    }
                    adjust={(quantity) => patch(m.id, { quantity })}
                    onEdit={() =>
                      edit(show ? expanded.filter((id) => id !== m.id) : [...expanded, m.id])
                    }
                  />
                )}
                {d && (
                  <p className={d.reusable ? 'muted' : 'safety'}>
                    Gemini · {d.reusable ? 'Check estimated weight and size' : 'Do not reuse'} ·{' '}
                    {d.hazards} {d.applications}{' '}
                    {m.dimensions && <> · Size is a {SIZE_NOTE[d.size.confidence]}.</>}
                  </p>
                )}
                {show && (
                  <fieldset
                    disabled={!checked}
                    className={'stack material-card' + (i === at ? ' current' : '')}
                  >
                    <div className="between">
                      <h2>Material {i + 1}</h2>
                      <button
                        aria-label={'Remove material ' + (i + 1)}
                        type="button"
                        className="icon"
                        onClick={() => set((all) => all.filter((x) => x.id !== m.id))}
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <MaterialFields
                      m={m}
                      estimate={estimates[m.id]}
                      update={(item) =>
                        item.category !== m.category ? recast(m, item.category) : patch(m.id, item)
                      }
                    />
                    {m.condition !== 'Clean' && (
                      <p className="safety">
                        This item will stay out of recommendations. Only use clean, uncontaminated
                        materials.
                      </p>
                    )}
                  </fieldset>
                )}
              </section>
            )
          })}
          <button
            className="link underline self-start"
            disabled={s.busy}
            type="button"
            onClick={() => add([fresh(kind)])}
          >
            <Plus />
            {items.length ? 'Add missed item' : 'Add without a photo'}
          </button>
          {example && (
            <button type="button" className="btn" disabled={!count} onClick={() => enterWeights(chosen)}>
              Enter weights for {count} {count === 1 ? 'item' : 'items'} <ArrowRight />
            </button>
          )}
          {items.length > 0 && (
            <Submit s={s} disabled={!included.length}>
              {Object.keys(detections).length
                ? 'Add ' + quantity + (quantity === 1 ? ' item' : ' items') + ' to inventory'
                : 'Save materials'}{' '}
              <ArrowRight />
            </Submit>
          )}
        </form>
      </div>
    </>
  )
}
export function Inventory({ s }: { s: Store }) {
  const [edit, set] = useState<Material>(),
    [remove, ask] = useState<Material>(),
    [selected, pick] = useState<string[]>([])
  const stock = s.data.materials
  return (
    <>
      <div className="between">
        <Heading>Materials</Heading>
        <Cta href="scanner">Add materials</Cta>
      </div>
      <p className="intro">
        Check AI estimates here or{' '}
        <a className="link" href="#workshop">
          open Workshop
        </a>{' '}
        to see what you can make.
      </p>
      <MaterialTabs s={s} />
      {!stock.length ? (
        <div className="empty">
          <h2>Your shelf is empty</h2>
          <p>Add a bottle, cardboard sheet or tin can to find your first project.</p>
          <Cta href="scanner">Add my first material</Cta>
        </div>
      ) : (
        <>
          <div className="rows">
            {stock.map((m) => (
              <article className="row" key={m.id}>
                <input
                  aria-label={'Select ' + m.name}
                  type="checkbox"
                  disabled={!usable(m)}
                  checked={selected.includes(m.id)}
                  onChange={(e) =>
                    pick(e.target.checked ? [...selected, m.id] : selected.filter((x) => x !== m.id))
                  }
                />
                <Photo s={s} src={m.photo} alt={m.name} />
                <div className="grow">
                  <h3>{m.name}</h3>
                  <p>
                    {m.category} · {m.quantity} × {m.weight} g {m.dimensions && ' · ' + m.dimensions}
                  </p>
                  <small>
                    {m.condition} · {usable(m) ? 'Available' : !m.quantity ? 'Used up' : 'Unavailable'}
                  </small>
                </div>
                <button className="icon" aria-label={'Edit ' + m.name} onClick={() => set(m)}>
                  <Pencil />
                </button>
                <button className="icon" aria-label={'Remove ' + m.name} onClick={() => ask(m)}>
                  <Trash2 />
                </button>
              </article>
            ))}
          </div>
          <Cta href={'discover/' + selected.join(',')}>
            {selected.length ? 'Find ideas for selection' : 'Discover projects'}
          </Cta>
        </>
      )}
      {edit && (
        <Modal title="Edit material" close={() => set(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void s.run(async () => {
                await s.materials([edit])
                set(undefined)
                pick([])
              })
            }}
          >
            <UploadPhoto s={s} src={edit.photo} set={(photo) => set({ ...edit, photo })} />
            <MaterialFields m={edit} update={set} />
            <Feedback s={s} />
            <Submit s={s}>Save changes</Submit>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal title="Remove material?" close={() => ask(undefined)}>
          <p>{remove.name} will be taken off your shelf. Completed projects remain in your history.</p>
          <button
            className="btn"
            disabled={s.busy}
            onClick={() =>
              s.run(async () => {
                await s.remove(remove)
                pick([])
                ask(undefined)
              })
            }
          >
            Remove material
          </button>
        </Modal>
      )}
    </>
  )
}
export function Discover({ s, selection }: { s: Store; selection: string }) {
  const [prefs, set] = useState<Preferences>(defaults)
  const [ai, result] = useState<{ id: Key; reason: string }[]>()
  const stock = s.data.materials.filter(
    (m) => usable(m) && (!selection || selection.split(',').includes(m.id)),
  )
  const ranked = rank(stock, prefs)
  const matches = ranked.filter((x) => x.match)
  const list = ai?.length
    ? [
        ...ai.map((x) => ranked.find((r) => r.id === x.id)!),
        ...ranked.filter((r) => !ai.some((x) => x.id === r.id)),
      ]
    : ranked
  function change(update: Partial<Preferences>) {
    result(undefined)
    set({ ...prefs, ...update })
  }
  return (
    <>
      <h1>Discover</h1>
      <p className="intro">
        Match ideas to your available supplies. Times, costs, resale values and reused weights are
        estimates.
      </p>
      <div className="split">
        <aside className="panel stack">
          <h2>Your preferences</h2>
          <label>
            Available tools
            <input
              maxLength={200}
              placeholder="Scissors, ruler…"
              value={prefs.tools}
              onChange={(e) => change({ tools: e.target.value })}
            />
          </label>
          {(
            [
              ['skill', 'Skill level', ['Beginner', 'Intermediate', 'Advanced']],
              ['category', 'Category', ['Any', 'Garden', 'Storage']],
              ['use', 'Intended use', ['Keep', 'Sell', 'Donate']],
            ] as const
          ).map(([field, label, options]) => (
            <label key={field}>
              {label}
              <select value={prefs[field]} onChange={(e) => change({ [field]: e.target.value })}>
                {options.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ))}
          <div className="fields">
            <label>
              Budget ($)
              <input
                type="number"
                min={0}
                value={prefs.budget}
                onChange={(e) => change({ budget: Math.max(0, +e.target.value) })}
              />
            </label>
            <label>
              Time (min)
              <input
                type="number"
                min="1"
                value={prefs.minutes}
                onChange={(e) => change({ minutes: +e.target.value })}
              />
            </label>
          </div>
          {s.ai && stock.length > 0 ? (
            <button
              disabled={s.busy}
              className="btn"
              onClick={() =>
                s.run(async () => {
                  const answer = await s.ask({
                    task: 'suggest',
                    stock: stock.map(({ category, dimensions, quantity }) => ({
                      category,
                      dimensions,
                      quantity,
                    })),
                    preferences: prefs,
                  })
                  const ids = new Set<string>()
                  const projects = answer.projects.filter(
                    (x) => matches.some((r) => r.id === x.id) && !ids.has(x.id) && ids.add(x.id),
                  )
                  if (s.db) await read(s.db.from('recommendations').insert({ results: projects }))
                  result(projects)
                })
              }
            >
              Personalize with Gemini
            </button>
          ) : (
            <span className="muted">Using the workshop catalog and your preferences.</span>
          )}
        </aside>
        <div className="stack">
          {stock.length > 0 && (!matches.length || ai?.length === 0) && (
            <p className="safety">
              No matching 3D build for this selection. Try another material or{' '}
              <a className="link" href="#market">
                offer it to a maker
              </a>
              .
            </p>
          )}
          {[...new Set(stock.map((m) => m.category))]
            .filter((c) => alternatives[c])
            .map((category) => (
              <article className="panel stack" key={category}>
                <h3>{category} · Text guide</h3>
                <p>{alternatives[category]}</p>
              </article>
            ))}
          {list.map((r) => (
            <article key={r.id} className="idea">
              <img src={'/' + r.id + '.webp'} alt={r.name} />
              <div className="stack">
                <h2>{r.name}</h2>
                <span className="meta">
                  {r.level}
                  <Clock3 />
                  {r.minutes} min
                  <Weight />
                  {r.grams} g
                </span>
                <p>{r.description}</p>
                {ai?.find((x) => x.id === r.id) && (
                  <p>
                    <b>Gemini suggestion · </b>
                    {ai.find((x) => x.id === r.id)?.reason}
                  </p>
                )}
                <p>
                  <b>{r.match ? 'On hand' : 'Needed'}</b> · {r.material}
                  <br />
                  <b>Also needed</b> · {r.extras}
                  <br />
                  <b>Tools</b> · {r.tools}
                </p>
                <p>
                  Est. cost {money(r.cost)} · Est. resale {money(r.price)}
                  {r.minutes > prefs.minutes || r.cost > prefs.budget ? ' · Exceeds your limits' : ''}
                </p>
                <Cta href={'workshop/' + r.id}>Start 3D guide</Cta>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}
