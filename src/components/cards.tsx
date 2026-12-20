import { useEffect, useState } from 'react'
import { Heart, Box, Clock3 } from 'lucide-react'
import type { Store } from '@/lib/store'
import { money } from '@/lib/store'
import { Photo } from './ui'
import { catalog, type Listing } from '@/lib/catalog'

export const ideas = catalog.map((c) => ({
  ...c,
  name: { planter: 'Bottle planter', organizer: 'Desk organizer', holder: 'Pencil cup' }[c.id],
  image: '/studio/' + c.id + '.webp',
}))

export function useFavorites(s: Store) {
  const key = 'scraplab-pins-' + s.owner
  const [pins, set] = useState<string[]>([])
  useEffect(() => {
    function sync() {
      try {
        const value = JSON.parse(localStorage.getItem(key) || '[]')
        set(Array.isArray(value) ? value : [])
      } catch {
        set([])
      }
    }
    sync()
    window.addEventListener('scraplab-pins', sync)
    return () => window.removeEventListener('scraplab-pins', sync)
  }, [key])
  return {
    pins,
    toggle(id: string) {
      const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]
      try {
        localStorage.setItem(key, JSON.stringify(next))
        window.dispatchEvent(new Event('scraplab-pins'))
      } catch {
        s.setError('Allow browser storage to save favorites on this device.')
      }
    },
  }
}
function Pin({ active, toggle, title }: { active: boolean; toggle: () => void; title: string }) {
  return (
    <button aria-label={'Save ' + title} aria-pressed={active} className="heart icon" onClick={toggle}>
      <Heart fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
export function ProjectCards({
  s,
  preview,
  overview = false,
  saved = false,
}: {
  s: Store
  preview?: (id: string) => void
  overview?: boolean
  saved?: boolean
}) {
  const { pins, toggle } = useFavorites(s)
  const candidates =
    overview || saved
      ? [
          { ...ideas[1] },
          { ...ideas[2], name: 'Twine pencil cup' },
          {
            ...ideas[0],
            id: 'pot_swasiram_botol',
            minutes: 30,
            level: 'Intermediate',
            image: '/studio/watering.webp',
            name: 'Self-watering pot',
          },
          ...(saved ? [ideas[0]] : []),
        ]
      : ideas
  const entries = candidates.filter((i) => !saved || pins.includes(i.id))
  if (!entries.length) return <p className="muted">Select the heart on a project to save it here.</p>
  return (
    <div className="photoGrid">
      {entries.map((i) => (
        <article className="tile" key={i.id}>
          <a
            className="cardLink"
            aria-haspopup={preview ? 'dialog' : undefined}
            onClick={(e) => {
              if (preview && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                e.preventDefault()
                preview(i.id)
              }
            }}
            href={'#workshop/' + i.id}
          >
            <div className="frame">
              <img loading="lazy" src={i.image} alt="" />
            </div>
            <h3>{i.name}</h3>
            <span className="cardMeta">
              {overview ? (
                <>
                  <Clock3 />
                  {i.minutes} min · {i.level === 'Beginner' ? 'Easy' : 'Medium'}
                </>
              ) : (
                <>
                  <Box />
                  DIY · 3D Guide
                </>
              )}
            </span>
          </a>
          {s.session && <Pin active={pins.includes(i.id)} title={i.name} toggle={() => toggle(i.id)} />}
        </article>
      ))}
    </div>
  )
}
export function Listings({
  items,
  s,
  open,
}: {
  s: Store
  items: Listing[]
  open?: (id: string) => void
}) {
  return (
    <div className="photoGrid stores">
      {items.map((x) => (
        <article className="tile listing" key={x.id}>
          <a
            className="cardLink"
            href={'#market/' + x.id}
            onClick={(e) => {
              if (open && !e.metaKey && !e.ctrlKey) {
                e.preventDefault()
                open(x.id)
              }
            }}
          >
            <div className="frame">
              <Photo market s={s} src={x.photo} alt={x.title} />
            </div>
            <h3>{x.title}</h3>
            <b className={x.price ? 'price' : 'free'}>
              {!x.available
                ? 'Unavailable'
                : x.category === 'Community showcase'
                  ? 'Showcase'
                  : x.price
                    ? money(x.price)
                    : 'Free'}
            </b>
            <p>{x.location}</p>
          </a>
          <Pin
            title={x.title}
            active={s.data.saved.includes(x.id)}
            toggle={() => s.run(() => s.bookmark(x.id))}
          />
        </article>
      ))}
    </div>
  )
}
