import { useState, useEffect } from 'react'
import { recipes, type Project } from '@/lib/catalog'
import { go, money, type Store } from '@/lib/store'
import { Cta, Feedback, Logo, Modal, Photo, Submit, Heading } from './ui'
import {
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Package,
  Hammer,
  Recycle,
  type LucideIcon,
} from 'lucide-react'
import { ProjectCards } from './cards'
import { currentBuild, readBuild } from '@/lib/builds'

export function Auth({
  s,
  signup = false,
  reset = false,
}: {
  signup?: boolean
  s: Store
  reset?: boolean
}) {
  const [mode, change] = useState(reset ? 'reset' : signup ? 'register' : 'signin')
  const [google, setGoogle] = useState(false)
  useEffect(() => {
    if (!s.db) return
    const ctrl = new AbortController()
    const signal = ctrl.signal
    void fetch('/api/config', { signal })
      .then((r) => r.json())
      .then(({ url, key }) =>
        fetch(new URL('/auth/v1/settings', url), { headers: { apikey: key }, signal }),
      )
      .then((r) => r.json())
      .then((settings) => setGoogle(settings.external?.google === true))
      .catch(() => {})
    return () => ctrl.abort()
  }, [s.db])
  const [visible, show] = useState(false),
    [remember, keep] = useState(true)
  const register = mode === 'register',
    forgot = mode === 'forgot'
  function switchTo(next: string) {
    if (next !== 'forgot') history.replaceState(null, '', next === 'register' ? '#signup' : '#signin')
    change(next)
    show(false)
    s.setError('')
    s.setNotice('')
  }
  const title = register
    ? 'Create account'
    : forgot
      ? 'Reset password'
      : reset
        ? 'New password'
        : 'Welcome back'
  const submit = register
    ? 'Create account'
    : forgot
      ? 'Email reset link'
      : reset
        ? 'Save password'
        : 'Sign in'
  return (
    <main className="auth">
      <div className="welcomePhoto">
        <img
          src="/studio/welcome.webp"
          alt="Cardboard desk organizer and hanging planter in a sunny workshop"
        />
        <span className="tape">Made from scraps</span>
        <svg
          viewBox="0 0 90 140"
          fill="none"
          stroke="white"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 6q-2 66 62 120l-27-4m27 4-9-25" />
        </svg>
      </div>
      <div className="authBox">
        <Logo />
        <div>
          <Heading>{title}</Heading>
          <p>
            {register
              ? 'Keep your projects and materials in sync.'
              : forgot
                ? 'Enter the email you used for ScrapLab.'
                : reset
                  ? 'Choose at least eight characters.'
                  : 'Sign in to continue your projects.'}
          </p>
        </div>
        {!reset && (
          <nav className="tabs" aria-label="Account">
            <button aria-pressed={mode === 'signin'} onClick={() => switchTo('signin')}>
              Sign in
            </button>
            <button aria-pressed={register} onClick={() => switchTo('register')}>
              Create account
            </button>
          </nav>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const fields = new FormData(e.currentTarget)
            const auth = s.db?.auth
            if (!auth) return
            void s.run(async () => {
              const email = String(fields.get('email')).trim(),
                password = String(fields.get('password'))
              const redirectTo = location.origin + '/'
              if (forgot) {
                const { error } = await auth.resetPasswordForEmail(email, { redirectTo })
                if (error) throw error
                s.setNotice('Check your inbox for a password reset link.')
                return
              }
              if (reset) {
                const { error } = await auth.updateUser({ password })
                if (error) throw error
                go('overview')
                return
              }
              localStorage.setItem('scraplab-remember', String(remember))
              const { data, error } = register
                ? await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
                : await auth.signInWithPassword({ email, password })
              if (error) throw error
              if (data.session) go('overview')
              else s.setNotice('Check your inbox to confirm your email, then sign in.')
            })
          }}
        >
          {google && !forgot && !reset && (
            <>
              <button
                type="button"
                disabled={!s.db || s.busy}
                className="btn secondary"
                onClick={() =>
                  s.run(async () => {
                    localStorage.setItem('scraplab-remember', String(remember))
                    const { error } = await s.db!.auth.signInWithOAuth({
                      provider: 'google',
                      options: { redirectTo: location.origin + '/' },
                    })
                    if (error) throw error
                  })
                }
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path
                    fill="#4285f4"
                    d="M22.6 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.94c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.1-1.93 3.3-4.78 3.3-8.09Z"
                  />
                  <path
                    fill="#34a853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.99.66-2.24 1.06-3.72 1.06a6.6 6.6 0 0 1-6.16-4.55H2.16v2.84A11 11 0 0 0 12 23Z"
                  />
                  <path
                    fill="#fbbc05"
                    d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.12-1.43.34-2.09V7.07H2.16a11 11 0 0 0 0 9.86Z"
                  />
                  <path
                    fill="#ea4335"
                    d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.14-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.84 6.08l3.68 2.84A6.6 6.6 0 0 1 12 5.37Z"
                  />
                </svg>
                Continue with Google
              </button>
              <div className="or">or</div>
            </>
          )}
          {!reset && (
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </label>
          )}
          {!forgot && (
            <div className="password">
              <label>
                Password
                <input
                  name="password"
                  type={visible ? 'text' : 'password'}
                  minLength={register || reset ? 8 : 1}
                  placeholder="Password"
                  required
                  autoComplete={register || reset ? 'new-password' : 'current-password'}
                />
              </label>
              <button
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          )}
          {mode === 'signin' && (
            <div className="between">
              <label className="check">
                <input type="checkbox" checked={remember} onChange={(e) => keep(e.target.checked)} />
                Remember me
              </label>
              <button type="button" className="underline" onClick={() => switchTo('forgot')}>
                Forgot password?
              </button>
            </div>
          )}
          <Feedback s={s} />
          {!s.db && (
            <p className="muted">Account access is unavailable. You can save projects on this device.</p>
          )}
          <button className="btn hot" disabled={!s.db || s.busy}>
            {s.busy ? 'Please wait…' : submit}
            <ArrowRight />
          </button>
        </form>
        <div className="between">
          <a className="link underline" href="#home">
            <ArrowLeft />
            Back to home
          </a>
          {!s.session && (
            <a className="link" href="#overview">
              Continue as guest
            </a>
          )}
        </div>
      </div>
    </main>
  )
}
export function Settings({ s }: { s: Store }) {
  return (
    <>
      <h1>Settings</h1>
      <div className="panel stack mt-6">
        <h2>{s.session?.user.email || 'Guest workspace'}</h2>
        <p>
          {s.session
            ? 'Your work syncs with your account.'
            : 'This workspace is stored in this browser. Signing in opens separate cloud data.'}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void s.run(async () => {
              await s.profile(String(f.get('name')))
              s.setNotice('Profile saved.')
            })
          }}
        >
          <label>
            Display name
            <input required name="name" maxLength={80} defaultValue={s.data.name} />
          </label>
          <Submit s={s}>Save profile</Submit>
        </form>
        {s.session ? <SignOut s={s} /> : <Cta href="signin">Sign in</Cta>}
      </div>
    </>
  )
}
export function SignOut({ s }: { s: Store }) {
  return (
    <button
      className="link"
      onClick={() =>
        s.run(async () => {
          const { error } = await s.db!.auth.signOut({ scope: 'local' })
          if (error) throw error
          go('home')
        })
      }
    >
      Sign out
    </button>
  )
}
export const weight = (grams: number) =>
  grams >= 1000 ? +(grams / 1000).toFixed(2) + ' kg' : +grams.toFixed(2) + ' g'
