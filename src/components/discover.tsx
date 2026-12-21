import { useState, useRef, type ReactNode } from 'react'
import {
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Check,
  Hammer,
  Grid3x3,
  Flame,
  Filter,
  Wand,
  Compass,
  Paperclip,
  PencilRuler,
  Slice,
  Scroll,
  Utensils,
  Sprout,
  Boxes,
  Armchair,
  Lamp,
  Dices,
  Shapes,
  Shuffle,
  SignalLow,
  SignalMedium,
  SignalHigh,
  CircleHelp,
  Clock3,
  Infinity as Unlimited,
  Package,
  type LucideIcon,
} from 'lucide-react'
import { Photo } from './ui'
import { type Store } from '@/lib/store'
import { usable, type Kind, alternatives } from '@/lib/catalog'
import { cardImage } from '@/lib/reform/card'
import { categories, levels, times, timeLabel, tools, groups, findGuides, needsText } from '@/lib/finder'
const toolArt: Record<string, ReactNode> = {
  Nail: (
    <g transform="rotate(36 20 20)">
      <path fill="#b0c6cc" d="M17 7h6v25l-3 6-3-6z" />
      <rect x="12" y="3" width="16" height="5" rx="2" fill="#829998" />
    </g>
  ),
  Pliers: (
    <>
      <path fill="#a3b9ba" d="M11 3l7 10h4l7-10-1 12-8 7-8-7z" />
      <path fill="none" stroke="#ed7432" strokeWidth="5" d="M19 20L10 36M21 20l9 16" />
      <circle cx="20" cy="18" r="4" fill="#cee0dc" />
    </>
  ),
  'Hot glue gun': (
    <>
      <path d="M3 15h9m19 0h7" strokeWidth="4" />
      <path fill="#f28c3d" d="M9 9h22v13H19l4 12h-9l-4-13-4-3z" />
      <path fill="#466453" d="M18 22h6v6h-4zM31 12l6 3-6 3z" />
      <path d="M15 13v5m4-5v5m4-5v5" />
    </>
  ),
  'White craft glue': (
    <>
      <path fill="#ed7432" d="M14 13l4-10h4l4 10z" />
      <rect x="10" y="13" width="20" height="24" rx="4" fill="#fffcf1" />
      <path fill="#b8da87" d="M10 19h20v12H10z" />
      <path fill="white" d="M20 21q-6 8 0 8t0-8" />
    </>
  ),
  Tape: (
    <>
      <path fill="#f0b762" d="M18 5a15 15 0 100 30h19v-8h-6A15 15 0 0018 5z" />
      <circle cx="18" cy="20" r="8" fill="#fffdf7" />
      <path d="M31 27Q27 34 18 35" />
    </>
  ),
  Scissors: (
    <>
      <path fill="#bfcecf" d="M14 32L33 4Q36 11 23 25L21 32M26 32L7 4Q4 11 17 25L19 32" />
      <circle cx="20" cy="22" r="2" fill="#fff" />
      <g stroke="#e75516" fill="none" strokeWidth="4">
        <ellipse cx="13" cy="32" rx="6" ry="6" />
        <ellipse cx="27" cy="32" rx="6" ry="6" />
      </g>
    </>
  ),
  Ruler: (
    <g transform="rotate(38 20 20)">
      <rect x="13" y="1" width="14" height="38" rx="2" fill="#fac264" />
      <path d="M13 6h7m-7 4h4m-4 4h7m-7 4h4m-4 4h7m-7 4h4m-4 4h7" />
      <circle cx="20" cy="35" r="1.4" fill="white" />
    </g>
  ),
  Pencil: (
    <g transform="rotate(40 20 20)">
      <rect x="16" y="1" width="8" height="6" rx="2" fill="#ff9365" />
      <path fill="#ffd159" d="M16 6h8v24h-8z" />
      <path d="M20 8v22M16 8h8" />
      <path d="M16 30h8l-4 9z" fill="#ffdfbb" />
      <path d="M19 36h2l-1 3z" />
    </g>
  ),
  Marker: (
    <g transform="rotate(38 20 20)">
      <rect x="15" y="3" width="10" height="29" rx="2" fill="#385852" />
      <path fill="#ff7838" d="M15 3h10v7H15zM15 27h10v5H15z" />
      <path d="M17 32h6l-1 4-4 2z" />
      <path stroke="white" d="M18 13v10" />
    </g>
  ),
  'Hole punch': (
    <>
      <rect x="4" y="28" width="32" height="7" rx="2" fill="#749593" />
      <path fill="#b0c7c8" d="M8 29V13h7v16zm15-12h5v10h-5z" />
      <path fill="#ee7138" d="M5 17Q4 11 10 10l22-5q4 1 4 7L12 20q-6 1-7-3z" />
      <circle cx="10" cy="15" r="2" fill="#fff" />
    </>
  ),
  Cloth: (
    <>
      <path fill="#75af9d" d="M2 25l22-11 14 8v5L17 37 2 29z" />
      <path fill="#afdbc2" d="M2 20l21-12 15 9v5L17 32 2 24z" />
      <path fill="none" d="M2 20l15 8 21-11M10 16l15 8M14 14l15 8" />
    </>
  ),
  Paintbrush: (
    <g transform="rotate(38 20 20)">
      <path fill="#d38742" d="M12 2h16l-2 13H14z" />
      <path d="M17 2v6m6-6v9" />
      <path fill="#f37231" d="M14 15h12v5c-10 2 3 18-6 18s4-16-6-18z" />
      <path fill="#c2cccc" d="M14 14h12v6H14z" />
    </g>
  ),
}
const icons: Record<string, LucideIcon> = {
  Hammer,
  'Cutting mat': Grid3x3,
  Sandpaper: Scroll,
  'Spoon or small trowel': Utensils,
  Funnel: Filter,
  'Wooden stick': Wand,
  'Cup, lid or compass': Compass,
  'Clothes pegs or clips': Paperclip,
  'Long lighter': Flame,
  'Candle and lighter': Flame,
  'Craft knife': Slice,
}
const steps = ['Materials', 'Tools', 'Skill', 'Category', 'Time']
const questions = [
  'What materials do you have?',
  'Which tools can you use?',
  'How much practice have you had?',
  'What would you like to make?',
  'How much time do you have?',
]
const hints = [
  'Choose one or more items from your inventory.',
  'Select everything you have on hand.',
  'We’ll use this to match the difficulty.',
  'Choose one category or explore them all.',
  'Project times are estimates.',
]
const skillNotes = [
  'I’m trying my first projects.',
  'I can measure, cut and assemble parts.',
  'I’m comfortable with complex builds.',
  'Show me all levels.',
]
const skillIcons = [SignalLow, SignalMedium, SignalHigh, CircleHelp]
const categoryIcons = [Sprout, Boxes, Lamp, Dices, Armchair, Shapes, Shuffle]
const toggle = (items: string[], item: string) =>
  items.includes(item) ? items.filter((x) => x !== item) : [...items, item]
