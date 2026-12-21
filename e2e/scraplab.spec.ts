import { test, expect, type Page } from '@playwright/test'
import { catalog } from '../src/lib/catalog'
import { RECIPE_FOR, recipeById } from '../src/lib/reform'

async function account(page: Page, { old = false, builds }: { old?: boolean; builds?: object } = {}) {
  const materials = new Map<string, Record<string, unknown>>()
  const projects: object[] = []
  await page.route('**/api/config', (r) =>
    r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: false } }),
  )
  await page.addInitScript(() =>
    localStorage.setItem(
      'sb-example-auth-token',
      JSON.stringify({
        access_token: 'test',
        refresh_token: 'test',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '12345678-0000-0000-0000-000000000001', email: 'maker@example.org' },
      }),
    ),
  )
  await page.route('https://example.supabase.co/**', (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname
    if (path.endsWith('/auth/v1/user'))
      return r.fulfill({
        json: {
          id: '12345678-0000-0000-0000-000000000001',
          email: 'maker@example.org',
          user_metadata: req.postDataJSON()?.data ?? { builds },
        },
      })
    if (path.includes('/storage/')) return r.fulfill({ json: { signedURL: '/test' } })
    if (path.endsWith('/materials')) {
      if (req.method() === 'POST') for (const item of req.postDataJSON()) materials.set(item.id, item)
      return r.fulfill({ json: [...materials.values()] })
    }
    // database before the all-materials migration
    if (old && path.endsWith('/finish_project_materials'))
      return r.fulfill({
        status: 404,
        json: { code: 'PGRST202', message: 'Could not find the function' },
      })
    if (path.endsWith('/finish_project_materials')) {
      const p = req.postDataJSON()
      const rows = p.used.map((u: { material_id: string; quantity: number; weight: number }) => {
        const m = materials.get(u.material_id)!
        m.quantity = Number(m.quantity) - u.quantity
        return { ...u, kind: m.category }
      })
      projects.push({
        id: p.pid,
        template_id: p.template,
        created_at: new Date().toISOString(),
        outcome: p.choice,
        savings: p.saved,
        revenue: 0,
        photo: p.picture,
        project_materials: rows,
        impact_records: { weight: rows.reduce((n: number, r: { weight: number }) => n + r.weight, 0) },
      })
    }
    if (path.endsWith('/finish_project')) {
      const p = req.postDataJSON()
      const m = materials.get(p.material)!
      m.quantity = Number(m.quantity) - 1
      projects.push({
        id: p.pid,
        template_id: p.template,
        created_at: new Date().toISOString(),
        outcome: p.choice,
        savings: p.saved,
        revenue: 0,
        photo: p.picture,
        project_materials: { material_id: p.material },
        impact_records: { weight: p.grams },
      })
    }
    return r.fulfill({ json: path.endsWith('/projects') ? projects : [] })
  })
}

test('the landing photo and all four stages fit at common screen sizes', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#how a')).toHaveCount(4)
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.heroArt img')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#how')).toBeInViewport({ ratio: 1 })
  }
})

