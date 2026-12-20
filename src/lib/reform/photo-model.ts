import * as THREE from 'three'
import { EAVES, photoAt, type Look } from '../measure'

type Box = { w: number; h: number; d: number }

/** Foto dengan latar diganti warna benda terdekat, supaya lantai tidak ikut menempel di tepi model. */
function cleanPhoto(img: HTMLImageElement, { mask, width: W, height: H }: Look) {
  const layer = (w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return [c, c.getContext('2d', { willReadFrequently: true })!] as const
  }
  const [small, s] = layer(W, H)
  s.drawImage(img, 0, 0, W, H)
  const px = s.getImageData(0, 0, W, H)
  // inti benda: tepi siluet bercampur warna latar, jadi dilewati
  const inner = mask.map((v, i) =>
    v && mask[i - 1] && mask[i + 1] && mask[i - W] && mask[i + W] && mask[i - W - 1] && mask[i + W + 1]
      ? 1
      : 0,
  )
  const from = new Int32Array(W * H).fill(-1)
  const queue: number[] = []
  const mean = [0, 0, 0]
  inner.forEach((v, i) => {
    if (!v) return
    from[i] = i
    queue.push(i)
    for (let a = 0; a < 3; a++) mean[a] += px.data[i * 4 + a]
  })
  const count = queue.length || 1
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q],
      x = i % W
    for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
      if (j >= 0 && j < W * H && from[j] < 0) {
        from[j] = from[i]
        queue.push(j)
      }
  }
  const src = px.data.slice()
  const cut = s.createImageData(W, H)
  from.forEach((f, i) => {
    if (f >= 0) for (let a = 0; a < 3; a++) px.data[i * 4 + a] = src[f * 4 + a]
    cut.data[i * 4 + 3] = inner[i] ? 255 : 0
  })
  const k = Math.min(1024 / Math.max(img.width, img.height), 1)
  const w = Math.round(img.width * k),
    h = Math.round(img.height * k)
  const [sharp, top] = layer(w, h)
  s.putImageData(cut, 0, 0)
  top.drawImage(small, 0, 0, w, h)
  top.globalCompositeOperation = 'source-in'
  top.drawImage(img, 0, 0, w, h)
  const [out, o] = layer(w, h)
  s.putImageData(px, 0, 0)
  o.drawImage(small, 0, 0, w, h)
  o.drawImage(sharp, 0, 0)
  const color = new THREE.Color().setRGB(
    mean[0] / count / 255,
    mean[1] / count / 255,
    mean[2] / count / 255,
    THREE.SRGBColorSpace,
  )
  return { canvas: out, color }
}

