// Membuat gambar kartu galeri (public/recipes/<id>.webp) dari model 3D tiap resep, gaya sketch,
// lalu memilih warna cutting mat per kartu (src/lib/reform/card-mats.json) yang tidak senada dengan bendanya.
// Jalankan dev server dulu (npm run dev), lalu: node scripts/render-thumbnails.mjs [id ...]
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = process.env.URL || 'http://localhost:3000'
const only = process.argv.slice(2)
const MATS_FILE = 'src/lib/reform/card-mats.json'
// harus sama dengan MATS di src/lib/reform/card.ts (urutan = urutan giliran untuk benda netral)
const HUES = { green: 150, blue: 210, red: 5 }
mkdirSync('public/recipes', { recursive: true })
const mats = existsSync(MATS_FILE) ? JSON.parse(readFileSync(MATS_FILE, 'utf8')) : {}
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
await page.goto(base + '/#workshop/pot_gantung_botol')
await page.waitForFunction(() => window.__reform && window.__recipes, null, { timeout: 60000 })
const ids = await page.evaluate(() => window.__recipes.map((r) => r.id))
let turn = 0
for (const id of ids) {
  if (only.length && !only.includes(id)) continue
  const url = await page.evaluate((id) => {
    const e = window.__reform
    const r = window.__recipes.find((x) => x.id === id)
    e.load(r)
    // tanpa menunggu frame: pemutar langkah di halaman bisa menimpa posisi timeline
    e.seek(r.steps.length, 1)
    return e.portrait(640, 'sketch')
  }, id)
  // seberapa banyak warna benda yang mirip tiap warna mat (piksel jenuh, berbobot saturasi)
  const clash = await page.evaluate(
    async ([url, hues]) => {
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = c.height = 96
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0, 96, 96)
      const d = g.getImageData(0, 0, 96, 96).data
      const out = Object.fromEntries(Object.keys(hues).map((k) => [k, 0]))
      let n = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue
        n++
        const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2
        if (mx === mn || l < 0.12 || l > 0.92) continue
        const s = (mx - mn) / (1 - Math.abs(2 * l - 1))
        if (s < 0.15) continue
        let h = mx === r ? (gg - b) / (mx - mn) : mx === gg ? 2 + (b - r) / (mx - mn) : 4 + (r - gg) / (mx - mn)
        h = (h * 60 + 360) % 360
        for (const [k, hh] of Object.entries(hues)) {
          const dd = Math.min(Math.abs(h - hh), 360 - Math.abs(h - hh))
          out[k] += s * Math.max(0, 1 - dd / 55)
        }
      }
      for (const k in out) out[k] /= Math.max(1, n)
      return out
    },
    [url, HUES],
  )
  // pilih yang paling tidak bentrok; kalau seri, bergiliran supaya kartu berdampingan beda warna
  const low = Math.min(...Object.values(clash))
  const ok = Object.keys(HUES).filter((k) => clash[k] <= low + 0.02)
  mats[id] = ok[turn % ok.length]
  turn++
  writeFileSync('public/recipes/' + id + '.webp', Buffer.from(url.split(',')[1], 'base64'))
  // mode Blender (clay) dan Real: dengan latar bawaannya sendiri
  for (const v of ['clay', 'real']) {
    const u = await page.evaluate(([id, v]) => {
      const e = window.__reform
      const r = window.__recipes.find((x) => x.id === id)
      e.seek(r.steps.length, 1)
      return e.portrait(640, v, true)
    }, [id, v])
    mkdirSync('public/recipes/' + v, { recursive: true })
    writeFileSync(`public/recipes/${v}/${id}.webp`, Buffer.from(u.split(',')[1], 'base64'))
  }
  console.log('ok', id, mats[id])
}
writeFileSync(MATS_FILE, JSON.stringify(Object.fromEntries(Object.entries(mats).sort()), null, 2) + '\n')
await browser.close()