test('landing, mobile menu and interactive preview', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Build a Better/ })).toBeVisible()
  await page.getByText('View in 3D').click()
  await expect(page.locator('canvas.canvas').first()).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'Close 3D view' }).click()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  }
  await page.getByRole('button', { name: 'Navigation' }).click()
  await page.locator('#homeNav').getByText('Market', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
})
for (const r of catalog)
  test(r.id + ' inventory to completion and impact', async ({ page }) => {
    // alur penuh dengan WebGL software di CI: lebih lama dari batas bawaan
    test.setTimeout(120000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    if (r.id === 'organizer') await page.setViewportSize({ width: 390, height: 844 })
    // the holder runs against a database that has not been updated yet
    await account(page, { old: r.id === 'holder' })
    await page.goto('/#scanner')
    await page.getByText('Add without a photo').click()
    await page.getByLabel('Name', { exact: true }).fill('My ' + r.kind)
    await page.getByLabel('Type').selectOption(r.kind)
    await page.getByLabel('Weight (g)').fill('200')
    await page.getByRole('button', { name: /^Save/ }).click()
    await page.getByLabel('Select My ' + r.kind).check()
    // satu menu saja per ukuran layar, dan semuanya membawa bahan yang dipilih
    const phone = r.id === 'organizer'
    await expect(page.locator('.mobileNav')).toBeVisible({ visible: phone })
    for (const menu of ['.mobileNav', '.mobileDrawerNav'])
      await expect(page.locator(menu + ' a', { hasText: 'Discover' })).toHaveAttribute(
        'href',
        /^#discover\/.+/,
      )
    if (phone) await page.getByRole('button', { name: 'Workspace navigation' }).click()
    await expect(page.locator('.mobileDrawerNav')).toBeVisible({ visible: phone })
    const discover = page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Discover' })
    await expect(discover).toHaveAttribute('href', /^#discover\/.+/)
    await discover.click()
    await expect(page.locator('.rail a[aria-label=Discover]')).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.stage0 button[aria-pressed=true]')).toContainText('My ' + r.kind)
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByText('Find my projects').click()
    const guide = page.locator('.matches a[href="#workshop/' + r.id + '"]')
    await guide.evaluate((el) => {
      const group = el.closest('details')
      if (group) group.open = true
    })
    await guide.click()
    await expect(page.locator('canvas.canvas').first()).toBeVisible({ timeout: 20000 })
    await page.getByLabel('Playback speed').selectOption('2')
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.getByRole('button', { name: 'Reset camera' }).click()
    const steps = r.id === 'planter' ? 6 : recipeById(RECIPE_FOR[r.id])!.steps.length
    for (let i = 1; i < steps; i++) {
      await page.getByRole('button', { name: 'Next step', exact: true }).click()
      await expect(page.getByText('Step ' + (i + 1) + ' of ' + steps)).toBeVisible()
    }
    await page.getByRole('button', { name: 'Next step', exact: true }).click()
    await page.getByRole('button', { name: 'Mark as completed' }).click()
    await page.getByLabel('Actual weight reused').fill('38')
    await page.getByLabel('I confirm').check()
    if (r.id === 'planter') {
      await page.locator('dialog input[type=file]').first().setInputFiles('public/planter.webp')
      await expect(page.locator('dialog img')).toBeVisible()
      await page.getByLabel('What will you do').selectOption('Sell')
    }
    await page.getByText('Record project').click()
    if (r.id === 'planter') {
      await page.getByLabel('Price ($)').fill('4.50')
      await page.getByLabel('Description').fill('Pothos planter')
      await page.getByLabel('Seller name').fill('Maker')
      await page.getByLabel('Town or area').fill('Jakarta')
      await page.getByText('Publish listing').click()
      await expect(page.locator('.listing')).toHaveCount(1)
      await page.locator('.listing .icon').click()
      await page.getByText('Saved', { exact: true }).click()
      await expect(page.locator('.listing')).toHaveCount(1)
      await page.getByRole('button', { name: 'Account menu' }).click()
      await page.locator('.profile').getByText('My Projects').click()
      await page.getByText('Confirm handoff').click()
      await page.getByLabel('Payment received').fill('4')
      await page.getByText('Confirm transfer').click()
      await expect(page.getByText(/Sold/)).toBeVisible()
      await page.locator('.desktopNav').getByText('Impact').click()
    }
    await expect(page.locator('.stats')).toContainText('38 g')
    await page.reload()
    await expect(page.locator('.stats')).toContainText('38 g')
    await page.goto('/#materials')
    await expect(page.getByText(/Used up/)).toBeVisible()
    expect(errors).toEqual([])
  })
test('unauthenticated AI is unavailable and server fails closed', async ({ request }) => {
  const result = await request.post('/api/ai', { data: { request: { task: 'scan' } } })
  expect([401, 503]).toContain(result.status())
  const cfg = await (await request.get('/api/config')).json()
  expect(Object.keys(cfg).sort()).toEqual(['ai', 'key', 'url'])
  expect(cfg.key === '' || cfg.key.startsWith('sb_publishable_')).toBeTruthy()
})
test('text instructions stay usable without WebGL', async ({ browser }) => {
  const page = await browser.newPage()
  await account(page)
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (context: string, ...args: unknown[]) {
        return context.startsWith('webgl') ? null : Reflect.apply(original, this, [context, ...args])
      },
    })
  })
  await page.goto('/#workshop/holder')
  await expect(page.getByText('WebGL unavailable.', { exact: false })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'Next step', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Glue the tins to the base' })).toBeVisible()
  await page.close()
})
test('edit inventory and save a community request', async ({ page }) => {
  await account(page)
  await page.goto('/#scanner')
  await page.getByText('Add without a photo').click()
  await page.getByLabel('Name', { exact: true }).fill('Raw cardboard')
  await page.getByLabel('Type').selectOption('Cardboard')
  await page.getByLabel('Weight (g)').fill('204')
  await page.getByRole('button', { name: 'Save to inventory' }).click()
  await page.getByLabel('Edit Raw cardboard').click()
  await page.getByLabel('Material name').fill('Shipping box')
  await page.getByText('Save changes').click()
  await expect(page.getByText('Shipping box')).toBeVisible()
  await page.getByRole('link', { name: 'Market', exact: true }).click()
  await page.getByRole('link', { name: 'Requests', exact: true }).click()
  await page.getByText('New request').click()
  await page.getByLabel('Product').fill('Tray')
  await page.getByLabel('Preferred material').selectOption('Cardboard')
  await page.getByLabel('Details').fill('For my tools')
  await page.getByLabel('Budget').fill('5')
  await page.getByLabel('Your display name').fill('Maker')
  await page.getByText('Post request').click()
  await expect(page.getByText('In your inventory')).toBeVisible()
})

