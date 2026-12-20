// Membuat gambar kartu galeri (public/recipes/<mode>/<id>.webp) dari model 3D tiap resep.
// Jalankan dev server dulu (npm run dev), lalu: node scripts/render-thumbnails.mjs [--view=real|clay] [id ...]
// Bawaan hanya clay: gambar 'real' berisi foto buatan AI dan akan tertimpa kalau memakai --view=real.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.env.URL || 'http://localhost:3000'
const args = process.argv.slice(2)
const only = args.filter((a) => !a.startsWith('--'))
const pick = args.find((a) => a.startsWith('--view='))?.slice(7)
const out = process.env.OUT || 'public/recipes'
const views = [pick || 'clay']
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
await page.goto(base + '/#workshop/pot_gantung_botol')
await page.waitForFunction(() => window.__reform && window.__recipes, null, { timeout: 60000 })
const ids = await page.evaluate(() => window.__recipes.map((r) => r.id))
for (const v of views) mkdirSync(out + '/' + v, { recursive: true })
for (const id of ids) {
  if (only.length && !only.includes(id)) continue
  for (const v of views) {
    const url = await page.evaluate(
      ([id, v]) => {
        const e = window.__reform
        const r = window.__recipes.find((x) => x.id === id)
        e.load(r)
        // tanpa menunggu frame: pemutar langkah di halaman bisa menimpa posisi timeline
        e.seek(r.steps.length, 1)
        return e.portrait(640, v)
      },
      [id, v],
    )
    writeFileSync(out + '/' + v + '/' + id + '.webp', Buffer.from(url.split(',')[1], 'base64'))
  }
  console.log('ok', id)
}
await browser.close()
