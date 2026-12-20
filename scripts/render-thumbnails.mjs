// Membuat gambar kartu galeri (public/recipes/<mode>/<id>.webp) dari model 3D tiap resep.
// --steps: gambar kecil tiap langkah (public/recipes/steps/<mode>/<id>-<n>.webp), dua gaya sekaligus,
//          plus gambar Clay untuk Bottle planter (public/studio/*-clay.webp).
// Jalankan dev server dulu (npm run dev), lalu: node scripts/render-thumbnails.mjs [--view=real|clay] [id ...]
// Bawaan hanya clay: gambar 'real' berisi foto buatan AI dan akan tertimpa kalau memakai --view=real.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.env.URL || 'http://localhost:3000'
const args = process.argv.slice(2)
const only = args.filter((a) => !a.startsWith('--'))
const pick = args.find((a) => a.startsWith('--view='))?.slice(7)
const out = process.env.OUT || 'public/recipes'
const steps = args.includes('--steps')
const views = pick ? [pick] : steps ? ['real', 'clay'] : ['clay']
const browser = await chromium.launch()
// Workshop hanya untuk anggota: pakai akun tiruan, tidak menyentuh database asli
const context = await browser.newContext()
await context.route('**/api/config', (r) =>
  r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: false } }),
)
await context.route('https://example.supabase.co/**', (r) => r.fulfill({ json: [] }))
await context.addInitScript(() => {
  const user = { id: '12345678-0000-0000-0000-000000000001', email: 'maker@example.org' }
  const expires_at = Math.floor(Date.now() / 1000) + 36000
  const session = { access_token: 'test', refresh_token: 'test', expires_at, user }
  localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
})
const page = await context.newPage()
await page.setViewportSize({ width: 900, height: 700 })
await page.goto(base + '/#workshop/pot_gantung_botol')
await page.waitForFunction(() => window.__reform && window.__recipes, null, { timeout: 60000 })
const ids = await page.evaluate(() => window.__recipes.map((r) => r.id))
const save = (path, url) => writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'))
for (const v of views) mkdirSync(out + (steps ? '/steps/' : '/') + v, { recursive: true })
for (const id of ids) {
  if (only.length && !only.includes(id)) continue
  if (steps) {
    const shots = await page.evaluate(
      ([id, views]) => {
        const e = window.__reform
        const r = window.__recipes.find((x) => x.id === id)
        e.load(r)
        return r.steps.flatMap((_, k) =>
          views.map((v) => {
            // sedikit sebelum akhir: tepat di batas, langkah berikutnya sudah mulai
            e.seek(k, 0.97)
            return [v + '/' + id + '-' + (k + 1), e.portrait(344, v, 200)]
          }),
        )
      },
      [id, views],
    )
    for (const [name, url] of shots) save(out + '/steps/' + name + '.webp', url)
    console.log('ok', id, shots.length)
    continue
  }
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
    save(out + '/' + v + '/' + id + '.webp', url)
  }
  console.log('ok', id)
}
// Bottle planter punya viewer sendiri: gambar Clay-nya diambil langsung dari layar tutorialnya
if (steps && !only.length) {
  const p = await context.newPage()
  await p.setViewportSize({ width: 1280, height: 900 })
  await p.goto(base + '/#workshop/planter')
  await p.getByRole('button', { name: 'Clay' }).click()
  const slider = p.getByLabel('Tutorial position')
  const shoot = async (name, w, h) => {
    await p.addStyleTag({
      content: `.r3-view { position: fixed !important; inset: 0 auto auto 0; z-index: 99; border-radius: 0 !important;
        width: ${w * 2}px !important; height: ${h * 2}px !important; max-width: none }
        .r3-view > :not(canvas.canvas), nextjs-portal { opacity: 0 !important }`,
    })
    await p.waitForTimeout(400)
    const png = await p.screenshot({ clip: { x: 0, y: 0, width: w * 2, height: h * 2 } })
    const url = await p.evaluate(
      async ([src, w, h]) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + src
        await img.decode()
        const c = document.createElement('canvas')
        Object.assign(c, { width: w, height: h })
        c.getContext('2d').drawImage(img, 0, 0, w, h)
        return c.toDataURL('image/webp', 0.9)
      },
      [png.toString('base64'), w, h],
    )
    save('public/studio/' + name + '.webp', url)
  }
  for (let n = 1; n <= 6; n++) {
    await slider.fill(String(n * 3 - 0.05))
    await shoot('step-' + n + '-clay', 344, 200)
  }
  // kartu galeri persegi: modelnya didekatkan supaya sebesar kartu lain
  await p.getByLabel('Zoom in').evaluate((b) => b.click())
  await shoot('planter-clay', 440, 440)
  console.log('ok planter')
}
await browser.close()
