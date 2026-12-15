import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Grid3x3,
  Hammer,
  Lightbulb,
  Newspaper,
  Package,
  Paintbrush,
  PaintBucket,
  Paperclip,
  Pause,
  Pencil,
  Pin,
  Pipette,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  Slice,
  Spline,
  Sprout,
  Sticker,
  TriangleAlert,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { recipes, usable, type Key, type Outcome } from '@/lib/catalog'
import { RECIPE_FOR, bahanList, mainKind, recipeById, sizesFor, stepInfo, type Need } from '@/lib/reform'
import { flyBack, landed, pending, release, settle } from '@/lib/flight'
import type { View } from '@/lib/reform/engine'
import { cardImage, cardView, matFor } from '@/lib/reform/card'
import { go, uid, type Store } from '@/lib/store'
import { Cta, Feedback, Modal, Submit, UploadPhoto } from './ui'
const Viewer = dynamic(() => import('./reform-viewer'), {
  ssr: false,
  loading: () => <p role="status">Preparing your model…</p>,
})
const NEED_ICON: Record<Need['icon'], LucideIcon> = {
  part: Package,
  knife: Slice,
  scissors: Scissors,
  ruler: Ruler,
  pencil: Pencil,
  mat: Grid3x3,
  nail: Pin,
  hammer: Hammer,
  glue: Pipette,
  tape: Sticker,
  brush: Paintbrush,
  paint: PaintBucket,
  rope: Spline,
  fill: Sprout,
  flame: Flame,
  pliers: Wrench,
  paper: Newspaper,
  clip: Paperclip,
}
const VIEW_LABEL: [View, string][] = [
  ['clay', 'Clay'],
  ['sketch', 'Sketch'],
  ['real', 'Realistic'],
]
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
  // kisi papan sketch menyusul setelah kartu mendarat, supaya dua kisi yang bergeser tidak saling menimpa saat melebar
  const [gridIn, setGridIn] = useState(!intro)
  // gambar kartu di atas viewer: 'on' → 'fade' (memudar) → 'off'
  const [poster, setPoster] = useState<'on' | 'fade' | 'off'>(intro ? 'on' : 'off')
  // model 3D sudah siap di bawah gambar: tombol mulai muncul, tutorial baru jalan setelah di-tap
  const [ready, setReady] = useState(false)
  // tutorial belum dimulai: model hidup di langkah jadi, bisa diputar, dengan tombol mulai di atasnya
  const [started, setStarted] = useState(!intro)
  const timer = useRef(0)
  const tap = useRef<[number, number] | null>(null)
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
      setGridIn(true)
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
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    flyBack(box.current, plan.id, () => go('workshop'))
  }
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
          '--mat': matFor(plan.id),
          viewTransitionName: intro && !mounted ? 'hero' : undefined,
        } as React.CSSProperties
      }
    >
      {shading === 'sketch' && <i className={'mat-grid' + (gridIn ? '' : ' off')} aria-hidden="true" />}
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
        <>
          {cardView() !== 'sketch' && (
            <img
              className={'r3-poster-bg' + (poster === 'fade' ? ' out' : '')}
              src={cardImage(plan.id, cardView())}
              alt=""
              aria-hidden="true"
            />
          )}
          <img
            className={'r3-poster' + (poster === 'fade' ? ' out' : '')}
            src={cardImage(plan.id, cardView())}
            alt=""
          />
        </>
      )}
      {!preview &&
        (started ? (
          <div className="r3-guide" aria-live="polite">
            <div className="r3-guide-box" key={index}>
              <p className="r3-kicker">
                {last ? 'Finished' : `Step ${index + 1} of ${total}`}
                {!last && (
                  <>
                    {' '}
                    · <span style={{ color: info.color }}>{info.action}</span>
                  </>
                )}
                {info.wait && <> · wait {info.wait}</>}
              </p>
              <h2>{last ? 'How to use it' : info.title}</h2>
              <ol className="r3-how">
                {info.how.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
              {info.tips && (
                <p className="r3-tip">
                  <Lightbulb aria-hidden="true" />
                  <span>{info.tips}</span>
                </p>
              )}
            </div>
          </div>
        ) : (
          ready && (
            <p className="r3-tap" role="status">
              <b>Tap to start the tutorial</b>
              <small>
                {total} {total === 1 ? 'step' : 'steps'} · about {plan.menit} min · drag to look around
              </small>
            </p>
          )
        ))}
      {!preview && started && (info.need.length > 0 || info.warning) && (
        <div className="r3-kit" key={'kit' + index}>
          {info.need.length > 0 && (
            <>
              <h3>{last ? 'You also need' : 'You need'}</h3>
              <ul>
                {info.need.map((n) => {
                  const Icon = NEED_ICON[n.icon]
                  return (
                    <li key={n.name}>
                      <Icon aria-hidden="true" />
                      <span>
                        {n.name}
                        {n.note && <small>{n.note}</small>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {info.warning && (
            <p className="r3-kit-warn">
              <TriangleAlert aria-hidden="true" />
              <span>{info.warning}</span>
            </p>
          )}
        </div>
      )}
      {preview ? (
        <button aria-label="Close 3D view" className="r3-close" onClick={close}>
          <X />
        </button>
      ) : (
        <a className="r3-back" href="#workshop" onClick={back}>
          <ArrowLeft /> Projects
        </a>
      )}
      <div className="r3-shade" role="group" aria-label="Model appearance">
        {VIEW_LABEL.map(([k, label]) => (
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
      <div className="r3-dock">
        <button
          className="r3-round"
          aria-label="Previous step"
          disabled={index === 0}
          onClick={() => jump(index - 1)}
        >
          <ArrowLeft />
        </button>
        <button
          className="r3-round r3-play"
          aria-label={playing ? 'Pause' : progress >= 1 ? 'Replay step' : 'Play'}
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
        <button
          className="r3-round"
          aria-label="Next step"
          disabled={last}
          onClick={() => jump(index + 1)}
        >
          <ArrowRight />
        </button>
        <ol className="r3-track" aria-label="Steps">
          {[...plan.steps, null].map((x, i) => (
            <li key={x?.id ?? 'final'}>
              <button
                className={i === index ? 'on' : i < index ? 'done' : ''}
                aria-current={i === index ? 'step' : undefined}
                aria-label={`Step ${i + 1}: ${x ? x.judul : 'Finished product'}`}
                onClick={() => jump(i)}
              >
                <span className="r3-seg">
                  <span style={{ width: (i < index ? 1 : i === index ? progress : 0) * 100 + '%' }} />
                </span>
                <span className="r3-seg-label">
                  {x ? (
                    <>
                      {i + 1}
                      <span> {x.judul}</span>
                    </>
                  ) : (
                    'Finished'
                  )}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <select
          className="r3-speed"
          aria-label="Playback speed"
          value={speed}
          onChange={(e) => setSpeed(+e.target.value)}
        >
          {[0.5, 1, 1.5, 2].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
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
      <header className={'r3-head' + (intro ? ' rise' : '')}>
        <h1>{recipe?.name ?? plan.nama}</h1>
        <p>
          {['Easy', 'Medium', 'Hard'][plan.kesulitan - 1]} · about {plan.menit} min · {total}{' '}
          {total === 1 ? 'step' : 'steps'}
          {sized && m && <> · sized to your {m.dimensions}</>}
        </p>
        <p className="r3-uses">Uses {bahanList(plan).join(', ')}</p>
      </header>
      <div className="r3-editor r3-cinema">{view}</div>
      <section className={'r3-explain' + (intro ? ' rise' : '')} aria-live="polite">
        <div>
          {started && (
            <div className="r3-steps-sm">
              <ol className="r3-how">
                {info.how.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
              {info.tips && (
                <p className="r3-note tip">
                  <Lightbulb aria-hidden="true" />
                  <span>{info.tips}</span>
                </p>
              )}
            </div>
          )}
          <div className="r3-nav" hidden={!started}>
            {index > 0 && (
              <button className="btn secondary" onClick={() => jump(index - 1)}>
                <ArrowLeft /> Previous
              </button>
            )}
            {last ? (
              id ? (
                <button className="btn r3-next" onClick={() => setFinish(true)}>
                  Mark as completed <Check />
                </button>
              ) : (
                <a className="btn r3-next" href="#workshop" onClick={back}>
                  More projects <ArrowRight />
                </a>
              )
            ) : (
              <button className="btn r3-next" onClick={() => jump(index + 1)}>
                {index + 1 === total
                  ? 'See the finished product'
                  : `Next: ${plan.steps[index + 1].judul}`}{' '}
                <ArrowRight />
              </button>
            )}
          </div>
        </div>
        <aside className={'r3-need' + (started ? ' in-view' : '')}>
          {info.need.length > 0 && (
            <>
              <h3>{last ? 'You also need' : 'You need'}</h3>
              <ul>
                {info.need.map((n) => {
                  const Icon = NEED_ICON[n.icon]
                  return (
                    <li key={n.name}>
                      <i aria-hidden="true">
                        <Icon />
                      </i>
                      <span>
                        {n.name}
                        {n.note && <small>{n.note}</small>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {info.warning && (
            <p className="r3-note warn">
              <TriangleAlert aria-hidden="true" />
              <span>{info.warning}</span>
            </p>
          )}
          {m && items.length > 1 && (
            <label className="r3-build">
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
        </aside>
      </section>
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
