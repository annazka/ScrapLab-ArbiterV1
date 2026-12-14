import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { catalog } from '@/lib/catalog'
import { money, type Store } from '@/lib/store'
import { Cta } from './ui'
export default function Impact({ s }: { s: Store }) {
  const [days, set] = useState(0)
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() + 1 - days)
  const entries = s.data.projects.filter((p) => !days || new Date(p.created_at) >= since)
  const total = (key: 'weight' | 'revenue' | 'savings') =>
    entries.reduce((n, p) => n + Number(p[key]), 0)
  const chart = catalog.map((r) => ({
    material: r.kind,
    grams: entries.reduce((n, p) => n + (p.template_id === r.id ? p.weight : 0), 0),
  }))
  return (
    <>
      <div className="between">
        <h1>My impact</h1>
        <select aria-label="Impact period" value={days} onChange={(e) => set(+e.target.value)}>
          <option value={0}>All time</option>
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>
      <p className="intro">
        Based on your confirmed project weights. A listing counts as sold or donated after you confirm
        the handoff.
      </p>
      <div className="stats">
        {[
          [total('weight').toLocaleString() + ' g', 'Waste reused'],
          [entries.length, 'Completed projects'],
          [money(total('revenue')), 'Confirmed sales'],
          [money(total('savings')), 'Estimated savings'],
        ].map(([v, l]) => (
          <div key={l}>
            <strong>{v}</strong>
            {l}
          </div>
        ))}
      </div>
      {!entries.length ? (
        <div className="empty">
          <h2>No projects in this period</h2>
          <Cta href="discover">Explore projects</Cta>
        </div>
      ) : (
        <section className="panel">
          <h2>Materials reused</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height={275}>
              <BarChart data={chart} margin={{ top: 20, right: 10, bottom: 15, left: 0 }}>
                <XAxis dataKey="material" fontSize={13} />
                <YAxis width={44} fontSize={12} />
                <CartesianGrid vertical={false} />
                <Tooltip cursor={{ fill: '#e7ebdf' }} />
                <Bar maxBarSize={84} dataKey="grams" fill="#234D38" radius={[7, 7, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="between">
            {['Keep', 'Sold', 'Donated'].map((o) => (
              <span key={o}>
                {o === 'Keep' ? 'Kept' : o} · {entries.filter((p) => p.outcome === o).length}
              </span>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
