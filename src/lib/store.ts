'use client'
import { useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import {
  complete,
  empty,
  ids,
  recipes,
  templateOf,
  usedBy,
  type Material,
  type Project,
  type Listing,
  type RequestPost,
  type Message,
  type Workspace,
} from './catalog'
import type { Ask } from './ai'
import { buildKey, inProgress, merge, readSaves, type Saves } from './builds'

export function go(page: string) {
  location.hash = page
}
export const uid = () => crypto.randomUUID()
export const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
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
                ? '*,project_materials(*),impact_records(weight),project_verifications(assessment)'
                : '*',
            )
            .order('created_at', { ascending: false }),
        ),
      ),
    )
  return {
    name: profiles[0]?.name || '',
    materials,
    projects: projects.map((p) => {
      // satu baris per bahan setelah migrasi semua bahan; sebelumnya satu objek
      const rows = [p.project_materials].flat().filter(Boolean) as Record<string, unknown>[]
      const { project_materials, ...rest } = p
      void project_materials
      return {
        ...rest,
        ...(p.impact_records as object),
        ...(p.project_verifications as object),
        material_id: rows[0]?.material_id ?? null,
        used: rows.every((r) => r.kind && r.weight)
          ? rows.map((r) => ({
              material_id: r.material_id,
              quantity: Number(r.quantity) || 1,
              weight: Number(r.weight),
              kind: r.kind,
            }))
          : undefined,
      }
    }),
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
    owner = account || '',
    remote = account ? db : undefined
  const identity = useRef(owner)
  const [impact, setImpact] = useState<{
    weight: number
    total: number
    kept: number
    transferred: number
  } | null>()
  async function refreshPublic(client: SupabaseClient) {
    const totals = await client.rpc('platform_impact')
    const data = totals.data
    setImpact(
      !totals.error &&
        data &&
        [data.weight, data.total, data.kept, data.transferred].every(Number.isFinite)
        ? data
        : null,
    )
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
  /** langkah terakhir tiap panduan, disimpan di perangkat ini dan di akun */
  const [saves, setSaves] = useState<Saves>({})
  const sync = useRef(0)
  useEffect(() => {
    if (!ready) return
    let active = true
    identity.current = owner
    setData(empty)
    setError('')
    setNotice('')
    setLoaded('')
    setUnavailable(false)
    setSaves(readSaves(owner))
    const loading = remote ? cloud(remote) : Promise.resolve(empty)
    // langkah panduan dari perangkat lain ada di akun; gagal dibaca bukan masalah
    remote?.auth
      .getUser()
      .then(({ data }) => {
        if (active) setSaves((here) => merge(here, data.user?.user_metadata?.builds))
      })
      .catch(() => {})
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
    } else throw Error('Sign in to save changes.')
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

    builds: inProgress(saves),
    saved: (path: string) => ((saves[path]?.index ?? -1) >= 0 ? saves[path].index : undefined),
    /** Catat langkah terakhir panduan (null: selesai). Akun diperbarui sebentar kemudian. */
    track(path: string | undefined, index: number | null) {
      if (!path) return
      setSaves((all) => {
        const next = merge(all, { [path]: { index: index ?? -1, at: Date.now() } })
        try {
          localStorage.setItem(buildKey(owner), JSON.stringify(next))
        } catch {
          /* Storage may be disabled. */
        }
        window.clearTimeout(sync.current)
        if (remote)
          sync.current = window.setTimeout(() => {
            void remote.auth.updateUser({ data: { builds: next } }).catch(() => {})
          }, 1500)
        return next
      })
    },
    async reload() {
      if (!remote) throw Error('Sign in to refresh.')
      setData(await cloud(remote))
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
      const used = usedBy(entry)
      const next = complete(data, entry)
      let partial: Workspace | undefined
      // database lama hanya kenal tiga proyek katalog: resep galeri dicatat di proyek katalog yang bahan utamanya sama
      const kind = templateOf(p.template_id).kind
      const older = ids.find((k) => recipes[k].kind === kind)
      let template = p.template_id
      const known = async <T extends { error: { code: string } | null }>(call: (t: string) => PromiseLike<T>) => {
        const got = await call(template)
        if (got.error?.code !== '23503' || template !== p.template_id) return got
        if (!older) throw Error('This project needs the latest database update. Please try again later.')
        template = older
        return call(template)
      }
      await save(next, async (c) => {
        const all = await known((template) => c.rpc('finish_project_materials', {
          pid: p.id,
          template,
          used: used.map(({ material_id, quantity, weight }) => ({ material_id, quantity, weight })),
          choice: p.outcome,
          picture: entry.photo,
          assessment: p.assessment,
          saved: p.savings,
        }))
        if (!all.error) return
        // database belum diperbarui: catat bahan utamanya saja, lalu kurangi stok bahan lainnya
        if (all.error.code !== 'PGRST202') throw Error(all.error.message)
        const first = used.find((u) => u.kind === templateOf(p.template_id).kind)!
        const main = data.materials.find((m) => m.id === first.material_id)!
        const grams = Math.min(first.weight, main.weight)
        await read(
          known((template) =>
            c.rpc('finish_project', {
              pid: p.id,
              material: main.id,
              template,
              grams,
              choice: p.outcome,
              picture: entry.photo,
              assessment: p.assessment,
              saved: p.savings,
            }),
          ),
        )
        for (const m of next.materials) {
          const before = data.materials.find((x) => x.id === m.id)!.quantity - +(m.id === main.id)
          if (m.quantity !== before)
            await read(c.from('materials').update({ quantity: m.quantity }).eq('id', m.id))
        }
        partial = {
          ...complete(data, { ...entry, used: [{ ...first, quantity: 1, weight: grams }] }),
          materials: next.materials,
        }
      })
      if (partial) {
        setData(partial)
        setNotice('Only the main material counted toward impact until the database is updated.')
      }
      // tersimpan di proyek katalog: samakan dengan yang akan terbaca lagi dari database
      if (template !== p.template_id)
        setData((d) => ({
          ...d,
          projects: d.projects.map((x) => (x.id === p.id ? { ...x, template_id: template } : x)),
        }))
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
