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

export const examples = [
  {
    slug: 'denim',
    title: 'Denim tote',
    material: 'Fabric',
    category: 'Upcycled products',
    price: 149000,
    description:
      'A pair of worn jeans makes a sturdy bag. Keep the original pockets on the outside for keys and small items.',
  },
  {
    slug: 'basket',
    title: 'Paper basket',
    material: 'Paper',
    category: 'Upcycled products',
    price: 89000,
    description: 'A shallow basket woven from rolled strips of old newspaper.',
  },
  {
    slug: 'shelf',
    title: 'Wood shelf',
    material: 'Wood',
    category: 'Upcycled products',
    price: 179000,
    description: 'A reclaimed board and two wooden supports make a sunny spot for plants.',
  },
  {
    slug: 'sheets',
    title: 'Cardboard sheets',
    material: 'Cardboard',
    category: 'Raw materials',
    price: 0,
    description: 'Clean corrugated cardboard offcuts for a desk organizer or a divided tray.',
  },
  {
    slug: 'cup',
    title: 'Twine pencil cup',
    material: 'Tin can',
    category: 'Upcycled products',
    price: 35000,
    description: 'A smooth-edged food can wrapped with jute and a band of orange thread.',
  },
  {
    slug: 'bottle',
    title: 'Bottle planter',
    material: 'Plastic bottle',
    category: 'Upcycled products',
    price: 49000,
    description: 'A hanging planter made from a drink bottle, two lengths of jute and a pothos cutting.',
  },
]
export const rupiah = (n: number) => (n ? 'Rp ' + n.toLocaleString('id-ID') : 'Free')

// Project and example bookmarks stay separate from the shared market.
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
  overview = false,
  saved = false,
}: {
  s: Store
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
          <a className="cardLink" href={'#workshop/' + i.id}>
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
          <Pin active={pins.includes(i.id)} title={i.name} toggle={() => toggle(i.id)} />
        </article>
      ))}
    </div>
  )
}
export function ExampleCards({
  s,
  items,
  open,
}: {
  s: Store
  items: typeof examples
  open?: (id: string) => void
}) {
  const { pins, toggle } = useFavorites(s)
  return (
    <div className="photoGrid stores">
      {items.map((item) => (
        <article className="tile" key={item.slug}>
          <a
            className="cardLink"
            href={'#market/' + item.slug}
            onClick={(e) => {
              if (open && !e.ctrlKey && !e.metaKey) {
                e.preventDefault()
                open(item.slug)
              }
            }}
          >
            <div className="frame">
              <img loading="lazy" src={'/studio/' + item.slug + '.webp'} alt="" />
            </div>
            <h3>{item.title}</h3>
            <b className={item.price ? 'price' : 'free'}>{rupiah(item.price)}</b>
          </a>
          <Pin
            active={pins.includes('sample-' + item.slug)}
            title={item.title}
            toggle={() => toggle('sample-' + item.slug)}
          />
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
            <p>
              {x.location}
              {x.owner_id === 'guest' && ' · Local only'}
            </p>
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
