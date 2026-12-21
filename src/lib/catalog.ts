import { z } from 'zod'
import { RECIPES } from './reform/recipes'
import type { MaterialId } from './reform/types'
export const kinds = [
  'Plastic bottle',
  'Cardboard',
  'Tin can',
  'Fabric',
  'Rope',
  'Wood',
  'Plastic container',
  'Bottle cap',
  'Glass jar',
  'Carton',
  'Paper',
  'Other',
] as const
export type Kind = (typeof kinds)[number]
export const ids = ['planter', 'organizer', 'holder'] as const
export type Key = (typeof ids)[number]
export const ops = [
  'display',
  'highlight',
  'cut',
  'fold',
  'punch',
  'attach',
  'glue',
  'rotate',
  'insert',
  'combine',
  'stack',
  'paint',
] as const
export type Op = (typeof ops)[number]
export const vector = z.tuple([
  z.number().min(-10).max(10),
  z.number().min(-10).max(10),
  z.number().min(-10).max(10),
])
export const stepSchema = z
  .object({
    object: z.string().min(1).max(40),
    operation: z.enum(ops),
    dimensions: vector,
    position: vector,
    rotation: vector,
    target: z.string().max(40),
    duration: z.number().min(1).max(7),
    text: z.string().min(5).max(400),
    tool: z.string().max(100),
    safety: z.string().min(4).max(250),
  })
  .strict()
export type Step = z.infer<typeof stepSchema>
const step = (
  object: string,
  operation: Op,
  text: string,
  tool: string,
  safety: string,
  target = object,
  position: Step['position'] = [0, 0, 0],
  rotation: Step['rotation'] = [0, 0, 0],
): Step =>
  stepSchema.parse({
    object,
    operation,
    text,
    tool,
    safety,
    target,
    position,
    rotation,
    duration: 2.5,
    dimensions: object === 'bottle' ? [1.6, 3.4, 1.6] : object === 'can' ? [1.6, 2.2, 1.6] : [1, 1, 1],
  })
