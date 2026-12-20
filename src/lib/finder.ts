import type { Kind } from './catalog'
import { RECIPES, missingFor, needsOf, recipeNeeds, projectFor, SUPPLIES, stepInfo } from './reform'

export const levels = ['Beginner', 'Intermediate', 'Advanced', "I'm not sure"]
export const categories = [
  'Garden',
  'Storage',
  'Home decor',
  'Play',
  'Furniture',
  'Everyday items',
  'Surprise me',
]
export const times = [15, 30, 60, 120, 0]
export const timeLabel = (n: number) =>
  !n ? 'No time limit' : n === 60 ? '1 hour' : n === 120 ? '2 hours' : n + ' min'

function category(name: string) {
  if (/bird|plant|garden|seed|water|terrarium|herb|irrigat|bug hotel/i.test(name)) return 'Garden'
  if (/stool|bedside|cat house/i.test(name)) return 'Furniture'
  if (/candle|lamp|chime|lantern|vase|garland|frame|name plate|night light/i.test(name))
    return 'Home decor'
  if (/shaker|stilts|drum|bowling|toss|game|sensory/i.test(name)) return 'Play'
  if (
    /holder|cup|basket|tidy|rack|organizer|caddy|jar|bank|box|drawer|tray|bin|stand|pen pot|pocket|bookends/i.test(
      name,
    )
  )
    return 'Storage'
  return 'Everyday items'
}
const aliases: Record<string, string[]> = {
  'heated nail and pliers': ['Nail', 'Pliers'],
  'nail and hammer': ['Nail', 'Hammer'],
  'Pencil with an eraser end': ['Pencil'],
  'Tape or sandpaper': ['Sandpaper'],
  'Old towel': ['Cloth'],
}
const handTools = [
  'Marker',
  'Pencil',
  'Nail',
  'Pliers',
  'Hammer',
  'Paintbrush',
  'Scissors',
  'Ruler',
  'Cutting mat',
  'Sandpaper',
  'Spoon or small trowel',
  'Funnel',
  'Wooden stick',
  'Cup, lid or compass',
  'Clothes pegs or clips',
  'Long lighter',
  'Candle and lighter',
  'Cloth',
  'Hot glue gun',
  'Craft knife',
  'Hole punch',
]
const normalize = (name: string) => aliases[name] ?? [name[0].toUpperCase() + name.slice(1)]
const unique = (items: string[]) => [...new Set(items)]
const bottle = {
  tapeAlternative: false,
  id: 'planter',
  name: 'Bottle planter',
  category: 'Garden',
  minutes: 25,
  level: 'Beginner',
  needs: { 'Plastic bottle': 1 } as Partial<Record<Kind, number>>,
  tools: ['Marker', 'Scissors', 'Sandpaper', 'Cutting mat'],
  extras: ['Jute cord', 'Potting mix', 'Rooted cutting', 'Hook'],
  route: 'planter',
}
export const guides = [
  bottle,
  ...RECIPES.map((r) => {
    const needs = recipeNeeds(r)
    const all = needs.flatMap((n) => normalize(n.name))
    const tools = unique([
      ...r.steps.flatMap((_, i) => stepInfo(r, i).tools.split(', ').filter(Boolean).flatMap(normalize)),
      ...all.filter((n) => handTools.includes(n)),
    ])
    return {
      tapeAlternative:
        needs.some((n) => n.name === 'Tape or sandpaper') && !needs.some((n) => n.name === 'Sandpaper'),
      id: r.id,
      name: r.nama,
      category: category(r.nama),
      minutes: r.menit,
      level: levels[r.kesulitan - 1],
      needs: needsOf(r),
      tools,
      extras: all.filter((n) => !tools.includes(n)),
      route: r.id === 'pot_gantung_botol' ? r.id : (projectFor(r.id) ?? r.id),
    }
  }),
]
export const tools = unique([...handTools, ...guides.flatMap((g) => g.tools)])
export type Answers = { tools: string[]; skill: string; category: string; minutes: number }
export const groups = ['Ready to build', 'Almost ready', 'More inspiration']
export function findGuides(stock: Partial<Record<Kind, number>>, prefs: Answers) {
  return guides
    .map((g, i) => {
      const missing = i
        ? missingFor(RECIPES[i - 1], stock)
        : stock['Plastic bottle']
          ? []
          : [{ kind: 'Plastic bottle', n: 1 }]
      const missingTools = g.tools.filter(
        (t) =>
          !prefs.tools.includes(t) &&
          !(t === 'Sandpaper' && g.tapeAlternative && prefs.tools.includes('Tape')),
      )
      const gaps = missing.reduce((sum, x) => sum + x.n, 0) + missingTools.length
      const group = gaps === 0 ? 0 : gaps <= 2 ? 1 : 2
      const within = !prefs.minutes || g.minutes <= prefs.minutes
      const suitable =
        prefs.skill === levels[3] || levels.indexOf(g.level) <= levels.indexOf(prefs.skill)
      const chosen = prefs.category === categories[6] || prefs.category === g.category
      const score =
        Number(chosen) * 100 +
        Number(within) * 80 +
        Number(suitable) * 40 +
        Number(!missing.length) * 60 +
        Number(g.level === prefs.skill) * 5 -
        10 * group -
        gaps
      return { ...g, group, missing, missingTools, score, within, suitable, chosen }
    })
    .sort((a, b) => b.score - a.score || a.minutes - b.minutes)
}
export const needsText = (needs: Partial<Record<Kind, number>>) =>
  Object.entries(needs)
    .filter(([k]) => !SUPPLIES.includes(k as Kind))
    .map(([k, n]) => n + ' × ' + k)
    .join(', ')