/** Unggah foto di halaman scan dan pakai seluruhnya, tanpa dipotong. */
async function upload(page: Page, file: string) {
  await page.locator('aside input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: 'Scan whole photo' }).click()
}

test('a photo is cropped first, keeps its proportions and stays in the same frame', async ({ page }) => {
  test.slow()
  await page.setViewportSize({ width: 1366, height: 680 })
  await account(page)
  await page.goto('/#scanner')
  const frame = async () => (await page.locator('.scanFrame').boundingBox())!
  const first = await frame()
  await page.locator('aside input[type=file]').setInputFiles('public/bottle.webp')
  const shown = page.getByAltText('Photo to crop')
  await expect(page.getByRole('button', { name: 'Top left corner' })).toBeVisible()
  expect(await frame()).toEqual(first)
  const [natural, box] = [
    await shown.evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight),
    (await shown.boundingBox())!,
  ]
  expect(Math.abs(box.width / box.height / natural - 1)).toBeLessThan(0.02)
  // tarik sudut kiri atas ke dalam, lalu geser sisi kanan dengan papan ketik
  const corner = (await page.getByRole('button', { name: 'Top left corner' }).boundingBox())!
  await page.mouse.move(corner.x + 22, corner.y + 22)
  await page.mouse.down()
  await page.mouse.move(corner.x + 22 + box.width * 0.2, corner.y + 22 + box.height * 0.1, { steps: 4 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Bottom right corner' }).press('Shift+ArrowLeft')
  await page.getByRole('button', { name: 'Crop and scan' }).click()
  // selama dibaca: animasinya tampil, dan bingkainya tidak bergeser
  await expect(page.locator('.scanBeam')).toBeVisible()
  expect(await frame()).toEqual(first)
  const photo = page.locator('.spotPhoto')
  const cropped = await photo.evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight)
  expect(Math.abs(cropped / ((natural * 0.7) / 0.9) - 1)).toBeLessThan(0.02)
  const style = await photo.getAttribute('style')
  await expect(page.locator('h1')).toHaveText('Picture 1, item 1 of 1', { timeout: 60000 })
  expect(await frame()).toEqual(first)
  // satu benda di foto: fotonya tetap persis di tempatnya
  expect(await photo.getAttribute('style')).toBe(style)
})

test('a photo fills in every detail and each photo adds a material', async ({ page }) => {
  test.slow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await account(page)
  await page.goto('/#scanner')
  const heading = (n: number) =>
    page.getByRole('heading', { name: `Picture ${n}, item 1 of 1`, exact: true })
  await upload(page, 'public/bottle.webp')
  // dikenali di perangkat: semua isian langsung terisi tanpa ditanya
  await expect(heading(1)).toBeVisible({ timeout: 60000 })
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Plastic bottle')
  await expect(page.getByLabel('Type')).toHaveValue('Plastic bottle')
  const weight = page.getByLabel('Weight (g)'),
    height = page.getByLabel('Height')
  expect(+(await weight.inputValue())).toBeGreaterThan(5)
  expect(+(await weight.inputValue())).toBeLessThan(80)
  // satu sisi yang diketik menggeser sisi lainnya, dan beratnya ikut dihitung ulang
  const guess = [await page.getByLabel('Diameter').inputValue(), await height.inputValue()].map(Number)
  await page.getByLabel('Diameter').fill('20')
  expect(Math.abs(+(await height.inputValue()) - (20 * guess[1]) / guess[0])).toBeLessThan(0.2)
  expect(+(await weight.inputValue())).toBeGreaterThan(100)
  await page.getByLabel('Diameter').fill('7')
  await height.fill('24')
  await weight.fill('30')
  // berat yang sudah diketik tidak ditimpa lagi
  await height.fill('25')
  await height.fill('24')
  await expect(weight).toHaveValue('30')
  await page.getByLabel('Name', { exact: true }).fill('Water bottle')
  await expect(page.locator('.r3-morph figcaption')).toContainText('7 × 7 × 24 cm')
  await expect(page.getByRole('button', { name: 'Replay photo to 3D' })).toBeVisible()

  await page.getByRole('button', { name: 'Add picture' }).click()
  await upload(page, 'public/cardboard.webp')
  await expect(heading(2)).toBeVisible({ timeout: 60000 })
  await expect(page.getByLabel('Type')).toHaveValue('Cardboard')
  await page.getByLabel('Length').fill('30')
  await page.getByLabel('Width').fill('20')
  await page.getByLabel('Height').fill('12')
  await expect(page.locator('.r3-morph figcaption')).toContainText('Cardboard · 30 × 20 × 12 cm')
  await page.getByLabel('Name', { exact: true }).fill('Shoe box')
  await page.getByRole('button', { name: /^Picture 1/ }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Water bottle')
  await expect(page.getByLabel('Diameter')).toHaveValue('7')
  await page.getByRole('button', { name: 'Save to inventory' }).click()
  await expect(page.getByRole('heading', { name: 'Shoe box' })).toBeVisible()
  await page.goto('/#workshop/planter')
  await expect(page.getByText('sized to your 7 × 7 × 24 cm')).toBeVisible({ timeout: 20000 })
  expect(errors).toEqual([])
})

/** Angka ukuran dan tombol di panel 3D: semuanya di dalam panel dan tidak saling menutupi. */
const clashes = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect()
    const panel = box(document.querySelector('.r3-morph')!)
    const tags = [...document.querySelectorAll('.r3-morph [data-side], .r3-morph [data-block]')]
    const bad: string[] = []
    tags.forEach((e, i) => {
      const a = box(e)
      if (a.left < panel.left || a.right > panel.right || a.top < panel.top || a.bottom > panel.bottom)
        bad.push(e.className + ' leaves the panel')
      for (const f of tags.slice(i + 1)) {
        const b = box(f)
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
          bad.push(e.className + ' covers ' + f.className)
      }
    })
    return bad
  })