const clean = 'Use only clean, dry materials with no chemical residue.'
const cut = 'Work on a stable mat. Cut away from your hands and ask an adult for help.'
const glue = 'Use non-toxic craft glue. Allow it to dry completely.'
export const recipes = {
  planter: {
    name: 'Hanging planter',
    kind: 'Plastic bottle',
    material: '1 clean plastic bottle',
    extras: '2 lengths of jute cord, soil and a small plant',
    tools: 'Marker, scissors, hole punch',
    category: 'Garden',
    minutes: 25,
    grams: 25,
    cost: 3,
    price: 9,
    level: 'Beginner',
    description: 'Turn a clear bottle into a hanging home for a small trailing plant.',
    steps: [
      step(
        'bottle',
        'display',
        'Wash a large drink bottle and remove the label. Set out two equal lengths of cord.',
        'Cloth',
        clean,
      ),
      step(
        'bottle',
        'highlight',
        'Mark a level line just above the middle. Leave enough depth for the roots.',
        'Marker',
        'Avoid any brittle or cracked plastic.',
      ),
      step(
        'bottle',
        'cut',
        'Carefully separate the top along the line. Smooth the rim and set the top aside for recycling.',
        'Scissors, fine sandpaper',
        cut,
      ),
      step(
        'bottle',
        'punch',
        'Punch two opposite holes about two fingers below the rim. Add drainage holes at the base.',
        'Hole punch',
        'Support the plastic on a mat and keep fingers clear.',
      ),
      step(
        'cord',
        'attach',
        'Thread a cord through each side. Tie a wide stopper knot inside each hole.',
        'Hands',
        'Check for tearing around both holes.',
        'bottle',
        [0, 1.6, 0],
      ),
      step(
        'cord',
        'combine',
        'Join the free ends in a loop. Check the balance over a soft surface.',
        'Hands',
        'Test the knots close to the floor. Keep the load light.',
        'bottle',
        [0, 2, 0],
      ),
      step(
        'plant',
        'insert',
        'Add a little soil and settle the plant into place. Water over a sink.',
        'Spoon',
        'Keep the planter low and away from people or pets.',
        'bottle',
        [0, 0.7, 0],
      ),
    ],
  },
  organizer: {
    name: 'Desk organizer',
    kind: 'Cardboard',
    material: '1 large sheet of corrugated cardboard',
    extras: 'Paper tape, craft glue',
    tools: 'Ruler, pencil, scissors',
    category: 'Storage',
    minutes: 40,
    grams: 180,
    cost: 2,
    price: 12,
    level: 'Intermediate',
    description: 'Make a divided desk tray for notes, pens and the tools you reach for most.',
    steps: [
      step(
        'sheet',
        'display',
        'Flatten a sturdy box. Measure a base wide enough for your stationery and mark four surrounding wall flaps.',
        'Ruler and pencil',
        clean,
      ),
      step(
        'sheet',
        'cut',
        'Cut away the four corners. Save the offcuts to make two dividers and keep the front flap short.',
        'Scissors',
        cut,
      ),
      step(
        'walls',
        'fold',
        'Score each fold with the rounded end of a spoon. Fold all four walls upright.',
        'Spoon, ruler',
        'Keep fingers away from exposed corrugated edges.',
        'base',
        [0, 0, 0],
        [1.57, 0, 0],
      ),
      step(
        'walls',
        'glue',
        'Tape the corners and glue the meeting edges. Hold the walls square as they set.',
        'Paper tape, craft glue',
        glue,
        'base',
      ),
      step(
        'divider',
        'insert',
        'Trim one divider to the inside width and the other to the back compartment depth. Glue them into a T.',
        'Scissors, craft glue',
        cut,
        'base',
        [0, 0.6, 0],
      ),
      step(
        'tools',
        'stack',
        'Once dry, place notes in front and pens in the rear compartments.',
        'Hands',
        'Store light, dry stationery only.',
        'base',
        [0, 1, 0],
      ),
    ],
  },
  holder: {
    name: 'Pencil holder',
    kind: 'Tin can',
    material: '1 clean, smooth-edged tin can',
    extras: 'Paper tape, water-based craft paint',
    tools: 'Cloth, paintbrush',
    category: 'Storage',
    minutes: 15,
    grams: 60,
    cost: 2,
    price: 6,
    level: 'Beginner',
    description: 'Give an empty food can a painted base and keep pencils within reach.',
    steps: [
      step(
        'can',
        'display',
        'Choose a clean, completely smooth rolled-rim can. Soak off the label and dry the can.',
        'Cloth',
        'Discard any can with a sharp edge, rust or a jagged seam.',
      ),
      step(
        'can',
        'rotate',
        'Check every side for dents. Apply a smooth strip of removable tape around the lower third.',
        'Paper tape',
        'Inspect the rim visually. Never run a finger along the edge.',
        'can',
        [0, 0, 0],
        [0, 6.28, 0],
      ),
      step(
        'can',
        'paint',
        'Brush an even band of water-based paint below the tape. Let it dry, then peel off the tape.',
        'Paintbrush',
        'Work in a ventilated room and use non-toxic paint.',
      ),
      step(
        'pencils',
        'insert',
        'Stand the can on a flat surface and place pencils inside.',
        'Hands',
        'Use capped pens or blunt pencils. Keep sharp points out of reach of children.',
        'can',
        [0, 0.9, 0],
      ),
    ],
  },
} as const
export const catalog = ids.map((id) => ({ id, ...recipes[id] }))
/** Jenis sampah ScrapLab untuk tiap bahan 3D. */
export const KIND_OF: Record<MaterialId, Kind> = {
  botol_plastik: 'Plastic bottle',
  kardus_box: 'Cardboard',
  lembar_kardus: 'Cardboard',
  karton_susu: 'Carton',
  kaleng: 'Tin can',
  gelas_plastik: 'Plastic container',
  tutup_botol: 'Bottle cap',
  tali_rafia: 'Rope',
  toples_kaca: 'Glass jar',
  koran: 'Paper',
  kertas: 'Paper',
  tabung_kertas: 'Paper',
  kayu: 'Wood',
  kain: 'Fabric',
}
/** Resep 3D default untuk tiap proyek di katalog ScrapLab. */
export const RECIPE_FOR: Record<Key, string> = {
  planter: 'pot_gantung_botol',
  organizer: 'kotak_organizer_box',
  holder: 'tempat_pensil_kaleng',
}
export type Template = { name: string; kind: Kind; grams?: number; image?: string }
export const isTemplate = (id: string) => id in recipes || RECIPES.some((r) => r.id === id)
/** Proyek yang bisa diselesaikan: tiga proyek katalog, lalu semua resep galeri lewat id resepnya. */
export function templateOf(id: string): Template {
  if (id in recipes) {
    // nama yang tercatat sama dengan nama resep yang dibuka di galeri dan panduan
    const own = RECIPE_FOR[id as Key]
    const r = RECIPES.find((r) => r.id === own)
    return { ...recipes[id as Key], ...(r && { name: r.nama, image: '/recipes/real/' + own + '.webp' }) }
  }
  const r = RECIPES.find((r) => r.id === id)
  if (!r) return { name: 'Project', kind: 'Other' }
  return { name: r.nama, kind: KIND_OF[r.parts[0].bahan], image: '/recipes/real/' + id + '.webp' }
}
export function validatePlan(id: Key, raw: unknown) {
  const expected = recipes[id].steps
  return z
    .array(stepSchema)
    .length(expected.length)
    .parse(raw)
    .map((s, i) => {
      const base = expected[i]
      for (const field of [
        'object',
        'operation',
        'target',
        'dimensions',
        'position',
        'rotation',
        'tool',
      ] as const)
        if (JSON.stringify(s[field]) !== JSON.stringify(base[field]))
          throw Error('Unsupported construction')
      return { ...s, safety: base.safety }
    })
}
export const conditions = ['Clean', 'Needs cleaning', 'Damaged', 'Unsafe'] as const
export type Material = {
  id: string
  name: string
  category: Kind
  quantity: number
  dimensions: string
  weight: number
  condition: (typeof conditions)[number]
  photo: string
  available: boolean
}
export type Preferences = {
  tools: string
  skill: string
  category: string
  budget: number
  minutes: number
  use: string
}
export const defaults: Preferences = {
  tools: '',
  skill: 'Beginner',
  category: 'Any',
  budget: 15,
  minutes: 60,
  use: 'Keep',
}
export function usable(m: Material) {
  return m.quantity > 0 && m.available && m.condition === 'Clean'
}
export function canAutoSave(items: Material[]) {
  return (
    items.length > 0 &&
    items.every((m) => usable(m) && m.weight > 0 && m.name.trim() && m.category !== 'Other')
  )
}
export function rank(materials: Material[], p: Preferences) {
  const stock = materials.filter(usable)
  return catalog
    .map((r) => {
      const match = stock.some((m) => m.category === r.kind)
      const tools = r.tools.split(', ').filter((t) => p.tools.toLowerCase().includes(t.toLowerCase()))
      const score =
        (match ? 100 : 0) +
        (r.cost <= p.budget ? 10 : 0) +
        (r.minutes <= p.minutes ? 10 : 0) +
        (r.level === p.skill ? 4 : 0) +
        (r.category === p.category ? 6 : 0) +
        tools.length * 2 +
        (p.use === 'Sell' ? r.price - r.cost : 0)
      return { ...r, score, match }
    })
    .sort((a, b) => b.score - a.score)
}
export type Outcome = 'Keep' | 'Sell' | 'Donate' | 'Share' | 'Sold' | 'Donated'
/** Satu bahan yang dipakai proyek: berapa buah dan berapa gram yang benar-benar terpakai. */
export type Used = { material_id: string | null; quantity: number; weight: number; kind: Kind }
export type Project = {
  id: string
  /** kunci proyek katalog atau id resep galeri */
  template_id: string
  /** bahan utama */
  material_id: string
  /** semua bahan yang dipakai; proyek lama hanya mencatat bahan utamanya */
  used?: Used[]
  weight: number
  outcome: Outcome
  photo: string
  assessment: string
  created_at: string
  revenue: number
  savings: number
}
export type Listing = {
  id: string
  owner_id: string
  project_id: string | null
  title: string
  description: string
  category: string
  materials: string
  price: number
  photo: string
  location: string
  seller: string
  available: boolean
}
export type RequestPost = {
  id: string
  owner_id: string
  title: string
  description: string
  budget: number
  creator: string
  category: Kind
}
export type Message = {
  id: string
  author_id: string
  body: string
  listing_id?: string
  request_id?: string
  contact: string
}
export type Workspace = {
  materials: Material[]
  projects: Project[]
  listings: Listing[]
  requests: RequestPost[]
  messages: Message[]
  saved: string[]
  name: string
}
export const empty: Workspace = {
  materials: [],
  projects: [],
  listings: [],
  requests: [],
  messages: [],
  saved: [],
  name: '',
}
/** Bahan yang dipakai proyek. Proyek lama hanya punya bahan utama, satu buah. */
export function usedBy(p: Project): Used[] {
  return p.used?.length
    ? p.used
    : [
        {
          material_id: p.material_id,
          quantity: 1,
          weight: p.weight,
          kind: templateOf(p.template_id).kind,
        },
      ]
}
export function complete(w: Workspace, project: Project): Workspace {
  if (w.projects.some((p) => p.id === project.id)) throw Error('Project already completed.')
  const used = usedBy(project)
  const take = new Map<string, number>()
  for (const u of used) {
    const m = w.materials.find((m) => m.id === u.material_id)
    const n = (take.get(u.material_id ?? '') ?? 0) + u.quantity
    if (
      !m ||
      !usable(m) ||
      m.category !== u.kind ||
      !Number.isInteger(u.quantity) ||
      u.quantity < 1 ||
      n > m.quantity ||
      !(u.weight > 0) ||
      u.weight > m.weight * u.quantity
    )
      throw Error('Check your available material and weight.')
    take.set(m.id, n)
  }
  const main = templateOf(project.template_id).kind
  if (!used.some((u) => u.kind === main)) throw Error('Include the ' + main.toLowerCase() + ' you used.')
  const total = Math.round(used.reduce((n, u) => n + u.weight, 0) * 100) / 100
  return {
    ...w,
    materials: w.materials.map((x) =>
      take.has(x.id) ? { ...x, quantity: x.quantity - take.get(x.id)! } : x,
    ),
    projects: [{ ...project, weight: total }, ...w.projects],
  }
}

