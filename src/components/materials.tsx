import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowRight, Camera, Check, Clock3, Pencil, Plus, Trash2, Weight, X } from 'lucide-react'
import {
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
import { Cta, Feedback, Modal, Photo, Submit, UploadPhoto } from './ui'
import type { Detection } from '@/lib/ai'
import { formatDims, parseDims, previewFor, ROUND_KINDS } from '@/lib/reform'

const Morph = dynamic(() => import('./material-morph'), {
  ssr: false,
  loading: () => <p role="status">Preparing 3D preview…</p>,
})

/** Ukuran asli bahan. Wadah bulat: diameter × tinggi. Lainnya: panjang × lebar × tinggi. */
function DimsField({ m, update }: { m: Material; update: (m: Material) => void }) {
  const round = ROUND_KINDS.includes(m.category)
  const d = parseDims(m.dimensions, m.category)
  const [draft, setDraft] = useState({ l: d?.l ?? 0, w: d?.w ?? 0, h: d?.h ?? 0 })
  const put = (k: 'l' | 'w' | 'h', v: number) => {
    const next = { ...draft, [k]: v }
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
      <legend>Measured size (cm)</legend>
      {round ? field('l', 'Diameter') : field('l', 'Length')}
      {!round && field('w', 'Width')}
      {field('h', 'Height')}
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
function MaterialFields({ m, update }: { m: Material; update: (m: Material) => void }) {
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
      <DimsField key={m.category} m={m} update={update} />
    </div>
  )
}
const SIZE_NOTE = { high: 'close estimate', medium: 'rough estimate', low: 'guess' }

export function Scanner({ s, back }: { s: Store; back?: Key }) {
  const kind = back && recipes[back].kind
  const [photos, setPhotos] = useState<string[]>([])
  const [pending, setPending] = useState('')
  const [items, set] = useState<Material[]>([])
  const [detections, detect] = useState<Record<string, Detection>>({})
  const [sel, setSel] = useState(0)
  const at = Math.min(sel, items.length - 1)
  const cur = items[at]
  const preview = cur && previewFor(cur.category, cur.dimensions)
  /** Ubah sebagian isi kartu lewat id: unggah foto selesai belakangan, jadi jangan timpa isian terbaru. */
  const patch = (id: string, change: Partial<Material>) =>
    set((all) => all.map((x) => (x.id === id ? { ...x, ...change } : x)))
  const add = (made: Material[]) =>
    set((all) => {
      setSel(all.length)
      return [...all, ...made]
    })

  /** Foto → Gemini mencari tiap benda → satu kartu material per benda, lengkap dengan perkiraan ukuran. */
  async function scan(photo: string) {
    const { items: found } = await s.ask({ task: 'scan' }, photo)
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
    detect((d) => ({ ...d, ...notes }))
    add(made)
  }
  // unggahan berjalan di dalam s.run sendiri; deteksi menunggu sampai unggahan selesai
  useEffect(() => {
    if (!pending || s.busy) return
    const photo = pending
    setPending('')
    if (s.ai) void s.run(() => scan(photo))
    else add([{ ...fresh(kind), photo }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, s.busy])

  return (
    <>
      <h1>Scrap Scanner</h1>
      <p className="intro">Snap your waste. Each item becomes its own card.</p>
      <div className="split">
        <aside className="panel stack">
          <Camera size={36} />
          <h2>Your waste</h2>
          {photos.length > 0 && (
            <ul className="photo-strip">
              {photos.map((p, i) => (
                <li key={i}>
                  <Photo s={s} src={p} alt={'Waste photo ' + (i + 1)} />
                  <button
                    type="button"
                    className="icon"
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
          <UploadPhoto
            s={s}
            src=""
            set={(v) => {
              if (!v) return
              setPhotos((all) => [...all, v])
              setPending(v)
            }}
          />
          {s.ai ? null : (
            <p className="muted">
              {!s.session ? (
                <>
                  <a className="link" href="#signin">
                    Sign in
                  </a>{' '}
                  to detect items automatically.
                </>
              ) : (
                'Auto-detect is off. Fill in each card yourself.'
              )}
            </p>
          )}
          {cur?.photo && preview && (
            <section className="stack" aria-label="Photo to 3D">
              <h2>From photo to 3D</h2>
              <label>
                What is in the photo?
                <select
                  value={cur.category}
                  onChange={(e) => patch(cur.id, { category: e.target.value as Material['category'] })}
                >
                  {kinds.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <Morph
                mat={preview.mat}
                size={preview.size}
                photo={cur.photo}
                label={'Material ' + (at + 1) + ' · ' + (cur.name.trim() || cur.category)}
              />
            </section>
          )}
        </aside>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            void s.run(async () => {
              if (items.some((m) => !m.name.trim())) throw Error('Enter a name for each material.')
              await s.materials(items)
              go(
                back && items.some((x) => x.category === recipes[back].kind && usable(x))
                  ? 'workshop/' + back
                  : 'materials',
              )
            })
          }}
        >
          {items.length === 0 && (
            <div className="stack">
              <h2>Items</h2>
              <p className="muted">{s.busy ? 'Finding items…' : 'Add a photo to start.'}</p>
            </div>
          )}
          {items.map((m, i) => {
            const d = detections[m.id]
            return (
              <div
                key={m.id}
                className={'stack material-card' + (i === at ? ' current' : '')}
                onFocusCapture={() => setSel(i)}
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
                {d && (
                  <p className="muted">
                    Gemini · {d.reusable ? 'Potentially reusable' : 'Do not reuse'} · {d.hazards}{' '}
                    {d.applications}
                    {m.dimensions && <> · Size is a {SIZE_NOTE[d.size.confidence]}, check it.</>}
                  </p>
                )}
                <MaterialFields m={m} update={(item) => patch(m.id, item)} />
                {m.condition !== 'Clean' && (
                  <p className="safety">
                    This item will stay out of recommendations. Only use clean, uncontaminated materials.
                  </p>
                )}
              </div>
            )
          })}
          <div className="between">
            <button className="link" type="button" onClick={() => add([fresh(kind)])}>
              <Plus />
              {items.length ? 'Add material ' + (items.length + 1) : 'Add without a photo'}
            </button>
            {items.length > 0 && (
              <Submit s={s}>
                Save materials <ArrowRight />
              </Submit>
            )}
          </div>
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
        <h1>My Materials</h1>
        <Cta href="scanner">Add materials</Cta>
      </div>
      <p className="intro">
        Choose available items to use together when finding projects. Each build uses one primary item.
      </p>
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
