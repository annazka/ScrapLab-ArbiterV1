import assert from 'node:assert/strict'
import test from 'node:test'
import { kinds } from '../src/lib/catalog'
import { typical } from '../src/lib/measure'
import { estimateWeight } from '../src/lib/weight'

test('estimated weights are close to everyday items', () => {
  const near = (grams: number, low: number, high: number) =>
    assert.ok(grams >= low && grams <= high, `${grams} g is outside ${low} to ${high} g`)
  near(estimateWeight('Plastic bottle', { l: 6.5, w: 6.5, h: 23 }), 15, 28)
  near(estimateWeight('Tin can', { l: 7.3, w: 7.3, h: 11 }), 45, 70)
  near(estimateWeight('Tin can', { l: 6.6, w: 6.6, h: 12.2 }, 'an aluminium soda can'), 11, 18)
  near(estimateWeight('Glass jar', { l: 8, w: 8, h: 12 }), 170, 260)
  near(estimateWeight('Carton', { l: 7, w: 7, h: 20 }), 22, 38)
  near(estimateWeight('Cardboard', { l: 36.6, w: 22.6, h: 10.1 }), 200, 350)
  near(estimateWeight('Cardboard', { l: 42, w: 29.7, h: 0.4 }), 50, 100)
  near(estimateWeight('Bottle cap', { l: 3, w: 3, h: 1.2 }), 1.5, 3.5)
})
test('every material with a typical size gets a weight, an unknown one does not', () => {
  for (const kind of kinds)
    assert.equal(estimateWeight(kind, typical(kind)!) > 0, kind !== 'Other', kind)
  assert.equal(estimateWeight('Cardboard', { l: 30, w: 0, h: 10 }), 0)
})
