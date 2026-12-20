import { useMemo, useState } from 'react'
import { ArrowUpRight, Check, Search } from 'lucide-react'
import { readBuild } from '@/lib/builds'
import { Photo } from './ui'
import { recipes, usable, type Kind } from '@/lib/catalog'
import { RECIPES, mainKind, missingFor, needsOf, SUPPLIES } from '@/lib/reform'
import { cardImage, cardView, setCardView, VIEWS } from '@/lib/reform/card'
import { fly } from '@/lib/flight'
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

export function Gallery({ s }: { s: Store }) {
  const stock = useMemo(() => {
    const out: Partial<Record<Kind, number>> = {}
    for (const m of s.data.materials.filter(usable))
      out[m.category] = (out[m.category] ?? 0) + m.quantity
    return out
  }, [s.data.materials])
  const last = readBuild(s.owner)
  const recent = s.data.projects.slice(0, last ? 2 : 3)
  const have = stock
  const any = WASTE.some((k) => (have[k] ?? 0) > 0)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind | 'All'>('All')
  const [level, setLevel] = useState('All')
  const [fits, setFits] = useState(true)
  const [view, pickView] = useState(cardView)

  const q = query.trim().toLowerCase()
  const bottleReady = !!have['Plastic bottle']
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
    const still = e.currentTarget.querySelector<HTMLElement>('.still')
    if (!still) return go('workshop/' + id)
    fly(still, () => go('workshop/' + id))
  }

  return (
    <>
      <div className="between">
        <h1>My projects</h1>
        <a className="link" href="#projects">
          View all <ArrowUpRight />
        </a>
      </div>
      <section className="recentBuilds" aria-label="Recent projects">
        {last && (
          <a href={'#workshop/' + last.path + '/resume'}>
            <img src={last.photo} alt="" />
            <div>
              <strong>{last.name}</strong>
              <p>
                Resume · Step {Math.min(last.index + 1, last.total)} of {last.total}
              </p>
            </div>
          </a>
        )}
        {recent.map((p) => (
          <a key={p.id} href="#projects">
            <Photo src={p.photo || '/' + p.template_id + '.webp'} s={s} alt="" />
            <div>
              <strong>{recipes[p.template_id].name}</strong>
              <p>Completed · {p.weight} g</p>
            </div>
          </a>
        ))}
        {!last && !recent.length && <p>Start a guide below to save your progress here.</p>}
      </section>
      <h2>3D Workshop</h2>
      <p className="intro">
        {any && fits ? (
          'These guides match the types and quantities of materials you have.'
        ) : any ? (
          'Showing all guides, including projects that need more materials.'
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
            <li>
              <a href="#workshop/planter">
                <div className="still">
                  <img src={view === 'clay' ? '/studio/planter-clay.webp' : '/studio/planter.webp'} alt="" />
                </div>
                <h2>Bottle planter</h2>
                <p className="meta">25 min · Beginner</p>
                {bottleReady ? (
                  <p className="fit">
                    <Check /> You have enough
                  </p>
                ) : (
                  <p className="uses">Uses 1 plastic bottle</p>
                )}
              </a>
            </li>
          )}
          {list.map(({ r, kind: k, missing }) => {
            const needs = Object.entries(needsOf(r)).filter(([x]) => !SUPPLIES.includes(x as Kind))
            return (
              <li key={r.id}>
                <a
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
