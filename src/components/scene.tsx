'use client'
import { useEffect, useRef } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Maximize, Minus, Orbit, Plus, RotateCw } from 'lucide-react'
import { parseDims } from '@/lib/reform'
import { THEMES, type View } from '@/lib/reform/engine'

const tau = 2 * Math.PI
const point = (x: number, r: number, a: number) => new T.Vector3(x, r * Math.cos(a), r * Math.sin(a))
const clamp = (n: number) => Math.max(0, Math.min(1, n))
function tube(points: T.Vector3[], radius: number, material: T.Material, segments = 64) {
  const curve = new T.CatmullRomCurve3(points)
  return new T.Mesh(new T.TubeGeometry(curve, segments, radius, 7), material)
}
function ring(x: number, r: number, thickness: number, mat: T.Material) {
  const part = new T.Mesh(new T.TorusGeometry(r, thickness, 9, 64), mat)
  part.rotation.y = Math.PI / 2
  part.position.x = x
  return part
}
function surface(profile: number[][], mat: T.Material, opening = 0) {
  const geo = new T.LatheGeometry(
    profile.map(([x, r]) => new T.Vector2(r, x)),
    96,
    opening - Math.PI / 2,
    tau - 2 * opening,
  )
  const part = new T.Mesh(geo, mat)
  part.rotation.z = -Math.PI / 2
  return part
}
function rope(x: number) {
  const root = new T.Group()
  root.position.x = x
  const strand = ['#ab7137', '#bf8949', '#dbab6c'].map(
    (color) => new T.MeshStandardMaterial({ color, roughness: 0.96 }),
  )
  for (let n = 0; n < 3; n++) {
    const path: T.Vector3[] = [],
      neck: T.Vector3[] = []
    for (let j = 0; j <= 300; j++) {
      const a = (tau * j) / 300
      const twist = 24 * a + (n * tau) / 3
      path.push(point(0.028 * Math.cos(twist), 0.828 + 0.029 * Math.sin(twist), a))
      neck.push(new T.Vector3(0.032 * Math.cos(twist), 0.85 + j * 0.017, 0.032 * Math.sin(twist)))
    }
    root.add(tube(path, 0.037, strand[n], 336), tube(neck, 0.04, strand[n], 336))
    const knot = new T.Mesh(new T.TorusGeometry(0.093, 0.047, 8, 24), strand[n])
    knot.position.y = 0.86 + 0.063 * n
    knot.rotation.set(1.34, 0, 0.13)
    root.add(knot)
  }
  return root
}

