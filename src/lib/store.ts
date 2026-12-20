'use client'
import { useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import {
  complete,
  empty,
  type Material,
  type Project,
  type Listing,
  type RequestPost,
  type Message,
  type Workspace,
} from './catalog'
import type { Ask } from './ai'

export function go(page: string) {
  location.hash = page
}
export const uid = () => crypto.randomUUID()
export const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
function local(data?: Workspace) {
  return new Promise<Workspace>((resolve, reject) => {
    const request = indexedDB.open('scraplab-guest', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspaces')
    request.onerror = () => reject(Error('Enable website storage to use guest mode.'))
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('workspaces', data ? 'readwrite' : 'readonly'),
        bucket = tx.objectStore('workspaces')
      const op = data ? bucket.put(data, 'guest') : bucket.get('guest')
      tx.oncomplete = () => {
        db.close()
        resolve(data || op.result || empty)
      }
      tx.onabort = () => {
        db.close()
        reject(Error('Could not save. Check your available browser storage.'))
      }
    }
  })
}
export async function read<T = unknown>(
  result: PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await result
  if (error) throw Error(error.message)
  return data as T
}
async function cloud(db: SupabaseClient) {
  const tables = [
    'profiles',
    'materials',
    'projects',
    'marketplace_listings',
    'custom_requests',
    'listing_inquiries',
    'request_offers',
    'saved_listings',
  ]
  const [profiles, materials, projects, listings, requests, inquiries, offers, saved] =
    await Promise.all(
      tables.map((table) =>
        read<Record<string, unknown>[]>(
          db
            .from(table)
            .select(
              table === 'projects'
                ? '*,project_materials(material_id),impact_records(weight),project_verifications(assessment)'
                : '*',
            )
            .order('created_at', { ascending: false }),
        ),
      ),
    )
  return {
    name: profiles[0]?.name || '',
    materials,
    projects: projects.map((p) => ({
      ...p,
      ...(p.project_materials as object),
      ...(p.impact_records as object),
      ...(p.project_verifications as object),
    })),
    listings,
    requests,
    messages: [...inquiries, ...offers],
    saved: saved.map((s) => s.listing_id),
  } as Workspace
}
export type Store = ReturnType<typeof useStore>
export function useStore() {
  const [db, setDb] = useState<SupabaseClient>(),
    [session, setSession] = useState<Session | null>(null),
    [enabled, enable] = useState(false)
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [unavailable, setUnavailable] = useState(false)
  const [data, setData] = useState<Workspace>(empty)
  const account = session?.user.id,
    owner = account || 'guest',
    remote = account ? db : undefined
  const identity = useRef(owner)
  const [impact, setImpact] = useState<{
    weight: number
    total: number
    kept: number
    transferred: number
  }>()
  const [publicListings, setPublicListings] = useState<Listing[]>([])
  async function refreshPublic(client: SupabaseClient) {
    const totals = await client.rpc('platform_impact')
    if (!totals.error) setImpact(totals.data)
    const items = await client
      .from('marketplace_listings')
      .select('*')
      .eq('available', true)
      .order('created_at', { ascending: false })
    if (items.data) setPublicListings(items.data)
  }
  useEffect(() => {
    let live = true,
      stop: (() => void) | undefined
    async function init() {
      try {
        const { url, key, ai } = await (await fetch('/api/config')).json()
        if (!live) return
        if (url && key) {
          const client = createClient(url, key, {
            auth: {
              storage: {
                getItem: (key) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
                setItem(key, value) {
                  const temporary = localStorage.getItem('scraplab-remember') === 'false'
                  const target = temporary ? sessionStorage : localStorage
                  const other = temporary ? localStorage : sessionStorage
                  other.removeItem(key)
                  target.setItem(key, value)
                },
                removeItem(key) {
                  sessionStorage.removeItem(key)
                  localStorage.removeItem(key)
                },
              },
            },
          })
          setDb(client)
          enable(ai)
          const listener = client.auth.onAuthStateChange((event, s) => {
            if (live) {
              if (event === 'PASSWORD_RECOVERY') go('reset')
              else if (event === 'SIGNED_IN' && !location.hash) go('overview')
              setSession(s)
              setReady(true)
            }
          })
          stop = () => listener.data.subscription.unsubscribe()
          void refreshPublic(client)
        } else setReady(true)
      } catch {
        if (live) setReady(true)
      }
    }
    void init()
    return () => {
      live = false
      stop?.()
    }
  }, [])
  const [loaded, setLoaded] = useState('')
  useEffect(() => {
    if (!ready) return
    let active = true
    identity.current = owner
    setData(empty)
    setError('')
    setNotice('')
    setLoaded('')
    setUnavailable(false)
    const loading = remote ? cloud(remote) : local()
    loading
      .then((w) => {
        if (active) setData(w)
      })
      .catch(() => {
        if (active) setUnavailable(true)
      })
      .finally(() => {
        if (active) setLoaded(owner)
      })
    return () => {
      active = false
    }
  }, [owner, remote, ready])
  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }
  async function save(next: Workspace, send: (db: SupabaseClient) => Promise<unknown>) {
    if (unavailable || loaded !== owner)
      throw Error('Workspace unavailable. Check the connection and reload.')
    if (remote) {
      await send(remote)
      void refreshPublic(remote)
    } else await local(next)
    if (identity.current !== owner) throw Error('Your account changed. Reload this page.')
    setData(next)
  }
  async function photo(src: string, publish = false) {
    if (!remote || !src) return src
    if (!src.startsWith('data:') && !publish) return src
    const file = src.startsWith('data:')
      ? await (await fetch(src)).blob()
      : await read<Blob>(remote.storage.from('scrap-photos').download(src))
    const path = owner + '/' + uid() + '.jpg'
    await read(
      remote.storage
        .from(publish ? 'scrap-market' : 'scrap-photos')
        .upload(path, file, { contentType: 'image/jpeg' }),
    )
    return path
  }
  const ask: Ask = async (q, image) => {
    if (!session || !enabled) throw Error('AI requires a connected account and configured Gemini key.')
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ request: q, image }),
    })
    const result = await res.json()
    if (!res.ok) throw Error(result.error || 'No result. Try again.')
    return result
  }
  return {
    db,
    session,
    ready: ready && loaded === owner,
    owner,
    ai: enabled && Boolean(session),
    data,
    error,
    setError,
    notice,
    setNotice,
    run,
    busy,
    ask,
    unavailable,
    impact,
    publicListings,
    async reload() {
      setData(remote ? await cloud(remote) : await local())
      setUnavailable(false)
    },
    async profile(name: string) {
      await save({ ...data, name }, (c) => read(c.from('profiles').upsert({ id: owner, name })))
    },
    async materials(items: Material[]) {
      const uploads = new Map<string, Promise<string>>()
      for (const item of items) {
        if (!uploads.has(item.photo)) uploads.set(item.photo, photo(item.photo))
      }
      const records = await Promise.all(
        items.map(async (item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          category: item.category,
          weight: item.weight,
          dimensions: item.dimensions,
          available: item.available,
          condition: item.condition,
          photo: await uploads.get(item.photo)!,
        })),
      )
      await save(
        {
          ...data,
          materials: [...records, ...data.materials.filter((m) => !records.some((i) => i.id === m.id))],
        },
        (c) => read(c.from('materials').upsert(records)),
      )
    },
    async remove(m: Material) {
      await save({ ...data, materials: data.materials.filter((x) => x.id !== m.id) }, (c) =>
        read(c.from('materials').delete().eq('id', m.id)),
      )
      if (remote && m.photo && !data.materials.some((x) => x.id !== m.id && x.photo === m.photo))
        await remote.storage.from('scrap-photos').remove([m.photo])
    },
    async finish(p: Project) {
      complete(data, p)
      const entry = { ...p, photo: await photo(p.photo) }
      await save(complete(data, entry), (c) =>
        read(
          c.rpc('finish_project', {
            pid: p.id,
            material: p.material_id,
            template: p.template_id,
            grams: p.weight,
            choice: p.outcome,
            picture: entry.photo,
            assessment: p.assessment,
            saved: p.savings,
          }),
        ),
      )
    },
    async transfer(p: Project, amount: number) {
      await save(
        {
          ...data,
          projects: data.projects.map((x) =>
            x.id === p.id
              ? { ...p, outcome: p.outcome === 'Sell' ? 'Sold' : 'Donated', revenue: amount }
              : x,
          ),
          listings: data.listings.map((x) => (x.project_id === p.id ? { ...x, available: false } : x)),
        },
        (c) => read(c.rpc('confirm_transfer', { pid: p.id, amount })),
      )
    },
    async list(item: Listing) {
      item = { ...item, photo: await photo(item.photo, true) }
      await save({ ...data, listings: [item, ...data.listings] }, (c) =>
        read(c.from('marketplace_listings').insert(item)),
      )
    },
    async toggle(item: Listing) {
      const available = !item.available
      await save(
        { ...data, listings: data.listings.map((x) => (x.id === item.id ? { ...x, available } : x)) },
        (c) => read(c.from('marketplace_listings').update({ available }).eq('id', item.id)),
      )
    },
    async bookmark(id: string) {
      const has = data.saved.includes(id)
      await save(
        { ...data, saved: has ? data.saved.filter((x) => x !== id) : [...data.saved, id] },
        (c) =>
          read(
            has
              ? c.from('saved_listings').delete().eq('listing_id', id)
              : c.from('saved_listings').insert({ listing_id: id }),
          ),
      )
    },
    async request(item: RequestPost) {
      await save({ ...data, requests: [item, ...data.requests] }, (c) =>
        read(c.from('custom_requests').insert(item)),
      )
    },
    async message(item: Message) {
      if (!remote) throw Error('Sign in to send messages.')
      await save({ ...data, messages: [item, ...data.messages] }, (c) =>
        read(c.from(item.listing_id ? 'listing_inquiries' : 'request_offers').insert(item)),
      )
    },
  }
}
