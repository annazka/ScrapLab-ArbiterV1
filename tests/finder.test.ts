import assert from 'node:assert/strict'
import test from 'node:test'
import { findGuides, guides, tools, categories } from '../src/lib/finder'
import { RECIPES, RECIPE_FOR } from '../src/lib/reform'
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
  const stock = { 'Plastic bottle': 1 }
  const matches = findGuides(stock, preferences)
  const single = matches.find((g) => g.id === 'planter')!
  assert.equal(single.group, 0)
  assert.equal(matches.find((g) => g.id === RECIPE_FOR.planter)?.missing[0].n, 2)
  assert.equal(
    findGuides(stock, { ...preferences, tools: [] }).find((g) => g.id === 'planter')?.group,
    2,
  )
  assert.equal(
    findGuides({}, preferences).some((g) => g.group === 0),
    false,
  )
})
test('time and category affect ranking without inventory', () => {
  for (const category of ['Garden', 'Storage']) {
    const first = findGuides({}, { ...preferences, category })[0]
    assert.equal(first.category, category)
    assert.ok(first.minutes <= 30)
    assert.equal(first.level, 'Beginner')
  }
})