export function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: string | number
}) {
  return (
    <div>
      <span>
        <Icon strokeWidth={1.5} />
      </span>
      <div>
        {label}
        <strong>{value}</strong>
      </div>
    </div>
  )
}
export function Overview({ s }: { s: Store }) {
  const inventory = s.data.materials.filter((m) => m.quantity),
    projects = s.data.projects
  const [last, setLast] = useState<ReturnType<typeof currentBuild>>()
  useEffect(() => setLast(readBuild(s.owner)), [s.owner])
  const build = last || currentBuild('planter', 0)!
  const name = s.data.name || s.session?.user.email?.split('@')[0]
  const stock = inventory.length
    ? inventory.slice(0, 3).map((m) => ({
        name: m.name,
        quantity: m.quantity,
        src:
          m.photo ||
          (
            {
              'Plastic bottle': '/bottle.webp',
              Cardboard: '/cardboard.webp',
              'Tin can': '/tin.webp',
            } as Record<string, string>
          )[m.category] ||
          '',
      }))
    : ['Plastic bottles', 'Cardboard', 'Tin cans'].map((name, i) => ({
        name,
        quantity: 0,
        src: ['/bottle.webp', '/cardboard.webp', '/tin.webp'][i],
      }))
  return (
    <>
      <Heading>
        {name ? 'Welcome back, ' + name + '!' : last ? 'Welcome back!' : 'Welcome to ScrapLab!'}
      </Heading>
      <p className="subtitle">Ready to {last ? 'finish' : 'start'} your next creation?</p>
      <div className="stats">
        <Metric
          icon={Package}
          label="Materials"
          value={inventory.reduce((n, m) => n + m.quantity, 0) + ' items'}
        />
        <Metric icon={Hammer} label="Projects completed" value={projects.length} />
        <Metric
          icon={Recycle}
          label="Waste reused"
          value={weight(projects.reduce((n, p) => n + p.weight, 0))}
        />
      </div>
      <div className="summary">
        <section className="resume">
          <img src={build.photo} alt="" />
          <div>
            <b>{last ? 'Continue building' : 'Featured project'}</b>
            <h2>{build.name}</h2>
            <p>
              {build.index === build.total ? 'Finished' : `Step ${build.index + 1} of ${build.total}`} ·{' '}
              {build.step}
            </p>
            <progress max={build.total} value={last ? Math.min(build.index + 1, build.total) : 0} />
            <Cta href={'workshop/' + build.path + (last ? '/resume' : '')}>
              {last ? 'Resume tutorial' : 'Start tutorial'}
            </Cta>
          </div>
        </section>
        <section className="outlineBox stock">
          <h2>
            <a href="#materials">My materials</a>
          </h2>
          {stock.map((m, i) => (
            <a href="#materials" key={i}>
              <Photo src={m.src} alt="" s={s} />
              <span>{m.name}</span>
              <b>{m.quantity}</b>
            </a>
          ))}
        </section>
      </div>
      <div className="between mt-7 mb-4">
        <h2>Ideas for your materials</h2>
        <a href="#discover" className="link">
          View all <ArrowUpRight />
        </a>
      </div>
      <ProjectCards s={s} overview />
    </>
  )
}
export function Projects({ s }: { s: Store }) {
  const [view, set] = useState<Project>()
  const projects = s.data.projects
  return (
    <>
      <Heading>My Projects</Heading>
      <p className="intro">Review your completed builds, list a creation or confirm a handoff.</p>
      {!projects.length ? (
        <div className="empty">
          <h2>No completed projects yet</h2>
          <Cta href="discover">Find a project</Cta>
        </div>
      ) : (
        projects.map((p) => (
          <article key={p.id} className="row">
            <Photo
              src={p.photo || '/' + p.template_id + '.webp'}
              s={s}
              alt={recipes[p.template_id].name}
            />
            <div className="grow">
              <h3>{recipes[p.template_id].name}</h3>
              <p>
                {new Date(p.created_at).toLocaleDateString('en-US')} · {p.weight} g · {p.outcome}
                {p.revenue ? ' · ' + money(p.revenue) : ''}
              </p>
              {p.assessment && <small>AI assessment · {p.assessment}</small>}
            </div>
            {['Sell', 'Donate', 'Share'].includes(p.outcome) &&
              !s.data.listings.some((l) => l.project_id === p.id) && (
                <a className="link" href={'#market/' + p.id}>
                  Create listing
                </a>
              )}
            {['Sell', 'Donate'].includes(p.outcome) && (
              <button className="btn secondary" onClick={() => set(p)}>
                Confirm handoff
              </button>
            )}
          </article>
        ))
      )}
      <h2 className="my-6">Saved guides</h2>
      <ProjectCards s={s} saved />
      {view && (
        <Modal title="Confirm handoff" close={() => set(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              void s.run(async () => {
                await s.transfer(view, Number(f.get('amount')))
                set(undefined)
              })
            }}
          >
            {view.outcome === 'Sell' ? (
              <label>
                Payment received ($)
                <input type="number" name="amount" min=".01" max="1000000" step=".01" required />
              </label>
            ) : (
              <p>Confirm you have donated this item.</p>
            )}
            <Feedback s={s} />
            <Submit s={s}>Confirm transfer</Submit>
          </form>
        </Modal>
      )}
    </>
  )
}
