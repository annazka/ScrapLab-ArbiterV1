import { useEffect, useRef, useState, type PointerEvent } from 'react'
import dynamic from 'next/dynamic'
import { ArrowLeft, Box as Box3d, Camera, Plus, Ruler, Sun, Trash2 } from 'lucide-react'
import { rememberShape } from '@/lib/own-shapes'
import { canAutoSave, kinds, templateOf, usable, type Kind, type Material } from '@/lib/catalog'
import { go, type Store } from '@/lib/store'
import type { Detection } from '@/lib/ai'
import { prepare, scanPhoto, sizePhoto, type Outline, type Sized } from '@/lib/vision'
import { typical } from '@/lib/measure'
import { estimateWeight } from '@/lib/weight'
import { formatDims, parseDims, previewFor } from '@/lib/reform'
import { boxOf, inOrder, zoomTo, type Box } from '@/lib/boxes'
import { CameraScan } from './camera'
import { CropPhoto } from './crop'
import { fresh, MaterialTabs } from './materials'
import { Details, Numbers, Spotlight } from './scan-details'
import { DropPhoto, Heading, Modal, Submit } from './ui'

const Morph = dynamic(() => import('./material-morph'), { ssr: false })
const SIZE_NOTE = { high: 'close estimate', medium: 'rough estimate', low: 'guess' }
const count = (n: number, what: string) => n + ' ' + what + (n === 1 ? '' : 's')

