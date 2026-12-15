// Membuat gambar kartu galeri (public/recipes/<id>.webp) dari model 3D tiap resep.
// Jalankan dev server dulu (npm run dev), lalu: node scripts/render-thumbnails.mjs [id ...]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.env.URL || 'http://localhost:3000'
const only = process.argv.slice(2)
mkdirSync('public/recipes', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
await page.goto(base + '/#workshop/planter')
await page.waitForFunction(() => window.__reform && window.__recipes, null, { timeout: 60000 })
const ids = await page.evaluate(() => window.__recipes.map((r) => r.id))
for (const id of ids) {
  if (only.length && !only.includes(id)) continue
  const url = await page.evaluate((id) => {
    const e = window.__reform
    const r = window.__recipes.find((x) => x.id === id)
    e.load(r)
    // tanpa menunggu frame: pemutar langkah di halaman bisa menimpa posisi timeline
    e.seek(r.steps.length, 1)
    return e.portrait(640)
  }, id)
  writeFileSync('public/recipes/' + id + '.webp', Buffer.from(url.split(',')[1], 'base64'))
  console.log('ok', id)
}
await browser.close()
