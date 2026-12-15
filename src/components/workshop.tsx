import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { recipes, usable, type Key, type Outcome } from '@/lib/catalog'
import { RECIPE_FOR, bahanList, mainKind, recipeById, sizesFor, stepInfo } from '@/lib/reform'
import { landed, pending, release, settle } from '@/lib/flight'
import type { View } from '@/lib/reform/engine'
import { cardImage, cardView, matFor } from '@/lib/reform/card'
import { go, uid, type Store } from '@/lib/store'
import { Cta, Feedback, Modal, Submit, UploadPhoto } from './ui'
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
  close,
}: {
  s: Store
  id?: Key
  rid?: string
  preview?: boolean
  close?: () => void
}) {
  const plan = recipeById(rid ?? RECIPE_FOR[id ?? 'planter'])!
  const recipe = id ? recipes[id] : null
  const kind = recipe?.kind ?? mainKind(plan)
  const total = plan.steps.length // indeks terakhir = hasil akhir
  // datang dari kartu galeri: mulai dari produk jadi (gaya sketch) seperti gambar kartunya
  const [intro] = useState(() => !preview && pending())
  const box = useRef<HTMLDivElement>(null)
  const [durations, setDurations] = useState<number[]>([])
  const [index, setIndex] = useState(intro ? total : 0),
    [progress, setProgress] = useState(intro ? 1 : 0),
    [playing, setPlaying] = useState(!intro),
    [speed, setSpeed] = useState(preview ? 1.5 : 1),
    [shading, setShading] = useState<View>(intro ? cardView() : 'clay')
  const [finish, setFinish] = useState(false)
  const items = s.data.materials.filter((m) => m.category === kind && usable(m))
  const [selected, select] = useState(''),
    m = items.find((x) => x.id === selected) || items[0]
  const last = index === total
  // model mengikuti ukuran bahan yang diukur pengguna (kalau ada)
  const dimsKey = m ? m.category + m.dimensions : ''
  const sizes = useMemo(
    () => (m ? sizesFor(plan, [m]) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, dimsKey],
  )
  const sized = Object.keys(sizes).length > 0
  const info = stepInfo(plan, index)
  const playhead = useRef({ value: 0 })
  function jump(i: number, end = false) {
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
  useEffect(() => {
    if (!intro) return
    let alive = true
    void landed().then(() => alive && setMounted(true))
    return () => {
      alive = false
    }
  }, [intro])
  const loaded = durations.length > 0
  useEffect(() => {
    if (!intro || !loaded) return
    let alive = true,
      t = 0
    // gambar baru memudar setelah WebGL selesai menyiapkan shader dan frame sudah lancar
    void settle().then(() => {
      if (!alive) return
      release()
      setPoster('fade')
      // tunjukkan hasil jadinya sebentar, lalu mulai dari langkah pertama
      t = window.setTimeout(() => {
        setPoster('off')
        jump(0)
      }, 1600)
    })
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [intro, loaded])
  const fallback = (
    <div className="fallback">
      <img src={cardImage(plan.id)} alt={plan.nama} />
      <p>WebGL unavailable. Follow the text guide.</p>
    </div>
  )
  const view = (
    <div
      className={'r3-view' + (shading === 'sketch' ? ' mat' : '')}
      ref={box}
      data-hero={intro || undefined}
      style={
        {
          '--mat': matFor(plan.id),
          viewTransitionName: intro && !mounted ? 'hero' : undefined,
        } as React.CSSProperties
      }
    >
      {shading === 'sketch' && <i className="mat-grid" aria-hidden="true" />}
      <Boundary fallback={fallback}>
        {mounted && (
          <Viewer
            recipe={plan}
            sizes={sizes}
            index={index}
            progress={progress}
            shading={shading}
            hero={poster !== 'off'}
            onReady={setDurations}
          />
        )}
      </Boundary>
      {poster !== 'off' && (
        <img className={'r3-poster' + (poster === 'fade' ? ' out' : '')} src={cardImage(plan.id, cardView())} alt="" />
      )}
      {preview ? (
        <button aria-label="Close 3D view" className="r3-close" onClick={close}>
          <X />
        </button>
      ) : (
        <a className="r3-back" href="#workshop">
          <ArrowLeft /> Projects
        </a>
      )}
      <div className="r3-bar">
        <button
          className="r3-play"
          aria-label={playing ? 'Pause' : progress >= 1 ? 'Replay' : 'Play'}
          onClick={() => {
            if (progress >= 1) {
              playhead.current.value = 0
              setProgress(0)
              if (preview && last) setIndex(0)
            }
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : progress >= 1 ? <RotateCcw /> : <Play />}
        </button>
        <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[0.5, 1, 1.5, 2].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
        <div className="r3-shade" role="group" aria-label="Model appearance">
          {(
            [
              ['clay', 'Clay'],
              ['sketch', 'Sketch'],
              ['real', 'Realistic'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} aria-pressed={shading === k} onClick={() => setShading(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
  if (preview)
    return (
      <div className="demo3">
        <div className="r3-editor preview">{view}</div>
        <Cta href="workshop/planter">Open 3D Workshop</Cta>
      </div>
    )
  return (
    <>
      <div className="between mb-6">
        <h1>{recipe?.name ?? plan.nama}</h1>
        <a className="link" href="#workshop">
          <ArrowLeft /> All projects
        </a>
      </div>
      <div className="r3-editor">
        <aside className="r3-side">
          <b className="r3-recipe">{plan.nama}</b>
          <p className="r3-meta">
            {['Easy', 'Medium', 'Hard'][plan.kesulitan - 1]} · about {plan.menit} min
            {sized && m && <> · sized to your {m.dimensions}</>}
          </p>
          <ul className="r3-bahan">
            {bahanList(plan).map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <ol className="r3-steps">
            {[...plan.steps, null].map((x, i) => (
              <li key={x?.id ?? 'final'}>
                <button
                  className={i === index ? 'on' : i < index ? 'done' : ''}
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => jump(i)}
                >
                  <i style={{ background: stepInfo(plan, i).color }} />
                  <em>{i + 1}</em>
                  {x ? x.judul : 'Finished product'}
                  {i === index && (
                    <span className="r3-progress" style={{ width: progress * 100 + '%' }} />
                  )}
                </button>
              </li>
            ))}
          </ol>
          <article className="r3-card" aria-live="polite">
            <p className="r3-kicker">
              {last ? 'Finished' : `Step ${index + 1} of ${total}`} ·{' '}
              <span style={{ color: info.color }}>{info.action}</span>
            </p>
            <h2>{info.title}</h2>
            <p>{info.text}</p>
            {info.details.length > 0 && (
              <ul className="r3-detail">
                {info.details.map((d, i) => (
                  <li key={i} data-kind={d.kind}>
                    <b>{d.title}</b> {d.where}
                    {d.note && <small>{d.note}</small>}
                  </li>
                ))}
              </ul>
            )}
            <dl>
              {info.tools && (
                <>
                  <dt>Tools</dt>
                  <dd>{info.tools}</dd>
                </>
              )}
              {info.wait && (
                <>
                  <dt>Wait</dt>
                  <dd>{info.wait}</dd>
                </>
              )}
              {info.tips && (
                <>
                  <dt>Tip</dt>
                  <dd>{info.tips}</dd>
                </>
              )}
              {info.warning && (
                <>
                  <dt className="warn">Safety</dt>
                  <dd className="warn">{info.warning}</dd>
                </>
              )}
            </dl>
          </article>
          <div className="r3-nav">
            <button
              className="icon"
              aria-label="Previous step"
              disabled={index === 0}
              onClick={() => jump(index - 1)}
            >
              <ArrowLeft />
            </button>
            <button className="icon" aria-label="Replay step" onClick={() => jump(index)}>
              <RotateCcw />
            </button>
            {last && !id ? (
              <a className="btn r3-next" href="#workshop">
                More projects <ArrowRight />
              </a>
            ) : (
              <button className="btn r3-next" onClick={() => (last ? setFinish(true) : jump(index + 1))}>
                {last ? (
                  <>
                    Mark as completed <Check />
                  </>
                ) : (
                  <>
                    Next step <ArrowRight />
                  </>
                )}
              </button>
            )}
          </div>
        </aside>
        {view}
      </div>
      <div className="flex flex-wrap items-end gap-3 mt-4">
        {m && (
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
        <button className="btn secondary" onClick={() => jump(total, true)}>
          View finished product
        </button>
      </div>
      {finish && id && recipe && (
        <Modal title="Complete project" close={() => setFinish(false)}>
          {!m ? (
            <>
              <p>Add a clean {kind.toLowerCase()} to your inventory before recording its weight.</p>
              <Cta href={'scanner/' + id}>Add material</Cta>
            </>
          ) : (
            <Completion s={s} {...{ id, items, m, select }} />
          )}
        </Modal>
      )}
    </>
  )
}
function Completion({
  s,
  id,
  items,
  m,
  select,
}: {
  s: Store
  id: Key
  items: Store['data']['materials']
  m: Store['data']['materials'][number]
  select: (id: string) => void
}) {
  const [photo, set] = useState(''),
    [assessment, assess] = useState(''),
    [pid] = useState(uid)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        void s.run(async () => {
          const outcome = f.get('outcome') as Outcome
          await s.finish({
            id: pid,
            template_id: id,
            material_id: m.id,
            weight: Number(f.get('weight')),
            photo,
            assessment,
            savings: Number(f.get('savings')),
            outcome,
            revenue: 0,
            created_at: new Date().toISOString(),
          })
          go(outcome === 'Keep' ? 'impact' : 'market/' + pid)
        })
      }}
    >
      <label>
        Use one item
        <select value={m.id} onChange={(e) => select(e.target.value)}>
          {items.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {x.weight} g each
            </option>
          ))}
        </select>
      </label>
      <div className="fields">
        <label>
          Actual weight reused (g)
          <input
            key={m.id}
            name="weight"
            type="number"
            defaultValue={Math.min(recipes[id].grams, m.weight)}
            required
            min=".01"
            max={m.weight}
            step=".01"
          />
        </label>
        <label>
          Estimated savings ($)
          <input name="savings" type="number" min="0" max="1000000" step=".01" defaultValue={0} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" required />I confirm the weight of material I actually reused.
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
