import assert from 'node:assert/strict'
import test from 'node:test'
import type { Kind } from '../src/lib/catalog'
import { crop, distinct, separate, skin, type Piece, type Verdict } from '../src/lib/items'

const grid = { width: 100, height: 80 }
const rect = (x: number, y: number, w: number, h: number) => {
  const mask = new Uint8Array(grid.width * grid.height)
  for (let j = y; j < y + h; j++) mask.fill(1, j * grid.width + x, j * grid.width + x + w)
  return mask
}
const minus = (a: Uint8Array, ...rest: Uint8Array[]) => a.map((v, i) => (rest.some((b) => b[i]) ? 0 : v))
const size = (m: Uint8Array) => m.reduce((s, v) => s + v, 0)
const piece = (mask: Uint8Array, edge = 0, score = 0.9): Piece => ({
  mask,
  area: size(mask),
  edge,
  score,
})
const says = (kind: Kind, sure = 0.9, hand = 0, tone = [120, 120, 120]): Verdict => ({
  kind,
  name: kind,
  sure,
  hand,
  tone,
})
/** Pengenal buatan: jawaban per potongan, dan satu jawaban untuk sisa foto. */
const judge = (known: Map<Uint8Array, Verdict>, rest: Verdict) => async (masks: Uint8Array[]) =>
  masks.map((m) => known.get(m) ?? rest)

const all = rect(0, 0, 100, 80)

test('a bottle standing on a box becomes two items, and the box loses the bottle', async () => {
  const box = rect(20, 30, 60, 40),
    bottle = rect(30, 20, 10, 30),
    shade = rect(20, 70, 60, 4)
  const floor = minus(all, box, bottle, shade)
  const { items } = await separate(
    [piece(floor, 0.9), piece(box), piece(bottle), piece(shade)],
    grid,
    judge(
      new Map([
        [floor, says('Paper')],
        [box, says('Cardboard')],
        [bottle, says('Plastic bottle')],
        [shade, says('Wood', 0.75)],
      ]),
      says('Cardboard'),
    ),
  )
  assert.deepEqual(
    items.map((i) => i.kind),
    ['Cardboard', 'Plastic bottle'],
  )
  assert.equal(size(items[0].mask), size(minus(box, bottle)))
  assert.equal(size(items[1].mask), size(bottle))
})

test('a hand and its loose fingers are left out of the item they hold', async () => {
  const bottle = rect(40, 10, 20, 60),
    palm = rect(20, 35, 22, 45),
    finger = rect(58, 40, 6, 8)
  const floor = minus(all, bottle, palm, finger)
  const { items } = await separate(
    [piece(floor, 0.8), piece(palm, 0.1), piece(finger)],
    grid,
    judge(
      new Map([
        [floor, says('Paper')],
        [palm, says('Plastic bottle', 0.7, 0.9, [150, 100, 85])],
        [finger, says('Other', 0.9, 0.2, [145, 95, 80])],
      ]),
      says('Plastic bottle'),
    ),
  )
  assert.equal(items.length, 1)
  assert.equal(items[0].kind, 'Plastic bottle')
  assert.equal(size(minus(items[0].mask, minus(bottle, palm, finger))), 0)
  assert.ok(items[0].cover[50 * grid.width + 41])
})

test('labels and parts of one item stay with that item', async () => {
  const jar = rect(30, 10, 40, 60),
    label = rect(30, 30, 40, 20),
    lid = rect(32, 10, 36, 6)
  const floor = minus(all, jar)
  const { items } = await separate(
    [piece(floor, 0.9), piece(jar), piece(label), piece(lid)],
    grid,
    judge(
      new Map([
        [floor, says('Other')],
        [jar, says('Glass jar')],
        [label, says('Paper')],
        [lid, says('Bottle cap')],
      ]),
      says('Glass jar'),
    ),
  )
  assert.deepEqual(
    items.map((i) => i.kind),
    ['Glass jar'],
  )
})

test('near duplicates are dropped and skin is told apart from grey and black', () => {
  assert.equal(distinct([piece(rect(10, 10, 30, 30)), piece(rect(10, 10, 30, 31))]).length, 1)
  assert.equal(distinct([piece(rect(10, 10, 30, 30)), piece(rect(50, 10, 30, 30))]).length, 2)
  assert.ok(skin([201, 150, 125]) && skin([96, 62, 48]))
  assert.ok(!skin([120, 120, 120]) && !skin([12, 12, 14]) && !skin([210, 200, 155]))
})

test('a small item is cut out of the photo together with its mask', () => {
  const mask = rect(60, 40, 10, 20)
  const photo = { width: 1000, height: 800 }
  const near = crop(photo, { mask, cover: new Uint8Array(mask.length), ...grid })
  assert.ok(near.x < 600 && near.x + near.w > 700 && near.y < 400 && near.y + near.h > 600)
  assert.equal(Math.max(near.width, near.height), 160)
  const share = size(near.cut!.mask) / (near.width * near.height)
  assert.ok(Math.abs(share - (100 * 200) / (near.w * near.h)) < 0.05)
  assert.deepEqual(crop(photo), { x: 0, y: 0, w: 1000, h: 800, width: 160, height: 128 })
})

test('scattered items are all found, and an unclear one is reported', async () => {
  const spots = Array.from({ length: 12 }, (_, i) =>
    rect(5 + (i % 4) * 24, 5 + Math.floor(i / 4) * 25, 14, 16),
  )
  const floor = minus(all, ...spots)
  const { items, missed } = await separate([piece(floor, 0.9, 0.95)], grid, async (masks) =>
    masks.map((m) =>
      m === floor ? says('Paper') : m[5 * grid.width + 10] ? says('Other') : says('Tin can', 0.8),
    ),
  )
  assert.equal(items.length, 11)
  assert.equal(missed, 1)
})

test('a tile named after the item standing on it is not a second item', async () => {
  // ujungnya menonjol sedikit keluar dari ubin
  const tin = rect(30, 6, 12, 40)
  const tile = minus(rect(10, 10, 60, 55), tin)
  const floor = minus(all, rect(8, 8, 64, 59), tin)
  const { items } = await separate(
    [piece(floor, 0.9), piece(tile), piece(tin)],
    grid,
    judge(
      new Map([
        [floor, says('Paper')],
        [tile, says('Tin can', 0.92)],
        [tin, says('Tin can', 0.95)],
      ]),
      says('Other'),
    ),
  )
  assert.deepEqual(
    items.map((i) => size(i.whole)),
    [size(tin)],
  )
})

test('a floor tile inside the photo is not an item', async () => {
  const tin = rect(10, 10, 20, 30),
    tile = rect(50, 10, 40, 40)
  const floor = minus(all, tin, rect(48, 8, 44, 44))
  const { items } = await separate(
    [piece(floor, 0.9), piece(tin), piece(tile)],
    grid,
    judge(
      new Map([
        [floor, says('Paper')],
        [tin, says('Tin can', 0.9, 0, [200, 60, 60])],
        [tile, says('Cardboard', 0.85)],
      ]),
      says('Other'),
    ),
  )
  assert.deepEqual(
    items.map((i) => i.kind),
    ['Tin can'],
  )
})