type Match = ReturnType<typeof findGuides>[number]
function Choice({
  active,
  click,
  title,
  children,
  note,
}: {
  active: boolean
  click: () => void
  title: string
  children: ReactNode
  note?: string
}) {
  return (
    <button aria-pressed={active} onClick={click}>
      {children}
      <strong>{title}</strong>
      {note && <small>{note}</small>}
      {active && <Check className="tick" aria-hidden />}
    </button>
  )
}
function Results({ items, reasons }: { items: Match[]; reasons: Record<string, string> }) {
  return (
    <div className="matches">
      {items.map((g) => (
        <article key={g.id}>
          <img
            loading="lazy"
            src={g.id === 'planter' ? '/studio/planter.webp' : cardImage(g.id)}
            alt=""
          />
          <small data-group={g.group}>{groups[g.group]}</small>
          <h3>{g.name}</h3>
          <p>
            {g.category} · {g.level} · {g.minutes} min
          </p>
          <p>{needsText(g.needs)}</p>
          {!g.within && <p>Longer than your time limit</p>}
          {!g.suitable && <p>Above your chosen skill level</p>}
          {g.missing.length > 0 && (
            <p>Missing · {g.missing.map((x) => x.n + ' × ' + x.kind).join(', ')}</p>
          )}
          {g.missingTools.length > 0 && <p>Tools needed · {g.missingTools.join(', ')}</p>}
          {reasons[g.id] && <p>Gemini · {reasons[g.id]}</p>}
          <details>
            <summary>Preparation</summary>
            <p>{g.tools.join(', ') || 'No tools required'}</p>
            <p>{g.extras.join(', ')}</p>
          </details>
          <a className="link" href={'#workshop/' + g.route}>
            Start 3D guide <ArrowRight />
          </a>
        </article>
      ))}
    </div>
  )
}
export function Discover({ s, selection }: { s: Store; selection: string }) {
  const available = s.data.materials.filter(usable)
  const saved = s.session?.user.user_metadata?.finder
  const [ids, setIds] = useState(() =>
    available.filter((m) => !selection || selection.split(',').includes(m.id)).map((m) => m.id),
  )
  const [picked, pick] = useState(() =>
    tools.filter((t) => Array.isArray(saved?.tools) && saved.tools.includes(t)),
  )
  const [skill, level] = useState<string>(levels.includes(saved?.skill) ? saved.skill : levels[3])
  const [category, choose] = useState(categories[6])
  const [minutes, time] = useState(0)
  const [step, show] = useState(0)
  const [busy, wait] = useState(false)
  const [editing, edit] = useState(false)
  const [message, notify] = useState('')
  const [results, setResults] = useState<Match[]>([])
  const [reasons, explain] = useState<Record<string, string>>({})
  const heading = useRef<HTMLHeadingElement>(null)
  const selected = available.filter((m) => ids.includes(m.id))
  const summary = [
    selected.map((m) => m.name).join(', ') || 'None',
    picked.join(', ') || 'None',
    skill,
    category,
    timeLabel(minutes),
  ]
  function move(i: number) {
    show(i)
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
  }
  function restart() {
    setIds([])
    pick([])
    level(levels[3])
    choose(categories[6])
    time(0)
    edit(false)
    notify('')
    setResults([])
    explain({})
    move(0)
  }
  async function finish() {
    const stock: Partial<Record<Kind, number>> = {}
    for (const m of selected) stock[m.category] = (stock[m.category] ?? 0) + m.quantity
    const preferences = { tools: picked, skill, category, minutes }
    const matches = findGuides(stock, preferences)
    const notes: string[] = []
    const explanations: Record<string, string> = {}
    wait(true)
    const save = async () => {
      if (!s.db || (saved?.skill === skill && JSON.stringify(saved?.tools) === JSON.stringify(picked)))
        return
      try {
        const { error } = await s.db.auth.updateUser({ data: { finder: { tools: picked, skill } } })
        if (error) throw error
      } catch {
        notes.push('Your tool and skill preferences could not be saved.')
      }
    }
    const suggest = async () => {
      if (!s.ai) return
      try {
        const answer = await s.ask({
          task: 'suggest',
          stock: Object.entries(stock).map(([kind, quantity]) => ({
            category: kind as Kind,
            quantity,
            dimensions: '',
          })),
          preferences,
        })
        for (const item of answer.projects)
          if (matches.slice(0, 10).some((m) => m.id === item.id)) explanations[item.id] = item.reason
        const valid = Object.entries(explanations).map(([id, reason]) => ({ id, reason }))
        if (valid.length && s.db) {
          const { error } = await s.db.from('recommendations').insert({ results: valid })
          if (error) notes.push('Recommendation history could not be saved.')
        }
        matches.sort(
          (a, b) => b.score - a.score || Number(!!explanations[b.id]) - Number(!!explanations[a.id]),
        )
      } catch {
        notes.push('Gemini is unavailable. Matches use the Workshop catalog.')
      }
    }
    await Promise.all([save(), suggest()])
    notify(notes.join(' '))
    explain(explanations)
    setResults(matches)
    edit(false)
    wait(false)
    move(5)
  }
  const empty = !available.length
  const done = step === 5
  return (
    <section className="finder">
      <div className="between">
        <strong>Discover</strong>
        {done ? (
          <button type="button" className="btn secondary" onClick={restart}>
            <RotateCcw aria-hidden /> Restart
          </button>
        ) : (
          <span>Step {step + 1} of 5</span>
        )}
      </div>
      <ol>
        {steps.map((label, i) => (
          <li key={label} data-on={i <= step} aria-current={step === i ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>
      <div key={step} className="slide">
        <h1 ref={heading} tabIndex={-1}>
          {done ? 'Your best matches' : questions[step]}
        </h1>
        {done ? (
          <>
            <p>
              Select an answer to change it. Readiness covers selected materials and tools. Check extra
              supplies under Preparation.
            </p>
            <div className="answers">
              {steps.map((label, i) => (
                <button
                  key={label}
                  title={summary[i]}
                  onClick={() => {
                    edit(true)
                    move(i)
                  }}
                >
                  <strong>{label}</strong>
                  <span>{summary[i]}</span>
                </button>
              ))}
            </div>
            {message && <p role="status">{message}</p>}
            {[...new Set(selected.map((m) => m.category))].map(
              (k) =>
                alternatives[k] && (
                  <p key={k}>
                    {k} · {alternatives[k]}
                  </p>
                ),
            )}
            <Results items={results.slice(0, 3)} reasons={reasons} />
            {groups.map((label, i) => {
              const more = results.slice(3).filter((g) => g.group === i)
              return (
                more.length > 0 && (
                  <details className="more" key={label}>
                    <summary>
                      {label} ({more.length})
                    </summary>
                    <Results items={more} reasons={reasons} />
                  </details>
                )
              )
            })}
          </>
        ) : (
          <>
            {!(step === 0 && empty) && <p>{hints[step]}</p>}
            <fieldset disabled={busy} aria-label={step === 1 ? 'Available tools' : steps[step]}>
              {step === 0 && empty ? (
                <div className="noStock">
                  <div>
                    <h2>No available materials yet</h2>
                    <p>Scan an item now or continue to explore projects without materials.</p>
                    <a className="link" href="#scanner">
                      Scan materials <ArrowRight />
                    </a>
                  </div>
                  <img src="/studio/organizer.webp" alt="" />
                </div>
              ) : null}
              {step < 2 && (!empty || step === 1) && (
                <div className="between">
                  <strong>{step ? picked.length : selected.length} selected</strong>
                  <button
                    className="link"
                    onClick={() =>
                      step
                        ? pick(picked.length === tools.length ? [] : tools)
                        : setIds(selected.length === available.length ? [] : available.map((m) => m.id))
                    }
                  >
                    {(step ? picked.length === tools.length : selected.length === available.length)
                      ? 'Clear all'
                      : 'Select all'}
                  </button>
                </div>
              )}
              <div className={'options stage' + step}>
                {step === 0 &&
                  available.map((m) => (
                    <Choice
                      key={m.id}
                      active={ids.includes(m.id)}
                      click={() => setIds(toggle(ids, m.id))}
                      title={m.name}
                      note={m.category + ' · Qty ' + m.quantity}
                    >
                      {m.photo ? <Photo s={s} src={m.photo} alt="" /> : <Package />}
                    </Choice>
                  ))}
                {step === 1 &&
                  tools.map((t) => {
                    const Icon = icons[t] ?? PencilRuler
                    return (
                      <Choice
                        key={t}
                        title={t}
                        click={() => pick(toggle(picked, t))}
                        active={picked.includes(t)}
                      >
                        {toolArt[t] ? (
                          <svg
                            viewBox="0 0 40 40"
                            stroke="currentColor"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden
                          >
                            {toolArt[t]}
                          </svg>
                        ) : (
                          <Icon />
                        )}
                      </Choice>
                    )
                  })}
                {step === 2 &&
                  levels.map((x, i) => {
                    const Icon = skillIcons[i]
                    return (
                      <Choice
                        key={x}
                        title={x}
                        note={skillNotes[i]}
                        active={skill === x}
                        click={() => level(x)}
                      >
                        <Icon />
                      </Choice>
                    )
                  })}
                {step === 3 &&
                  categories.map((x, i) => {
                    const Icon = categoryIcons[i]
                    return (
                      <Choice key={x} title={x} active={category === x} click={() => choose(x)}>
                        <Icon />
                      </Choice>
                    )
                  })}
                {step === 4 &&
                  times.map((x) => (
                    <Choice key={x} title={timeLabel(x)} active={minutes === x} click={() => time(x)}>
                      {x ? <Clock3 /> : <Unlimited />}
                    </Choice>
                  ))}
              </div>
              <div className="finderNav">
                {step > 0 && !editing && (
                  <button className="link" onClick={() => move(step - 1)}>
                    <ArrowLeft /> Back
                  </button>
                )}
                <button
                  className="btn"
                  onClick={() => (editing || step === 4 ? void finish() : move(step + 1))}
                >
                  {busy
                    ? 'Finding projects…'
                    : editing
                      ? 'Update matches'
                      : step === 4
                        ? 'Find my projects'
                        : step === 0 && !selected.length
                          ? 'Continue anyway'
                          : 'Continue'}
                  <ArrowRight />
                </button>
              </div>
            </fieldset>
          </>
        )}
      </div>
    </section>
  )
}