/** Benda tak beraturan: siluet foto yang digembungkan, depan dan belakang memakai foto yang sama. */
function cutoutGeometry({ mask, width: W, height: H }: Look, size: Box) {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1
  const V = W + 1
  const depth = new Float32Array(V * (H + 1)).fill(Infinity)
  let x0 = W,
    x1 = 0,
    y0 = H,
    y1 = 0
  for (let y = 0; y <= H; y++)
    for (let x = 0; x <= W; x++) {
      const near = [inside(x - 1, y - 1), inside(x, y - 1), inside(x - 1, y), inside(x, y)]
      if (near.every(Boolean)) continue
      depth[y * V + x] = 0
      if (!near.some(Boolean)) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  // jarak ke tepi, dua kali sapuan
  const D = Math.SQRT2
  const relax = (i: number, j: number, d: number) => {
    if (depth[j] + d < depth[i]) depth[i] = depth[j] + d
  }
  for (let y = 1; y <= H; y++)
    for (let x = 1; x < W; x++) {
      const i = y * V + x
      relax(i, i - 1, 1)
      relax(i, i - V, 1)
      relax(i, i - V - 1, D)
      relax(i, i - V + 1, D)
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x > 0; x--) {
      const i = y * V + x
      relax(i, i + 1, 1)
      relax(i, i + V, 1)
      relax(i, i + V + 1, D)
      relax(i, i + V - 1, D)
    }
  const kx = size.w / (x1 - x0),
    ky = size.h / (y1 - y0)
  const rim = Math.max(2, Math.min(x1 - x0, y1 - y0) * 0.18)
  // haluskan tangga piksel di tepi
  const pos = new Float32Array(V * (H + 1) * 2)
  for (let i = 0; i < V * (H + 1); i++) {
    pos[i * 2] = i % V
    pos[i * 2 + 1] = Math.floor(i / V)
  }
  const edge: number[] = []
  for (let i = 0; i < V * (H + 1); i++) {
    const x = i % V,
      y = Math.floor(i / V)
    const n = [inside(x - 1, y - 1), inside(x, y - 1), inside(x - 1, y), inside(x, y)].filter(
      Boolean,
    ).length
    if (n > 0 && n < 4) edge.push(i)
  }
  const onEdge = new Set(edge)
  for (let pass = 0; pass < 4; pass++) {
    const next = edge.map((i) => {
      const x = i % V,
        y = Math.floor(i / V)
      // hanya tetangga yang benar-benar dipisahkan batas siluet
      const near = [
        inside(x - 1, y - 1) !== inside(x - 1, y) && onEdge.has(i - 1) ? i - 1 : -1,
        inside(x, y - 1) !== inside(x, y) && onEdge.has(i + 1) ? i + 1 : -1,
        inside(x - 1, y - 1) !== inside(x, y - 1) && onEdge.has(i - V) ? i - V : -1,
        inside(x - 1, y) !== inside(x, y) && onEdge.has(i + V) ? i + V : -1,
      ].filter((j) => j >= 0)
      const mid = [0, 1].map((a) => near.reduce((s, j) => s + pos[j * 2 + a], 0) / (near.length || 1))
      return near.length
        ? [0, 1].map((a) => (pos[i * 2 + a] + mid[a]) / 2)
        : [pos[i * 2], pos[i * 2 + 1]]
    })
    edge.forEach((i, k) => pos.set(next[k], i * 2))
  }
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const ids = [new Map<number, number>(), new Map<number, number>()]
  const vertex = (i: number, side: 0 | 1) => {
    const known = ids[side].get(i)
    if (known !== undefined) return known
    const x = pos[i * 2],
      y = pos[i * 2 + 1]
    const t = Math.min(1, depth[i] / rim)
    const z = (size.d / 2) * Math.sqrt(1 - (1 - t) ** 2)
    points.push((x - (x0 + x1) / 2) * kx, (y1 - y) * ky, side ? -z : z)
    uv.push(x / W, 1 - y / H)
    const id = points.length / 3 - 1
    ids[side].set(i, id)
    // tepi dipakai bersama depan dan belakang supaya tertutup rapat
    if (!depth[i]) ids[1 - side].set(i, id)
    return id
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue
      const a = y * V + x
      for (const side of [0, 1] as const) {
        const [p, q, r, s] = [a, a + 1, a + V, a + V + 1].map((i) => vertex(i, side))
        if (side) index.push(p, q, r, q, s, r)
        else index.push(p, r, q, q, r, s)
      }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

/** Benda bulat dari garis luarnya: diputar mengelilingi sumbu tegak, dengan dasar dan tutup rata. */
function latheGeometry(profile: [number, number][], size: Box) {
  const [foot, top] = [profile[0], profile[profile.length - 1]]
  // titik kembar di sudut supaya dasar dan dinding punya arah cahaya sendiri
  const line: [number, number][] = [
    [0, 0],
    [foot[0] * 0.995, 0],
    ...profile,
    [top[0] * 0.995, 1],
    [0, 1],
  ]
  const geo = new THREE.LatheGeometry(
    line.map(([r, y]) => new THREE.Vector2((r * size.w) / 2, y * size.h)),
    64,
  )
  geo.scale(1, 1, size.d / size.w)
  return geo
}
/** Sedotan: tabung tipis miring di bidang yang menghadap kamera. */
function strawMesh({ from, to, thick, color }: NonNullable<Look['straw']>, size: Box) {
  const a = new THREE.Vector3(from[0] * size.w, (from[1] + 0.5) * size.h, 0),
    b = new THREE.Vector3(to[0] * size.w, (to[1] + 0.5) * size.h, 0)
  const r = (thick * size.w) / 2
  const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 20, 1, true)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide }),
  )
  mesh.position.copy(a).add(b).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize())
  return mesh
}

/**
 * Model 3D yang memakai foto pengguna sebagai permukaannya.
 * `base` adalah bentuk bulat dari library (botol, kaleng, toples); tanpa itu dipakai balok atau siluet.
 */
export function photoModel(img: HTMLImageElement, look: Look, size: Box, base?: THREE.BufferGeometry) {
  const { canvas, color } = cleanPhoto(img, look)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  let geo: THREE.BufferGeometry
  if (!look.pose) geo = cutoutGeometry(look, size)
  else {
    const round = look.profile ? latheGeometry(look.profile, size) : base?.clone()
    geo = round ?? new THREE.BoxGeometry(size.w, size.h, size.d, 14, 14, 14)
    if (!round) geo.translate(0, size.h / 2, 0)
    if (look.gable) {
      const p = geo.attributes.position
      for (let i = 0; i < p.count; i++) {
        const up = (p.getY(i) / size.h - EAVES) / (1 - EAVES)
        if (up > 0) p.setZ(i, p.getZ(i) * (1 - 0.97 * up))
      }
      geo.computeVertexNormals()
    }
    const p = geo.attributes.position,
      n = geo.attributes.normal
    const uv = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const [u, v] = photoAt(
        look,
        [p.getX(i) / size.w, p.getY(i) / size.h - 0.5, p.getZ(i) / size.d],
        [n.getX(i), n.getY(i), n.getZ(i)],
        !!round,
      )
      uv[i * 2] = u
      uv[i * 2 + 1] = 1 - v
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.8,
    envMapIntensity: 0.7,
    side: THREE.DoubleSide,
  })
  const extra = look.pose && look.straw ? strawMesh(look.straw, size) : null
  return { mesh: new THREE.Mesh(geo, material), material, color, extra }
}
