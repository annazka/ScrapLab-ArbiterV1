import { useState } from 'react'
import { catalog, recipes, type Project } from '@/lib/catalog'
import { go, money, type Store } from '@/lib/store'
import { Cta, Feedback, Logo, Modal, Photo, Submit } from './ui'
export function Auth({ s }: { s: Store }) {
  const [register, set] = useState(false)
  return (
    <main className="auth">
      <Logo />
      <div className="panel stack">
        <h1>{register ? 'Create account' : 'Sign in'}</h1>
        {s.db ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              void s.run(async () => {
                const credentials = {
                  email: String(f.get('email')),
                  password: String(f.get('password')),
                }
                const { data, error } = register
                  ? await s.db!.auth.signUp({
                      ...credentials,
                      options: { emailRedirectTo: location.origin },
                    })
                  : await s.db!.auth.signInWithPassword(credentials)
                if (error) throw error
                if (data.session) go('overview')
                else s.setNotice('Check your inbox to confirm your email, then sign in.')
              })
            }}
          >
            <label>
              Email
              <input type="email" autoComplete="email" name="email" required />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                minLength={8}
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
            </label>
            <Feedback s={s} />
            <Submit s={s}>{register ? 'Create account' : 'Sign in'}</Submit>
            <button
              type="button"
              className="link"
              onClick={() => {
                set(!register)
                s.setError('')
                s.setNotice('')
              }}
            >
              {register ? 'Already have an account? Sign in' : 'Create an account'}
            </button>
          </form>
        ) : (
          <p>Account access is unavailable. You can save projects on this device.</p>
        )}
        <a className="link" href="#overview">
          Continue as guest
        </a>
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
export function Overview({ s }: { s: Store }) {
  const inventory = s.data.materials,
    projects = s.data.projects
  return (
    <>
      <h1>{s.data.name ? 'Hello, ' + s.data.name : 'Your workbench'}</h1>
      <p className="intro">
        {inventory.reduce((n, m) => n + m.quantity, 0)} items in storage · {projects.length} projects
        completed · {projects.reduce((n, p) => n + p.weight, 0).toLocaleString()} g reused
      </p>
      <div className="feature">
        <div>
          <h2>What can you make?</h2>
          <p>Start with a photo or add the materials you have at home.</p>
          <Cta href="scanner">Open Scrap Scanner</Cta>
        </div>
        <img src="/bottle.webp" alt="Plastic bottle" />
      </div>
      <div className="between my-6">
        <h2>Workshop guides</h2>
        <a className="link" href="#discover">
          Find a match
        </a>
      </div>
      <div className="gallery">
        {catalog.map((r) => (
          <a href={'#workshop/' + r.id} key={r.id}>
            <div className="still">
              <img src={'/' + r.id + '.webp'} alt={r.name} />
            </div>
            <h3>{r.name}</h3>
            <p>
              {r.minutes} min · {r.level}
            </p>
          </a>
        ))}
      </div>
    </>
  )
}
export function Projects({ s }: { s: Store }) {
  const [view, set] = useState<Project>()
  const projects = s.data.projects
  return (
    <>
      <h1>My Projects</h1>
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
