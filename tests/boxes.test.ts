import assert from 'node:assert/strict'
import test from 'node:test'
import { boxOf, inOrder, type Box } from '../src/lib/boxes'
import { layRules, type Label } from '../src/lib/reform/rules'

test('a stray speck far from an item does not stretch its box', () => {
  const mask = new Uint8Array(20 * 20)
  for (let y = 12; y < 18; y++) for (let x = 4; x < 10; x++) mask[y * 20 + x] = 1
  mask[1 * 20 + 18] = 1
  assert.deepEqual(boxOf({ mask, width: 20, height: 20 }), [0.2, 0.6, 0.5, 0.9])
  assert.equal(boxOf({ mask: new Uint8Array(4), width: 2, height: 2 }), undefined)
})

test('items are numbered row by row even when a row is not level', () => {
  const at: Record<string, Box | undefined> = {
    lowRight: [0.7, 0.62, 0.9, 0.9],
    topRight: [0.6, 0.02, 0.9, 0.3],
    unplaced: undefined,
    lowLeft: [0.1, 0.55, 0.3, 0.85],
    topLeft: [0.1, 0.08, 0.3, 0.4],
  }
  assert.deepEqual(
    inOrder(Object.keys(at), (k) => at[k]),
    ['topLeft', 'topRight', 'lowLeft', 'lowRight', 'unplaced'],
  )
})

test('size numbers sit on the side they measure and never overlap', () => {
  const labels: Label[] = (['l', 'w', 'h'] as const).map((side) => ({ side, width: 80, height: 30 }))
  // lembaran yang berdiri: lebarnya tegak, tebalnya ke dalam
  const { spots, tips } = layRules(
    [
      {
        axis: 'x',
        size: 40,
        line: [
          [0.2, 0.9],
          [0.6, 0.95],
        ],
        edge: [
          [0.2, 0.8],
          [0.6, 0.85],
        ],
      },
      {
        axis: 'z',
        size: 0.5,
        line: [
          [0.62, 0.95],
          [0.63, 0.94],
        ],
        edge: [
          [0.6, 0.85],
          [0.61, 0.84],
        ],
      },
      {
        axis: 'y',
        size: 30,
        line: [
          [0.68, 0.84],
          [0.68, 0.2],
        ],
        edge: [
          [0.61, 0.84],
          [0.61, 0.2],
        ],
      },
    ],
    { l: 40, w: 30, h: 0.5 },
    labels,
    [350, 170],
    [[240, 7, 100, 40]],
  )
  assert.ok(spots.w && spots.h && spots.l)
  assert.ok(spots.w[1] < spots.l[1], 'the tall side is the width')
  const all = [...Object.values(spots).map(([x, y]) => [x, y, 80, 30]), [240, 7, 100, 40]]
  all.forEach((a, i) =>
    all
      .slice(i + 1)
      .forEach((b) =>
        assert.ok(
          a[0] >= b[0] + b[2] || b[0] >= a[0] + a[2] || a[1] >= b[1] + b[3] || b[1] >= a[1] + a[3],
        ),
      ),
  )
  assert.equal(tips.match(/Z/g)?.length, 6)
})
