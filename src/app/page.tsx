'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  Box,
  ChartNoAxesCombined,
  ClipboardList,
  Compass,
  FolderOpen,
  LayoutDashboard,
  Menu,
  PackageOpen,
  ScanLine,
  Settings2,
  Store as Shop,
  X,
} from 'lucide-react'
import { useStore } from '@/lib/store'
import { ids } from '@/lib/catalog'
import { Home } from '@/components/home'
import { Logo, Feedback } from '@/components/ui'
import { Auth, Overview, Settings, Projects, SignOut } from '@/components/account'
import { Discover, Inventory, Scanner } from '@/components/materials'
import { Workshop } from '@/components/workshop'
import { Gallery } from '@/components/gallery'
import { RECIPE_FOR, projectFor, recipeById } from '@/lib/reform'
import { Market, Requests } from '@/components/market'
const Impact = dynamic(() => import('@/components/impact'), { ssr: false })
const links = [
  ['overview', 'Overview', LayoutDashboard],
  ['scanner', 'Scrap Scanner', ScanLine],
  ['materials', 'My Materials', PackageOpen],
  ['discover', 'Discover', Compass],
  ['workshop', '3D Workshop', Box],
  ['projects', 'My Projects', FolderOpen],
  ['market', 'Marketplace', Shop],
  ['requests', 'Custom Requests', ClipboardList],
  ['impact', 'Impact', ChartNoAxesCombined],
  ['settings', 'Settings', Settings2],
] as const
export default function Page() {
  const s = useStore()
  const [path, set] = useState('home'),
    [open, toggle] = useState(false)
  const [page, param = ''] = path.split('/')
  const id = ids.find((x) => x === param)
  const rid = id ? RECIPE_FOR[id] : recipeById(param) ? param : undefined
  const { setError, setNotice } = s
  useEffect(() => {
    function route() {
      const hash = location.hash.slice(1) || 'home'
      set(hash)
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
  if (!links.some((x) => x[0] === page) && page !== 'signin') return <Home s={s} />
  if (!s.ready)
    return (
      <div className="empty" role="status">
        Opening workspace…
      </div>
    )
  if (page === 'signin' && !s.session) return <Auth s={s} />
  return (
    <div className="studio">
      <aside className="rail">
        <div className="between">
          <Logo />
          <button className="icon menu" aria-label="Workspace navigation" onClick={() => toggle(!open)}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
        <nav className={open ? 'open' : ''} onClick={() => toggle(false)}>
          {links.map(([key, label, Icon]) => (
            <a href={'#' + key} key={key} aria-current={page === key ? 'page' : undefined}>
              <Icon size={19} />
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <main className="desk">
        <div className="account">
          {s.session ? (
            <>
              <a href="#settings">{s.data.name || s.session.user.email}</a>
              <SignOut s={s} />
            </>
          ) : (
            <>
              Guest · Saved on this device{' '}
              <a className="link" href="#signin">
                Sign in
              </a>
            </>
          )}
        </div>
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
                  ? 'Check your connection and the ScrapLab migration in Supabase. Sign out to continue on this device.'
                  : 'Enable browser storage and try again.'}
              </p>
              <button className="btn" onClick={() => s.run(s.reload)}>
                Retry
              </button>
            </div>
          ) : page === 'scanner' ? (
            <Scanner s={s} back={id} />
          ) : page === 'materials' ? (
            <Inventory s={s} />
          ) : page === 'discover' ? (
            <Discover s={s} selection={param} />
          ) : page === 'workshop' ? (
            rid ? (
              <Workshop key={rid} rid={rid} id={id ?? projectFor(rid)} s={s} />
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
            <Projects s={s} />
          ) : page === 'impact' ? (
            <Impact s={s} />
          ) : (
            <Overview s={s} />
          )}
        </div>
      </main>
    </div>
  )
}
