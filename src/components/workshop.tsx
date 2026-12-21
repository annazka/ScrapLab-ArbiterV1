import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  Check,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { NEED_ICON } from './need-icons'
import { gsap } from 'gsap'
import { useOwnShapes } from '@/lib/own-shapes'
import { recipes, templateOf, usable, type Key, type Kind, type Material, type Outcome } from '@/lib/catalog'
import {
  BOTTLE_NEEDS,
  RECIPE_FOR,
  bahanList,
  mainKind,
  missingStock,
  needsOf,
  recipeById,
  sizesFor,
  stepInfo,
  type Need,
} from '@/lib/reform'
import { flyBack, landed, pending, release, settle } from '@/lib/flight'
import type { View } from '@/lib/reform/engine'
import { cardImage, cardView, stepImage, VIEWS } from '@/lib/reform/card'
import { go, uid, type Store } from '@/lib/store'
import { Cta, Feedback, Modal, Submit, UploadPhoto } from './ui'
import { bottleSteps } from '@/lib/builds'
import type { StepInfo } from '@/lib/reform'
const Bottle = dynamic(() => import('./scene'), {
  ssr: false,
  loading: () => <p role="status">Preparing your model…</p>,
})
const Viewer = dynamic(() => import('./reform-viewer'), {
  ssr: false,
  loading: () => <p role="status">Preparing your model…</p>,
})
class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
/**
 * Panduan 3D satu resep. `id` diisi kalau resep ini proyek katalog yang dampaknya bisa dicatat;
 * resep lain dari galeri hanya punya `rid`.
 */
