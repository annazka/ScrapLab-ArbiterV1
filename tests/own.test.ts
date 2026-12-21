import assert from 'node:assert/strict'
import test from 'node:test'
import { recipeById, sizesFor } from '../src/lib/reform'

test('each part of the 3D model takes the size and shape of its own scanned item', () => {
  const r = recipeById('menara_herbal_kaleng')!
  const cans = r.parts.filter((p) => p.bahan === 'kaleng')
  assert.equal(cans.length, 2)
  const small = { category: 'Tin can' as const, dimensions: '7 × 10 cm', warna: 'rgb(200, 40, 30)' }
  const big = { category: 'Tin can' as const, dimensions: '15 × 9 cm' }
  const out = sizesFor(r, [small, big])
  // the larger part of the recipe gets the larger can, whatever order the cans were saved in
  const [a, b] = cans.map((p) => out[p.id])
  assert.ok(a && b)
  const larger = a.w > b.w ? a : b
  assert.equal(larger.w, 15)
  assert.equal((larger === a ? b : a).warna, 'rgb(200, 40, 30)')
  // one item with a quantity of two covers both parts
  const two = sizesFor(r, [{ ...small, quantity: 2 }])
  assert.equal(Object.keys(two).length, 2)
  // without scanned items the recipe keeps its standard sizes
  assert.deepEqual(sizesFor(r, []), {})
})

test('bottle outlines travel to every bottle part, one bottle each', () => {
  const r = recipeById('lempar_cincin_botol')!
  const bottles = r.parts.filter((p) => p.bahan === 'botol_plastik')
  const profil: [number, number][] = [
    [1, 0],
    [1, 0.6],
    [0.4, 0.9],
    [0.4, 1],
  ]
  const out = sizesFor(r, [
    { category: 'Plastic bottle', dimensions: '6.5 × 22 cm', profil },
    { category: 'Plastic bottle', dimensions: '9 × 31 cm' },
  ])
  const sized = bottles.filter((p) => out[p.id])
  assert.equal(sized.length, Math.min(2, bottles.length))
  assert.deepEqual(out[sized[0].id].profil, profil)
  assert.equal(out[sized[1]?.id]?.profil, undefined)
})
