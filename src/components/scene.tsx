'use client'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { proportions, type Key, type Step } from '@/lib/catalog'

type V = [number, number, number]
const kraft = '#bd844c',
  ink = '#224631',
  orange = '#db6a22',
  cord = '#bf945c'
function Brick({
  at,
  size,
  tint = kraft,
  rotation = [0, 0, 0],
}: {
  at: V
  size: V
  tint?: string
  rotation?: V
}) {
  return (
    <mesh position={at} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={tint} roughness={0.8} />
    </mesh>
  )
}
function Round({
  at,
  r,
  h,
  tint,
  metal = 0,
  top = r,
}: {
  at: V
  r: number
  h: number
  tint: string
  metal?: number
  top?: number
}) {
  return (
    <mesh position={at}>
      <cylinderGeometry args={[top, r, h, 48]} />
      <meshStandardMaterial color={tint} metalness={metal} roughness={0.42} />
    </mesh>
  )
}
function Ring({ y, r, t = 0.022, tint }: { y: number; r: number; t?: number; tint: string }) {
  return (
    <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[r, t, 10, 64]} />
      <meshStandardMaterial color={tint} metalness={0.22} />
    </mesh>
  )
}
function Thread({ points, width = 0.026, tint = cord }: { points: V[]; width?: number; tint?: string }) {
  const curve = useMemo(() => new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), [points])
  return (
    <mesh>
      <tubeGeometry args={[curve, 28, width, 7]} />
      <meshStandardMaterial color={tint} />
    </mesh>
  )
}
function Pet({ top = false }: { top?: boolean }) {
  const pts = useMemo(
    () =>
      (top
        ? [
            [0.81, 0.04],
            [0.8, 0.16],
            [0.77, 0.22],
            [0.8, 0.3],
            [0.8, 0.7],
            [0.77, 0.78],
            [0.8, 0.84],
            [0.76, 0.96],
            [0.64, 1.1],
            [0.27, 1.34],
            [0.23, 1.5],
          ]
        : [
            [0, -1.14],
            [0.55, -1.31],
            [0.73, -1.29],
            [0.8, -1.16],
            [0.8, -0.97],
            [0.76, -0.91],
            [0.8, -0.84],
            [0.8, -0.52],
            [0.76, -0.46],
            [0.8, -0.4],
            [0.81, 0.04],
          ]
      ).map(([x, y]) => new T.Vector2(x, y)),
    [top],
  )
  return (
    <mesh>
      <latheGeometry args={[pts, 64]} />
      <meshPhysicalMaterial
        transparent
        opacity={0.42}
        color="#6fc3b5"
        side={T.DoubleSide}
        roughness={0.18}
        clearcoat={1}
        depthWrite={false}
      />
    </mesh>
  )
}
function Leaf({ i }: { i: number }) {
  const geometry = useMemo(() => {
    const leaf = new T.Shape()
    leaf.moveTo(0, 0)
    leaf.bezierCurveTo(-0.2, 0.26, -0.55, -0.05, 0, -0.7)
    leaf.bezierCurveTo(0.55, -0.05, 0.2, 0.26, 0, 0)
    const g = new T.ShapeGeometry(leaf),
      p = g.attributes.position
    for (let n = 0; n < p.count; n++) p.setZ(n, Math.abs(p.getX(n)) * 0.52 - p.getY(n) ** 2 * 0.35)
    g.computeVertexNormals()
    return g
  }, [])
  const distance = 0.35 + 0.15 * (i % 4),
    height = 0.88 - (i % 5) * 0.2
  const color = ['#569026', '#336820', '#7eac29', '#40691d'][i % 4]
  return (
    <group rotation={[0, i * 2.4, 0]}>
      <Thread
        points={[
          [0, -0.2, 0],
          [0, height * 0.88, distance * 0.55],
          [0, height, distance],
        ]}
        tint="#5b832d"
        width={0.014}
      />
      <group
        position={[0, height, distance]}
        rotation={[-0.55 - (i % 4) * 0.31, 0.32 * Math.sin(i), i % 2 ? 0.36 : -0.36]}
        scale={1 + (i % 3) * 0.26}
      >
        <mesh geometry={geometry}>
          <meshStandardMaterial color={color} side={T.DoubleSide} />
        </mesh>
        <Thread
          points={[
            [0, 0, 0.01],
            [0, -0.28, -0.016],
            [0, -0.6, -0.12],
          ]}
          tint="#a4bf46"
          width={0.008}
        />
      </group>
    </group>
  )
}
function Component({ name, focus, children }: { name: string; focus: string; children: ReactNode }) {
  return <group visible={!focus || focus === name}>{children}</group>
}
function Planter({ at, focus }: { at: (op: string) => number; focus: string }) {
  const lift = at('cut'),
    holes = at('punch'),
    tie = at('attach'),
    join = at('combine'),
    fill = at('insert')
  return (
    <group>
      <Component name="Bottle" focus={focus}>
        <Pet />
        {[-1.27, -0.94, -0.48, 0.04].map((y) => (
          <Ring y={y} r={y === -1.27 ? 0.735 : 0.795} t={0.014} tint="#86bcb4" key={y} />
        ))}
        {lift < 1 && (
          <group position={[lift * 2, lift * 2, 0]} rotation={[0, 0, -lift * 1.2]}>
            <Pet top />
            {[0.2, 0.8].map((y) => (
              <Ring key={y} r={0.78} y={y} tint="#82b4ad" t={0.012} />
            ))}
            <Round at={[0, 1.55, 0]} r={0.24} h={0.24} tint={ink} />
          </group>
        )}
        {at('highlight') > 0 && lift < 1 && (
          <Ring y={0.04} r={0.822} tint={orange} t={0.04 * at('highlight')} />
        )}
        {holes > 0 &&
          [-1, 1].map((i) => (
            <group key={i} scale={holes} position={[0.8 * i, -0.15, 0]} rotation={[0, Math.PI / 2, 0]}>
              <mesh>
                <circleGeometry args={[0.061]} />
                <meshStandardMaterial color="#132625" side={T.DoubleSide} />
              </mesh>
              <mesh>
                <torusGeometry args={[0.065, 0.009, 8, 32]} />
                <meshStandardMaterial color="#dae6d9" />
              </mesh>
            </group>
          ))}
      </Component>
      <Component name="Cord" focus={focus}>
        {[-1, 1].map((i) => (
          <group key={i} position={[i * (1 - tie) * 0.58, 0, 0]}>
            <Thread
              points={[
                [i * 0.74, -0.2, 0],
                [i * 0.87, -0.14, 0],
                [i * (0.84 - join * 0.36), 0.69, 0.02],
                [i * (0.83 - join * 0.8), 1.68, 0],
              ]}
              width={0.036}
            />
            <Round at={[i * 0.76, -0.16, 0]} r={0.081} h={0.13} tint={cord} />
          </group>
        ))}
        {join > 0 && (
          <group scale={join}>
            {[0, 1, 2].map((j) => (
              <Ring key={j} y={0.02 - j * 0.049} r={0.81} t={0.032} tint={cord} />
            ))}
            <Round at={[0, 1.66, 0]} r={0.08} h={0.17} tint={cord} />
          </group>
        )}
      </Component>
      {fill > 0 && (
        <Component name="Plant" focus={focus}>
          <group position={[0, 1.8 * (1 - fill), 0]} scale={fill}>
            <Round at={[0, -0.69, 0]} r={0.71} h={1.04} tint="#513222" />
            {Array.from({ length: 19 }, (_, i) => (
              <Leaf i={i} key={i} />
            ))}
          </group>
        </Component>
      )}
    </group>
  )
}
function Pencils() {
  return (
    <>
      {[ink, orange, '#e8b636', '#993f23', '#548687', '#ba855d', orange].map((c, i) => (
        <group
          key={i}
          position={[Math.sin(i * 5) * 0.39, 0, Math.cos(i * 5) * 0.37]}
          rotation={[Math.cos(i * 5) * 0.14, i, -Math.sin(i * 5) * 0.14]}
        >
          <Round at={[0, 0.72 + 0.08 * (i % 3), 0]} r={0.063} h={1.58 + (i % 3) * 0.16} tint={c} />
          <Round at={[0, 1.605 + (i % 3) * 0.16, 0]} r={0.065} top={0.012} h={0.19} tint="#efc898" />
          <Round at={[0, 1.72 + (i % 3) * 0.16, 0]} r={0.016} top={0} h={0.07} tint="#352c22" />
        </group>
      ))}
    </>
  )
}
function Holder({
  at,
  focus,
  rotation,
}: {
  at: (op: string) => number
  focus: string
  rotation: number
}) {
  const paint = at('paint'),
    pencils = at('insert')
  return (
    <group rotation={[0, at('rotate') * rotation, 0]} position={[0, -0.38, 0]}>
      <Component name="Can" focus={focus}>
        <mesh>
          <cylinderGeometry args={[0.8, 0.8, 1.95, 64, 1, true]} />
          <meshStandardMaterial side={T.DoubleSide} metalness={0.58} color="#b6b9b2" roughness={0.29} />
        </mesh>
        <Round at={[0, -0.97, 0]} r={0.8} h={0.04} tint="#8f918f" />
        {Array.from({ length: 20 }, (_, i) => (
          <Ring
            key={i}
            y={-0.95 + i * 0.1}
            t={i === 0 || i === 19 ? 0.04 : 0.019}
            r={0.798}
            tint={i < paint * 7 ? orange : '#c1c7c5'}
          />
        ))}
        {at('rotate') > 0 && paint < 1 && <Ring y={-0.26} r={0.821} tint="#e7cf88" t={0.045} />}
        {paint > 0 && (
          <Round at={[0, -0.97 + 0.35 * paint, 0]} r={0.815} h={0.7 * paint} tint={orange} />
        )}
      </Component>
      {pencils > 0 && (
        <Component name="Pencils" focus={focus}>
          <group position={[0, 2.2 * (1 - pencils), 0]} scale={[1, 1.17, 1]}>
            <Pencils />
          </group>
        </Component>
      )}
    </group>
  )
}
function Organizer({
  at,
  focus,
  rotation,
}: {
  at: (op: string) => number
  focus: string
  rotation: number
}) {
  const cut = at('cut'),
    fold = at('fold'),
    angle = rotation * fold,
    glue = at('glue'),
    divider = at('insert'),
    stack = at('stack')
  return (
    <group scale={0.53 + 0.42 * fold} position={[0, -0.65 * fold, 0]}>
      <Component name="Box" focus={focus}>
        <Brick at={[0, 0, 0]} size={[2.9, 0.07, 1.95]} />
        {[-1, 1].map((i) => (
          <group key={i}>
            <group position={[1.45 * i, 0, 0]} rotation={[0, 0, i * angle]}>
              <Brick at={[0.8 * i, 0, 0]} size={[1.6, 0.07, 1.95]} />
            </group>
            <group position={[0, 0, i * 0.975]} rotation={[-i * angle, 0, 0]}>
              <Brick at={[0, 0, i < 0 ? -0.8 : 0.34]} size={[2.9, 0.07, i < 0 ? 1.6 : 0.68]} />
            </group>
            {cut < 1 &&
              [-1, 1].map((j) => (
                <Brick
                  key={j}
                  at={[(2.25 + cut * 1.5) * i, -cut, j < 0 ? -1.775 : 1.315]}
                  size={[1.6, 0.07, j < 0 ? 1.6 : 0.68]}
                />
              ))}
            {glue > 0 &&
              [-1, 1].map((j) => (
                <Brick
                  key={j}
                  at={[1.44 * i, (j < 0 ? 0.8 : 0.34) * glue, j * 0.97]}
                  size={[0.1, (j < 0 ? 1.6 : 0.68) * glue, 0.1]}
                  tint="#e8c995"
                />
              ))}
          </group>
        ))}
      </Component>
      {divider > 0 && (
        <Component name="Dividers" focus={focus}>
          <group position={[0, 2 * (1 - divider), 0]}>
            <Brick at={[0, 0.64, 0.19]} size={[2.85, 1.28, 0.075]} />
            <Brick at={[0, 0.79, -0.39]} size={[0.07, 1.58, 1.14]} />
          </group>
        </Component>
      )}
      {stack > 0 && (
        <Component name="Stationery" focus={focus}>
          <group position={[0, 2 * (1 - stack), 0]}>
            <group position={[-0.73, 0.82, -0.36]}>
              <Pencils />
            </group>
            <Brick
              at={[0.72, 1.14, -0.39]}
              size={[0.62, 2.28, 0.1]}
              tint={ink}
              rotation={[0, 0, 0.16]}
            />
            {[0, 1, 2].map((i) => (
              <Brick
                key={i}
                at={[0, 0.54 - i * 0.06, 0.41 + i * 0.15]}
                size={[2.1, 1.05 - i * 0.12, 0.08]}
                tint={i === 1 ? '#e8c590' : '#f7efd5'}
              />
            ))}
          </group>
        </Component>
      )}
    </group>
  )
}
function Controller({ control }: { control: React.RefObject<OrbitControls | null> }) {
  const { camera, gl, invalidate } = useThree()
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.minDistance = 3.6
    c.maxDistance = 13
    c.maxPolarAngle = Math.PI * 0.9
    c.addEventListener('change', () => invalidate())
    control.current = c
    c.saveState()
    return () => {
      c.dispose()
      control.current = null
    }
  }, [camera, gl, invalidate, control])
  return null
}
export type SceneProps = {
  id: Key
  steps: readonly Step[]
  index: number
  progress: number
  focus: string
  dimensions: string
  fallback: ReactNode
}
export default function Scene({ id, steps, index, progress, focus, dimensions, fallback }: SceneProps) {
  const control = useRef<OrbitControls | null>(null)
  function at(op: string) {
    const i = steps.findIndex((s) => s.operation === op)
    return i < 0 || i > index ? 0 : i === index ? progress : 1
  }
  return (
    <div
      className="canvas"
      tabIndex={0}
      aria-label="Interactive model. Drag to orbit, right-drag to pan, scroll to zoom. Use arrow keys to turn."
      onKeyDown={(e) => {
        const c = control.current
        if (!c || !e.key.startsWith('Arrow')) return
        e.preventDefault()
        const a = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        c.object.position
          .sub(c.target)
          .applyAxisAngle(new T.Vector3(0, 1, 0), a * 0.24)
          .add(c.target)
        if (!a) c.object.position.y += e.key === 'ArrowUp' ? 0.35 : -0.35
        c.update()
      }}
    >
      <Canvas
        fallback={fallback}
        dpr={[1, 1.6]}
        frameloop="demand"
        camera={{ position: [3.1, 2.45, 6.6], fov: 39 }}
        gl={{ alpha: true, antialias: true }}
      >
        <hemisphereLight args={['#fffdec', '#c5bb9c', 1.65]} />
        <directionalLight position={[4, 7, 4]} intensity={2.1} />
        <directionalLight position={[-4, 1, -3]} intensity={1.3} />
        <Suspense fallback={null}>
          <group scale={proportions(id, dimensions)} rotation={[0, (at('display') - 1) * 0.8, 0]}>
            {id === 'planter' ? (
              <Planter at={at} focus={focus} />
            ) : id === 'organizer' ? (
              <Organizer
                at={at}
                rotation={steps.find((s) => s.operation === 'fold')!.rotation[0]}
                focus={focus}
              />
            ) : (
              <Holder
                at={at}
                rotation={steps.find((s) => s.operation === 'rotate')!.rotation[1]}
                focus={focus}
              />
            )}
          </group>
        </Suspense>
        <Controller control={control} />
      </Canvas>
      <div className="zoom">
        {['+', '−', 'Reset'].map((v, i) => (
          <button
            key={v}
            aria-label={['Zoom in', 'Zoom out', 'Reset camera'][i]}
            onClick={() => {
              const c = control.current
              if (!c) return
              if (i === 2) c.reset()
              else
                c.object.position
                  .sub(c.target)
                  .multiplyScalar(i === 1 ? 1.25 : 0.8)
                  .add(c.target)
              c.update()
            }}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  )
}