export function Workshop({
  s,
  id,
  rid,
  preview = false,
  bottle = preview,
  route,
  secondStep = false,
  resume = false,
  close,
}: {
  s: Store
  id?: Key
  rid?: string
  bottle?: boolean
  route?: string
  secondStep?: boolean
  resume?: boolean
  preview?: boolean
  close?: () => void
}) {
  const plan = recipeById(rid ?? RECIPE_FOR[id ?? 'planter'])!
  const recipe = id ? recipes[id] : null
  // proyek yang dicatat saat selesai: proyek katalog, atau resep galeri itu sendiri
  const tid = id ?? (preview ? undefined : rid)
  const kind = recipe?.kind ?? mainKind(plan)
  const total = bottle ? bottleSteps.length - 1 : plan.steps.length // indeks terakhir = hasil akhir
  // datang dari kartu galeri: mulai dari produk jadi seperti gambar kartunya
  const [intro] = useState(() => !preview && pending())
  const box = useRef<HTMLDivElement>(null)
  const [durations, setDurations] = useState<number[]>([])
  const [index, setIndex] = useState(() => {
      if (secondStep) return 1
      if (intro) return total
      // dibuka langsung (bukan dari kartu galeri): lanjut dari langkah terakhir
      return (!preview && route && s.saved(route)) || 0
    }),
    [progress, setProgress] = useState(intro ? 1 : 0),
    [playing, setPlaying] = useState(!intro),
    [speed, setSpeed] = useState(preview ? 1.5 : 1),
    [shading, setShading] = useState<View>(() => (preview ? 'real' : cardView()))
  const [finish, setFinish] = useState(false)
  const items = s.data.materials.filter((m) => m.category === kind && usable(m))
  const [selected, select] = useState(''),
    m = items.find((x) => x.id === selected) || items[0]
  const last = index === total
  // bahan yang belum ada di inventaris (alat tidak dihitung)
  const short = useMemo(() => {
    const have: Partial<Record<string, number>> = {}
    for (const x of s.data.materials.filter(usable))
      have[x.category] = (have[x.category] ?? 0) + x.quantity
    return missingStock(bottle ? BOTTLE_NEEDS : needsOf(plan), have)
  }, [s.data.materials, bottle, plan])
  // model dibangun dari benda milik pengguna: tiap bagian memakai ukuran dan bentuk satu benda
  const stock = s.data.materials.filter(usable)
  const shapes = useOwnShapes(s, stock)
  const owned = [...(m ? [m] : []), ...stock.filter((x) => x.id !== m?.id)].map((x) => ({
    ...x,
    ...shapes[x.id],
  }))
  const ownKey = owned
    .map((x) => [x.id, x.category, x.dimensions, x.quantity, !!x.profil, x.warna].join(':'))
    .join('|')
  const sizes = useMemo(
    () => (bottle || preview ? {} : sizesFor(plan, owned)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, ownKey, bottle, preview],
  )
  const sized = Object.keys(sizes).length > 0
  const [title, text, name, icon, warning] = bottleSteps[bottle ? index : 0]
  const info: StepInfo = bottle
    ? {
        title,
        text,
        how: [text],
        need: last ? [] : [{ name, icon }],
        warning,
        color: '',
        action: '',
        tools: '',
      }
    : stepInfo(plan, index)
  const labels = bottle
    ? bottleSteps.slice(0, -1).map(([title]) => title)
    : plan.steps.map((step) => step.judul)
  const timeline = durations.length ? durations : (Array(total + 1).fill(3) as number[])
  const length = timeline.reduce((a, b) => a + b, 0)
  const elapsed = timeline.slice(0, index).reduce((a, b) => a + b, 0) + timeline[index] * progress
  const stamp = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n) % 60).padStart(2, '0')
  function scrub(seconds: number) {
    setPlaying(false)
    let i = 0
    while (i < timeline.length - 1 && seconds > timeline[i]) seconds -= timeline[i++]
    setIndex(i)
    playhead.current.value = timeline[i] ? seconds / timeline[i] : 1
    setProgress(playhead.current.value)
  }
  const playhead = useRef({ value: 0 })
  function jump(i: number, end = false) {
    dismiss()
    setStarted(true)
    setIndex(i)
    playhead.current.value = end ? 1 : 0
    setProgress(end ? 1 : 0)
    setPlaying(!end)
  }
  useEffect(() => {
    if (!playing || !durations.length) return
    const p = playhead.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      p.value = 1
      setProgress(1)
      setPlaying(false)
      return
    }
    const tween = gsap.to(p, {
      value: 1,
      ease: 'none',
      duration: ((durations[index] ?? 3) * (1 - p.value)) / speed,
      onUpdate: () => setProgress(p.value),
      onComplete: () => {
        if (preview && !last) jump(index + 1)
        else setPlaying(false)
      },
    })
    return () => {
      tween.kill()
    }
  }, [playing, index, durations, speed, last, preview])
  // viewer (berat: WebGL, shader) baru dipasang setelah kartu selesai melebar, tersembunyi di bawah gambarnya
  const [mounted, setMounted] = useState(!intro)
  // gambar kartu di atas viewer: 'on' → 'fade' (memudar) → 'off'
  const [poster, setPoster] = useState<'on' | 'fade' | 'off'>(intro ? 'on' : 'off')
  // model 3D sudah siap di bawah gambar: tombol mulai muncul, tutorial baru jalan setelah di-tap
  const [ready, setReady] = useState(false)
  // tutorial belum dimulai: model hidup di langkah jadi, bisa diputar, dengan tombol mulai di atasnya
  const [started, setStarted] = useState(!intro)
  useEffect(() => {
    if (!started && intro) {
      const timeout = window.setTimeout(() => {
        release()
        setReady(true)
        setPoster('off')
      }, 10000)
      return () => window.clearTimeout(timeout)
    }
  }, [started, intro])
  const track = s.track
  useEffect(() => {
    if (!route || preview || !started) return
    track(route, index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, started, route, preview])
  const resumeAt = route ? s.saved(route) : undefined
  useEffect(
    () => () => {
      if (intro) release()
    },
    [intro],
  )
  const timer = useRef(0)
  const tap = useRef<[number, number] | null>(null)
  // panel petunjuk harus muat tanpa scroll: kalau langkahnya panjang, fotonya dilepas lalu teksnya mengecil
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const fit = () => {
      const guide = el.querySelector<HTMLElement>('.guide')
      for (let n = 0; n <= 5; n++) {
        el.dataset.fit = String(n)
        if (!guide || guide.scrollHeight <= guide.clientHeight + 1) return
      }
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [index, started, m, items.length])
  function dismiss() {
    if (poster !== 'on') return
    setPoster('fade')
    timer.current = window.setTimeout(() => setPoster('off'), 450)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!intro) return
    let alive = true
    void landed().then(() => {
      if (!alive) return
      setMounted(true)
    })
    return () => {
      alive = false
    }
  }, [intro])
  const loaded = durations.length > 0
  useEffect(() => {
    if (!intro || !loaded) return
    let alive = true
    // tombol mulai baru muncul setelah WebGL selesai menyiapkan shader dan frame sudah lancar
    void settle().then(() => {
      if (!alive) return
      release()
      setReady(true)
      // gambar kartu memudar dan model 3D yang bisa diputar tampil di bawahnya
      setPoster('fade')
      timer.current = window.setTimeout(() => setPoster('off'), 450)
    })
    return () => {
      alive = false
    }
  }, [intro, loaded])
  function back(e: React.MouseEvent<HTMLAnchorElement>) {
    if (bottle) return
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    flyBack(box.current, plan.id, () => go('workshop'))
  }
  const previewPhoto = bottle
    ? '/studio/banner.webp'
    : route === id
      ? '/studio/' + id + '.webp'
      : cardImage(plan.id, 'real')
  const fallback = (
    <div className="fallback">
      <img src={previewPhoto} alt={bottle ? 'Bottle planter' : plan.nama} />
      <p>WebGL unavailable. Follow the text guide.</p>
    </div>
  )
  const view = (
    <div
      className={
        'r3-view' + (bottle ? ' bottleView' : '') + (shading === 'real' ? ' studioView' : ' clayView')
      }
      ref={box}
      data-hero={intro || undefined}
      data-waiting={(!preview && !started) || undefined}
      onPointerDown={(e) => {
        tap.current = [e.clientX, e.clientY]
      }}
      onPointerUp={(e) => {
        const t = tap.current
        tap.current = null
        if (!t || started || !ready || preview) return
        if ((e.target as HTMLElement).closest('button, a, select, input, label')) return
        if (Math.hypot(e.clientX - t[0], e.clientY - t[1]) < 6) jump(0)
      }}
      style={
        {
          viewTransitionName: intro && !mounted ? 'hero' : undefined,
        } as React.CSSProperties
      }
    >
      <Boundary fallback={fallback}>
        {bottle ? (
          <Bottle
            index={index}
            progress={progress}
            dimensions={m?.dimensions || ''}
            shading={shading}
            onReady={setDurations}
          />
        ) : (
          mounted && (
            <Viewer
              recipe={plan}
              sizes={sizes}
              index={index}
              progress={progress}
              shading={shading}
              hero={poster !== 'off'}
              wall={!started}
              onReady={setDurations}
            />
          )
        )}
      </Boundary>
      {poster !== 'off' && (
        <>
          <img
            className={'r3-poster-bg' + (poster === 'fade' ? ' out' : '')}
            src={cardImage(plan.id, cardView())}
            alt=""
            aria-hidden="true"
          />
          <img
            className={'r3-poster' + (poster === 'fade' ? ' out' : '')}
            src={cardImage(plan.id, cardView())}
            alt=""
          />
        </>
      )}
      {!preview && !started && ready && (
        <button className="r3-tap" onClick={() => jump(0)}>
          Tap to start the tutorial
        </button>
      )}
      {preview ? (
        <button aria-label="Close 3D view" className="r3-close" onClick={close}>
          <X />
        </button>
      ) : (
        <div className="r3-top">
          {!bottle && (
            <a className="r3-back" href="#workshop" onClick={back}>
              <ArrowLeft />
              Projects
            </a>
          )}
          <div className="r3-shade" role="group" aria-label="Model appearance">
            {VIEWS.map(([k, label]) => (
              <button
                key={k}
                aria-pressed={shading === k}
                onClick={() => {
                  dismiss()
                  setShading(k)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {started && loaded && (
        <div className="playstrip">
          <button
            aria-label={playing ? 'Pause' : progress >= 1 ? 'Replay step' : 'Play'}
            onClick={() => {
              if (progress >= 1 || (last && bottle)) {
                jump(last && bottle ? 0 : index)
                return
              }
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <input
            type="range"
            aria-label="Tutorial position"
            min="0"
            max={length}
            step=".01"
            value={Math.min(length, elapsed)}
            onChange={(e) => scrub(+e.target.value)}
          />
          <span>
            {stamp(elapsed)} / {stamp(length)}
          </span>
          <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
            {[0.5, 1, 1.5, 2].map((x) => (
              <option value={x} key={x}>
                {x}×
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
  if (preview)
    return (
      <div className="demo3">
        {view}
        <Cta href="workshop/planter">Open 3D Workshop</Cta>
      </div>
    )
  return (
    <>
      <header className={'between r3-head' + (intro ? ' rise' : '')}>
        <div className="actions">
          <h1>{bottle ? 'Bottle planter' : route === id ? recipe?.name : plan.nama}</h1>
          <a href="#workshop" className="tag">
            3D Workshop
          </a>
        </div>
        <a className="link" href="#projects">
          My projects <ArrowUpRight />
        </a>
      </header>
      {bottle
        ? m?.dimensions && <p className="mb-4">Model sized to your {m.dimensions}</p>
        : sized && (
            <p className="mb-4">
              Model built from the materials you scanned
              {m?.dimensions ? ', sized to your ' + m.dimensions : ''}
            </p>
          )}
      <div className="workshop">
        {view}
        <aside ref={panel} className={'outlineBox instructions' + (intro ? ' rise' : '')}>
          <img src={previewPhoto} alt="" />
          {started ? (
            <div aria-live="polite" className="guide" key={index}>
              <b>
                {last ? 'Finished' : `Step ${index + 1} of ${total}`}
                {info.wait && ' · wait ' + info.wait}
              </b>
              <progress value={Math.min(index + 1, total)} max={total} />
              <h2>{last ? 'How to use it' : info.title}</h2>
              {info.how.length > 1 ? (
                <ol className="guideSteps">
                  {info.how.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ol>
              ) : (
                info.how.map((t, i) => <p key={i}>{t}</p>)
              )}
              {info.tips && (
                <p className="note">
                  <Lightbulb />
                  {info.tips}
                </p>
              )}
              {!!info.need.length && (
                <section>
                  <h3>You’ll need</h3>
                  <ul>
                    {info.need.map((n) => {
                      const Icon = NEED_ICON[n.icon]
                      return (
                        <li key={n.name}>
                          <Icon />
                          <span>
                            {n.name}
                            {n.note && <small>{n.note}</small>}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
              {info.warning && (
                <p className="safety">
                  <TriangleAlert />
                  {info.warning}
                </p>
              )}
            </div>
          ) : (
            <div className="guide">
              <h2>
                {total} steps · {plan.menit} min
              </h2>
              <p>{plan.deskripsi}</p>
              <p>Uses {bahanList(plan).join(', ')}</p>
              {short.length > 0 && (
                <p className="short">
                  Not in your inventory yet: {short.map((x) => x.n + ' × ' + x.kind).join(', ')}
                </p>
              )}
            </div>
          )}
          {m && items.length > 1 && (
            <label>
              Build with
              <select value={m.id} onChange={(e) => select(e.target.value)}>
                {items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.dimensions || x.weight + ' g'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="stepButtons">
            {started && (
              <button className="btn secondary" disabled={index === 0} onClick={() => jump(index - 1)}>
                Previous
              </button>
            )}
            {!started && !!resumeAt && resumeAt < total && (
              <button className="btn secondary" onClick={() => jump(resumeAt)}>
                Resume step {resumeAt + 1}
              </button>
            )}
            {!started ? (
              <button className="btn" onClick={() => jump(0)}>
                {resumeAt ? 'Start over' : 'Start tutorial'} <Play />
              </button>
            ) : last ? (
              tid ? (
                <button className="btn" onClick={() => setFinish(true)}>
                  Mark as completed <Check />
                </button>
              ) : (
                <a
                  className="btn"
                  href="#workshop"
                  onClick={(e) => {
                    s.track(route, null)
                    back(e)
                  }}
                >
                  More projects <ArrowRight />
                </a>
              )
            ) : (
              <button className="btn" onClick={() => jump(index + 1)}>
                Next step <ArrowRight />
              </button>
            )}
          </div>
        </aside>
      </div>
      <nav aria-label="Steps" className="stepStrip">
        {labels.map((label, i) => (
          <button
            key={i}
            aria-current={i === index ? 'step' : undefined}
            title={label}
            aria-label={`Step ${i + 1}: ${label}`}
            onClick={() => jump(i)}
          >
            <img
              src={
                !bottle
                  ? stepImage(plan.id, i + 1, shading)
                  : '/studio/step-' + (i + 1) + (shading === 'clay' ? '-clay' : '') + '.webp'
              }
              alt=""
            />
            <b>{i + 1}</b>
          </button>
        ))}
      </nav>
      {finish && tid && (
        <Modal title="Complete project" close={() => setFinish(false)}>
          {!m ? (
            <>
              <p>Add a clean {kind.toLowerCase()} to your inventory before recording its weight.</p>
              <Cta href={'scanner/' + tid}>Add material</Cta>
            </>
          ) : (
            <Completion
              s={s}
              {...{ id: tid, items, m, route }}
              needs={bottle ? BOTTLE_NEEDS : needsOf(plan)}
            />
          )}
        </Modal>
      )}
    </>
  )
}
/** Bahan yang dipakai, dibagi dari stok: yang dipilih di panduan dulu, lalu yang lain. */
function allocate(needs: Partial<Record<Kind, number>>, stock: Material[], first: string) {
  const rows: { id: string; quantity: number; weight: number }[] = []
  const order = [...stock].sort((a, b) => +(b.id === first) - +(a.id === first))
  for (const [kind, n] of Object.entries(needs)) {
    let left = n as number
    for (const m of order) {
      if (m.category !== kind || left <= 0) continue
      const quantity = Math.min(left, m.quantity)
      left -= quantity
      rows.push({ id: m.id, quantity, weight: quantity * m.weight })
    }
  }
  return rows
}
function Completion({
  s,
  id,
  items,
  m,
  needs,
  route,
}: {
  s: Store
  id: string
  items: Material[]
  m: Material
  needs: Partial<Record<Kind, number>>
  route?: string
}) {
  const [photo, set] = useState(''),
    [assessment, assess] = useState(''),
    [pid] = useState(uid)
  const stock = s.data.materials.filter(usable)
  const [rows, setRows] = useState(() => {
    const out = allocate(needs, stock, m.id)
    // bahan utama selalu ada walau resep yang dipilih memakai bahan lain
    return out.some((r) => items.some((x) => x.id === r.id))
      ? out
      : [{ id: m.id, quantity: 1, weight: Math.min(templateOf(id).grams ?? m.weight, m.weight) }, ...out]
  })
  const others = stock.filter((x) => !rows.some((r) => r.id === x.id))
  const edit = (i: number, change: Partial<(typeof rows)[number]>) =>
    setRows((all) => all.map((r, j) => (j === i ? { ...r, ...change } : r)))
  const total = rows.reduce((n, r) => n + r.weight, 0)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        void s.run(async () => {
          const outcome = f.get('outcome') as Outcome
          const used = rows.map((r) => ({
            material_id: r.id,
            quantity: r.quantity,
            weight: r.weight,
            kind: stock.find((x) => x.id === r.id)!.category,
          }))
          const main = used.find((u) => u.kind === templateOf(id).kind)
          await s.finish({
            id: pid,
            template_id: id,
            material_id: main?.material_id ?? m.id,
            used,
            weight: total,
            photo,
            assessment,
            savings: Number(f.get('savings')),
            outcome,
            revenue: 0,
            created_at: new Date().toISOString(),
          })
          s.track(route, null)
          go(outcome === 'Keep' ? 'impact' : 'market/' + pid)
        })
      }}
    >
      <fieldset className="usedList">
        <legend>Materials you used</legend>
        {rows.map((r, i) => {
          const x = stock.find((x) => x.id === r.id)!
          return (
            <div className="usedRow" key={r.id}>
              <span>
                <b>{x.name}</b>
                <small>
                  {x.category} · {x.weight} g each · {x.quantity} in stock
                </small>
              </span>
              <label>
                Items
                <input
                  type="number"
                  aria-label={'Items used from ' + x.name}
                  min="1"
                  max={x.quantity}
                  step="1"
                  required
                  value={r.quantity}
                  onChange={(e) => {
                    const quantity = Math.max(1, Math.min(x.quantity, Math.round(+e.target.value) || 1))
                    edit(i, { quantity, weight: Math.min(r.weight, quantity * x.weight) || x.weight })
                  }}
                />
              </label>
              <label>
                Weight (g)
                <input
                  type="number"
                  aria-label={'Actual weight reused from ' + x.name + ' (g)'}
                  min=".01"
                  max={r.quantity * x.weight}
                  step=".01"
                  required
                  value={r.weight || ''}
                  onChange={(e) => edit(i, { weight: +e.target.value })}
                />
              </label>
              <button
                type="button"
                className="icon"
                aria-label={'Remove ' + x.name}
                disabled={rows.length === 1}
                onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
              >
                <X />
              </button>
            </div>
          )
        })}
        {others.length > 0 && (
          <select
            aria-label="Add another material"
            value=""
            onChange={(e) => {
              const x = stock.find((x) => x.id === e.target.value)
              if (x) setRows((all) => [...all, { id: x.id, quantity: 1, weight: x.weight }])
            }}
          >
            <option value="">Add another material…</option>
            {others.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.category}
              </option>
            ))}
          </select>
        )}
        <p className="muted">
          {Math.round(total * 100) / 100} g in total. Each item you use leaves your inventory.
        </p>
      </fieldset>
      <label>
        Estimated savings ($)
        <input name="savings" type="number" min="0" max="1000000" step=".01" defaultValue={0} />
      </label>
      <label className="check">
        <input type="checkbox" required />I confirm the items and weight I actually reused.
      </label>
      <b>Finished product photo</b>
      <UploadPhoto
        s={s}
        src={photo}
        set={(v) => {
          set(v)
          assess('')
        }}
      />
      {s.ai && photo && (
        <button
          type="button"
          className="btn secondary"
          onClick={() =>
            s.run(async () => {
              const result = await s.ask({ task: 'verify', id }, photo)
              assess(
                [result.assessment, result.visibleMaterials.join(', '), result.inconsistencies].join(
                  ' · ',
                ),
              )
            })
          }
        >
          Assess with Gemini
        </button>
      )}
      {assessment && <p>AI assessment only. This cannot verify safety or impact. {assessment}</p>}
      <label>
        What will you do with it?
        <select name="outcome">
          {['Keep', 'Sell', 'Donate', 'Share'].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
      <Feedback s={s} />
      <Submit s={s}>Record project</Submit>
    </form>
  )
}
