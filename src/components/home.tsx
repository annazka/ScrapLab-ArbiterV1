import { useState } from 'react'
import { ArrowDown, ArrowUpRight, Box, Menu, ScanLine, Layers, Recycle, X, Wrench } from 'lucide-react'
import { Logo } from './ui'
import type { Store } from '@/lib/store'
import { Workshop } from './workshop'
import { GuidePreview } from './guide-preview'
import { ProjectCards, ideas } from './cards'
import { Assembly } from './assembly'

const flow = [
  [ScanLine, 'Scan', 'scanner'],
  [Layers, 'Choose', 'discover'],
  [Wrench, 'Build', 'workshop'],
  [Recycle, 'Reuse', 'impact'],
] as const
function Balance() {
  return (
    <svg
      viewBox="0 0 360 172"
      className="balance"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M181 18L182 153M88 48L273 19M144 159Q180 147 221 158Z" strokeWidth="7" />
      <circle cx="181" cy="16" r="9" strokeWidth="6" />
      <path d="M38 132L88 48L137 132M222 109L273 19L328 109" strokeWidth="3" />
      <path fill="currentColor" d="M38 132H137Q95 172 38 132M222 109H328Q281 150 222 109" />
      <path d="M13 91l14 8m-17 11 13 1m7-36 7 12" stroke="var(--paper)" />
      <path d="M343 46l-13 10m20 9-14 4m-14-39-5 14" stroke="var(--lime)" />
      <g stroke="var(--paper)" strokeWidth="3" transform="rotate(16 90 112)">
        <path d="M75 128v-31q0-7 10-9v-8h10v8q9 2 9 9v31Z M75 102h19m-19 11h19m-19 10h19M84 82h12" />
      </g>
      <path
        fill="var(--lime)"
        stroke="var(--lime)"
        d="M274 96q-29-2-30-29q28 3 30 29m4-7q-2-29 26-35q-2 30-26 35"
      />
      <path stroke="var(--green)" d="M275 106q1-20 16-36m-17 29-16-18" />
    </svg>
  )
}
export function Home({ s }: { s: Store }) {
  const [menu, setMenu] = useState(false),
    [live, setLive] = useState(false)
  const [project, pick] = useState<string>()
  const selected = ideas.find((i) => i.id === project)
  const start = s.session ? '#overview' : '#signup'
  return (
    <main className="home">
      <header className="mast">
        <div className="wrap between">
          <Logo />
          <nav id="homeNav" className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
            <a href="#how">How it works</a>
            <a href="#explore">Explore</a>
            <a href="#market">Market</a>
            <a href="#our-impact">Impact</a>
            <a className="mobileLink" href={s.session ? '#overview' : '#signin'}>
              {s.session ? 'Overview' : 'Sign in'}
            </a>
          </nav>
          <div className="actions">
            <a className="login" href={s.session ? '#overview' : '#signin'}>
              {s.session ? 'Overview' : 'Sign in'}
            </a>
            <a className="btn" href={s.session ? '#scanner' : '#signup'}>
              {s.session ? 'Scan waste' : 'Sign up'} <ArrowUpRight />
            </a>
            <button
              className="icon menu"
              aria-label="Navigation"
              aria-controls="homeNav"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <section className="hero">
        <div className="heroArt">
          <picture>
            <source media="(max-width: 680px)" srcSet="/studio/mobile.webp" />
            <img
              src="/studio/hero.webp"
              width="1536"
              height="1024"
              fetchPriority="high"
              alt="A crushed plastic bottle beside a hanging bottle planter full of pothos"
            />
          </picture>
          <span className="tape">1 bottle</span>
          <svg
            className="doodles"
            viewBox="0 0 1000 620"
            preserveAspectRatio="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            aria-hidden
          >
            <path d="M869 109l13-31m6 42 22-24m-5 41 27-10M117 504l-20-6m28-8-19-15m35 7-9-15" />
            <path d="M430 533Q504 523 547 421l-25 13m25-13 3 30" stroke="var(--orange)" />
          </svg>
        </div>
        <div className="heroCopy">
          <h1>
            Build a Better
            <br /> Environment,
            <br /> Starting from
            <br />{' '}
            <span>
              Your Home.
              <svg viewBox="0 0 400 27" aria-hidden>
                <path fill="currentColor" d="M5 21Q145-8 342 5Q389 8 397 16l-5 7Q261 1 12 26Z" />
                <path
                  d="M8 21Q210-12 395 16"
                  strokeWidth="4"
                  stroke="currentColor"
                  strokeDasharray="2 3"
                  fill="none"
                />
              </svg>
            </span>
          </h1>
          <p>
            Turn everyday waste into useful
            <br /> objects with step-by-step 3D guides.
          </p>
          <div className="actions">
            <a className="btn hot" href={start}>
              Start creating <ArrowUpRight />
            </a>
            <a className="link" href="#explore">
              Explore projects <ArrowDown />
            </a>
          </div>
        </div>
        <button className="view3" onClick={() => setLive(true)}>
          <Box size={18} /> View in 3D
        </button>
        {live && (
          <div className="preview">
            <Workshop s={s} id="planter" preview close={() => setLive(false)} />
          </div>
        )}
      </section>
      <nav className="how" id="how" aria-label="How it works">
        <div className="wrap">
          {flow.map(([Icon, label, key], i) => (
            <a key={key} href={'#' + key}>
              <Icon strokeWidth={1.6} />0{i + 1} {label}
            </a>
          ))}
        </div>
      </nav>
      <div className="wrap collections">
        <section id="explore">
          <div className="between">
            <h2>What will you make?</h2>
            <a className="link" href="#workshop">
              Explore all <ArrowUpRight />
            </a>
          </div>
          <ProjectCards s={s} preview={pick} />
          {selected && (
            <GuidePreview
              id={selected.id}
              name={selected.name}
              member={!!s.session}
              close={() => pick(undefined)}
            />
          )}
        </section>
        <section className="assembly">
          <Assembly />
          <div>
            <span className="tag">3D Workshop</span>
            <h2>
              See how <br />
              every piece <br />
              fits.
            </h2>
            <a href="#workshop/organizer" className="btn hot">
              Try a tutorial <ArrowUpRight />
            </a>
          </div>
        </section>
        <section className="between">
          <div>
            <h2>Scrap Market</h2>
            <p className="mt-3">Find materials or share a creation with the community.</p>
          </div>
          <a href="#market" className="link">
            Browse market <ArrowUpRight />
          </a>
        </section>
      </div>
      <section className="impactBand" id="our-impact">
        <div className="wrap between">
          <div className="communityImpact">
            <h2>Community impact</h2>
            {s.impact ? (
              <dl>
                {[
                  [
                    'Waste reused',
                    s.impact.weight >= 1000
                      ? (s.impact.weight / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) +
                        ' kg'
                      : s.impact.weight.toLocaleString('en-US') + ' g',
                  ],
                  ['Projects completed', s.impact.total.toLocaleString('en-US')],
                  ['Kept by makers', s.impact.kept.toLocaleString('en-US')],
                  ['Sold or donated', s.impact.transferred.toLocaleString('en-US')],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p role="status">
                {s.impact === null || (!s.db && s.ready)
                  ? 'Community totals are unavailable.'
                  : 'Loading community totals…'}
              </p>
            )}
            <a className="link" href="#impact">
              View my impact <ArrowUpRight />
            </a>
          </div>
          <Balance />
        </div>
      </section>
      <section className="ctaBand">
        <div className="wrap between">
          <h2>
            Give your scraps
            <br /> a second life.
          </h2>
          <a href={start} className="btn">
            Start creating <ArrowUpRight />
          </a>
        </div>
      </section>
      <footer className="wrap">
        <Logo />
        <div>
          <b>How it works</b>
          <a href={s.session ? '#scanner' : '#signup'}>Get started</a>
          <a href="#workshop">3D Workshop</a>
          <a href="#materials">Materials</a>
        </div>
        <div>
          <b>Explore</b>
          <a href="#discover">Find a project</a>
          <a href="#projects">My projects</a>
        </div>
        <div>
          <b>Market</b>
          <a href="#market">Browse market</a>
          <a href="#requests">Custom requests</a>
        </div>
        <div>
          <b>Impact</b>
          <a href="#impact">Your impact</a>
          <a href="#overview">Overview</a>
        </div>
      </footer>
    </main>
  )
}
