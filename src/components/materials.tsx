import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { conditions, kinds, usable, type Material } from '@/lib/catalog'
import { uid, type Store } from '@/lib/store'
import { Heading, Cta, Feedback, Modal, Photo, Submit, UploadPhoto } from './ui'
import type { Size } from '@/lib/measure'
import { formatDims, parseDims, ROUND_KINDS } from '@/lib/reform'

/** Ukuran asli bahan. Wadah bulat: diameter × tinggi. Lainnya: panjang × lebar × tinggi. */
type Dims = {
  m: Material
  update: (m: Material) => void
  /** proporsi dari foto: sisi yang belum diketik mengikuti sisi pertama yang diukur */
  shape?: Size
}
/** Isian ukuran satu bahan: sisi apa saja yang diukur, nilainya, dan cara mengubahnya. */
export function useDims({ m, update, shape }: Dims) {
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
  const sides: [keyof Size, string][] = round
    ? [
        ['l', 'Diameter'],
        ['h', 'Height'],
      ]
    : [
        ['l', 'Length'],
        ['w', 'Width'],
        ['h', 'Height'],
      ]
  return { sides, draft, put, round }
}
function DimsField(props: Dims) {
  const { sides, draft, put } = useDims(props)
  return (
    <fieldset className="dims">
      <legend>Measured size (cm)</legend>
      {sides.map(([k, label]) => (
        <label key={k}>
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
      ))}
    </fieldset>
  )
}

export function fresh(category: Material['category'] = 'Plastic bottle'): Material {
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
export function MaterialTabs({ s, scanning = false }: { s: Store; scanning?: boolean }) {
  return (
    <nav className="tabs" aria-label="Materials">
      <a href="#materials" aria-current={!scanning ? 'page' : undefined}>
        Inventory ({s.data.materials.reduce((n, m) => n + m.quantity, 0)})
      </a>
      <a href="#scanner" aria-current={scanning ? 'page' : undefined}>
        Scan
      </a>
    </nav>
  )
}
export function Inventory({
  s,
  selected,
  pick,
}: {
  s: Store
  selected: string[]
  pick: (ids: string[]) => void
}) {
  const [edit, set] = useState<Material>(),
    [remove, ask] = useState<Material>()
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
          <p className="muted">Select materials to use them in Discover.</p>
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