test('items are picked on the photo, pictures have tabs, and size lines follow the 3D model', async ({
  page,
}) => {
  test.slow()
  await page.setViewportSize({ width: 1366, height: 680 })
  await account(page)
  await page.goto('/#scanner')
  await upload(page, 'e2e/fixtures/materials.webp')
  // foto berisi beberapa benda: pilih dulu mana yang dimasukkan
  const found = page.getByRole('dialog', { name: '3 items found in this photo' })
  await expect(found).toBeVisible({ timeout: 90000 })
  await expect(found.getByRole('checkbox')).toHaveCount(3)
  await found.getByRole('button', { name: 'Add 3 items' }).click()
  const title = page.locator('h1')
  await expect(title).toHaveText('Picture 1, item 1 of 3', { timeout: 90000 })
  const ruled = page.locator('.r3-morph[data-ruled]')
  const arrows = page.locator('.sizeLines .tips')
  const seen: string[] = []
  for (let n = 1; n <= 3; n++) {
    const item = page.getByRole('button', { name: new RegExp(`^Item ${n},`) })
    await item.click()
    await expect(item).toHaveAttribute('aria-pressed', 'true')
    await expect(title).toHaveText(`Picture 1, item ${n} of 3`)
    const kind = await page.getByLabel('Type').inputValue()
    seen.push(kind)
    await expect(page.locator('.r3-morph figcaption')).toContainText(kind)
    expect(+(await page.getByLabel('Weight (g)').inputValue())).toBeGreaterThan(0)
  }
  expect(seen.sort()).toEqual(['Cardboard', 'Plastic bottle', 'Tin can'])
  await expect(page.getByRole('button', { name: /^Item 4,/ })).toHaveCount(0)

  // barang terakhir pun bisa diputar, dan garis ukurannya ikut. Garis benda bulat selalu menghadap
  // kamera, jadi putaran ke samping dicek di kardus
  const model = (await page.locator('.r3-morph canvas').boundingBox())!
  const [x, y] = [model.x + model.width / 2, model.y + model.height / 2]
  for (const [item, dx, dy] of [
    [3, 0, 60],
    [1, 110, 0],
  ]) {
    await page.getByRole('button', { name: new RegExp(`^Item ${item},`) }).click()
    await expect(page.locator('h1')).toHaveText(`Picture 1, item ${item} of 3`)
    await expect(page.getByRole('button', { name: 'Replay photo to 3D' })).toBeEnabled({
      timeout: 30000,
    })
    await expect(ruled).toBeVisible()
    const before = await arrows.getAttribute('d')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 5 })
    await page.mouse.up()
    await expect(arrows).not.toHaveAttribute('d', before!)
    expect(await clashes(page)).toEqual([])
  }
  const before = await arrows.getAttribute('d')
  await page.locator('.r3-morph canvas').press('ArrowLeft')
  await expect(arrows).not.toHaveAttribute('d', before!)

  await page.getByRole('button', { name: /^Item 3,/ }).click()

  // foto kedua mendapat tab sendiri; geser fotonya untuk kembali
  await page.getByRole('button', { name: 'Add picture' }).click()
  await upload(page, 'public/tin.webp')
  await expect(title).toHaveText('Picture 2, item 1 of 1', { timeout: 90000 })
  const box = (await page.locator('.picView').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 150)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 155, { steps: 5 })
  await page.mouse.up()
  await expect(title).toHaveText('Picture 1, item 3 of 3')

  for (const [width, height] of [
    [1366, 680],
    [1920, 1080],
    [390, 844],
    [375, 740],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('button', { name: /^Save/ })).toBeInViewport({ ratio: 1 })
    const over = await page.evaluate(() => [
      document.documentElement.scrollHeight - innerHeight,
      document.documentElement.scrollWidth - innerWidth,
    ])
    expect(Math.max(...over), `${width}x${height}`).toBeLessThanOrEqual(1)
    await expect.poll(() => clashes(page), { message: `${width}x${height}` }).toEqual([])
  }
  await page.getByRole('button', { name: 'Remove item 3' }).click()
  await expect(title).toHaveText('Picture 1, item 2 of 2')
  await page.getByRole('button', { name: /^Picture 2/ }).click()
  await page.getByRole('button', { name: 'Remove item 1' }).click()
  await expect(page.getByRole('button', { name: /^Picture 2/ })).toHaveCount(0)
})

test('without the outline model the scanner still recognises one item', async ({ page }) => {
  await page.route('**/ai/outline.onnx', (r) => r.abort())
  await account(page)
  await page.goto('/#scanner')
  await upload(page, 'public/tin.webp')
  await expect(page.getByLabel('Type')).toHaveValue('Tin can', { timeout: 30000 })
})