/** Foto satu benda dari foto berisi beberapa benda: diperbesar ke bendanya saja. */
async function zoomed(src: string, box: Box) {
  const img = new Image()
  img.src = src
  await img.decode()
  const part = zoomTo(box, img.naturalWidth, img.naturalHeight)
  if (!part) return src
  const scale = Math.min(1, 1280 / Math.max(part.w, part.h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(part.w * scale))
  canvas.height = Math.max(1, Math.round(part.h * scale))
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(img, part.x, part.y, part.w, part.h, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.88)
}

export function Scanner({ s, back }: { s: Store; back?: string }) {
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
  /** letak tiap benda di fotonya: untuk menandainya, dan mengukur ulang kalau jenisnya diganti */
  const [places, setPlaces] = useState<Record<string, { outline?: Outline; box?: Box }>>({})
  /** nama hasil kenali per kartu (misalnya kaleng aluminium), untuk memperkirakan berat */
  const named = useRef<Record<string, string>>({})
  /** kartu yang beratnya diketik pengguna atau datang dari Gemini: jangan dihitung ulang */
  const weighed = useRef(new Set<string>())
  const [shooting, setShooting] = useState(true)
  /** pop-up sesudah dibaca: berapa barang yang dikenali dan yang tidak */
  const [unclear, setUnclear] = useState<{ found: number; missed: number }>()
  const [sel, setSel] = useState(0)
  /** foto berisi beberapa benda: pengguna memilih mana yang dimasukkan */
  const [found, setFound] = useState<{ made: Material[]; missed: number; keep: string[] }>()

  const at = Math.max(0, Math.min(sel, items.length - 1))
  const cur = items[at] as Material | undefined
  /** satu tab per foto; bahan yang ditambah tanpa foto berkumpul di tab sendiri */
  const pictures = [...new Set(items.map((m) => m.photo))]
  const group = items.filter((m) => m.photo === cur?.photo)
  /** barang yang terakhir dibuka di tiap foto */
  const opened = useRef<Record<string, string>>({})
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
    setShooting(false)
    set((all) => [...all, ...made])
  }
  function show(m: Material) {
    opened.current[m.photo] = m.id
    setSel(items.indexOf(m))
  }
  function turnTo(photo?: string) {
    const all = items.filter((m) => m.photo === photo)
    const next = all.find((m) => m.id === opened.current[m.photo]) ?? all[0]
    if (next) show(next)
  }
  function remove(m: Material) {
    const left = items.filter((x) => x.id !== m.id)
    set(left)
    // foto yang semua bendanya dihapus ikut hilang
    if (!left.some((x) => x.photo === m.photo)) setPhotos((all) => all.filter((p) => p !== m.photo))
    // tetap di foto yang sama selama masih ada barangnya
    const near = group[group.indexOf(m) + 1] ?? group[group.indexOf(m) - 1]
    setSel(near ? left.indexOf(near) : Math.min(at, Math.max(0, left.length - 1)))
    if (!left.length) setShooting(true)
  }
  function shoot() {
    setPhotos((all) => all.filter((p) => items.some((m) => m.photo === p)))
    setShooting(true)
  }

  function receivePhoto(photo: string) {
    setDraft('')
    // foto yang sama persis: buka hasilnya, jangan dibaca dua kali
    if (items.some((m) => m.photo === photo)) {
      setShooting(false)
      return turnTo(photo)
    }
    setPhotos((all) => [...all, photo])
    setPending(photo)
  }
  async function saveBatch(batch: Material[], boxes = places) {
    // foto berisi beberapa benda: tiap barang disimpan dengan foto yang diperbesar ke bendanya
    const shared = (m: Material) => batch.filter((x) => x.photo === m.photo).length > 1
    batch = await Promise.all(
      batch.map(async (m) => {
        const box = boxes[m.id]?.box
        if (!box || !m.photo.startsWith('data:') || !shared(m)) return m
        return { ...m, photo: await zoomed(m.photo, box).catch(() => m.photo) }
      }),
    )
    // bentuk yang terlihat di pratinjau 3D ikut disimpan, supaya panduan 3D memakai bentuk yang sama
    for (const m of batch) {
      const e = estimates[m.id]
      if (e?.fitted) rememberShape(m.id, m.category, { profil: e.look?.profile, warna: e.tint })
    }
    await s.materials(batch)
    go(
      back && batch.some((x) => x.category === templateOf(back).kind && usable(x))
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
    const placed: typeof places = {}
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
      const b = item.box
      if (b && b.right > b.left && b.bottom > b.top)
        placed[n.id] = { box: [b.left / 100, b.top / 100, b.right / 100, b.bottom / 100] }
      return n
    })
    detect((d) => ({ ...d, ...notes }))
    setPlaces((all) => ({ ...all, ...placed }))
    if (automatic && !items.length && canAutoSave(made)) {
      try {
        return await saveBatch(made, { ...places, ...placed })
      } catch (error) {
        add(made)
        throw error
      }
    }
    exclude((old) => [...old, ...made.filter((m) => m.condition === 'Unsafe').map((m) => m.id)])
    const ordered = inOrder(made.map(weigh), (m) => placed[m.id]?.box)
    if (ordered.length > 1)
      return setFound({ made: ordered, missed: 0, keep: ordered.map((m) => m.id) })
    add(ordered)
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
    setEstimates((all) => ({ ...all, ...measured }))
    setPlaces((all) => ({ ...all, ...placed }))
    const ordered = inOrder(made, (m) => placed[m.id]?.box)
    if (ordered.length > 1 || missed)
      return setFound({ made: ordered, missed, keep: ordered.map((m) => m.id) })
    add(ordered)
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
  const number = (photo: string) => pictures.filter(Boolean).indexOf(photo) + 1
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
        show(bad)
        const n = items.filter((m) => m.photo === bad.photo).indexOf(bad) + 1
        const where = pictures.length > 1 && bad.photo ? ' in picture ' + number(bad.photo) : ''
        throw Error(`Check the name, weight and quantity of item ${n}${where}.`)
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

  // ---------- geser fotonya untuk pindah ke foto lain ----------
  const view = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const follow = (dx: number) => view.current?.style.setProperty('--dx', dx + 'px')
  function down(e: PointerEvent) {
    if (pictures.length < 2 || e.button) return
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
    const next = pictures[pictures.indexOf(cur!.photo) + (dx < 0 ? 1 : -1)]
    follow(next === undefined ? dx / 8 : dx / 2)
  }
  function up(e: PointerEvent) {
    const p = swipe.current
    swipe.current = null
    if (!p?.on) return
    view.current?.removeAttribute('data-drag')
    follow(0)
    const dx = e.clientX - p.x
    if (e.type !== 'pointercancel' && Math.abs(dx) > 50)
      turnTo(pictures[pictures.indexOf(cur!.photo) + (dx < 0 ? 1 : -1)])
  }

  const picker = found && (
    <Modal
      title={count(found.made.length, 'item') + ' found in this photo'}
      close={() => {
        // tidak ada yang dipilih: kembali memotret
        setPhotos((all) => all.filter((p) => p !== found.made[0].photo))
        setFound(undefined)
        setShooting(true)
      }}
    >
      <p className="muted">Choose the items you want to add to your inventory.</p>
      <ul className="foundList">
        {found.made.map((m) => {
          const on = found.keep.includes(m.id)
          return (
            <li key={m.id}>
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    setFound({
                      ...found,
                      keep: on ? found.keep.filter((x) => x !== m.id) : [...found.keep, m.id],
                    })
                  }
                />
                <Thumb src={m.photo} box={places[m.id]?.box} />
                <span>
                  <b>{m.category === 'Other' ? 'Unknown item' : m.category}</b>
                  <small>{m.dimensions || 'Size not measured'}</small>
                </span>
                {m.condition === 'Unsafe' ? (
                  <em>Not safe to reuse</em>
                ) : (
                  m.category === 'Other' && <em>Check the type</em>
                )}
              </label>
            </li>
          )
        })}
      </ul>
      {found.missed > 0 && (
        <p className="foundNote" role="status">
          {count(found.missed, 'more item')} in this photo {found.missed === 1 ? 'was' : 'were'} not
          clear enough. Scan {found.missed === 1 ? 'it' : 'them'} on {found.missed === 1 ? 'its' : 'their'}{' '}
          own, or add {found.missed === 1 ? 'it' : 'them'} by hand.
        </p>
      )}
      <div className="shootActions">
        <button
          type="button"
          className="btn hot"
          disabled={!found.keep.length}
          onClick={() => {
            add(found.made.filter((m) => found.keep.includes(m.id)))
            setFound(undefined)
          }}
        >
          <Plus /> Add {count(found.keep.length, 'item')}
        </button>
      </div>
    </Modal>
  )
  const popup = picker || (unclear && (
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
  ))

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
              <div className="scanStatus" role="status">
                <Box3d aria-hidden="true" />
                <h2>Reading your photo…</h2>
                <p>Finding each item and its size.</p>
              </div>
              {/* kerangka isian di tempat yang sama dengan hasilnya, supaya tata letaknya tidak bergeser */}
              <div className="scanNums" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
              <p className="muted">
                {s.ai
                  ? 'This usually takes a few seconds.'
                  : 'The first scan downloads the scanner and can take a minute.'}
              </p>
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
              onClick={() => void s.run(() => choose(back ? templateOf(back).kind : 'Plastic bottle'))}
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
  const checked = !skip.includes(cur.id)
  const spot = group.indexOf(cur)
  const numbers = (
    <Numbers
      key={cur.id + cur.category + JSON.stringify(estimate?.size)}
      m={cur}
      update={update}
      estimate={estimate}
    />
  )
  return (
    <form
      className="scan"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <h1 className="sr-only" aria-live="polite">
        {cur.photo ? 'Picture ' + number(cur.photo) : 'No photo'}, item {spot + 1} of {group.length}
      </h1>
      <header className="scanTop">
        <div className="pics" role="group" aria-label="Pictures">
          {pictures.map((photo) => {
            const n = items.filter((m) => m.photo === photo).length
            const on = photo === cur.photo
            return (
              <button
                type="button"
                key={photo}
                aria-pressed={on}
                aria-label={`${photo ? 'Picture ' + number(photo) : 'No photo'}, ${count(n, 'item')}`}
                ref={(e) => {
                  if (on) e?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }}
                onClick={() => turnTo(photo)}
              >
                {photo ? <img src={photo} alt="" /> : <Box3d />}
                <span>{photo ? 'Picture ' + number(photo) : 'No photo'}</span>
                <small>{count(n, 'item')}</small>
              </button>
            )
          })}
        </div>
        <button
          type="button"
          className="addPic"
          aria-label="Add picture"
          disabled={s.busy}
          onClick={shoot}
        >
          <Plus /> <span>Add picture</span>
        </button>
      </header>
      <div className={'scanView result' + (cur.photo ? '' : ' solo')}>
        {cur.photo && (
          <div
            className="picView"
            ref={view}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <Spotlight
              key={cur.photo}
              src={cur.photo}
              marks={group.map((m) => ({ name: m.name || m.category, box: places[m.id]?.box }))}
              at={spot}
              pick={(i) => show(group[i])}
            />
          </div>
        )}
        <fieldset className="scan3d" disabled={s.busy}>
          <legend className="sr-only">Size and weight</legend>
          {preview ? (
            <Morph
              mat={preview.mat}
              size={{ ...preview.size, terbuka: preview.size.terbuka || estimate?.open }}
              photo={estimate?.photo ?? cur.photo}
              look={estimate?.look}
              tint={estimate?.tint}
              label={cur.name.trim() || cur.category}
            >
              {numbers}
            </Morph>
          ) : (
            <div className="r3-morph plain">
              <p>No 3D model for this material yet. You can still add it.</p>
              {numbers}
            </div>
          )}
        </fieldset>
        <div className="scanSide">
          <fieldset className="scanFields" key={cur.id} disabled={s.busy}>
            <legend className="sr-only">Details of item {spot + 1}</legend>
            <Details m={cur} update={update}>
              {/* barang yang letaknya di foto tidak diketahui dipilih lewat daftar ini */}
              {group.length > 1 && group.some((m) => !places[m.id]?.box) && (
                <div className="scanPick" role="group" aria-label="Items">
                  {group.map((m, i) => (
                    <button
                      type="button"
                      key={m.id}
                      aria-label={`Item ${i + 1}, ${m.name || m.category}`}
                      aria-pressed={m === cur}
                      onClick={() => show(m)}
                    >
                      <b>{i + 1}</b> {m.name || m.category}
                    </button>
                  ))}
                </div>
              )}
            </Details>
          </fieldset>
          <p className="muted">
            {d
              ? 'Estimated by Gemini. Tap a number to change it.'
              : estimate?.fitted
                ? 'Estimated from your photo. Tap a number to change it.'
                : 'Typical size and weight. Tap a number to change it.'}
          </p>
          {d && (
            <div className={'scanNote' + (d.reusable ? '' : ' safety')}>
              <label className="check">
                <input
                  type="checkbox"
                  aria-label={'Include ' + cur.name}
                  checked={checked}
                  onChange={() =>
                    exclude(checked ? [...skip, cur.id] : skip.filter((id) => id !== cur.id))
                  }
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
            <button
              type="button"
              className="scanStep"
              aria-label={'Remove item ' + (spot + 1)}
              disabled={s.busy}
              onClick={() => remove(cur)}
            >
              <Trash2 />
            </button>
            <p>
              <b>{count(quantity, 'item')}</b>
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
        </div>
      </div>
      {popup}
    </form>
  )
}

/** Potongan foto di sekitar satu benda, untuk daftar pilihan. */
function Thumb({ src, box }: { src: string; box?: Box }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      if (!c) return
      const [l, t, r, b] = box ?? [0, 0, 1, 1]
      const W = img.naturalWidth,
        H = img.naturalHeight
      const side = Math.max((r - l) * W, (b - t) * H) * 1.15
      const cx = ((l + r) / 2) * W,
        cy = ((t + b) / 2) * H
      const g = c.getContext('2d')!
      g.fillStyle = '#eef0e6'
      g.fillRect(0, 0, c.width, c.height)
      g.drawImage(img, cx - side / 2, cy - side / 2, side, side, 0, 0, c.width, c.height)
    }
    img.src = src
  }, [src, box])
  return <canvas ref={ref} width={112} height={112} aria-hidden="true" />
}