// Render the proportions of a measured item in the guide's normalized workspace.
export function proportions(id: Key, dimensions: string): [number, number, number] {
  const pair = dimensions.match(/^\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)(?:\s*(?:cm|mm|in))?\s*$/i)
  if (!pair || Number(pair[1]) <= 0 || Number(pair[2]) <= 0) return [1, 1, 1]
  const reference = { planter: 2.125, holder: 1.22, organizer: 1.5 }[id]
  const ratio = Math.min(1.4, Math.max(0.68, Number(pair[1]) / Number(pair[2]) / reference))
  if (id === 'organizer') return [Math.min(1, ratio), 1, Math.min(1, 1 / ratio)]
  const width = Math.min(1, 1 / ratio)
  return [width, Math.min(1, ratio), width]
}
export const alternatives: Partial<Record<Kind, string>> = {
  Fabric:
    'Reusable wrap. Lay a clean square of cloth flat. Center a small gift, fold opposite corners over it, then knot the two free corners. Untie to reuse.',
  Rope: 'Cable tie. Coil a disconnected cable loosely. Wrap clean cord twice around the middle and tie a bow. Untie before use.',
  Wood: 'Plant marker. Select a smooth, untreated stick. Write the plant name in pencil and set it beside the pot.',
  'Plastic container':
    'Parts tray. Wash and dry an intact food container. Add folded paper dividers and sort small craft supplies.',
  'Bottle cap':
    'Paint palette. Wash and dry clean drink caps. Arrange them on a tray and add a dot of water-based paint to each. Keep away from small children.',
}
