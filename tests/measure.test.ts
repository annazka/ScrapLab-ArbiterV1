import assert from 'node:assert/strict'
import test from 'node:test'
import { measure, photoAt, type Pixels } from '../src/lib/measure'

type P = [number, number, number]
const W = 120,
  H = 160

/** Foto buatan: sisi-sisi berwarna dari benda berukuran diketahui di lantai abu-abu. */
function shoot(faces: { pts: P[]; color: number[] }[], pitch: number, yaw: number, far: number): Pixels {
  const focal = 0.6 * Math.hypot(W, H)
  const data = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < W * H; i++) data.set([196, 192, 186, 255], i * 4)
  for (const { pts, color } of faces) {
    const q = pts.map(([x, y, z]) => {
      const a = x * Math.cos(yaw) + z * Math.sin(yaw),
        b = z * Math.cos(yaw) - x * Math.sin(yaw)
      const up = y * Math.cos(pitch) - b * Math.sin(pitch),
        near = y * Math.sin(pitch) + b * Math.cos(pitch)
      return [(focal * a) / (far - near) + W / 2, (-focal * up) / (far - near) + H / 2]
    })
    // sisi yang membelakangi kamera berputar ke arah sebaliknya dan tidak digambar
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (
          q.every((p, i) => {
            const n = q[(i + 1) % q.length]
            return (n[0] - p[0]) * (y + 0.5 - p[1]) - (n[1] - p[1]) * (x + 0.5 - p[0]) <= 0
          })
        )
          data.set([...color, 255], (y * W + x) * 4)
  }
  return { data, width: W, height: H }
}
function box(l: number, w: number, h: number) {
  const c = (x: number, y: number, z: number): P => [(x * l) / 2, (y * h) / 2, (z * w) / 2]
  const brown = [176, 122, 66],
    dark = [34, 30, 28],
    tan = [146, 98, 52]
  return [
    { color: brown, pts: [c(-1, 1, -1), c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1)] },
    { color: dark, pts: [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)] },
    { color: tan, pts: [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)] },
    { color: tan, pts: [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)] },
  ]
}
function can(d: number, h: number) {
  const n = 24
  const at = (i: number, y: number): P => [
    (d / 2) * Math.cos((i / n) * 2 * Math.PI),
    (y * h) / 2,
    (-d / 2) * Math.sin((i / n) * 2 * Math.PI),
  ]
  const ring = Array.from({ length: n }, (_, i) => i)
  return [
    { color: [190, 60, 40], pts: ring.map((i) => at(i, 1)) },
    ...ring.map((i) => ({
      color: [170, 40, 30],
      pts: [at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)],
    })),
  ]
}
const near = (got: number, want: number, slack: number) =>
  assert.ok(Math.abs(got / want - 1) < slack, `${got.toFixed(2)} is not close to ${want}`)

test('a shoe box photo gives the proportions of that box from different angles', () => {
  for (const [pitch, yaw] of [
    [0.6, 0.5],
    [0.9, -0.6],
    [1.1, 0.3],
  ]) {
    const r = measure(shoot(box(34, 22, 12), pitch, yaw, 80), 'Cardboard')!
    assert.equal(r.fitted, true)
    near(r.size.l / r.size.w, 34 / 22, 0.12)
    near(r.size.h / r.size.w, 12 / 22, 0.15)
  }
})

test('a tall and a wide can do not get the same shape', () => {
  for (const [d, h] of [
    [6.6, 12.2],
    [12, 8],
  ]) {
    const r = measure(shoot(can(d, h), 0.35, 0, 32), 'Tin can')!
    assert.equal(r.fitted, true)
    near(r.size.l / r.size.h, d / h, 0.12)
  }
})

test('without a separate object the typical size is used and not presented as measured', () => {
  const blank = shoot([], 0, 0, 1)
  assert.deepEqual(measure(blank, 'Tin can'), { size: { l: 7.4, w: 7.4, h: 10.5 }, fitted: false })
  assert.equal(measure(blank, 'Fabric')?.fitted, false)
})

test('a soft item keeps its outline from the photo instead of a library shape', () => {
  const r = measure(shoot(box(34, 22, 12), 0.6, 0.5, 80), 'Fabric', 'a towel')!
  assert.equal(r.fitted, true)
  assert.equal(r.look?.pose, undefined)
  assert.equal(Math.max(r.size.l, r.size.h), 70)
})

test('every visible point of the model takes its colour from inside the item', () => {
  const r = measure(shoot(box(34, 22, 12), 0.6, 0.5, 80), 'Cardboard')!
  const { mask, width, height } = r.look!
  for (const axis of [0, 1, 2])
    for (const side of [-1, 1]) {
      const at: P = [0, 0, 0],
        normal: P = [0, 0, 0]
      at[axis] = side / 2
      normal[axis] = side
      const [u, v] = photoAt(r.look!, at, normal, false)
      assert.equal(mask[Math.floor(v * height) * width + Math.floor(u * width)], 1)
    }
})

test('a cup with a domed lid and a straw keeps its own outline and stands upright', () => {
  const mask = new Uint8Array(W * H)
  const data = new Uint8ClampedArray(W * H * 4).fill(190)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dome = y >= 50 && y < 75 ? 30 * Math.sqrt(1 - ((75 - y) / 27) ** 2) : 0
      const cup = y >= 75 && y < 140 ? 30 - (y - 75) * 0.16 : 0
      const straw = y >= 22 && y < 52 && Math.abs(x - 58 - (y - 22) * 0.1) < 2
      if (Math.abs(x - 60) < Math.max(dome, cup) || straw) {
        mask[y * W + x] = 1
        data.set(straw ? [30, 20, 18, 255] : [150, 120, 90, 255], (y * W + x) * 4)
      }
    }
  const cut = { mask, cover: new Uint8Array(W * H) }
  const r = measure({ data, width: W, height: H }, 'Plastic container', 'a plastic cup', cut)!
  const { pose, profile, straw } = r.look!
  assert.ok(Math.abs(pose!.roll) < 0.1)
  assert.ok(profile![0][0] < 0.85 && Math.max(...profile!.map(([v]) => v)) === 1)
  assert.ok(profile!.at(-1)![0] < 0.75)
  assert.ok(straw && straw.to[1] > 0.5 && straw.thick < 0.15)
})
