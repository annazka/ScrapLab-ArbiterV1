import { useState } from 'react'
import { Bookmark, Check, Plus, RefreshCcw, Search } from 'lucide-react'
import {
  kinds,
  recipes,
  usable,
  type Listing,
  type Message,
  type Project,
  type RequestPost,
} from '@/lib/catalog'
import { go, money, uid, type Store } from '@/lib/store'
import { Feedback, Modal, Photo, Submit, UploadPhoto } from './ui'
const categories = ['Raw materials', 'Upcycled products', 'Free & donation', 'Community showcase']
function Replies({
  s,
  id,
  kind,
  own,
}: {
  s: Store
  id: string
  kind: 'listing_id' | 'request_id'
  own: boolean
}) {
  const messages = s.data.messages.filter((x) => x[kind] === id)
  return (
    <div className="stack">
      {messages.map((x) => (
        <div key={x.id} className="note">
          <p>{x.body}</p>
          <b>{x.contact}</b>
        </div>
      ))}
      {own ? (
        !messages.length && <p>No messages yet.</p>
      ) : s.session ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget,
              f = new FormData(form)
            void s.run(async () => {
              await s.message({
                id: uid(),
                author_id: s.owner,
                [kind]: id,
                contact: String(f.get('contact')),
                body: String(f.get('body')),
              } as Message)
              form.reset()
            })
          }}
        >
          <label>
            {kind === 'request_id' ? 'Your offer and price' : 'Ask the seller'}
            <textarea required name="body" maxLength={600} />
          </label>
          <label>
            Contact email shared with the recipient
            <input name="contact" type="email" required maxLength={180} />
          </label>
          <Feedback s={s} />
          <Submit s={s}>{kind === 'request_id' ? 'Submit offer' : 'Send inquiry'}</Submit>
        </form>
      ) : (
        <a className="link" href="#signin">
          Sign in to send a message
        </a>
      )}
    </div>
  )
}
function Composer({ s, p, close }: { s: Store; p?: Project; close: () => void }) {
  const [src, set] = useState(p?.photo || ''),
    [category, change] = useState(
      p
        ? p.outcome === 'Sell'
          ? categories[1]
          : p.outcome === 'Share'
            ? categories[3]
            : categories[2]
        : categories[0],
    )
  return (
    <Modal title={p?.outcome === 'Share' ? 'Share creation' : 'New listing'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          void s.run(async () => {
            if (!src) throw Error('Add a product photo.')
            await s.list({
              id: uid(),
              owner_id: s.owner,
              project_id: p?.id || null,
              title: String(f.get('title')),
              description: String(f.get('description')),
              materials: String(f.get('materials')),
              price: Number(f.get('price')),
              seller: String(f.get('seller')),
              location: String(f.get('location')),
              available: true,
              category,
              photo: src,
            })
            close()
          })
        }}
      >
        <UploadPhoto s={s} src={src} set={set} />
        <label>
          Title
          <input
            required
            name="title"
            maxLength={90}
            defaultValue={p ? recipes[p.template_id].name : ''}
          />
        </label>
        <div className="fields">
          <label>
            Category
            <select value={category} disabled={!!p} onChange={(e) => change(e.target.value)}>
              {categories.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {category !== categories[2] && category !== categories[3] && (
            <label>
              Price ($)
              <input required type="number" name="price" min=".01" max="1000000" step=".01" />
            </label>
          )}
        </div>
        <label>
          Materials
          <input
            name="materials"
            required
            maxLength={140}
            defaultValue={p ? recipes[p.template_id].kind : ''}
          />
        </label>
        <label>
          Description
          <textarea required name="description" maxLength={600} />
        </label>
        <div className="fields">
          <label>
            Seller name
            <input name="seller" required defaultValue={s.data.name} maxLength={80} />
          </label>
          <label>
            Town or area
            <input name="location" required maxLength={100} />
          </label>
        </div>
        <p className="muted">
          {s.session
            ? 'Your photo and listing details will be public. Do not include a home address.'
            : 'Guest listings are private to this browser.'}
        </p>
        <Feedback s={s} />
        <Submit s={s} disabled={!src}>
          {s.session ? 'Publish listing' : 'Save local listing'}
        </Submit>
      </form>
    </Modal>
  )
}
export function Market({ s, pid }: { s: Store; pid: string }) {
  const [query, search] = useState(''),
    [filter, select] = useState('All'),
    [saved, show] = useState(false)
  const [view, set] = useState(pid),
    p = s.data.projects.find((p) => p.id === pid)
  const [create, add] = useState(Boolean(p) && !s.data.listings.some((i) => i.project_id === pid))
  const all = s.session ? s.data.listings : [...s.data.listings, ...s.publicListings]
  const chosen = all.find((x) => x.id === view)
  const items = all.filter(
    (x) =>
      (!saved || s.data.saved.includes(x.id)) &&
      (filter === 'All' || x.category === filter) &&
      [x.title, x.description, x.materials, x.location, x.seller]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  function close() {
    add(false)
    if (pid) go('market')
  }
  return (
    <>
      <div className="between">
        <h1>Scrap Market</h1>
        <button className="btn" onClick={() => add(true)}>
          <Plus />
          New listing
        </button>
      </div>
      <p className="intro">
        Find materials and finished creations near you. Contact the seller to arrange collection.
      </p>
      <div className="tools">
        <label className="search">
          <Search />
          <input
            aria-label="Search listings"
            value={query}
            placeholder="Search listings"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label="Category" value={filter} onChange={(e) => select(e.target.value)}>
          {['All', ...categories].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button
          className={'btn ' + (!saved ? 'secondary' : '')}
          aria-pressed={saved}
          onClick={() => show(!saved)}
        >
          <Bookmark />
          Saved
        </button>
        {s.session && (
          <button className="icon" aria-label="Refresh listings" onClick={() => s.run(s.reload)}>
            <RefreshCcw />
          </button>
        )}
      </div>
      {!items.length ? (
        <div className="empty">
          <h2>{all.length ? 'No matching listings' : 'No listings yet'}</h2>
          <p>
            {all.length
              ? 'Try a different search or filter.'
              : 'Offer spare household materials to another maker.'}
          </p>
        </div>
      ) : (
        <div className="gallery">
          {items.map((x) => (
            <article className="listing" key={x.id}>
              <button className="details" onClick={() => set(x.id)}>
                <Photo market s={s} src={x.photo} alt={x.title} />
                <span>
                  {x.category} · {x.location}
                </span>
                <h3>{x.title}</h3>
                <b>
                  {!x.available
                    ? 'Unavailable'
                    : x.category === categories[3]
                      ? 'Showcase'
                      : x.price
                        ? money(x.price)
                        : 'Free'}
                </b>
                {x.owner_id === 'guest' && ' · Local only'}
              </button>
              <button
                aria-label={'Save ' + x.title}
                className="icon"
                aria-pressed={s.data.saved.includes(x.id)}
                onClick={() => s.run(() => s.bookmark(x.id))}
              >
                <Bookmark fill={s.data.saved.includes(x.id) ? 'currentColor' : 'none'} />
              </button>
            </article>
          ))}
        </div>
      )}
      {create && <Composer s={s} close={close} p={p} />}
      {chosen && (
        <Modal
          title={chosen.title}
          close={() => {
            set('')
            if (pid) go('market')
          }}
        >
          <Photo market s={s} src={chosen.photo} alt={chosen.title} />
          <h3>
            {chosen.category === categories[3]
              ? 'Community showcase'
              : (chosen.price ? money(chosen.price) : 'Free') +
                ' · ' +
                (chosen.available ? 'Available' : 'Unavailable')}
          </h3>
          <p>{chosen.description}</p>
          <p>Materials · {chosen.materials}</p>
          <p>
            By {chosen.seller} in {chosen.location}
          </p>
          {chosen.owner_id === s.owner && (
            <button className="btn secondary" onClick={() => s.run(() => s.toggle(chosen))}>
              Mark {chosen.available ? 'unavailable' : 'available'}
            </button>
          )}
          {chosen.category !== categories[3] && (
            <Replies s={s} id={chosen.id} own={chosen.owner_id === s.owner} kind="listing_id" />
          )}
        </Modal>
      )}
    </>
  )
}
export function Requests({ s }: { s: Store }) {
  const [create, add] = useState(false),
    [view, set] = useState('')
  const match = (x: RequestPost) => s.data.materials.some((m) => usable(m) && m.category === x.category)
  const items = s.data.requests.slice().sort((a, b) => Number(match(b)) - Number(match(a)))
  const req = items.find((x) => x.id === view)
  return (
    <>
      <div className="between">
        <h1>Custom Requests</h1>
        <button className="btn" onClick={() => add(true)}>
          <Plus />
          New request
        </button>
      </div>
      <p className="intro">
        Ask a maker for a custom piece or offer to make one. Requests matching your shelf appear first.
      </p>
      {s.session && (
        <button className="link mb-4" onClick={() => s.run(s.reload)}>
          <RefreshCcw />
          Refresh offers
        </button>
      )}
      {!items.length && (
        <div className="empty">
          <h2>No open requests</h2>
          <p>Tell makers what you would like them to build.</p>
        </div>
      )}
      {items.map((item) => (
        <button className="row w-full text-left" key={item.id} onClick={() => set(item.id)}>
          <div className="grow">
            <h3>{item.title}</h3>
            <p>
              {item.category} · {item.creator}
            </p>
            {match(item) && (
              <span className="meta">
                <Check />
                In your inventory
              </span>
            )}
          </div>
          {money(item.budget)}
        </button>
      ))}
      {create && (
        <Modal title="Request a creation" close={() => add(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              void s.run(async () => {
                await s.request({
                  id: uid(),
                  owner_id: s.owner,
                  title: String(f.get('title')),
                  creator: String(f.get('creator')),
                  description: String(f.get('description')),
                  budget: Number(f.get('budget')),
                  category: f.get('category') as RequestPost['category'],
                })
                add(false)
              })
            }}
          >
            <label>
              Product
              <input required maxLength={90} name="title" />
            </label>
            <label>
              Preferred material
              <select name="category">
                {kinds.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Details
              <textarea required maxLength={600} name="description" />
            </label>
            <label>
              Budget ($)
              <input name="budget" type="number" required min={0} step=".01" max={1000000} />
            </label>
            <label>
              Your display name
              <input name="creator" required defaultValue={s.data.name} maxLength={80} />
            </label>
            <Feedback s={s} />
            <Submit s={s}>{s.session ? 'Post request' : 'Save local request'}</Submit>
          </form>
        </Modal>
      )}
      {req && (
        <Modal title={req.title} close={() => set('')}>
          <p>{req.description}</p>
          <b>
            {req.category} · {money(req.budget)} · {req.creator}
          </b>
          <Replies id={req.id} kind="request_id" s={s} own={req.owner_id === s.owner} />
        </Modal>
      )}
    </>
  )
}
