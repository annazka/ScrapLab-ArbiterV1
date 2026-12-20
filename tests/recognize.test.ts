import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { kinds } from '../src/lib/catalog'
import { classify, weigh, type Label } from '../src/lib/recognize'

const labels: Label[] = JSON.parse(readFileSync('public/ai/labels.json', 'utf8'))
const vector = (name: string) =>
  Int8Array.from(Buffer.from(labels.find((l) => l.name === name)!.v, 'base64'))

test('every material has recognition labels', () => {
  assert.deepEqual(new Set(labels.map((l) => l.kind)), new Set(kinds))
  for (const l of labels) assert.equal(Buffer.from(l.v, 'base64').length, 512)
})

test('hand labels only measure how much a hand is in view', () => {
  const hand = weigh([vector('a human hand')], labels)
  assert.ok(hand.hand > 0.9)
  assert.ok(weigh([vector('a tin can')], labels).hand < 0.1)
})

test('a clear match names the material, anything else is left for the user to answer', () => {
  assert.deepEqual(classify([vector('a shoe box')], labels), { kind: 'Cardboard', name: 'a shoe box' })
  assert.equal(classify([vector('a tin can'), vector('an empty metal can')], labels)?.kind, 'Tin can')
  assert.equal(classify([vector('a person')], labels), null)
  const even = labels.filter((l) => ['a rope', 'a glass jar', 'a t-shirt', 'a tin can'].includes(l.name))
  const mixed = new Float64Array(512)
  for (const l of even) {
    const v = vector(l.name)
    const n = Math.hypot(...v)
    v.forEach((x, i) => (mixed[i] += x / n))
  }
  assert.equal(
    classify([mixed], [...even, ...even.map((l) => ({ ...l, kind: 'Other' as const }))]),
    null,
  )
})
