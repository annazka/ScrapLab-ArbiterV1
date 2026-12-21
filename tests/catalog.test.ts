import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalog,
  canAutoSave,
  complete,
  defaults,
  empty,
  rank,
  recipes,
  type Material,
  type Project,
} from '../src/lib/catalog'
import { buildPlan } from '../src/lib/ai'
const can: Material = {
  id: 'can',
  category: 'Tin can',
  weight: 50,
  quantity: 1,
  name: 'Soup',
  dimensions: '',
  condition: 'Clean',
  available: true,
  photo: '',
}
const holder: Project = {
  id: '1',
  material_id: 'can',
  template_id: 'holder',
  weight: 45,
  savings: 1,
  photo: '',
  outcome: 'Keep',
  created_at: '',
  assessment: '',
  revenue: 0,
}
test('All guides reject unknown objects, operations, duration and incomplete plans', () => {
  for (const recipe of catalog) {
    const steps = recipe.steps.map(({ object, operation, text, duration }) => ({
      object,
      operation,
      text,
      duration,
    }))
    assert.deepEqual(buildPlan(recipe.id, { steps }), recipe.steps)
    for (const bad of [
      { object: 'unsafe' },
      { operation: 'execute' },
      { duration: 1e7 },
      { operation: 'fold' },
    ])
      assert.throws(() => buildPlan(recipe.id, { steps: [{ ...steps[0], ...bad }, ...steps.slice(1)] }))
    assert.throws(() => buildPlan(recipe.id, { steps: steps.slice(1) }))
  }
})
test('inventory outranks other preferences and excludes unsafe stock', () => {
  const first = rank([can], { ...defaults, category: 'Garden' })[0]
  assert.equal(first.name, recipes.holder.name)
  assert.ok(rank([{ ...can, condition: 'Unsafe' }], defaults).every((r) => !r.match))
})
test('one confirmed weight per item', () => {
  const workspace = { ...empty, materials: [can] }
  assert.throws(() => complete(workspace, { ...holder, weight: 51 }))
  const next = complete(workspace, holder)
  assert.equal(next.materials[0].quantity, 0)
  assert.throws(() => complete(next, holder))
  assert.throws(() => complete(next, { ...holder, id: '2' }))
})
test('a project records every material it used', () => {
  const rope: Material = { ...can, id: 'rope', category: 'Rope', weight: 20, quantity: 2 }
  const more = { ...can, quantity: 3 }
  const workspace = { ...empty, materials: [more, rope] }
  const used = [
    { material_id: 'can', quantity: 3, weight: 140, kind: 'Tin can' as const },
    { material_id: 'rope', quantity: 1, weight: 15, kind: 'Rope' as const },
  ]
  const next = complete(workspace, { ...holder, used })
  assert.deepEqual(
    next.materials.map((m) => m.quantity),
    [0, 1],
  )
  assert.equal(next.projects[0].weight, 155)
  // more than the stock, heavier than the items, or without the main material
  assert.throws(() => complete(workspace, { ...holder, used: [{ ...used[0], quantity: 4 }] }))
  assert.throws(() => complete(workspace, { ...holder, used: [{ ...used[0], weight: 151 }] }))
  assert.throws(() => complete(workspace, { ...holder, used: [used[1]] }))
})
test('measured proportions are bounded, optional and project-specific', async () => {
  const { proportions } = await import('../src/lib/catalog')
  assert.deepEqual(proportions('holder', ''), [1, 1, 1])
  assert.deepEqual(proportions('planter', '20 × 0 cm'), [1, 1, 1])
  assert.ok(proportions('organizer', '50 x 10 cm')[2] < 1)
  assert.ok(proportions('holder', '9 × 12 cm')[1] >= 0.68)
})

test('automatic inventory requires a complete clean batch', () => {
  assert.equal(canAutoSave([can, { ...can, category: 'Paper' }]), true)
  assert.equal(canAutoSave([]), false)
  for (const change of [
    { condition: 'Unsafe' },
    { condition: 'Damaged' },
    { condition: 'Needs cleaning' },
    { category: 'Other' },
    { name: ' ' },
    { weight: 0 },
  ] as const) {
    assert.equal(canAutoSave([can, { ...can, ...change }]), false)
  }
})
test('every gallery recipe can be completed under its own id', async () => {
  const { templateOf, isTemplate } = await import('../src/lib/catalog')
  const { RECIPES } = await import('../src/lib/reform/recipes')
  const sql = (await import('node:fs')).readFileSync('supabase/migrations/202612220001_all_recipes.sql', 'utf8')
  for (const r of RECIPES) {
    assert.ok(isTemplate(r.id))
    assert.ok(sql.includes(`('${r.id}',`), r.id + ' missing from the migration')
    assert.notEqual(templateOf(r.id).kind, 'Other')
  }
  // proyek katalog tercatat dengan nama resep galerinya
  assert.equal(templateOf('holder').name, '3-can pencil holder')
  assert.equal(templateOf('holder').kind, recipes.holder.kind)
  assert.ok(!isTemplate('nope'))
  const tins = RECIPES.find((r) => templateOf(r.id).kind === 'Tin can')!
  const next = complete({ ...empty, materials: [can] }, { ...holder, template_id: tins.id })
  assert.equal(next.projects[0].template_id, tins.id)
  assert.throws(() => complete({ ...empty, materials: [can] }, { ...holder, template_id: 'pot_gantung_botol' }))
})