test('a photo that cannot be recognised is asked about, never guessed', async ({ page }) => {
  await page.route('**/ai/objects.onnx', (r) => r.abort())
  await account(page)
  await page.goto('/#scanner')
  await upload(page, 'public/bottle.webp')
  const popup = page.getByRole('dialog', { name: 'No materials recognised' })
  await expect(popup).toBeVisible({ timeout: 60000 })
  await popup.getByRole('button', { name: 'Choose the material' }).click()
  await expect(page.getByRole('heading', { name: 'What is in this photo?' })).toBeVisible()
  await expect(page.locator('.scanNums')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tin can', exact: true }).click()
  // memilih jenis mengukur fotonya lagi; di mesin yang sibuk ini bisa lebih dari beberapa detik
  await expect(page.getByLabel('Type')).toHaveValue('Tin can', { timeout: 60000 })
  await expect(page.locator('.r3-morph canvas')).toBeVisible({ timeout: 20000 })
})

test('workshop gallery filters by search and material, then opens a project', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await account(page)
  await page.goto('/#workshop')
  await expect(page.getByRole('heading', { name: '3D Workshop' })).toBeVisible()
  const cards = page.locator('.lib > li')
  const all = await cards.count()
  expect(all).toBeGreaterThan(50)
  await page.getByLabel('Search projects').fill('lantern')
  await expect(cards.first()).toContainText(/lantern/i)
  await page.getByLabel('Search projects').fill('')
  await page.getByLabel('Material', { exact: true }).selectOption('Glass jar')
  const jars = await cards.count()
  expect(jars).toBeGreaterThan(0)
  expect(jars).toBeLessThan(all)
  await expect(page.getByText('3-tier hanging planter')).toHaveCount(0)
  await page.getByLabel('Material', { exact: true }).selectOption('All')
  await page.getByRole('heading', { name: 'Bird feeder', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('missing')
  await page.getByText('Preview guide').click()
  await expect(page).toHaveURL(/#workshop\/tempat_makan_burung$/)
  await expect(page.locator('.r3-view canvas.canvas')).toBeVisible({ timeout: 20000 })
  // gambar kartu memudar setelah model 3D siap; tutorial menunggu tap di layar 3D
  await expect(page.locator('.r3-poster')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByText('Tap to start the tutorial')).toBeVisible()
  await page.locator('.r3-view').click({ position: { x: 60, y: 200 } })
  await expect(page.getByText('Step 1 of 3')).toBeVisible({ timeout: 10000 })
  await page.getByRole('link', { name: 'Projects', exact: true }).click()
  await expect(page).toHaveURL(/#workshop$/)
  expect(errors).toEqual([])
})

test('empty market and mobile workspace drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await account(page)
  await page.goto('/#market')
  await expect(page.getByText('No listings yet')).toBeVisible()
  await expect(page.locator('.stores .tile')).toHaveCount(0)
  await page.getByRole('button', { name: 'Workspace navigation' }).click()
  await page.getByRole('navigation', { name: 'Workspace' }).getByText('Overview').click()
  await expect(page.locator('.stats')).toContainText('0 items')
  await expect(page.locator('.stats')).toContainText('0 g')
})
test('the single bottle guide resumes on this device and keeps the original guide available', async ({
  page,
}) => {
  await account(page)
  await page.goto('/#workshop/planter')
  await page.getByRole('button', { name: /Step 3: Attach the cords/ }).click()
  await expect(page.getByRole('heading', { name: 'Attach the cords' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Workspace' }).getByText('Overview').click()
  await page.getByText('Resume tutorial').click()
  await expect(page.getByText('Step 3 of 6')).toBeVisible()
  await page.goto('/#workshop')
  await expect(page.locator('.recentBuilds')).toContainText('Resume · Step 3 of 6')
  // a second guide keeps its own place
  await page.goto('/#workshop/kotak_tisu')
  await page.getByRole('button', { name: 'Next step', exact: true }).click()
  await expect(page.getByText(/^Step 2 of/)).toBeVisible()
  await page.goto('/#workshop')
  await expect(page.locator('.recentBuilds .building')).toHaveCount(2)
  // opening a guide again continues where it was left
  await page.goto('/#workshop/planter')
  await expect(page.getByText('Step 3 of 6')).toBeVisible()
  await page.goto('/#workshop')
  await page.getByRole('button', { name: /Remove Bottle planter/ }).click()
  await expect(page.locator('.recentBuilds .building')).toHaveCount(1)
  await page.goto('/#workshop/pot_gantung_botol')
  await expect(page.getByRole('heading', { name: '3-tier hanging planter' })).toBeVisible()
})

test('guide progress from another device appears after sign-in', async ({ page }) => {
  await account(page, { builds: { kotak_tisu: { index: 2, at: Date.now() } } })
  await page.goto('/#workshop')
  await expect(page.locator('.recentBuilds')).toContainText('Step 3 of')
})

test('empty scanner requires a real photo or manual entry', async ({ page }) => {
  await account(page)
  await page.goto('/#scanner')
  await expect(page.getByText('Open camera')).toBeVisible()
  await expect(page.locator('.spotlight, .scanNums')).toHaveCount(0)
})
test('private routes require an account', async ({ page }) => {
  for (const route of [
    'market',
    'scanner',
    'workshop/planter',
    'materials',
    'impact',
    'settings',
    'overview',
  ]) {
    await page.goto('/#' + route)
    await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
    await expect(page.locator('.studio')).toHaveCount(0)
  }
})
test('sign-in form switches modes and can reveal a password', async ({ page }) => {
  await page.goto('/#signin')
  await page.getByPlaceholder('Password').fill('example-only')
  await page.getByLabel('Show password').click()
  await expect(page.getByPlaceholder('Password')).toHaveAttribute('type', 'text')
  await page.getByText('Forgot password?').click()
  await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Account' }).getByText('Create account').click()
  await expect(page.getByPlaceholder('Password')).toHaveAttribute('type', 'password')
  await expect(page.getByText('Continue as guest')).toHaveCount(0)
})

test('tutorials fit one screen, show a picture per step and offer Clay for the bottle planter', async ({
  page,
}) => {
  await account(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  // langkah terpanjang di antara semua resep, dan panduan botol yang punya viewer sendiri
  for (const [id, n] of [
    ['organizer_campuran', 3],
    ['planter', 2],
  ] as const) {
    await page.goto('/#workshop/' + id)
    await page.getByRole('button', { name: new RegExp('^Step ' + n + ':') }).click()
    await expect(page.getByText('Step ' + n + ' of')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next step' })).toBeInViewport({ ratio: 1 })
    const over = await page.evaluate(() => {
      const guide = document.querySelector('.guide')!
      return [
        document.documentElement.scrollHeight - innerHeight,
        guide.scrollHeight - guide.clientHeight,
      ]
    })
    expect(Math.max(...over)).toBeLessThanOrEqual(1)
  }
  await page.getByRole('button', { name: 'Clay', exact: true }).click()
  await expect(page.locator('.stepStrip img').first()).toHaveAttribute('src', '/studio/step-1-clay.webp')
  await expect
    .poll(() =>
      page
        .locator('.stepStrip img')
        .evaluateAll((l) => l.every((i) => (i as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true)
})

test('tutorial controls never cover each other at any screen size', async ({ page }) => {
  await account(page)
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1280, 600],
    [1100, 500],
    [900, 600],
    [768, 1024],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    for (const id of ['pot_swasiram_botol', 'planter']) {
      await page.goto('/#workshop/' + id)
      await page.getByRole('button', { name: /^Step 2:/ }).click()
      await expect(page.locator('.playstrip')).toBeVisible()
      const hits = await page.evaluate(() => {
        const view = document.querySelector('.r3-view')!
        const frame = view.getBoundingClientRect()
        const parts = [...view.querySelectorAll('.r3-back, .r3-shade, .r3-zoom button, .playstrip')].map(
          (el) => [el.getAttribute('aria-label') || el.className, el.getBoundingClientRect()] as const,
        )
        return parts.flatMap(([a, r], i) => [
          ...(r.left < frame.left ||
          r.right > frame.right ||
          r.top < frame.top ||
          r.bottom > frame.bottom
            ? [a + ' outside']
            : []),
          ...parts
            .slice(i + 1)
            .filter(
              ([, s]) => r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom,
            )
            .map(([b]) => a + ' over ' + b),
        ])
      })
      expect(hits, `${id} at ${width}x${height}`).toEqual([])
    }
  }
})

test('tying a knot is shown movement by movement with its own caption', async ({ page }) => {
  await account(page)
  await page.goto('/#workshop/terarium_toples')
  await page.locator('.stepStrip button').nth(3).click()
  const caption = page.locator('.r3-caption')
  await expect(caption).toContainText('Bring both rope ends to the front', { timeout: 30000 })
  await expect(caption).toContainText('Cross the blue end over the orange end', { timeout: 15000 })
  // warna kata sama dengan warna ujung talinya
  await expect(caption.locator('.blue')).toHaveText('blue')
  await expect(caption.locator('.orange')).toHaveText('orange')
  await expect(page.locator('.guide')).toContainText('Fold each end into a loop')
})
test('Workshop shows personal projects first and matches available quantities', async ({ page }) => {
  await account(page)
  await page.goto('/#scanner')
  await page.getByText('Add without a photo').click()
  await page.getByLabel('Name', { exact: true }).fill('PET bottle')
  await page.getByLabel('Type').selectOption('Plastic bottle')
  await page.getByLabel('Weight (g)').fill('30')
  await page.getByRole('button', { name: 'Save to inventory' }).click()
  await page.getByText('open Workshop').click()
  await expect(page.locator('h1')).toHaveText('My projects')
  await expect(page.locator('.lib')).toContainText('Bottle planter')
  // the bottle planter also needs rope from the inventory
  await expect(
    page.locator('.lib [data-ready=false]').filter({ hasText: 'Bottle planter' }),
  ).toHaveCount(1)
  await expect(
    page.locator('.lib li[data-ready=false]').filter({ hasText: '3-tier hanging planter' }),
  ).toHaveCount(1)
  await page.locator('.lib').getByText('Bottle planter', { exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('1 of 1')
  await expect(page.getByRole('dialog')).toContainText('1 missing')
  await page.keyboard.press('Escape')
  await page.getByLabel('Only what I can make').check()
  await expect(page.locator('.lib')).not.toContainText('3-tier hanging planter')
  await page.getByLabel('Only what I can make').uncheck()
  await expect(page.locator('.lib')).toContainText('3-tier hanging planter')
})

test('Gemini saves a clean batch once and holds a mixed batch for review', async ({ page }) => {
  const writes: unknown[][] = []
  let uploads = 0
  await page.route('**/api/config', (r) =>
    r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: true } }),
  )
  await page.addInitScript(() =>
    localStorage.setItem(
      'sb-example-auth-token',
      JSON.stringify({
        access_token: 'test',
        refresh_token: 'test',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '12345678-0000-0000-0000-000000000001' },
      }),
    ),
  )
  await page.route('https://example.supabase.co/**', (r) => {
    const req = r.request()
    if (req.method() === 'POST' && req.url().includes('/rest/v1/materials'))
      writes.push(req.postDataJSON())
    if (req.method() === 'POST' && req.url().includes('/storage/v1/object/scrap-photos')) uploads++
    return r.fulfill({ json: req.url().includes('/storage/') ? { signedURL: '/test' } : [] })
  })
  const item = {
    name: 'Bottle',
    condition: 'Clean',
    reusable: true,
    weight: 30,
    quantity: 1,
    category: 'Plastic bottle',
    size: { length: 6, width: 6, height: 20, confidence: 'medium', basis: 'Label' },
    hazards: 'None',
    applications: 'Planter',
  }
  await page.route('**/api/ai', (r) =>
    r.fulfill({
      json: { items: [item, { ...item, name: 'Can', category: 'Tin can', reusable: !writes.length }] },
    }),
  )
  async function scan() {
    await page.goto('/#scanner')
    await expect(page.getByText('Save clean items automatically')).toBeVisible()
    await upload(page, 'e2e/fixtures/materials.webp')
  }
  await scan()
  await page.waitForURL('**/#materials')
  expect(writes[0]).toHaveLength(2)
  expect(uploads).toBe(1)
  await scan()
  await expect(page.getByRole('dialog', { name: '2 items found in this photo' })).toContainText(
    'Not safe to reuse',
  )
  await page.getByRole('button', { name: 'Add 2 items' }).click()
  await page.getByRole('button', { name: /^Item 2,/ }).click()
  await expect(page.getByText(/Do not reuse/)).toBeVisible()
  await expect(page.getByLabel('Include Can')).not.toBeChecked()
  expect(writes).toHaveLength(1)
})

for (const mode of ['signup', 'signin']) {
  test(mode + ' opens a Supabase email session', async ({ page }) => {
    const endpoint = mode === 'signup' ? 'signup' : 'token'
    let submitted = false
    await page.route('**/api/config', (r) =>
      r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: false } }),
    )
    await page.route('https://example.supabase.co/**', (r) => {
      if (
        r
          .request()
          .url()
          .includes('/auth/v1/' + endpoint)
      ) {
        submitted = r.request().postDataJSON().email === 'tester@example.org'
        return r.fulfill({
          json: {
            access_token: 'test',
            refresh_token: 'test',
            expires_in: 3600,
            token_type: 'bearer',
            user: { id: '12345678-0000-0000-0000-000000000001', email: 'tester@example.org' },
          },
        })
      }
      return r.fulfill({ json: [] })
    })
    await page.goto('/')
    await page
      .locator('.mast .actions')
      .getByText(mode === 'signup' ? 'Sign up' : 'Sign in')
      .click()
    await page.getByPlaceholder('you@example.com').fill('tester@example.org')
    await page.getByPlaceholder('Password').fill('test-password')
    await page.locator('form .hot').click()
    await expect(page.locator('.stats')).toBeVisible()
    expect(submitted).toBe(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: /tester/i })).toBeVisible()
  })
}

test('live camera captures a frame and releases the stream, upload stays available', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 240
    const ctx = canvas.getContext('2d')!
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          const stream = canvas.captureStream(10)
          const timer = setInterval(() => {
            if (!stream.active) {
              clearInterval(timer)
              document.body.dataset.released = 'yes'
              return
            }
            ctx.fillRect(0, 0, 320, 240)
          }, 80)
          return stream
        },
      },
    })
  })
  await account(page)
  await page.goto('/#scanner')
  await page.getByText('Open camera').click()
  await page.getByRole('button', { name: 'Take photo' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-released', 'yes')
  await page.getByRole('button', { name: 'Scan whole photo' }).click()
  await expect(page.locator('.spotPhoto')).toHaveAttribute('src', /^data:image\/jpeg/)
  // gambar kosong tidak dikenali: halaman bertanya dan bisa kembali ke kamera
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Try another photo' })
    .click({ timeout: 60000 })
  await expect(page.locator('aside').getByText('Upload photo')).toBeVisible()
})