function pothos() {
  const plant = new T.Group()
  const stem = new T.MeshStandardMaterial({ color: '#50751d' })
  const blade = new T.Shape()
  blade.moveTo(0, 0)
  blade.bezierCurveTo(-0.37, 0.17, -0.59, -0.22, 0, -0.8)
  blade.bezierCurveTo(0.59, -0.22, 0.37, 0.17, 0, 0)
  const leafGeo = new T.ShapeGeometry(blade, 18)
  const p = leafGeo.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, 0.32 * Math.abs(p.getX(i)) - 0.4 * p.getY(i) ** 2)
  }
  leafGeo.computeVertexNormals()
  const colors = ['#71a32a', '#9ec538', '#396e13', '#487e0b', '#9dad24'].map(
    (color) => new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.53 }),
  )
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4,
      r = 0.35 + (i % 6) * 0.18
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r * 0.73
    const end = new T.Vector3(x, 2.04 - r * 0.7, z)
    const path = [new T.Vector3(x * 0.52, 0.06, 0), new T.Vector3(x * 0.65, 1, z * 0.4), end]
    plant.add(tube(path, 0.021, stem, 18))
    const leaf = new T.Mesh(leafGeo, colors[i % colors.length])
    leaf.position.copy(end)
    leaf.rotation.set(-0.55 + (i % 3) * 0.18, a, ((a * 0.22) % 1.1) - 0.55, 'YXZ')
    leaf.scale.setScalar(0.78 + 0.13 * (i % 4))
    const vein = tube(
      [new T.Vector3(0, 0, 0.006), new T.Vector3(0, -0.35, -0.039), new T.Vector3(0, -0.72, -0.19)],
      0.008,
      colors[1],
      10,
    )
    leaf.add(vein)
    plant.add(leaf)
  }
  const vine = [
    new T.Vector3(-0.52, 1, 0.2),
    new T.Vector3(-1.09, 1.23, 0.65),
    new T.Vector3(-1.54, 0.97, 0.98),
    new T.Vector3(-1.92, 0.25, 1),
    new T.Vector3(-2, -0.56, 0.93),
  ]
  plant.add(tube(vine, 0.018, stem))
  for (let i = 0; i < 6; i++) {
    const leaf = new T.Mesh(leafGeo, colors[i % 5])
    leaf.position.copy(new T.CatmullRomCurve3(vine).getPoint(0.3 + i * 0.14))
    leaf.rotation.set(-0.23, 0.1, i % 2 ? 0.65 : -0.68)
    leaf.scale.setScalar(0.95 - i * 0.055)
    plant.add(leaf)
  }
  return plant
}
function createBottle(canvas: HTMLCanvasElement, dimensions: string) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.86
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.1, 60)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 3
  controls.maxDistance = 20
  controls.target.set(0, 0.18, 0)
  const room = new RoomEnvironment()
  const generator = new T.PMREMGenerator(renderer)
  const env = generator.fromScene(room, 0.02)
  room.dispose()
  generator.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = 0.58
  const light = new T.DirectionalLight('#fff4d2', 2.4)
  light.position.set(-4, 8, 6)
  scene.add(light, new T.HemisphereLight(0xffffef, 0xddea97, 0.6))
  const render = () => renderer.render(scene, camera)
  const reset = () => {
    camera.position.set(3.55, 4.15, 10.5)
    controls.update()
    render()
  }
  controls.addEventListener('change', render)
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(2.12, 3.7 / camera.aspect) / 11))
    camera.updateProjectionMatrix()
    render()
  })
  resize.observe(canvas)
  const model = new T.Group()
  const dims = parseDims(dimensions, 'Plastic bottle')
  const scale = dims ? T.MathUtils.clamp((dims.l / dims.h) * 3.5, 0.57, 1.38) : 1
  model.scale.set(1, scale, scale)
  scene.add(model)
  const plastic = new T.MeshPhysicalMaterial({
    color: '#15762b',
    roughness: 0.13,
    metalness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const edge = new T.MeshStandardMaterial({ color: '#428236', roughness: 0.13, metalness: 0.35 })
  const orange = new T.MeshStandardMaterial({ color: '#ff5400', roughness: 0.38 })
  const left = [
    [-2.46, 0],
    [-2.49, 0.39],
    [-2.48, 0.58],
    [-2.38, 0.7],
    [-2.24, 0.776],
    [-2.05, 0.776],
    [-2.02, 0.753],
    [-1.98, 0.778],
    [-1.32, 0.778],
  ]
  const right = [
    [0.98, 0.778],
    [1.55, 0.778],
    [1.59, 0.76],
    [1.62, 0.776],
    [1.85, 0.72],
    [2.05, 0.59],
    [2.28, 0.34],
    [2.4, 0.29],
    [2.58, 0.29],
  ]
  const middle = [
    [-1.32, 0.778],
    [0.98, 0.778],
  ]
  const full = surface(middle, plastic)
  const open = surface(middle, plastic, 0.92)
  model.add(surface(left, plastic), surface(right, plastic), open, full)
  for (const x of [-2.22, -2.1, -1.97, -1.5, 1.1, 1.54, 1.62]) model.add(ring(x, 0.769, 0.018, plastic))
  for (let i = 0; i < 5; i++) {
    const foot = new T.Mesh(new T.SphereGeometry(0.32, 24, 16), plastic)
    foot.position.copy(point(-2.32, 0.435, (i * tau) / 5))
    foot.scale.x = 0.71
    model.add(foot)
  }
  const trim = new T.Group()
  for (const x of [-1.32, 0.98]) {
    trim.add(
      tube(
        Array.from({ length: 32 }, (_, j) => point(x, 0.78, -0.92 + (j * 1.84) / 31)),
        0.009,
        edge,
      ),
    )
  }
  for (const a of [-0.92, 0.92])
    trim.add(tube([point(-1.32, 0.78, a), point(0.98, 0.78, a)], 0.009, edge))
  model.add(trim)
  const cap = surface(
    [
      [2.49, 0.31],
      [2.51, 0.338],
      [2.75, 0.338],
      [2.8, 0.3],
      [2.8, 0],
    ],
    orange,
  )
  model.add(cap, ring(2.415, 0.31, 0.031, edge), ring(2.465, 0.312, 0.018, orange))
  const teeth = new T.InstancedMesh(new T.BoxGeometry(0.224, 0.012, 0.018), orange, 60)
  for (let i = 0; i < 60; i++)
    teeth.setMatrixAt(
      i,
      new T.Matrix4().makeRotationX((i * tau) / 60).setPosition(point(2.635, 0.34, (i * tau) / 60)),
    )
  model.add(teeth)
  const cords = [rope(-1.78), rope(1.36)]
  model.add(...cords)
  const soil = new T.Group()
  const dirt = new T.MeshStandardMaterial({ color: '#322014', roughness: 1 })
  const fill = new T.Mesh(new T.CylinderGeometry(0.697, 0.697, 3.6, 48, 1, false, 0, Math.PI), dirt)
  fill.rotation.z = -Math.PI / 2
  fill.position.x = -0.18
  soil.add(fill)
  const top = new T.Mesh(new T.BoxGeometry(3.6, 0.035, 1.39), dirt)
  top.position.x = -0.18
  soil.add(top)
  const grit = new T.InstancedMesh(new T.DodecahedronGeometry(0.064), dirt, 400)
  for (let i = 0; i < 400; i++)
    grit.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(
        -1.91 + 3.46 * ((i * 0.618) % 1),
        0.01 + 0.04 * Math.sin(i),
        0.65 * Math.sin(123 * i),
      ),
    )
  soil.add(grit)
  const arrows = new T.Group()
  const accent = new T.MeshBasicMaterial({ color: '#f5660f' })
  for (const x of [-1.78, 1.36]) {
    const dir = x < 0 ? -1 : 1
    for (let j = 0; j < 8; j++) {
      const a = j * 0.16 + 0.25
      arrows.add(
        tube([point(x + 0.36 * dir, 1.08, a), point(x + 0.36 * dir, 1.08, a + 0.085)], 0.018, accent, 3),
      )
    }
    const head = new T.Mesh(new T.ConeGeometry(0.083, 0.146, 8), accent)
    head.position.copy(point(x + 0.36 * dir, 1.08, 1.57))
    head.rotation.z = Math.PI
    arrows.add(head)
  }
  model.add(arrows)
  const plant = pothos()
  model.add(soil, plant)
  const grid = new T.GridHelper(26, 56, 0xf2f7cf, 0xfffeeb)
  grid.position.y = -1.23
  grid.material.transparent = true
  grid.material.opacity = 0.26
  scene.add(grid)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(6.7, 2.4),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color(0.09, 0.19, 0.04) } },
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 tint;varying vec2 v;void main(){float d=length((v-.5)*2.);gl_FragColor=vec4(tint,.48*(1.-smoothstep(.18,1.,d)));}',
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(0.18, -1.22, -0.25)
  scene.add(shadow)
  // gaya Clay: abu-abu polos seperti editor 3D, bahan aslinya disimpan untuk kembali ke Realistic
  const clayOf = new Map<T.Material, T.Material>()
  const clay = (color: string, extra: T.MeshStandardMaterialParameters = {}) =>
    new T.MeshStandardMaterial({ color, roughness: 0.72, side: T.DoubleSide, ...extra })
  const shell = clay('#a6a6a6', { transparent: true, opacity: 0.5, depthWrite: false })
  const grey = clay('#c4c4c4')
  const earth = clay('#6f6f6f')
  const cord = clay('#d8d1c1')
  const skins: [T.Mesh, T.Material, T.Material][] = []
  const skin = (root: T.Object3D, pick: (m: T.Material) => T.Material) =>
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.material === accent) return
      const real = o.material as T.Material
      if (!clayOf.has(real)) clayOf.set(real, pick(real))
      skins.push([o, real, clayOf.get(real)!])
    })
  cords.forEach((c) => skin(c, () => cord))
  skin(soil, () => earth)
  skin(plant, () => grey)
  const done = new Set(skins.map(([o]) => o))
  model.traverse((o) => {
    if (o instanceof T.Mesh && !done.has(o)) skin(o, (m) => (m === plastic ? shell : grey))
  })
  const clayGrid = new T.GridHelper(26, 56, THEMES.blender.grid.major, THEMES.blender.grid.minor)
  clayGrid.position.y = -1.23
  clayGrid.visible = false
  scene.add(clayGrid)
  reset()
  return {
    reset,
    zoom(factor: number) {
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
      controls.update()
    },
    orbit() {
      camera.position.applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 4)
      controls.update()
    },
    seek(index: number, f: number) {
      const t = index + f
      arrows.visible = index === 2
      model.rotation.x = t < 1 ? -0.75 * (1 - f) : 0
      model.position.y = -0.09 + 0.18 * clamp(t - 5)
      full.visible = t < 1.48
      open.visible = trim.visible = !full.visible
      cords.forEach((c, i) => {
        const amount = clamp((t - 2) * 1.7 - i * 0.7)
        c.visible = amount > 0
        c.scale.setScalar(1 + (1 - amount) * 0.55)
      })
      soil.visible = t > 3
      soil.scale.y = Math.max(0.001, clamp(t - 3))
      soil.position.y = -0.68 * (1 - soil.scale.y)
      plant.visible = t > 4
      plant.scale.setScalar(Math.max(0.001, clamp(t - 4)))
      render()
    },
    setShading(v: View) {
      const isClay = v === 'clay'
      for (const [mesh, real, flat] of skins) mesh.material = isClay ? flat : real
      grid.visible = !isClay
      clayGrid.visible = isClay
      shadow.material.uniforms.tint.value.setRGB(...(isClay ? ([0, 0, 0] as const) : ([0.09, 0.19, 0.04] as const)))
      light.color.set(isClay ? THEMES.blender.light.sun : '#fff4d2')
      render()
    },
    dispose() {
      resize.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.GridHelper) {
          o.geometry.dispose()
          o.material.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      for (const [, real, flat] of skins) {
        real.dispose()
        flat.dispose()
      }
      env.dispose()
      renderer.dispose()
    },
  }
}
export default function Bottle({
  index,
  progress,
  dimensions,
  shading = 'real',
  onReady,
}: {
  index: number
  progress: number
  dimensions: string
  shading?: View
  onReady: (list: number[]) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    viewer = useRef<ReturnType<typeof createBottle>>(undefined)
  useEffect(() => {
    const scene = createBottle(canvas.current!, dimensions)
    viewer.current = scene
    onReady([3, 3, 3, 3, 3, 3, 0])
    return () => {
      scene.dispose()
      viewer.current = undefined
    }
  }, [dimensions, onReady])
  useEffect(() => {
    viewer.current?.seek(index, progress)
  }, [index, progress, dimensions])
  useEffect(() => {
    viewer.current?.setShading(shading)
  }, [shading, dimensions])
  return (
    <>
      <canvas
        className="canvas"
        ref={canvas}
        aria-label="3D bottle planter. Drag to rotate and scroll to zoom."
      />
      <div className="r3-zoom">
        <button aria-label="Rotate model" onClick={() => viewer.current?.orbit()}>
          <Orbit />
        </button>
        <button aria-label="Zoom in" onClick={() => viewer.current?.zoom(0.8)}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => viewer.current?.zoom(1.25)}>
          <Minus />
        </button>
        <button aria-label="Reset camera" onClick={() => viewer.current?.reset()}>
          <RotateCw />
        </button>
        <button
          aria-label="Toggle fullscreen"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : canvas.current?.parentElement?.requestFullscreen?.()
          }
        >
          <Maximize />
        </button>
      </div>
    </>
  )
}
