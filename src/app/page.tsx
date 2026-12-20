'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  Hammer,
  Bell,
  ChevronRight,
  ChevronDown,
  UserRound,
  ChartNoAxesColumn,
  ClipboardList,
  Compass,
  FolderOpen,
  LayoutGrid,
  Menu,
  Package,
  ScanLine,
  Settings2,
  Store as Shop,
  X,
} from 'lucide-react'
import { useStore } from '@/lib/store'
import { ids } from '@/lib/catalog'
import { Home } from '@/components/home'
import { Logo, Feedback } from '@/components/ui'
import { Auth, Overview, Settings, SignOut } from '@/components/account'
import { Discover } from '@/components/discover'
import { Inventory, Scanner } from '@/components/materials'
import { Workshop } from '@/components/workshop'
import { Gallery } from '@/components/gallery'
import { RECIPE_FOR, projectFor, recipeById } from '@/lib/reform'
import { Market, Requests } from '@/components/market'
const Impact = dynamic(() => import('@/components/impact'), { ssr: false })
const links = [
  ['overview', 'Overview', LayoutGrid],
  ['scanner', 'Scrap Scanner', ScanLine],
  ['materials', 'Materials', Package],
  ['discover', 'Discover', Compass],
  ['workshop', 'Workshop', Hammer],
  ['projects', 'My Projects', FolderOpen],
  ['market', 'Market', Shop],
  ['requests', 'Custom Requests', ClipboardList],
  ['impact', 'Impact', ChartNoAxesColumn],
  ['settings', 'Settings', Settings2],
] as const
export default function Page() {
  const s = useStore()
  const [path, set] = useState('home'),
    [open, toggle] = useState(false)
  const [page, param = ''] = path.split('/')
  const [selected, pick] = useState<string[]>([])
  const [compact, collapse] = useState(false)
  const [popup, setPopup] = useState('')
  const active =
    (
      {
        scanner: 'materials',
        projects: 'workshop',
        requests: 'market',
        signin: 'overview',
      } as Record<string, string>
    )[page] || page
  const primary = links.filter(([key]) =>
    ['overview', 'materials', 'discover', 'workshop', 'market', 'impact'].includes(key),
  )
  const mobilePrimary = links.filter(([key]) =>
    ['overview', 'materials', 'discover', 'workshop', 'market', 'impact'].includes(key),
  )
  const id = ids.find((x) => x === param)
  const rid = id ? RECIPE_FOR[id] : recipeById(param) ? param : undefined
  const { setError, setNotice } = s
  useEffect(() => {
    function route() {
      const hash = location.hash.slice(1) || 'home'
      set(hash)
      pick([])
      setPopup('')
      toggle(false)
      setError('')
      setNotice('')
      // langsung ke atas tanpa animasi gulir, supaya transisi kartu → 3D mendarat di tempat yang benar
      if (!['explore', 'how', 'our-impact'].includes(hash))
        window.scrollTo({ top: 0, behavior: 'instant' })
      else requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView())
    }
    route()
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [setError, setNotice])
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        toggle(false)
        setPopup('')
      }
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [])
  if (!links.some((x) => x[0] === page) && !['signin', 'signup', 'reset'].includes(page))
    return <Home s={s} />
  if (!s.ready)
    return (
      <div className="empty" role="status">
        Opening workspace…
      </div>
    )
  if (!s.session || page === 'reset')
    return (
      <Auth
        key={page}
        continueGuide={['signin', 'signup'].includes(page) ? id : undefined}
        signup={page !== 'signin' && page !== 'reset'}
        s={s}
        reset={page === 'reset' && !!s.session}
      />
    )
  return (
    <div className={'studio' + (open ? ' drawerOpen' : '') + (compact ? ' compact' : '')}>
      {(open || popup) && (
        <button
          aria-label="Dismiss menu"
          className="veil"
          onClick={() => {
            toggle(false)
            setPopup('')
          }}
        />
      )}
      <aside className="rail" id="rail">
        <div className="between">
          <Logo />
          <button className="menu" aria-label="Close navigation" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        <nav className="desktopNav" aria-label="Workspace" onClick={() => toggle(false)}>
          {primary.map(([key, label, Icon]) => (
            <a
              href={
                key === 'discover' && page === 'materials' && selected.length
                  ? '#discover/' + selected.join(',')
                  : '#' + key
              }
              key={key}
              title={label}
              aria-label={label}
              aria-current={active === key ? 'page' : undefined}
            >
              <Icon />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <nav
          className="mobileDrawerNav"
          aria-label="Primary workspace pages"
          onClick={() => toggle(false)}
        >
          {primary.map(([key, label, Icon]) => (
            <a
              href={'#' + key}
              key={key}
              aria-current={page === key ? 'page' : undefined}
            >
              <Icon />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="profile">
          {popup === 'profile' && (
            <div
              className="flyout"
              onClick={() => {
                setPopup('')
                toggle(false)
              }}
            >
              <small>{s.session ? s.session.user.email : 'Saved on this device'}</small>
              <a href="#projects">My Projects</a>
              <a href="#settings">Settings</a>
              {s.session ? <SignOut s={s} /> : <a href="#signin">Sign in</a>}
            </div>
          )}
          <button
            aria-expanded={popup === 'profile'}
            aria-label="Account menu"
            onClick={() => setPopup(popup === 'profile' ? '' : 'profile')}
          >
            <span className="avatar">
              {s.data.name ? s.data.name.substring(0, 1).toUpperCase() : <UserRound />}
            </span>
            <span>{s.data.name || s.session?.user.email?.split('@')[0] || 'Account'}</span>
            <ChevronDown size={20} />
          </button>
        </div>
      </aside>
      <main className="desk">
        <header className="topbar">
          <button
            aria-label="Workspace navigation"
            aria-controls="rail"
            onClick={() =>
              window.matchMedia('(max-width:900px)').matches ? toggle(!open) : collapse(!compact)
            }
          >
            <Menu />
          </button>
          <ChevronRight size={17} />
          <a href={'#' + active}>{links.find(([key]) => key === active)?.[1]}</a>
          <div className="alerts">
            <button
              className={s.data.messages.length ? 'hasMessages' : ''}
              aria-label="Notifications"
              aria-expanded={popup === 'bell'}
              onClick={() => setPopup(popup === 'bell' ? '' : 'bell')}
            >
              <Bell />
            </button>
            {popup === 'bell' && (
              <div className="flyout">
                <h3>Notifications</h3>
                {s.data.messages.length ? (
                  s.data.messages.slice(0, 5).map((m) => (
                    <a key={m.id} href={m.listing_id ? '#market/' + m.listing_id : '#requests'}>
                      {m.body}
                    </a>
                  ))
                ) : (
                  <p>No messages yet.</p>
                )}
                {s.session && (
                  <button className="link" onClick={() => s.run(s.reload)}>
                    Refresh
                  </button>
                )}
              </div>
            )}
          </div>
          <a className="btn hot" href="#scanner">
            <ScanLine />
            Scan waste
          </a>
        </header>
        <div className="content" key={s.owner + path}>
          <Feedback s={s} />
          {s.busy && (
            <div className="progress" role="status">
              Working…
            </div>
          )}
          {s.unavailable ? (
            <div className="panel stack">
              <h2>Workspace unavailable</h2>
              <p>
                {s.session
                  ? 'Check your connection and the ScrapLab migration in Supabase. Try again or sign out.'
                  : 'Sign in again.'}
              </p>
              <button className="btn" onClick={() => s.run(s.reload)}>
                Retry
              </button>
            </div>
          ) : page === 'scanner' ? (
            <Scanner s={s} back={id} />
          ) : page === 'materials' ? (
            <Inventory s={s} selected={selected} pick={pick} />
          ) : page === 'discover' ? (
            <Discover key={s.owner + param} s={s} selection={param} />
          ) : page === 'workshop' ? (
            rid ? (
              <Workshop
                route={param}
                secondStep={!!id && path.split('/')[2] === 'second'}
                resume={path.split('/')[2] === 'resume'}
                bottle={param === 'planter'}
                key={rid}
                rid={rid}
                id={id ?? projectFor(rid)}
                s={s}
              />
            ) : (
              <Gallery s={s} />
            )
          ) : page === 'market' ? (
            <Market s={s} pid={param} />
          ) : page === 'requests' ? (
            <Requests s={s} />
          ) : page === 'settings' ? (
            <Settings s={s} />
          ) : page === 'projects' ? (
            <Gallery key="projects" s={s} completed />
          ) : page === 'impact' ? (
            <Impact s={s} />
          ) : (
            <Overview s={s} />
          )}
        </div>
      </main>
      <nav className="mobileNav" aria-label="Primary workspace navigation">
        {mobilePrimary.slice(0, 3).map(([key, label, Icon]) => (
          <a href={'#' + key} key={key} aria-current={active === key ? 'page' : undefined}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </a>
        ))}
        <a
          className="mobileScan"
          href="#scanner"
          aria-label="Scan waste"
          aria-current={page === 'scanner' ? 'page' : undefined}
        >
          <span className="mobileScanIcon">
            <ScanLine aria-hidden="true" />
          </span>
          <span>Scan</span>
        </a>
        {mobilePrimary.slice(3).map(([key, label, Icon]) => (
          <a href={'#' + key} key={key} aria-current={active === key ? 'page' : undefined}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}
