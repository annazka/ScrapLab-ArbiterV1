import { test, expect } from '@playwright/test'
import { catalog } from '../src/lib/catalog'
import { RECIPE_FOR, recipeById } from '../src/lib/reform'

test('landing, mobile menu and interactive preview', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Build a Better/ })).toBeVisible()
  await page.getByText('View in 3D').click()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'Close 3D view' }).click()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  }
  await page.getByRole('button', { name: 'Navigation' }).click()
  await page.getByText('Marketplace', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Scrap Market' })).toBeVisible()
})
for (const r of catalog)
  test(r.id + ' inventory to completion and impact', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    if (r.id === 'organizer') await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/#scanner')
    await page.getByText('Add without a photo').click()
    await page.getByLabel('Material name').fill('My ' + r.kind)
    await page.getByLabel('Category').selectOption(r.kind)
    await page.getByLabel('Weight per item').fill('200')
    await page.getByText('Save materials').click()
    await page.getByText('Discover projects').click()
    const first = page.locator('.idea').first()
    await expect(first.locator('h2')).toHaveText(r.name)
    await first.getByText('Start 3D guide').click()
    await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 })
    await page.getByLabel('Playback speed').selectOption('2')
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.getByRole('button', { name: 'Reset camera' }).click()
    const steps = recipeById(RECIPE_FOR[r.id])!.steps.length
    for (let i = 1; i < steps; i++) {
      await page.getByText('Next step').click()
      await expect(page.getByText('Step ' + (i + 1) + ' of ' + steps)).toBeVisible()
    }
    await page.getByText('Next step').click()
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
      await page.getByLabel('Seller name').fill('Guest')
      await page.getByLabel('Town or area').fill('Jakarta')
      await page.getByText('Save local listing').click()
      await expect(page.locator('.listing')).toHaveCount(1)
      await page.locator('.listing .icon').click()
      await page.getByText('Saved', { exact: true }).click()
      await expect(page.locator('.listing')).toHaveCount(1)
      await page.getByText('My Projects').click()
      await page.getByText('Confirm handoff').click()
      await page.getByLabel('Payment received').fill('4')
      await page.getByText('Confirm transfer').click()
      await expect(page.getByText(/Sold/)).toBeVisible()
      await page.getByText('Impact', { exact: true }).click()
    }
    await expect(page.locator('.stats')).toContainText('38 g')
    await page.reload()
    await expect(page.locator('.stats')).toContainText('38 g')
    await page.goto('/#materials')
    await expect(page.getByText(/Used up/)).toBeVisible()
    expect(errors).toEqual([])
  })
test('guest AI is unavailable and server fails closed', async ({ request }) => {
  const result = await request.post('/api/ai', { data: { request: { task: 'scan' } } })
  expect([401, 503]).toContain(result.status())
  const cfg = await (await request.get('/api/config')).json()
  expect(Object.keys(cfg).sort()).toEqual(['ai', 'key', 'url'])
  expect(cfg.key === '' || cfg.key.startsWith('sb_publishable_')).toBeTruthy()
})
test('text instructions stay usable without WebGL', async ({ browser }) => {
  const page = await browser.newPage()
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
  await page.getByText('Next step').click()
  await expect(page.getByRole('heading', { name: 'Glue the tins to the base' })).toBeVisible()
  await page.close()
})
test('edit inventory and save a private guest request', async ({ page }) => {
  await page.goto('/#scanner')
  await page.getByText('Add without a photo').click()
  await page.getByLabel('Material name').fill('Raw cardboard')
  await page.getByLabel('Category').selectOption('Cardboard')
  await page.getByLabel('Weight per item').fill('204')
  await page.getByText('Save materials').click()
  await page.getByLabel('Edit Raw cardboard').click()
  await page.getByLabel('Material name').fill('Shipping box')
  await page.getByText('Save changes').click()
  await expect(page.getByText('Shipping box')).toBeVisible()
  await page.getByText('Custom Requests').click()
  await page.getByText('New request').click()
  await page.getByLabel('Product').fill('Tray')
  await page.getByLabel('Preferred material').selectOption('Cardboard')
  await page.getByLabel('Details').fill('For my tools')
  await page.getByLabel('Budget').fill('5')
  await page.getByLabel('Your display name').fill('Guest')
  await page.getByText('Save local request').click()
  await expect(page.getByText('In your inventory')).toBeVisible()
})

test('photo comes first and each photo adds a material card', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#scanner')
  await expect(page.locator('.material-card')).toHaveCount(0)
  await page.locator('aside input[type=file]').first().setInputFiles('public/bottle.webp')
  const first = page.locator('.material-card').first()
  await expect(first.getByRole('heading', { name: 'Material 1' })).toBeVisible()
  await first.getByLabel('Diameter').fill('7')
  await first.getByLabel('Height').fill('24')
  await expect(page.getByRole('heading', { name: 'From photo to 3D' })).toBeVisible()
  await expect(page.locator('.r3-morph canvas')).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.r3-morph figcaption')).toContainText('7 × 7 × 24 cm')

  await page.locator('aside input[type=file]').first().setInputFiles('public/planter.webp')
  const second = page.locator('.material-card').nth(1)
  await expect(second.getByRole('heading', { name: 'Material 2' })).toBeVisible()
  await second.getByLabel('Category').selectOption('Cardboard')
  await second.getByLabel('Length').fill('30')
  await second.getByLabel('Width').fill('20')
  await second.getByLabel('Height').fill('12')
  await expect(page.locator('.r3-morph figcaption')).toContainText(
    'Material 2 · Cardboard · 30 × 20 × 12 cm',
  )
  await expect(first.getByLabel('Diameter')).toHaveValue('7')

  await first.getByLabel('Material name').fill('Water bottle')
  await first.getByLabel('Weight per item').fill('30')
  await second.getByLabel('Material name').fill('Shoe box')
  await second.getByLabel('Weight per item').fill('180')
  await page.getByText('Save materials').click()
  await expect(page.getByRole('heading', { name: 'Shoe box' })).toBeVisible()
  await page.goto('/#workshop/planter')
  await expect(page.getByText('sized to your 7 × 7 × 24 cm')).toBeVisible({ timeout: 20000 })
  expect(errors).toEqual([])
})