test('landing guides lock at step two and continue after email login', async ({ page }) => {
  await page.route('**/api/config', (r) =>
    r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: false } }),
  )
  await page.route('https://example.supabase.co/**', (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/platform_impact'))
      return r.fulfill({ json: { total: 12, weight: 1500, transferred: 0, kept: 9 } })
    if (path.endsWith('/token'))
      return r.fulfill({
        json: {
          access_token: 'test',
          refresh_token: 'test',
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: '12345678-0000-0000-0000-000000000001', email: 'tester@example.org' },
        },
      })
    return r.fulfill({ json: [] })
  })
  await page.goto('/')
  await expect(page.locator('#our-impact dd')).toHaveText(['1.5 kg', '12', '9', '0'])
  const dialog = page.getByRole('dialog')
  for (const name of ['Desk organizer', 'Pencil cup', 'Bottle planter']) {
    await page.locator('#explore').getByText(name, { exact: true }).click()
    await expect(dialog).toContainText('Step 1 of')
    await dialog.getByText('Next step').click()
    await expect(dialog.locator('[inert]')).toHaveCSS('filter', /blur/)
    await expect(dialog.getByText('Sign in to continue')).toBeVisible()
    if (name !== 'Bottle planter') await page.keyboard.press('Escape')
  }
  await dialog.getByRole('link', { name: 'Sign in', exact: true }).click()
  await page.getByPlaceholder('you@example.com').fill('tester@example.org')
  await page.getByPlaceholder('Password').fill('test-password')
  await page.locator('form .hot').click()
  await expect(page.getByText('Step 2 of 6')).toBeVisible()
})
test('members can read the next step in the landing dialog', async ({ page }) => {
  await account(page)
  await page.goto('/#home')
  await expect(page.locator('.mast .login')).toHaveText('Overview')
  await page.locator('#explore').getByText('Bottle planter').click()
  await page.getByText('Next step').click()
  await expect(page.getByRole('dialog')).toContainText('Cut a window')
  await expect(page.locator('.guideGate')).toHaveCount(0)
})

