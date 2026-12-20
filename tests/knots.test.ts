import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { hitchPath, loopPath, nooseState } from '../src/lib/reform/knots'

test('the hanging loop and the back knot are one unbroken rope that starts where the rope ends', () => {
  const start = new THREE.Vector3(0, 12, 3)
  const from = [start, new THREE.Vector3(0, 9, 2), new THREE.Vector3(0, 6, 1.4)]
  for (const tight of [0, 0.5, 1]) {
    const q = { ...nooseState(), bend: 1, wrap: 1, tuck: 1, tight }
    for (const [made, at] of [
      [loopPath(q), new THREE.Vector3()],
      [hitchPath(q, from), start],
    ] as const) {
      assert.ok(made.path[0].distanceTo(at) < 1e-6)
      made.path.forEach((p, i) => {
        assert.ok(Number.isFinite(p.x + p.y + p.z))
        if (i) assert.ok(p.distanceTo(made.path[i - 1]) < 1, `gap at point ${i}`)
      })
      assert.ok(made.show > made.path.length - 3)
    }
  }
})
