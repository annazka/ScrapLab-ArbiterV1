import { useState } from 'react'
import { Hammer, HandHeart, Recycle } from 'lucide-react'
import { templateOf, usedBy } from '@/lib/catalog'
import { money, type Store } from '@/lib/store'
import { Heading, Photo } from './ui'
import { weight, Metric } from './account'

const colors = ['#0a5138', '#bfdf55', '#fa7616', '#5d8fb5', '#c9a227', '#8a5a9e', '#b7c2b9']
export default function Impact({ s }: { s: Store }) {
  const [days, set] = useState(0)
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() + 1 - days)
  const entries = s.data.projects.filter((p) => !days || new Date(p.created_at) >= since)
  const total = (key: 'weight' | 'revenue' | 'savings') =>
    entries.reduce((n, p) => n + Number(p[key]), 0)
  const grams = total('weight')
  // berat per jenis bahan, dari semua bahan yang dipakai tiap proyek
  const byKind = new Map<string, number>()
  for (const p of entries)
    for (const u of usedBy(p)) byKind.set(u.kind, (byKind.get(u.kind) ?? 0) + u.weight)
  const chart = [...byKind]
    .sort((a, b) => b[1] - a[1])
    .map(([material, grams], i) => ({ material, grams, color: colors[Math.min(i, colors.length - 1)] }))
  const slices = chart.map((c, i) => {
    const from = chart.slice(0, i).reduce((n, p) => n + p.grams, 0)
    return c.color + ' ' + (from * 100) / grams + '% ' + ((from + c.grams) * 100) / grams + '%'
  })
  const months = new Map<string, number>()
  const byMonth = (date: Date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
  const now = new Date()
  for (let i = 2; i >= 0; i--) months.set(byMonth(new Date(now.getFullYear(), now.getMonth() - i, 1)), 0)
  for (const entry of entries) {
    const key = byMonth(new Date(entry.created_at))
    months.set(key, (months.get(key) || 0) + entry.weight)
  }
  const bars = Array.from(months).sort(([a], [b]) => a.localeCompare(b))
  const max = Math.max(100, ...months.values())
  return (
    <>
      <div className="between">
        <Heading>My impact</Heading>
        <select aria-label="Impact period" value={days} onChange={(e) => set(+e.target.value)}>
          <option value={0}>All time</option>
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={365}>Last year</option>
        </select>
      </div>
      <div className="stats">
        <Metric icon={Recycle} label="Waste reused" value={weight(grams)} />
        <Metric icon={Hammer} label="Projects completed" value={entries.length} />
        <Metric
          icon={HandHeart}
          label="Donated"
          value={entries.filter((p) => p.outcome === 'Donated').length}
        />
      </div>
      <div className="charts">
        <section className="outlineBox">
          <h2>Waste reused by month</h2>
          <div className="bars">
            {bars.map(([date, value]) => (
              <div key={date}>
                <div className="bar" style={{ height: (100 * value) / max + '%' }}>
                  <b className={value / max < 0.24 ? 'outside' : ''}>{weight(value)}</b>
                </div>
                <time dateTime={date}>
                  {new Date(date + '-01T12:00:00').toLocaleDateString('en-US', {
                    month: 'short',
                    year: date.startsWith(String(now.getFullYear())) ? undefined : '2-digit',
                  })}
                </time>
              </div>
            ))}
          </div>
        </section>
        <section className="outlineBox">
          <h2>Materials reused</h2>
          <div className="breakdown">
            <div
              className="donut"
              style={{ background: grams ? 'conic-gradient(' + slices.join(',') + ')' : 'var(--sage)' }}
            >
              <strong>{weight(grams)}</strong>
            </div>
            <div>
              {chart.map((c) => (
                <div key={c.material}>
                  <i style={{ background: c.color }} />
                  {c.material}
                  <b>{weight(c.grams)}</b>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <h2 className="my-5">Completed projects</h2>
      {entries.length ? (
        <div className="outlineBox completed">
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Material</th>
                <th>Weight</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div>
                      <Photo s={s} src={p.photo || templateOf(p.template_id).image || '/studio/' + p.template_id + '.webp'} alt="" />
                      {templateOf(p.template_id).name}
                    </div>
                  </td>
                  <td>{[...new Set(usedBy(p).map((u) => u.kind))].join(', ')}</td>
                  <td>{weight(p.weight)}</td>
                  <td>
                    <span className={p.outcome === 'Donated' ? 'donated' : ''}>
                      {p.outcome === 'Keep' ? 'Kept' : p.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <h3>No completed projects in this period</h3>
        </div>
      )}
      <p className="mt-4">
        Confirmed sales · {money(total('revenue'))} &nbsp; Estimated savings · {money(total('savings'))}
      </p>
      <p className="muted mt-2">Only confirmed handoffs count as sales or donations.</p>
    </>
  )
}
