import { useMemo, useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import { bottleSteps } from '@/lib/builds'
import { Modal } from './ui'
import { NEED_ICON } from './need-icons'
import { Projects } from './account'
import { ProjectCards, useFavorites } from './cards'
import { fly } from '@/lib/flight'
import { RECIPE_FOR, recipeById, recipeNeeds, type Need } from '@/lib/reform'
import { usable, type Key, type Kind } from '@/lib/catalog'
import { BOTTLE_NEEDS, RECIPES, mainKind, missingFor, missingStock, needsOf } from '@/lib/reform'
import { cardImage, cardView, setCardView, VIEWS } from '@/lib/reform/card'

import { go, type Store } from '@/lib/store'

/** Jenis sampah yang bisa dihitung di galeri, urut dari yang paling banyak resepnya. */
const WASTE: Kind[] = [
  'Plastic bottle',
  'Tin can',
  'Cardboard',
  'Glass jar',
  'Carton',
  'Plastic container',
  'Bottle cap',
  'Paper',
]
const NAME: Partial<Record<Kind, [string, string]>> = {
  'Plastic bottle': ['plastic bottle', 'plastic bottles'],
  'Tin can': ['tin', 'tins'],
  Cardboard: ['cardboard box', 'cardboard boxes'],
  'Glass jar': ['glass jar', 'glass jars'],
  Carton: ['carton', 'cartons'],
  'Plastic container': ['plastic cup', 'plastic cups'],
  'Bottle cap': ['bottle cap', 'bottle caps'],
  Rope: ['rope', 'rope'],
  Paper: ['paper item', 'paper items'],
}
const LEVEL = ['Beginner', 'Intermediate', 'Advanced']
const count = (k: Kind, n: number) => n + ' ' + (NAME[k]?.[n === 1 ? 0 : 1] ?? k.toLowerCase())
/** Muat kode viewer 3D lebih awal saat kartu disentuh, supaya tidak ada jeda setelah diklik. */
let warmed = false
const preload = () => {
  if (warmed) return
  warmed = true
  void import('./reform-viewer')
}

export function Gallery({ s, completed = false }: { s: Store; completed?: boolean }) {
  const stock = useMemo(() => {
    const out: Partial<Record<Kind, number>> = {}
    for (const m of s.data.materials.filter(usable))
      out[m.category] = (out[m.category] ?? 0) + m.quantity
    return out
  }, [s.data.materials])
  const building = s.builds
  const [tab, select] = useState(completed ? 'Completed' : 'In progress')
  const { pins } = useFavorites(s)
  const [review, inspect] = useState('')
  const poster = useRef<HTMLImageElement>(null)
  const single = review === 'planter'
  const plan = review && !single ? recipeById(RECIPE_FOR[review as Key] ?? review) : undefined
  const required: Partial<Record<Kind, number>> = plan ? needsOf(plan) : BOTTLE_NEEDS
  const extras: Need[] = plan
    ? recipeNeeds(plan)
    : bottleSteps.slice(1, -1).map((step) => ({ name: step[2], icon: step[3] as Need['icon'] }))
  const shortages = plan ? missingFor(plan, stock) : missingStock(BOTTLE_NEEDS, stock)

  const have = stock
  const any = WASTE.some((k) => (have[k] ?? 0) > 0)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind | 'All'>('All')
  const [level, setLevel] = useState('All')
  const [fits, setFits] = useState(false)
  const [view, pickView] = useState(cardView)

  const q = query.trim().toLowerCase()
  const bottleReady = !missingStock(BOTTLE_NEEDS, have).length
  const showBottle =
    (level === 'All' || level === 'Beginner') &&
    (kind === 'All' || kind === 'Plastic bottle') &&
    'bottle planter hanging plastic bottle pothos'.includes(q) &&
    (!(any && fits) || bottleReady)
  const list = RECIPES.map((r) => ({ r, kind: mainKind(r), missing: missingFor(r, have) }))
    .filter(
      ({ r, kind: k }) =>
        (kind === 'All' || k === kind || (needsOf(r)[kind] ?? 0) > 0) &&
        (level === 'All' || LEVEL[r.kesulitan - 1] === level) &&
        (!q || (r.nama + ' ' + r.deskripsi + ' ' + k).toLowerCase().includes(q)),
    )
    .filter((x) => !(any && fits) || x.missing.length === 0)
    .sort((a, b) => (any ? a.missing.length - b.missing.length : 0))

  function open(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    inspect(id)
  }

  return (
    <>
      <h1>My projects</h1>
      <div className="tabs projectTabs" role="group" aria-label="My projects">
        {['In progress', 'Completed', 'Saved guides'].map((label, i) => (
          <button key={label} aria-pressed={tab === label} onClick={() => select(label)}>
            {label} <span>{[building.length, s.data.projects.length, pins.length][i]}</span>
          </button>
        ))}
      </div>
      <section className="projectShelf" aria-label={tab}>
        {tab === 'In progress' ? (
          <div className="recentBuilds">
            {building.length ? (
              building.map((last) => (
                <div className="building" key={last.path}>
                  <a href={'#workshop/' + last.path + '/resume'}>
                    <img src={last.photo} alt="" />
                    <div>
                      <strong>{last.name}</strong>
                      <p>
                        Resume · Step {Math.min(last.index + 1, last.total)} of {last.total}
                      </p>
                      <progress value={Math.min(last.index + 1, last.total)} max={last.total} />
                    </div>
                  </a>
                  <button
                    type="button"
                    className="icon"
                    aria-label={'Remove ' + last.name + ' from in progress'}
                    onClick={() => s.track(last.path, null)}
                  >
                    <X />
                  </button>
                </div>
              ))
            ) : (
              <div className="shelfNote">
                <strong>Choose your first build</strong>
                <p>Open a guide below to save your place here.</p>
              </div>
            )}
          </div>
        ) : tab === 'Completed' ? (
          <Projects s={s} />
        ) : (
          <ProjectCards s={s} saved preview={inspect} />
        )}
      </section>
      {review && (
        <Modal title={plan?.nama ?? 'Bottle planter'} close={() => inspect('')}>
          <div className="checkStock">
            <img ref={poster} src={plan ? cardImage(plan.id, view) : '/studio/planter.webp'} alt="" />
            <div className="stockHead">
              <h3>From your inventory</h3>
              <span data-ready={!shortages.length}>
                {shortages.length ? shortages.reduce((t, x) => t + x.n, 0) + ' missing' : 'All ready'}
              </span>
            </div>
            <ul className="stockList">
              {Object.entries(required).map(([k, n]) => {
                const gap = shortages.find((x) => x.kind === k)?.n ?? 0
                const available =
                  (stock[k as Kind] ?? 0) + (k === 'Bottle cap' ? (stock['Plastic bottle'] ?? 0) : 0)
                return (
                  <li key={k} data-ready={!gap}>
                    <span className="stockMark">{gap ? <X aria-hidden /> : <Check aria-hidden />}</span>
                    <strong>{k}</strong>
                    <span className="stockCount">
                      {Math.min(available, n)} of {n}
                    </span>
                    <span className="stockState">{gap ? gap + ' missing' : 'Ready'}</span>
                  </li>
                )
              })}
            </ul>
            {required['Bottle cap'] && <small>Each bottle includes one cap.</small>}
            {!!extras.length && (
              <>
                <h3 className="toolsHead">Also prepare</h3>
                <ul className="toolTiles">
                  {extras.map((n) => {
                    const Icon = NEED_ICON[n.icon]
                    return (
                      <li key={n.name} title={n.name}>
                        <span>
                          <Icon aria-hidden />
                        </span>
                        <small>{n.name}</small>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
            <div className="flex flex-wrap gap-3">
              {!!shortages.length && (
                <a href="#scanner" className="btn">
                  Scan materials
                </a>
              )}
              <a
                className={shortages.length ? 'btn secondary' : 'btn'}
                href={'#workshop/' + review}
                onClick={(e) => {
                  if (!plan || !poster.current || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)
                    return
                  e.preventDefault()
                  fly(poster.current, () => go('workshop/' + review))
                }}
              >
                {shortages.length ? 'Preview guide' : 'Start 3D guide'}
              </a>
            </div>
          </div>
        </Modal>
      )}
      <h2>3D Workshop</h2>
      <p className="intro">
        {any && fits ? (
          'Showing guides you have enough materials for.'
        ) : any ? (
          'Color means you have the materials. Open a gray guide to see what’s missing.'
        ) : (
          <>
            No matching materials yet.{' '}
            <a href="#scanner" className="link">
              Scan materials
            </a>{' '}
            or browse all guides below.
          </>
        )}
      </p>
      <div className="tools">
        <label className="search">
          <Search />
          <input
            aria-label="Search projects"
            value={query}
            placeholder="Search projects"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="Material" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          <option value="All">All materials</option>
          {WASTE.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="All">All levels</option>
          {LEVEL.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        {any && (
          <label className="check">
            <input type="checkbox" checked={fits} onChange={(e) => setFits(e.target.checked)} />
            Only what I can make
          </label>
        )}
      </div>
      <div className="views" role="group" aria-label="Card style">
        {VIEWS.map(([v, label]) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => {
              setCardView(v)
              pickView(v)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 && !showBottle ? (
        <div className="empty">
          <h2>No matching projects</h2>
          <p>
            {any && fits
              ? 'Scan more waste or turn off “Only what I can make”.'
              : 'Try a different search or filter.'}
          </p>
        </div>
      ) : (
        <ul className="lib">
          {showBottle && (
            <li data-ready={bottleReady} style={{ order: bottleReady ? 0 : 1 }}>
              <a href="#workshop/planter" aria-haspopup="dialog" onClick={(e) => open(e, 'planter')}>
                <div className="still">
                  <img
                    src={view === 'clay' ? '/studio/planter-clay.webp' : '/studio/planter.webp'}
                    alt=""
                  />
                </div>
                <h2>Bottle planter</h2>
                <p className="meta">25 min · Beginner</p>
                {bottleReady ? (
                  <p className="fit">
                    <Check /> You have enough
                  </p>
                ) : (
                  <p className="uses">Uses 1 plastic bottle, 1 rope</p>
                )}
              </a>
            </li>
          )}
          {list.map(({ r, kind: k, missing }) => {
            const needs = Object.entries(needsOf(r))
            return (
              <li key={r.id} data-ready={!missing.length} style={{ order: missing.length ? 1 : 0 }}>
                <a
                  aria-haspopup="dialog"
                  data-card={r.id}
                  href={'#workshop/' + r.id}
                  onClick={(e) => open(e, r.id)}
                  onPointerEnter={preload}
                  onFocus={preload}
                >
                  <div className="still">
                    <img loading="lazy" decoding="async" src={cardImage(r.id, view)} alt="" />
                  </div>
                  <h2>{r.nama}</h2>
                  <p className="meta">
                    {r.menit} min · {LEVEL[r.kesulitan - 1]}
                  </p>
                  {any && missing.length === 0 ? (
                    <p className="fit">
                      <Check /> You have enough
                    </p>
                  ) : any ? (
                    <p className="short">
                      Need {missing.map((m) => count(m.kind, m.n) + ' more').join(', ')}
                    </p>
                  ) : (
                    <p className="uses">
                      Uses {needs.map(([x, n]) => count(x as Kind, n as number)).join(', ')}
                    </p>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