test('illustrated preferences rerank projects and reset on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await account(page)
  await page.goto('/#discover')
  await page.getByText('Continue anyway').click()
  const tools = page.getByRole('group', { name: 'Available tools' })
  await tools.getByText('Select all').click()
  await expect(tools.getByRole('button', { name: 'Scissors' })).toHaveAttribute('aria-pressed', 'true')
  const next = () => page.getByRole('button', { name: 'Continue', exact: true }).click()
  await next()
  await page.getByText('Beginner', { exact: true }).click()
  await next()
  await page.getByText('Garden', { exact: true }).click()
  await next()
  await expect(page.locator('.matches')).toHaveCount(0)
  await page.getByText('30 min', { exact: true }).click()
  await page.getByText('Find my projects').click()
  await expect(page.locator('.matches article').first()).toContainText('Garden')
  await page.locator('.answers button').nth(3).click()
  await page.getByText('Storage', { exact: true }).click()
  await page.getByText('Update matches').click()
  await expect(page.locator('.matches article').first()).toContainText('Storage')
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(page.getByText('Step 1 of 5')).toBeVisible()
  await page.getByText('Continue anyway').click()
  await expect(page.locator('.stage1 [aria-pressed=true]')).toHaveCount(0)
  await page.goto('/#workshop')
  await page.getByRole('button', { name: /Saved guides/ }).click()
  await expect(page.locator('.projectShelf')).toContainText('heart')
  await page.getByRole('button', { name: /Completed/ }).click()
  await expect(page.locator('.projectShelf')).toContainText('No completed projects')
  await expect(page.locator('.lib li[data-ready=true]')).toHaveCount(0)
})

