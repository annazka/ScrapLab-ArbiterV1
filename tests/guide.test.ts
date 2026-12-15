import assert from 'node:assert/strict'
import test from 'node:test'
import { RECIPES, recipeById, stepInfo } from '../src/lib/reform'
import { USE } from '../src/lib/reform/use'
import { validateRecipe } from '../src/lib/reform/validate'

test('every recipe is valid and has a finished-product guide', () => {
  for (const r of RECIPES) {
    assert.deepEqual(validateRecipe(r), [], r.id)
    assert.ok(USE[r.id]?.teks.length, `${r.id} has no "how to use" text`)
  }
  assert.equal(new Set(RECIPES.map((r) => r.id)).size, RECIPES.length, 'recipe ids are unique')
})

test('every step has numbered instructions and a list of what it needs', () => {
  for (const r of RECIPES)
    r.steps.forEach((s, i) => {
      const info = stepInfo(r, i)
      assert.ok(info.how.length >= 1, `${r.id} ${s.id}`)
      assert.ok(info.how.every((t) => t.length > 10 && !t.includes('undefined')), `${r.id} ${s.id}`)
      // langkah dengan alat selalu menyebut alatnya, bukan hanya bahannya
      if (['potong', 'lubangi', 'lem', 'cat'].includes(s.aksi))
        assert.ok(info.need.some((n) => n.icon !== 'part' && n.icon !== 'rope'), `${r.id} ${s.id} lists no tool`)
    })
})

test('cutting steps list the marking and cutting tools', () => {
  const box = recipeById('kotak_organizer_box')!
  const names = stepInfo(box, 0).need.map((n) => n.name)
  for (const t of ['Pencil', 'Ruler', 'Craft knife', 'Cutting mat']) assert.ok(names.includes(t), t)
  assert.match(stepInfo(box, 0).how[0], /12 cm/)
  assert.ok(stepInfo(box, 0).warning, 'craft knife steps carry a safety note')
})

test('the finished tissue box explains where the tissues go', () => {
  const r = recipeById('kotak_tisu')!
  const end = stepInfo(r, r.steps.length)
  assert.equal(end.title, 'Finished product')
  assert.ok(end.how.some((t) => /tissue/i.test(t)))
  assert.ok(end.need.some((n) => /tissues/i.test(n.name)))
})

test('paper recipes exist', () => {
  const paper = RECIPES.filter((r) => r.parts.some((p) => ['kertas', 'koran', 'tabung_kertas'].includes(p.bahan)))
  assert.ok(paper.length >= 5)
})
