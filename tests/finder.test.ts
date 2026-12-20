import assert from 'node:assert/strict'
import test from 'node:test'
import { findGuides, guides, tools, categories } from '../src/lib/finder'
import { RECIPES, RECIPE_FOR, missingFor, needsOf } from '../src/lib/reform'
import { input } from '../src/lib/ai'

const preferences = { tools, skill: 'Beginner', category: 'Garden', minutes: 30 }
test('Discover ranks every Workshop guide once and includes all its tools', () => {
  assert.equal(guides.length, RECIPES.length + 1)
  assert.equal(new Set(guides.map((g) => g.route)).size, guides.length)
  for (const g of guides) {
    assert.ok(categories.includes(g.category))
    assert.ok(g.tools.every((t) => tools.includes(t)))
  }
  assert.ok(
    input.safeParse({ task: 'suggest', stock: [], preferences: { ...preferences, minutes: 0 } }).success,
  )
})
test('inventory quantities and selected tools determine readiness', () => {
  const stock = { 'Plastic bottle': 1, Rope: 1 }
  const matches = findGuides(stock, preferences)
  const single = matches.find((g) => g.id === 'planter')!
  assert.equal(single.group, 0)
  assert.equal(matches.find((g) => g.id === RECIPE_FOR.planter)?.missing[0].n, 2)
  assert.equal(
    findGuides(stock, { ...preferences, tools: [] }).find((g) => g.id === 'planter')?.group,
    1,
  )
  assert.equal(
    findGuides({}, preferences).some((g) => g.group === 0),
    false,
  )
  // tanpa tali, panduan botol belum bisa dibuat walau alatnya lengkap
  const bare = findGuides({ 'Plastic bottle': 1 }, preferences).find((g) => g.id === 'planter')!
  assert.deepEqual(bare.missing, [{ kind: 'Rope', n: 1 }])
  assert.equal(bare.group, 2)
})
test('every cardboard sheet counts as another cardboard item', () => {
  const caddy = RECIPES.find((r) => r.id === 'tempat_remot_kardus')!
  assert.equal(needsOf(caddy).Cardboard, 3)
  assert.deepEqual(missingFor(caddy, { Cardboard: 1 }), [{ kind: 'Cardboard', n: 2 }])
  assert.deepEqual(missingFor(caddy, { Cardboard: 3 }), [])
})
test('time and category affect ranking without inventory', () => {
  for (const category of ['Garden', 'Storage']) {
    const first = findGuides({}, { ...preferences, category })[0]
    assert.equal(first.category, category)
    assert.ok(first.minutes <= 30)
    assert.equal(first.level, 'Beginner')
  }
})