test('Discover calls AI only after time selection and rejects off-catalog suggestions', async ({
  page,
}) => {
  await account(page)
  await page.route('**/api/config', (r) =>
    r.fulfill({ json: { url: 'https://example.supabase.co', key: 'sb_publishable_test', ai: true } }),
  )
  let calls = 0
  await page.route('**/api/ai', (r) => {
    calls++
    return calls === 1
      ? r.fulfill({
          json: {
            projects: [
              { id: 'lampu_toples', reason: 'Reuse a jar.' },
              { id: 'unknown', reason: 'Invalid guide.' },
            ],
          },
        })
      : r.fulfill({ status: 503, json: { error: 'Offline' } })
  })
  await page.goto('/#discover')
  await page.getByText('Continue anyway').click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue', exact: true }).click()
  expect(calls).toBe(0)
  await page.getByText('Find my projects').click()
  await expect(page.locator('.matches').first()).toContainText('Reuse a jar.')
  await expect(page.getByText(/Invalid guide/)).toHaveCount(0)
  await page.locator('.answers button').last().click()
  await page.getByText('15 min', { exact: true }).click()
  await page.getByText('Update matches').click()
  await expect(page.getByText(/Gemini is unavailable/)).toBeVisible()
  await expect(page.locator('.matches').first().locator('article')).toHaveCount(3)
  expect(calls).toBe(2)
})
