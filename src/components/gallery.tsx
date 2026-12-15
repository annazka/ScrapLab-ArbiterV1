import { useEffect, useMemo, useState } from 'react'
import { Check, Minus, Plus, Search } from 'lucide-react'
import { usable, type Kind } from '@/lib/catalog'
import { RECIPES, mainKind, missingFor, needsOf, SUPPLIES } from '@/lib/reform'
import { launch } from '@/lib/flight'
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
  Paper: ['paper', 'paper'],
}
const SHORT: Partial<Record<Kind, string>> = {
  'Plastic bottle': 'Bottles',
  'Tin can': 'Tins',
  Cardboard: 'Cardboard',
  'Glass jar': 'Jars',
  Carton: 'Cartons',
  'Plastic container': 'Cups',
  'Bottle cap': 'Caps',
}
/** Latar kartu per bahan utama. */
export const TINT: Partial<Record<Kind, string>> = {
  'Plastic bottle': '#dde5d3',
  'Tin can': '#f1d6bf',
  Cardboard: '#eee1cb',
  'Glass jar': '#d9e3e3',
  Carton: '#efe5c3',
  'Plastic container': '#e4dfe9',
  'Bottle cap': '#f1d9d2',
}
const LEVEL = ['Beginner', 'Intermediate', 'Advanced']
const count = (k: Kind, n: number) => n + ' ' + (NAME[k]?.[n === 1 ? 0 : 1] ?? k.toLowerCase())
const KEY = 'scraplab.have'

export function Gallery({ s }: { s: Store }) {
  const stock = useMemo(() => {
    const out: Partial<Record<Kind, number>> = {}
    for (const m of s.data.materials.filter(usable))
      out[m.category] = (out[m.category] ?? 0) + m.quantity
    return out
  }, [s.data.materials])
  // jumlah bisa diubah tanpa foto; disimpan sementara supaya tetap ada setelah membuka proyek
  const [have, setHave] = useState<Partial<Record<Kind, number>>>(stock)
  useEffect(() => {
    const saved = sessionStorage.getItem(KEY)
    if (saved) setHave(JSON.parse(saved))
  }, [])
  const put = (k: Kind, n: number) => {
    const next = { ...have, [k]: Math.max(0, Math.min(99, n)) }
    setHave(next)
    sessionStorage.setItem(KEY, JSON.stringify(next))
  }
  const any = WASTE.some((k) => (have[k] ?? 0) > 0)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind | 'All'>('All')
  const [level, setLevel] = useState('All')
  const [fits, setFits] = useState(true)

  const q = query.trim().toLowerCase()
  const list = RECIPES.map((r) => ({ r, kind: mainKind(r), missing: missingFor(r, have) }))
    .filter(
      ({ r, kind: k }) =>
        (kind === 'All' || k === kind || (needsOf(r)[kind] ?? 0) > 0) &&
        (level === 'All' || LEVEL[r.kesulitan - 1] === level) &&
        (!q || (r.nama + ' ' + r.deskripsi + ' ' + k).toLowerCase().includes(q)),
    )
    .filter((x) => !(any && fits) || x.missing.length === 0)
    .sort((a, b) => (any ? a.missing.length - b.missing.length : 0))

  function open(e: React.MouseEvent<HTMLAnchorElement>, id: string, bg: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    const img = e.currentTarget.querySelector('img')
    if (img && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) launch(img, bg)
    go('workshop/' + id)
  }

  return (
    <>
      <h1>3D Workshop</h1>
      <p className="intro">Pick a project to see it built step by step.</p>
      <section className="have" aria-label="What you have">
        <div className="between">
          <h2>What you have</h2>
          {any && (
            <label className="check">
              <input type="checkbox" checked={fits} onChange={(e) => setFits(e.target.checked)} />
              Only what I can make
            </label>
          )}
        </div>
        <ul>
          {WASTE.map((k) => (
            <li key={k} className={(have[k] ?? 0) > 0 ? 'on' : ''}>
              <span>{SHORT[k]}</span>
              <button
                type="button"
                className="icon"
                aria-label={'Fewer ' + NAME[k]![1]}
                disabled={!have[k]}
                onClick={() => put(k, (have[k] ?? 0) - 1)}
              >
                <Minus />
              </button>
              <output aria-label={NAME[k]![1]}>{have[k] ?? 0}</output>
              <button
                type="button"
                className="icon"
                aria-label={'More ' + NAME[k]![1]}
                onClick={() => put(k, (have[k] ?? 0) + 1)}
              >
                <Plus />
              </button>
            </li>
          ))}
        </ul>
      </section>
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
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <h2>No matching projects</h2>
          <p>
            {any && fits
              ? 'Add more materials above or turn off “Only what I can make”.'
              : 'Try a different search or filter.'}
          </p>
        </div>
      ) : (
        <ul className="lib">
          {list.map(({ r, kind: k, missing }) => {
            const bg = TINT[k] ?? '#e8e2d4'
            const needs = Object.entries(needsOf(r)).filter(([x]) => !SUPPLIES.includes(x as Kind))
            return (
              <li key={r.id}>
                <a href={'#workshop/' + r.id} onClick={(e) => open(e, r.id, bg)}>
                  <div className="still" style={{ background: bg }}>
                    <img loading="lazy" src={'/recipes/' + r.id + '.webp'} alt="" />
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
