import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw, ShieldCheck, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { recipes, usable, validatePlan, type Key, type Step, type Outcome } from '@/lib/catalog'
import { go, uid, type Store } from '@/lib/store'
import { Cta, Feedback, Modal, Submit, UploadPhoto } from './ui'
const Scene = dynamic(() => import('./scene'), {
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
const appearance: Record<Key, number[]> = { planter: [0, 0, 6], organizer: [0, 4, 5], holder: [0, 3] }
const parts = {
  planter: ['Bottle', 'Cord', 'Plant'],
  organizer: ['Box', 'Dividers', 'Stationery'],
  holder: ['Can', 'Pencils'],
}
export function Workshop({
  s,
  id,
  preview = false,
  close,
}: {
  s: Store
  id: Key
  preview?: boolean
  close?: () => void
}) {
  const recipe = recipes[id]
  const [steps, setSteps] = useState<readonly Step[]>(() => validatePlan(id, recipe.steps))
  const [index, setIndex] = useState(0),
    [focus, setFocus] = useState(''),
    [progress, setProgress] = useState(0),
    [playing, setPlaying] = useState(true),
    [speed, setSpeed] = useState(preview ? 2 : 1)
  const [finish, setFinish] = useState(false),
    [adapted, setAdapted] = useState(false)
  const items = s.data.materials.filter((m) => m.category === recipe.kind && usable(m))
  const [selected, select] = useState(''),
    m = items.find((x) => x.id === selected) || items[0]
  const step = steps[index],
    last = index === steps.length - 1
  const playhead = useRef({ value: 0 })
  function jump(i: number, end = false) {
    setFocus('')
    setIndex(i)
    playhead.current.value = end ? 1 : 0
    setProgress(end ? 1 : 0)
    setPlaying(!end)
  }
  useEffect(() => {
    if (!playing) return
    const p = playhead.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && p.value === 0 && index === 0) {
      p.value = 1
      setProgress(1)
      setPlaying(false)
      return
    }
    const tween = gsap.to(p, {
      value: 1,
      ease: 'power1.inOut',
      duration: (step.duration * (1 - p.value)) / speed,
      onUpdate: () => setProgress(p.value),
      onComplete: () => {
        if (preview && !last) jump(index + 1)
        else setPlaying(false)
      },
    })
    return () => {
      tween.kill()
    }
  }, [playing, index, step, speed, last, preview])
  const fallback = (
    <div className="fallback">
      <img src={'/' + id + '.webp'} alt={recipe.name} />
      <p>WebGL unavailable. Follow the text guide.</p>
    </div>
  )
  const controls = (
    <div className="playback">
      <button
        className="icon"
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
      <input
        type="range"
        min="0"
        max="1"
        step=".01"
        value={progress}
        aria-label="Animation position"
        onChange={(e) => {
          setPlaying(false)
          playhead.current.value = +e.target.value
          setProgress(+e.target.value)
        }}
      />
      <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
        {[0.5, 1, 1.5, 2].map((x) => (
          <option key={x} value={x}>
            {x}×
          </option>
        ))}
      </select>
    </div>
  )
  const scene = (
    <div className="stage">
      <Boundary fallback={fallback}>
        <Scene dimensions={m?.dimensions || ''} {...{ id, steps, index, progress, focus, fallback }} />
      </Boundary>
      {preview ? (
        <button aria-label="Close 3D view" className="icon close3" onClick={close}>
          <X />
        </button>
      ) : (
        <select
          className="inspect"
          aria-label="Inspect component"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
        >
          <option value="">All components</option>
          {parts[id].map((p, i) => (
            <option key={p} disabled={index < appearance[id][i]} value={p}>
              {p}
            </option>
          ))}
        </select>
      )}
      {controls}
    </div>
  )
  if (preview)
    return (
      <div className="demo3">
        {scene}
        <Cta href="workshop/planter">Open 3D Workshop</Cta>
      </div>
    )
  return (
    <>
      <div className="between mb-6">
        <h1>{recipe.name}</h1>
        <a className="link" href="#discover">
          Switch project
        </a>
      </div>
      <div className="workgrid">
        <div>
          {scene}
          <p className="muted mt-3">
            Drag to rotate. Pinch or scroll to zoom. Use two fingers or right-drag to pan.
          </p>
          {m && (
            <label className="mt-4">
              Build with
              <select
                value={m.id}
                onChange={(e) => {
                  select(e.target.value)
                  setSteps(recipe.steps)
                  setAdapted(false)
                  jump(0)
                }}
              >
                {items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.dimensions || x.weight + ' g'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-3 mt-4">
            <button className="btn secondary" onClick={() => jump(steps.length - 1, true)}>
              View finished product
            </button>
            {s.ai && m && (
              <button
                disabled={s.busy}
                className="btn"
                onClick={() =>
                  s.run(async () => {
                    setSteps(
                      validatePlan(id, await s.ask({ task: 'plan', id, dimensions: m.dimensions })),
                    )
                    setAdapted(true)
                    jump(0)
                  })
                }
              >
                Adapt guide with Gemini
              </button>
            )}
          </div>
        </div>
        <article className="instructions">
          <div className="between">
            <b>{adapted ? 'AI-assisted guide' : 'Workshop guide'}</b>
            <span>
              Step {index + 1} of {steps.length}
            </span>
          </div>
          <div className="segments">
            {steps.map((x, i) => (
              <button
                className={i <= index ? 'done' : ''}
                key={x.operation}
                onClick={() => jump(i)}
                aria-label={'Step ' + (i + 1)}
              />
            ))}
          </div>
          <h2>
            {
              {
                planter: [
                  'Prepare materials',
                  'Mark the cut',
                  'Trim the bottle',
                  'Punch the holes',
                  'Attach the cords',
                  'Tie the loop',
                  'Plant and water',
                ],
                organizer: [
                  'Mark the base',
                  'Cut the corners',
                  'Fold the walls',
                  'Secure the corners',
                  'Fit the dividers',
                  'Fill your organizer',
                ],
                holder: ['Prepare the can', 'Mask the edge', 'Paint the base', 'Add your pencils'],
              }[id][index]
            }
          </h2>
          <p>{step.text}</p>
          <dl>
            <dt>Tools for this step</dt>
            <dd>{step.tool}</dd>
            <dt>Materials</dt>
            <dd>
              {recipe.material} · {recipe.extras}
            </dd>
          </dl>
          <p className="safety">
            <ShieldCheck />
            {step.safety}
          </p>
          <div className="between">
            <button
              className="icon"
              aria-label="Previous step"
              disabled={index === 0}
              onClick={() => jump(index - 1)}
            >
              <ArrowLeft />
            </button>
            <button className="btn" onClick={() => (last ? setFinish(true) : jump(index + 1))}>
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
          </div>
        </article>
      </div>
      {finish && (
        <Modal title="Complete project" close={() => setFinish(false)}>
          {!m ? (
            <>
              <p>
                Add a clean {recipe.kind.toLowerCase()} to your inventory before recording its weight.
              </p>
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
