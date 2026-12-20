import { recipeById, RECIPE_FOR, stepInfo } from './reform'
import { recipes, ids } from './catalog'
import { cardImage } from './reform/card'
export const bottleSteps = [
  [
    'Clean the bottle',
    'Rinse a large drink bottle, peel off the label and let it dry. Put the cap back on.',
    '1 clean plastic bottle',
    'part',
  ],
  [
    'Cut a window',
    'Lay the bottle on its side. Mark and cut a window along the top, leaving both ends intact. Smooth the edges and make small drainage holes underneath.',
    'Marker, scissors and sandpaper',
    'scissors',
    'Work on a cutting mat. Cut away from your hands and ask an adult to help.',
  ],
  [
    'Attach the cords',
    'Loop one cord around each end of the bottle. Tie both loops securely.',
    '2 pieces of jute cord',
    'rope',
  ],
  [
    'Add soil',
    'Spoon a shallow layer of potting mix into the bottle. Leave room for the roots.',
    'Light potting mix',
    'fill',
  ],
  [
    'Plant a cutting',
    'Set a rooted cutting in the soil. Tuck more mix around the roots and water lightly over a sink.',
    'A rooted plant cutting',
    'fill',
  ],
  [
    'Hang the planter',
    'Test the knots just above a soft surface. Level the bottle and hang both cords from a sturdy hook.',
    'A secure hook',
    'part',
    'Keep the planter low and away from walkways, children and pets.',
  ],
  [
    'Your bottle planter',
    'Keep the plant in indirect light. Check the knots before watering and let excess water drain over a sink.',
    'A small watering can',
    'fill',
  ],
] as const

export function currentBuild(path: string, index: number) {
  const id = ids.find((id) => id === path)
  const recipe = recipeById(id ? RECIPE_FOR[id] : path)
  if (!recipe) return
  const bottle = path === 'planter'
  const total = bottle ? bottleSteps.length - 1 : recipe.steps.length
  if (!Number.isInteger(index) || index < 0 || index > total) return
  return {
    path,
    index,
    total,
    name: bottle ? 'Bottle planter' : id ? recipes[id].name : recipe.nama,
    step: bottle ? bottleSteps[index][0] : stepInfo(recipe, index).title,
    photo: bottle
      ? '/studio/banner.webp'
      : id
        ? '/studio/' + id + '.webp'
        : cardImage(recipe.id, 'real'),
  }
}
/** Langkah terakhir tiap panduan; `index` -1 berarti selesai atau dihapus dari daftar. */
export type Saves = Record<string, { index: number; at: number }>
/** Paling banyak panduan yang diingat; yang paling lama dibuka dilupakan. */
export const KEEP = 12
export const buildKey = (owner: string) => 'scraplab-builds-' + owner
/** Gabungkan catatan dari perangkat ini dan dari akun: yang paling baru menang. */
export function merge(...all: unknown[]): Saves {
  const out: Saves = {}
  for (const saves of all) {
    if (!saves || typeof saves !== 'object') continue
    for (const [path, v] of Object.entries(saves as Record<string, unknown>)) {
      const { index, at } = (v ?? {}) as { index?: unknown; at?: unknown }
      if (!Number.isInteger(index) || typeof at !== 'number') continue
      if (!out[path] || out[path].at < at) out[path] = { index: index as number, at }
    }
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, KEEP),
  )
}
/** Panduan yang sedang dikerjakan, terbaru dulu. */
export function inProgress(saves: Saves) {
  return Object.entries(saves)
    .filter(([, v]) => v.index >= 0)
    .sort(([, a], [, b]) => b.at - a.at)
    .flatMap(([path, v]) => {
      const build = currentBuild(path, v.index)
      return build ? [build] : []
    })
}
/** Catatan di perangkat ini, termasuk format lama yang hanya menyimpan satu panduan. */
export function readSaves(owner: string): Saves {
  try {
    const old = JSON.parse(localStorage.getItem('scraplab-build-' + owner) || 'null')
    const legacy = old && typeof old.path === 'string' ? { [old.path]: { index: old.index, at: 1 } } : {}
    return merge(legacy, JSON.parse(localStorage.getItem(buildKey(owner)) || 'null'))
  } catch {
    return {}
  }
}
