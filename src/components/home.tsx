import { useState } from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  ArrowRight,
  Box,
  Menu,
  ScanLine,
  Lightbulb,
  HandHeart,
  Move3d,
  X,
  Clock3,
  Weight,
} from 'lucide-react'
import { Cta, Logo, Photo } from './ui'
import type { Store } from '@/lib/store'
import { catalog } from '@/lib/catalog'
import { Workshop } from './workshop'

const flow = [
  [ScanLine, 'Scan your waste', 'scanner'],
  [Lightbulb, 'Discover ideas', 'discover'],
  [Box, 'Build in 3D', 'workshop/planter'],
  [HandHeart, 'Use, sell or donate', 'market'],
] as const
function Transformation({ s }: { s: Store }) {
  const [live, set] = useState(false)
  if (live)
    return (
      <div className="preview">
        <Workshop s={s} id="planter" preview close={() => set(false)} />
      </div>
    )
  return (
    <div className="transformation">
      <div className="art">
        <div className="plant">
          <img
            src="/planter.webp"
            fetchPriority="high"
            alt="A trailing pothos planted in the cut bottom of a hanging bottle"
          />
        </div>
        <img className="bottle" src="/bottle.webp" alt="Used plastic bottle" fetchPriority="high" />
        <svg
          className="marks"
          viewBox="0 0 640 620"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path
            d="M84 209C78 126 183 106 193 154C199 191 152 187 163 154C173 123 204 116 231 123"
            strokeWidth="3"
            strokeDasharray="8 9"
          />
          <path d="M215 106Q223 117 235 124L214 135" strokeWidth="3.8" />
          <path
            d="M557 69l10-30m9 39 28-22m-19 39 27-3M48 409l-18 11m30 4-6 19"
            stroke="var(--orange)"
            strokeWidth="6"
          />
          <path d="M437 458q2 20-18 34m-5-3 6-12m-4 14 13 1" strokeWidth="2.3" />
        </svg>
        <span className="hand plain">Plastic bottle</span>
        <span className="hand built">Hanging planter</span>
        <button className="view3" onClick={() => set(true)}>
          <Move3d size={21} />
          View in 3D
        </button>
      </div>
    </div>
  )
}
export function Home({ s }: { s: Store }) {
  const [menu, setMenu] = useState(false)
  const [before, swap] = useState(false)
  const originals = { planter: 'bottle', organizer: 'cardboard', holder: 'tin' }
  const shared = s.publicListings.filter((l) => l.project_id).slice(0, 3)
  const start = s.session ? 'overview' : 'scanner'
  return (
    <main className="home">
      <header className="mast">
        <div className="wrap between">
          <Logo />
          <nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
            <a href="#explore">Explore</a>
            <a href="#how">How It Works</a>
            <a href="#market">Marketplace</a>
            <a href="#our-impact">Our Impact</a>
            <a className="mobileLink" href={s.session ? '#overview' : '#signin'}>
              {s.session ? 'Overview' : 'Sign In'}
            </a>
          </nav>
          <div className="flex items-center gap-7">
            <a className="login" href={s.session ? '#overview' : '#signin'}>
              {s.session ? 'Overview' : 'Sign In'}
            </a>
            <a className="btn small" href={'#' + start}>
              Start Creating <ArrowUpRight size={18} />
            </a>
            <button
              className="menu icon"
              aria-label="Navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <section className="hero wrap">
        <div className="heroCopy">
          <h1>
            Build a Better
            <br />
            Environment,
            <br />
            Starting from
            <br />
            <span>
              Your Home.
              <svg viewBox="0 0 420 30" preserveAspectRatio="none" aria-hidden>
                <path d="M3 20Q145 -9 414 12Q419 14 416 17Q183 7 5 27Z" fill="var(--orange)" />
                <path d="M52 26Q200 10 327 22" stroke="var(--orange)" strokeWidth="3" fill="none" />
              </svg>
            </span>
          </h1>
          <p>
            Turn everyday waste into useful creations with interactive 3D guides. Create something
            valuable, reduce waste, and make a difference from home.
          </p>
          <div className="actions">
            <Cta href={start}>Start Creating</Cta>
            <a className="btn secondary" href="#explore">
              Explore Creations <ArrowDown size={18} />
            </a>
          </div>
        </div>
        <Transformation s={s} />
      </section>
      <section id="how" className="flow">
        <div className="wrap" aria-label="How it works">
          {flow.map(([Icon, title, link], i) => (
            <div key={link}>
              <a href={'#' + link}>
                <Icon strokeWidth={1.65} />
                {title}
              </a>
              {i !== 3 && <ArrowRight />}
            </div>
          ))}
        </div>
      </section>
      <section className="wrap collection" id="explore">
        <div className="between">
          <h2>Explore creations</h2>
          <a className="link" href="#discover">
            Find a match <ArrowUpRight />
          </a>
        </div>
        <button className="btn secondary mt-5" aria-pressed={before} onClick={() => swap(!before)}>
          {before ? 'Show finished creations' : 'Show original materials'}
        </button>
        <div className="gallery">
          {catalog.map((r) => (
            <a href={'#workshop/' + r.id} key={r.id}>
              <div className="still">
                <img
                  loading="lazy"
                  src={'/' + (before ? originals[r.id] : r.id) + '.webp'}
                  alt={before ? r.kind : r.name}
                />
              </div>
              <span className="caption">
                {r.kind} · {r.level}
              </span>
              <h3>
                {r.name} <ArrowUpRight />
              </h3>
              <div className="meta">
                <Clock3 />
                {r.minutes} min <Weight />
                About {r.grams} g reused
              </div>
            </a>
          ))}
        </div>
      </section>
      {shared.length > 0 && (
        <section className="wrap community">
          <div className="between">
            <h2>Made by the community</h2>
            <a className="link" href="#market">
              Visit marketplace <ArrowUpRight />
            </a>
          </div>
          <div className="gallery">
            {shared.map((item) => (
              <a key={item.id} href={'#market/' + item.id}>
                <Photo s={s} src={item.photo} market alt={item.title} />
                <h3>{item.title}</h3>
                <p>
                  {item.materials} · {item.seller}
                </p>
              </a>
            ))}
          </div>
        </section>
      )}
      <section id="our-impact" className="impactBand">
        <div className="wrap">
          <h2>Our impact</h2>
          <p>
            {s.impact
              ? 'Weights are reported by makers when they finish a project.'
              : 'Complete a project and confirm its weight to start tracking your own impact. Community totals are unavailable.'}
          </p>
          {s.impact && (
            <div className="stats">
              {[
                [s.impact.weight + ' g', 'Waste repurposed'],
                [s.impact.total, 'Projects completed'],
                [s.impact.kept, 'Kept for use'],
                [s.impact.transferred, 'Sold or donated'],
              ].map(([v, l]) => (
                <div key={l}>
                  <strong>{v}</strong>
                  {l}
                </div>
              ))}
            </div>
          )}
          <Cta href="impact" className="secondary">
            View my impact
          </Cta>
        </div>
      </section>
      <div className="wrap final">
        <h2>Your waste deserves a second life.</h2>
        <Cta href="scanner">Start Your First Project</Cta>
      </div>
      <footer className="wrap between">
        <Logo />
        <a href="#home" className="link">
          Back to top <ArrowUpRight />
        </a>
      </footer>
    </main>
  )
}
