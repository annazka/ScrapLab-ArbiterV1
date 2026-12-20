import { SIMPUL_INFO } from './actions'
import { MATERIAL_BY_ID } from './materials'
import type { MaterialId, Recipe, Step, Tool } from './types'

// Panduan rinci per langkah: urutan kerja bernomor dan daftar barang yang dibutuhkan langkah itu.
// Ditulis dari parameter resep, jadi resep baru (termasuk dari Gemini) langsung punya panduan.
// Resep boleh menimpanya dengan step.cara kalau caranya khusus.

export const TOOL_NAME: Record<Tool, string> = {
  gunting: 'scissors',
  cutter: 'craft knife',
  paku_panas: 'heated nail and pliers',
  paku_palu: 'nail and hammer',
  lem_tembak: 'hot glue gun',
  lem_putih: 'white craft glue',
  selotip: 'tape',
  penggaris: 'ruler',
  kuas: 'paintbrush',
}

/** Nama bagian untuk ditampilkan: "botol_A" → "bottle A", "sekat_1" → "divider 1". */
const PART_WORD: Record<string, string> = {
  botol: 'bottle',
  kaleng: 'tin',
  sekat: 'divider',
  dudukan: 'seat',
  alas: 'base',
  karton: 'carton',
  toples: 'jar',
  gelas: 'cup',
  tutup: 'lid',
  tali: 'rope',
  eco: 'ecobrick',
  kertas: 'paper',
  koran: 'newspaper',
  box: 'box',
  tabung: 'roll',
  sampul: 'cover',
}
export const partName = (id: string) =>
  id
    .split('_')
    .map((w) => PART_WORD[w] ?? w)
    .join(' ')

export function anchorLabel(r: Recipe, partId: string, anchor: string) {
  const p = r.parts.find((x) => x.id === partId)
  const m = p && MATERIAL_BY_ID[p.bahan]
  // "Bottle base" → "base": nama bendanya sudah disebut di kalimat
  return (m?.anchors.find((a) => a.id === anchor)?.label ?? anchor)
    .toLowerCase()
    .replace(/^(bottle|tin|cup) /, '')
}
/** "on the upper body" / "near the rim" */
const at = (label: string) => (/^near /.test(label) ? label : `on the ${label}`)

/** Kata benda pendek untuk bahan: "bottle", "box", "tin". */
const NOUN: Record<MaterialId, [string, string]> = {
  botol_plastik: ['bottle', 'bottles'],
  kardus_box: ['box', 'boxes'],
  lembar_kardus: ['card sheet', 'card sheets'],
  karton_susu: ['carton', 'cartons'],
  kaleng: ['tin', 'tins'],
  gelas_plastik: ['cup', 'cups'],
  tutup_botol: ['cap', 'caps'],
  tali_rafia: ['rope', 'ropes'],
  toples_kaca: ['jar', 'jars'],
  koran: ['sheet', 'sheets'],
  kertas: ['sheet', 'sheets'],
  tabung_kertas: ['roll', 'rolls'],
  kayu: ['board', 'boards'],
  kain: ['cloth', 'cloths'],
}

export type NeedIcon =
  | 'part'
  | 'knife'
  | 'scissors'
  | 'ruler'
  | 'pencil'
  | 'mat'
  | 'nail'
  | 'hammer'
  | 'glue'
  | 'tape'
  | 'brush'
  | 'paint'
  | 'rope'
  | 'fill'
  | 'flame'
  | 'pliers'
  | 'paper'
  | 'clip'
export type Need = { name: string; note?: string; icon: NeedIcon }

const SIZE_NAME: Record<string, string> = {
  '1500ml': '1.5 L',
  '600ml': '600 ml',
  '330ml': '330 ml',
  '200ml': '200 ml',
  '1L': '1 L',
  sepatu: 'shoebox',
  mie: 'large',
  kecil: 'small',
  sedang: 'medium',
  susu: 'milk tin',
  dangkal: 'wide shallow tin',
  biskuit: 'biscuit tin',
  standar: 'standard',
  lembar: 'sheet',
  a4: 'A4',
  a3: 'A3',
  tisu: 'toilet roll',
  dapur: 'kitchen roll',
}
export const sizeName = (k: string) => SIZE_NAME[k] ?? k

const kindOf = (r: Recipe, id: string) => r.parts.find((p) => p.id === id)
const matOf = (r: Recipe, id: string) => {
  const p = kindOf(r, id)
  return p ? MATERIAL_BY_ID[p.bahan] : undefined
}
const solids = (r: Recipe, ids: string[]) => ids.filter((id) => matOf(r, id)?.shape !== 'rope')
/** "the bottle" / "each of the 3 bottles" */
function what(r: Recipe, ids: string[]) {
  const s = solids(r, ids)
  const m = matOf(r, s[0] ?? ids[0])
  const [one, many] = m ? NOUN[m.id] : ['part', 'parts']
  return s.length > 1 ? `each of the ${s.length} ${many}` : `the ${one}`
}
/** Nama sekelompok bagian: "bottle A", "bottles A and B", "all 7 bottles". */
function group(r: Recipe, ids: string[]) {
  const s = solids(r, ids)
  if (s.length > 2) {
    const m = matOf(r, s[0])
    return `all ${s.length} ${m ? NOUN[m.id][1] : 'pieces'}`
  }
  return s.map((x) => 'the ' + partName(x)).join(' and ')
}
const round = (r: Recipe, id: string) =>
  ['lathe', 'cylinder', 'disc'].includes(matOf(r, id)?.shape ?? '')
const plural = (n: number, a: string, b = a + 's') => `${n} ${n === 1 ? a : b}`
const n1 = (x: number) => String(+x.toFixed(1))

type Fill =
  | 'tanah'
  | 'air'
  | 'kerikil'
  | 'pasir'
  | 'biji'
  | 'pensil'
  | 'lampu'
  | 'teh'
  | 'lilin'
  | 'plastik'
  | 'alat'
  | 'beras'
  | 'lain'
export function fillKind(txt: string): Fill {
  const t = txt.toLowerCase()
  if (/tea ?light/.test(t)) return 'teh'
  if (/fairy|\blights?\b|\bled\b/.test(t)) return 'lampu'
  if (/cutlery|spoon|fork|utensil/.test(t)) return 'alat'
  if (/gravel|pebble|stone/.test(t)) return 'kerikil'
  if (/sand/.test(t)) return 'pasir'
  if (/soil/.test(t)) return 'tanah'
  if (/wax|candle/.test(t)) return 'lilin'
  if (/\bwater\b/.test(t)) return 'air'
  if (/pencil|\bpens?\b|stationery|brush/.test(t)) return 'pensil'
  if (/rice|beans/.test(t)) return 'beras'
  if (/seed/.test(t)) return 'biji'
  if (/plastic|bag/.test(t)) return 'plastik'
  return 'lain'
}

/** Langkah sebelumnya yang membuat lubang di dasar (untuk saran menyiram). */
const drained = (r: Recipe, s: Step) =>
  r.steps.some(
    (x) =>
      x.aksi === 'lubangi' &&
      x.target.some((t) => s.target.includes(t)) &&
      /alas|dasar/.test(String((x.params as any).anchor)),
  )

function cutSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  const id = solids(r, s.target)[0] ?? s.target[0]
  const many = solids(r, s.target).length > 1
  const m0 = matOf(r, id)
  const repeat = many ? [`Repeat for the other ${m0 ? NOUN[m0.id][1] : 'pieces'}.`] : []
  if (p.ukuran) {
    const { w, d, bulat } = p.ukuran
    const pieces = s.target.length
    return bulat
      ? [
          `Find a cup or lid about ${n1(w)} cm across, or set a compass to ${n1(w / 2)} cm, and draw the circle on the sheet.`,
          'Cut just outside the line with scissors, turning the sheet rather than the scissors.',
          pieces > 1 ? `Cut ${pieces} circles the same way.` : 'Trim the edge smooth.',
        ]
      : [
          `Draw a ${n1(w)} × ${n1(d)} cm rectangle with a pencil and ruler. Use the corner of a book to keep the corners square.`,
          'Lay the ruler along a line and draw the craft knife down it lightly. Go over it two or three times until it cuts through.',
          pieces > 1
            ? `Cut ${pieces} pieces the same size. Draw them side by side so they share edges.`
            : 'Cut the other three sides the same way.',
        ]
  }
  if (round(r, id))
    return [
      `Slip a rubber band around ${what(r, s.target)} ${n1(p.tinggi)} cm up from the bottom and check it sits level all the way round.`,
      'Trace along the band with a marker, then take the band off.',
      'Push the tip of the craft knife through the line to start a slit, then finish the cut with scissors.',
      'Wrap the cut edge with tape or rub it with sandpaper so it will not scratch.',
      ...repeat,
    ]
  if (p.miring)
    return [
      `Mark ${n1(p.tinggi)} cm up at both front corners and ${n1(p.miring.tinggiAkhir)} cm up at both back corners.`,
      'On each side, join the front mark to the back mark with a ruler to draw a sloping line. Draw straight lines across the front and the back.',
      'Score the lines lightly with a craft knife, then cut through a few centimetres at a time.',
      'Lift off the top piece and trim any rough edges.',
      ...repeat,
    ]
  return [
    `Measure ${n1(p.tinggi)} cm up from the bottom at each corner of ${what(r, s.target)} and mark it with a pencil.`,
    'Join the marks with a ruler so the line runs all the way around.',
    'Score the line lightly with a craft knife, then cut through a few centimetres at a time. Turn the box instead of reaching across the blade.',
    'Lift off the top part and trim any rough edges.',
    ...repeat,
  ]
}

function holeSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  const alat = s.alat ?? ['paku_panas']
  const id = solids(r, s.target)[0] ?? s.target[0]
  const anchors: string[] = Array.isArray(p.anchor) ? p.anchor : p.anchor ? [p.anchor] : []
  const where = anchors.length ? anchors.map((a) => anchorLabel(r, id, a)).join(' and ') : 'marked spot'
  const up = p.tinggi ? `, ${n1(p.tinggi)} cm up from the bottom` : ''
  if (p.bentuk === 'celah')
    return [
      `Draw a ${n1(p.panjang)} × ${n1(p.diameter)} cm slot ${at(where)}${up}, using a ruler to keep the sides straight.`,
      'Push the craft knife tip in at one corner and cut along each line.',
      'Press the piece out and trim any loose bits so nothing catches.',
    ]
  const count = `${plural(p.jumlah ?? 1, 'hole')}`
  const mark = `Mark ${count} ${at(where)} of ${what(r, s.target)}${up}. Space them evenly.`
  if (alat.includes('cutter') || (p.diameter ?? 0) >= 1.5)
    return [
      `Draw ${plural(p.jumlah ?? 1, 'circle')} ${n1(p.diameter)} cm across ${at(where)}${up}. A coin or bottle cap makes a good template.`,
      'Pierce the middle with the craft knife tip, cut out to the line, then work round the circle.',
      'Smooth the edge with a strip of tape or a little sandpaper.',
    ]
  if (alat.includes('paku_palu')) {
    const tin = matOf(r, id)?.id === 'kaleng'
    const side = tin && !anchors.includes('alas')
    return [
      ...(side
        ? ['Fill the tin with water and freeze it overnight. The ice keeps the tin from denting.']
        : []),
      mark,
      `Rest it on a folded towel and tap a nail through each mark with a hammer.${p.diameter > 0.4 ? ' Wiggle the nail to widen the hole a little.' : ''}`,
      side
        ? 'Let the ice melt, empty the tin and dry it.'
        : 'Check the holes from inside for sharp burrs and flatten them with the hammer.',
    ]
  }
  return [
    mark,
    'Hold a nail with pliers and heat the tip in a candle flame for about 20 seconds.',
    'Press the hot nail into each mark and let it melt through. Do not force it.',
    `Reheat the nail when it stops melting.${p.diameter > 0.4 ? ` Circle it gently to open each hole to about ${n1(p.diameter)} cm.` : ''} Let the plastic cool before you touch the edges.`,
  ]
}

function foldSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  const sheet = matOf(r, s.target[0])?.shape === 'sheet'
  if (sheet)
    return [
      'Draw the fold line with a pencil and ruler.',
      'Run the back of a butter knife along the line, pressing hard, to crease it.',
      'Fold along the crease and press it flat with your thumbnail.',
    ]
  if (p.flap === 'dalam')
    return [
      'Press a ruler edge firmly along the base of the two short flaps (left and right) to crease them.',
      'Fold both short flaps inward so they lie flat.',
    ]
  if (p.flap === 'luar')
    return [
      'Crease the two long flaps (front and back) along their base with a ruler.',
      'Fold them down over the short flaps and press flat.',
    ]
  return [
    'Crease all four flaps along their base with a ruler.',
    'Fold the short flaps in first, then fold the long flaps down over them.',
  ]
}

const POSISI: Record<string, string> = {
  atas: 'on top of',
  dalam: 'inside',
  sisi_kiri: 'on the left side of',
  sisi_kanan: 'on the right side of',
  depan: 'on the front of',
  belakang: 'on the back of',
  rapat: 'packed tightly together',
  tumpuk: 'stacked on',
}
function placeLine(r: Recipe, s: Step): string | null {
  if (!s.pasang) return null
  const ke = s.pasang.ke ? (Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]) : []
  const bagian = (s.pasang.bagian ?? s.target).filter((id) => !ke.includes(id))
  const whatTxt = group(r, bagian).replace(/^all /, 'the ')
  const keTxt = group(r, ke).replace(/^all /, 'the ')
  if (s.pasang.posisi === 'rapat' && (s.params as any).jarak)
    return `Set out ${whatTxt} with a gap between them.`
  return s.pasang.posisi === 'rapat'
    ? `Push ${whatTxt} together so they touch, side by side.`
    : `Place ${whatTxt} ${POSISI[s.pasang.posisi]} ${keTxt}.`
}

function glueSteps(r: Recipe, s: Step): string[] {
  const tool = (s.alat ?? ['lem_tembak'])[0]
  const out: string[] = []
  const place = placeLine(r, s)
  if (place)
    out.push(
      `Dry run first: ${place.charAt(0).toLowerCase() + place.slice(1)} Check it fits, then take it apart.`,
    )
  if (tool === 'lem_tembak')
    out.push('Plug in the glue gun and let it heat for 3 to 5 minutes. Keep it on a scrap of card.')
  if (tool === 'lem_putih') out.push('Squeeze a little glue onto scrap card so it flows evenly.')
  const groups = new Map<string, string[]>()
  for (const g of s.lem ?? []) {
    const key = [g.bentuk, g.jumlahTitik ?? '', g.panjang ?? '', anchorLabel(r, g.on, g.anchor)].join(
      '|',
    )
    groups.set(key, [...(groups.get(key) ?? []), g.on])
  }
  for (const [key, on] of groups) {
    const [bentuk, n, panjang, where] = key.split('|')
    const shape =
      bentuk === 'titik'
        ? plural(+n || 4, 'dot')
        : { garis: 'a line', zigzag: 'a zigzag', keliling: 'a line all the way around' }[bentuk] +
          (panjang ? ` about ${n1(+panjang)} cm long` : '')
    const who =
      on.length > 1 ? `each of ${group(r, on).replace(/^all /, 'the ')}` : `the ${partName(on[0])}`
    out.push(`${tool === 'selotip' ? 'Tape' : 'Apply glue as ' + shape} ${at(where)} of ${who}.`)
  }
  if (place) out.push(place)
  out.push(
    tool === 'lem_tembak'
      ? 'Press the parts together straight away and hold for 30 seconds while the glue sets.'
      : tool === 'lem_putih'
        ? 'Press together and hold with clothes pegs or clips. Leave for 10 minutes.'
        : 'Smooth the tape down firmly with your thumb.',
  )
  return out
}

/** Berapa tali yang bertemu di titik gantung, dari langkah `ulir` sebelumnya. */
function ropesUp(r: Recipe, s: Step): number {
  const before = r.steps.slice(0, r.steps.indexOf(s))
  const u = before.findLast((x) => x.aksi === 'ulir')
  if (!u) return 1
  const p = u.params as any
  if (p.gaya === 'barel') return 2
  const pots = u.target.filter((id) => matOf(r, id)?.shape !== 'rope')
  if (p.terpisah) return pots.length
  const holes = before.findLast(
    (x) =>
      x.aksi === 'lubangi' && x.target.includes(pots[0]) && Number((x.params as any).diameter) <= 1.2,
  )
  return Number((holes?.params as any)?.jumlah ?? 1)
}

function tieSteps(r: Recipe, s: Step): string[] {
  const out: string[] = []
  const knots = new Set<string>()
  for (const t of s.ikat ?? []) {
    const solid = t.on.find((id) => matOf(r, id)?.shape !== 'rope')
    const who = t.on.filter((id) => matOf(r, id)?.shape !== 'rope')
    const times = t.lilitan === 1 ? 'once' : t.lilitan === 2 ? 'twice' : t.lilitan + ' times'
    if (solid) {
      out.push(
        `Wrap the rope ${times} around the ${anchorLabel(r, solid, t.anchor)} of ${group(r, who).replace(/^the /, '')}, keeping it tight.`,
      )
      const lines = SIMPUL_INFO[t.simpul]
      for (const line of t.samping ? lines.slice(0, 2) : lines) knots.add(line)
      if (t.samping) {
        knots.add('Bend the long end back on itself so it makes a loop beside the neck.')
        knots.add('Wrap the end around both ropes twice, push it through the two wraps and pull tight.')
      }
    } else {
      const n = ropesUp(r, s)
      const all = n === 2 ? 'both ropes' : `all ${n} ropes`
      const length = t.sisaTali ?? 15
      if (n > 1) {
        out.push(`Hold ${all} together and bend the last ${length} cm over and down to make a loop.`)
        knots.add(`Take the longest end and wrap it around ${all} twice.`)
        knots.add('Push that end down through the two wraps, then pull it and the loop tight.')
      } else {
        out.push(`Bend the last ${length} cm of the rope over and down to make a loop.`)
        knots.add(
          'Wrap the end around both ropes twice, push it down through the two wraps and pull tight.',
        )
      }
    }
  }
  out.push(...knots)
  out.push('Trim the loose ends with scissors, leaving about 2 cm.')
  return out
}

function fillSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  const k = fillKind(String(p.dengan ?? ''))
  const pct = p.penuh ? `${Math.round(p.penuh * 100)}%` : ''
  const w = what(r, s.target)
  switch (k) {
    case 'tanah':
      return [
        drained(r, s)
          ? 'Put a thin layer of gravel or broken pot pieces over the holes so soil does not wash out.'
          : 'There are no drainage holes, so add a 2 cm layer of gravel first to catch extra water.',
        `Spoon potting soil into ${w} until it is about two-thirds full. Press it down lightly.`,
        /seed|succulent|plant|herb/.test(p.dengan)
          ? 'Make a hole with your finger, set the plant in and firm the soil around the stem.'
          : 'Top up the soil to 2 cm below the rim.',
        drained(r, s)
          ? 'Water slowly until water drips out of the bottom.'
          : 'Water a little at a time. With no drainage, too much water rots the roots.',
      ]
    case 'air':
      return [
        `Fill ${w} with clean water${pct ? ` to about ${pct}` : ''}.`,
        'Wipe the outside dry before you move it.',
      ]
    case 'kerikil':
    case 'pasir':
    case 'beras':
    case 'biji':
      return [
        `Roll a sheet of paper into a cone, or use a funnel, to pour the ${p.dengan} in without spilling.`,
        `Fill ${w}${pct ? ` to about ${pct}` : ''}, tapping the side now and then so it settles.`,
        ...(k === 'biji' ? ['Keep the seed below the feeding windows so it does not pour out.'] : []),
      ]
    case 'pensil':
      return [`Stand your pencils and pens in ${w}, tallest at the back.`, 'Keep scissors point-down.']
    case 'alat':
      return ['Stand the cutlery handle-down so you can grab it by the handle.']
    case 'lampu':
      return [
        'Switch the fairy lights on to check they work.',
        `Feed them into ${w} a little at a time, letting them coil loosely.`,
        'Leave the battery box by the opening so you can reach the switch.',
      ]
    case 'teh':
      return [
        'Set a tea light in the middle, on a small lid or bottle cap so wax does not drip.',
        'Light it with a long lighter. Never leave it burning when nobody is in the room.',
      ]
    case 'lilin':
      return [
        'An adult melts old candle wax in a tin set in a pan of simmering water.',
        'Stand the wick in the middle and hold it upright with two sticks laid across the top.',
        'Pour the wax in slowly and leave it to set for about 2 hours. Trim the wick to 1 cm.',
      ]
    case 'plastik':
      return [
        'Use only clean, dry soft plastic: bags, wrappers and film.',
        'Push it in a little at a time and pack each layer down hard with a stick.',
        'Keep going until the bottle is solid and does not dent when you squeeze it, then screw the cap on.',
      ]
    default:
      return [`Fill ${w} with ${p.dengan}.`]
  }
}

/** Cara menghias per motif, mengikuti tutorial kerajinan asli. */
function decorSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  const c = p.warna
  const c2 = p.warna2 ?? 'cream'
  const shiny = s.target.some((id) =>
    ['botol_plastik', 'gelas_plastik', 'kaleng', 'toples_kaca'].includes(matOf(r, id)?.id ?? ''),
  )
  const prep = [
    'Wipe the outside clean and dry. Lay newspaper underneath.',
    ...(shiny ? ['Rub it lightly with sandpaper so paint and glue grip the smooth surface.'] : []),
  ]
  switch (p.pola) {
    case 'garis':
      return [
        ...prep,
        `Paint the whole outside ${c} and let it dry for 15 minutes.`,
        'Wrap strips of masking tape around it, a finger-width apart, pressing the edges down firmly.',
        `Paint the gaps ${c2}. Peel the tape off while the paint is still a little wet for crisp stripes.`,
      ]
    case 'polkadot':
      return [
        ...prep,
        `Paint the outside ${c} and let it dry.`,
        `Dip the round end of a pencil (or a cotton bud) in ${c2} paint and press it on to make dots.`,
        'Stagger each row of dots half a space, like a chessboard, so the pattern looks even.',
      ]
    case 'kotak':
      return [
        ...prep,
        'Measure around the outside and cut a strip of gingham or checked paper to fit, plus 1 cm overlap.',
        'Brush a thin layer of white glue (or Mod Podge) on the surface.',
        'Smooth the paper on from the middle outwards to push out bubbles, then brush one more thin coat over the top to seal it.',
      ]
    case 'washi':
      return [
        ...prep,
        `Paint the base ${c} and let it dry completely, or the tape will lift the paint.`,
        'Wrap three bands of washi tape around it: one near the top, one in the middle, one near the bottom.',
        'Overlap each band by 1 cm at the back and press the end down with a fingernail.',
      ]
    case 'tali':
      return [
        ...prep,
        'Put a line of hot glue along the bottom edge and press the end of the twine into it.',
        'Wind the twine round and round, pushing each row down against the last, adding a dot of glue every few turns.',
        'Stop 1 cm below the top edge, glue the end at the back and trim it.',
        `Tie a ${c} ribbon around the middle as a finishing band.`,
      ]
    case 'bunga':
      return [
        ...prep,
        'Tear flower-print paper napkins or wrapping paper into palm-sized pieces. Peel off the extra napkin layers.',
        'Brush on white glue (or Mod Podge), lay a piece on and dab it flat with the brush.',
        'Overlap the pieces until it is covered, then add a final thin coat of glue to seal it. Let it dry for 30 minutes.',
      ]
    case 'label':
      return [
        ...prep,
        `Paint the outside ${c} and let it dry.`,
        'Mask a rectangle on the front with tape and paint it with chalkboard paint (or black acrylic).',
        `When dry, write "${p.teks ?? 'MINE'}" on it with chalk or a white paint marker.`,
      ]
    case 'wajah': {
      const animal =
        { kucing: 'cat', katak: 'frog', kelinci: 'bunny', beruang: 'bear' }[p.hewan as string] ?? 'cat'
      return [
        ...prep,
        `Paint the outside ${c} with two thin coats. A white base coat first makes the colour brighter.`,
        `Sketch the ${animal} face on the front with a pencil: two eyes, a small nose and a W-shaped mouth.`,
        'Paint the eyes and mouth with a fine brush or a black permanent marker, then add pink dots for cheeks.',
        ...(p.hewan === 'katak'
          ? ['Paint two big white circles above the eyes first, then the black pupils inside them.']
          : [
              `Cut two ${p.hewan === 'kelinci' ? 'long' : p.hewan === 'beruang' ? 'round' : 'triangle'} ears from leftover card or plastic, paint them ${c} and hot-glue them to the top rim.`,
            ]),
      ]
    }
  }
  return []
}

function paintSteps(r: Recipe, s: Step): string[] {
  const p = s.params as any
  if (p.pola) return decorSteps(r, s)
  const shiny = s.target.some((id) =>
    ['botol_plastik', 'gelas_plastik', 'kaleng', 'tutup_botol', 'toples_kaca'].includes(
      matOf(r, id)?.id ?? '',
    ),
  )
  return [
    'Wipe the surface clean and let it dry. Lay newspaper underneath.',
    ...(shiny ? ['Rub it lightly with sandpaper so the paint grips.'] : []),
    `Brush on a thin coat of ${p.warna} acrylic paint in long, even strokes.`,
    'Let it dry for about 15 minutes, then add a second coat if the colour looks patchy.',
  ]
}

/** Urutan kerja bernomor untuk satu langkah. */
export function howTo(r: Recipe, s: Step): string[] {
  if (s.cara?.length) return s.cara
  const p = s.params as any
  switch (s.aksi) {
    case 'potong':
      return cutSteps(r, s)
    case 'lubangi':
      return holeSteps(r, s)
    case 'lipat':
      return foldSteps(r, s)
    case 'lem':
      return glueSteps(r, s)
    case 'ikat':
      return tieSteps(r, s)
    case 'ulir':
      if (s.target.length > 2 && !p.terpisah && !p.gaya && !p.sumbu)
        return [
          'Wrap a little tape round the rope end so it is stiff and slides through easily.',
          `Push each rope through ${p.lewat}.`,
          'Tie a knot right underneath and pull it very tight. It carries the weight.',
          'Leave a gap, then do the same with the next one until all of them hang.',
        ]
      return [
        'Wrap a little tape round the rope end so it is stiff and slides through easily.',
        `Thread the rope through ${p.lewat}.`,
        'Pull it through until everything hangs level and the rope lengths on each side match.',
        ...(!p.sumbu && s.target.length === 2
          ? [
              'Tie a knot in each rope end on the inside, then pull it back against the hole so it cannot slip out.',
            ]
          : []),
      ]
    case 'gabung':
      return [
        placeLine(r, s) ?? 'Fit each part into place as shown.',
        'Check it sits straight and steady before you go on.',
      ]
    case 'isi':
      return fillSteps(r, s)
    case 'cat':
      return paintSteps(r, s)
  }
}

/** Barang yang dibutuhkan satu langkah: bahan yang dipakai lalu alat. */
export function needsFor(r: Recipe, s: Step): Need[] {
  const p = s.params as any
  const out: Need[] = []
  const add = (n: Need) => {
    if (!out.some((x) => x.name === n.name)) out.push(n)
  }
  // bahan
  const ids = [
    ...s.target,
    ...(s.lem?.map((g) => g.on) ?? []),
    ...(s.pasang?.ke ? (Array.isArray(s.pasang.ke) ? s.pasang.ke : [s.pasang.ke]) : []),
  ]
  const count = new Map<string, number>()
  for (const id of new Set(ids)) {
    const part = kindOf(r, id)
    if (!part) continue
    const m = MATERIAL_BY_ID[part.bahan]
    const key = `${m.nama}|${part.ukuran}`
    count.set(key, (count.get(key) ?? 0) + 1)
  }
  for (const [key, n] of count) {
    const [nama, uk] = key.split('|')
    add({
      name: n > 1 ? `${n} × ${nama}` : nama,
      note: sizeName(uk),
      icon: /rope/i.test(nama) ? 'rope' : /newspaper|paper/i.test(nama) ? 'paper' : 'part',
    })
  }
  const alat = s.alat ?? []
  const roundCut = s.target.some((id) => round(r, id))
  switch (s.aksi) {
    case 'potong':
      if (p.ukuran?.bulat) {
        add({ name: 'Pencil', icon: 'pencil' })
        add({ name: 'Cup, lid or compass', note: 'to draw the circle', icon: 'part' })
        add({ name: 'Scissors', icon: 'scissors' })
      } else if (roundCut) {
        add({ name: 'Rubber band', note: 'for a straight line', icon: 'part' })
        add({ name: 'Marker', icon: 'pencil' })
        add({ name: 'Craft knife', icon: 'knife' })
        add({ name: 'Scissors', icon: 'scissors' })
        add({ name: 'Tape or sandpaper', note: 'for the cut edge', icon: 'tape' })
      } else {
        add({ name: 'Pencil', icon: 'pencil' })
        add({ name: 'Ruler', note: '30 cm', icon: 'ruler' })
        add({ name: 'Craft knife', icon: 'knife' })
        add({ name: 'Cutting mat', note: 'or an old magazine', icon: 'mat' })
      }
      break
    case 'lubangi': {
      const t = alat[0] ?? 'paku_panas'
      if (p.bentuk === 'celah' || t === 'cutter' || (p.diameter ?? 0) >= 1.5) {
        add({ name: 'Pencil', icon: 'pencil' })
        add({ name: 'Ruler', icon: 'ruler' })
        add({ name: 'Craft knife', icon: 'knife' })
        add({ name: 'Cutting mat', note: 'or an old magazine', icon: 'mat' })
      } else if (t === 'paku_palu') {
        add({ name: 'Marker', icon: 'pencil' })
        add({ name: 'Nail', note: 'about 5 cm', icon: 'nail' })
        add({ name: 'Hammer', icon: 'hammer' })
        add({ name: 'Old towel', note: 'to rest it on', icon: 'part' })
      } else {
        add({ name: 'Marker', icon: 'pencil' })
        add({ name: 'Nail', note: 'about 5 cm', icon: 'nail' })
        add({ name: 'Pliers', note: 'to hold the hot nail', icon: 'pliers' })
        add({ name: 'Candle and lighter', icon: 'flame' })
      }
      break
    }
    case 'lipat':
      add({ name: 'Ruler', note: 'to crease the folds', icon: 'ruler' })
      break
    case 'lem': {
      const t = alat[0] ?? 'lem_tembak'
      if (t === 'lem_tembak') add({ name: 'Hot glue gun', note: 'and 2 glue sticks', icon: 'glue' })
      if (t === 'lem_putih') {
        add({ name: 'White craft glue', icon: 'glue' })
        add({ name: 'Clothes pegs or clips', icon: 'clip' })
      }
      if (t === 'selotip') add({ name: 'Strong tape', icon: 'tape' })
      break
    }
    case 'ikat':
      add({ name: 'Scissors', note: 'to trim the ends', icon: 'scissors' })
      break
    case 'ulir':
      add({ name: 'Tape', note: 'to stiffen the rope end', icon: 'tape' })
      break
    case 'isi': {
      const k = fillKind(String(p.dengan ?? ''))
      add({ name: String(p.dengan).replace(/^./, (c) => c.toUpperCase()), icon: 'fill' })
      if (k === 'tanah') {
        add({ name: 'Gravel', note: 'a handful', icon: 'fill' })
        add({ name: 'Spoon or small trowel', icon: 'part' })
      }
      if (['kerikil', 'pasir', 'beras', 'biji'].includes(k))
        add({ name: 'Funnel', note: 'or a paper cone', icon: 'paper' })
      if (k === 'plastik') add({ name: 'Wooden stick', note: 'to pack it down', icon: 'part' })
      if (k === 'lilin') add({ name: 'Wick and 2 sticks', icon: 'part' })
      if (k === 'teh') add({ name: 'Long lighter', icon: 'flame' })
      break
    }
    case 'cat':
      if (p.pola === 'kotak' || p.pola === 'bunga') {
        add({
          name: p.pola === 'kotak' ? 'Gingham or checked paper' : 'Flower-print napkins or paper',
          icon: 'paper',
        })
        add({ name: 'White glue or Mod Podge', icon: 'glue' })
        add({ name: 'Paintbrush', note: 'to spread the glue', icon: 'brush' })
        add({ name: 'Scissors', icon: 'scissors' })
        break
      }
      if (p.pola === 'tali') {
        add({ name: 'Jute twine', note: 'about 5 m', icon: 'rope' })
        add({ name: 'Hot glue gun', icon: 'glue' })
        add({ name: `${String(p.warna).replace(/^./, (c) => c.toUpperCase())} ribbon`, icon: 'rope' })
        add({ name: 'Scissors', icon: 'scissors' })
        break
      }
      add({
        name: `${String(p.warna).replace(/^./, (c) => c.toUpperCase())} acrylic paint`,
        icon: 'paint',
      })
      if (p.warna2 && p.pola !== 'washi')
        add({
          name: `${String(p.warna2).replace(/^./, (c) => c.toUpperCase())} acrylic paint`,
          icon: 'paint',
        })
      if (p.pola === 'garis') add({ name: 'Masking tape', icon: 'tape' })
      if (p.pola === 'washi') add({ name: 'Washi tape', note: '2 or 3 patterns', icon: 'tape' })
      if (p.pola === 'polkadot')
        add({ name: 'Pencil with an eraser end', note: 'or cotton buds', icon: 'pencil' })
      if (p.pola === 'label') add({ name: 'Chalkboard paint and chalk', icon: 'paint' })
      if (p.pola === 'wajah') {
        add({ name: 'Black permanent marker', note: 'or a fine brush', icon: 'pencil' })
        if (p.hewan !== 'katak') add({ name: 'Leftover card for ears', icon: 'part' })
        if (p.hewan !== 'katak') add({ name: 'Hot glue gun', icon: 'glue' })
      }
      add({ name: 'Paintbrush', icon: 'brush' })
      add({ name: 'Old newspaper', note: 'to protect the table', icon: 'paper' })
      if (s.target.some((id) => round(r, id))) add({ name: 'Sandpaper', note: 'fine', icon: 'part' })
      break
  }
  return out
}

/** Semua barang untuk seluruh resep (bahan dulu, lalu alat), tanpa dobel. */
export function allNeeds(r: Recipe): Need[] {
  const seen = new Map<string, Need>()
  for (const s of r.steps) for (const n of needsFor(r, s)) if (!seen.has(n.name)) seen.set(n.name, n)
  const list = [...seen.values()]
  // bahan resep (part) ditampilkan dari daftar part supaya jumlahnya benar
  return list.filter(
    (n) =>
      n.icon !== 'part' ||
      !r.parts.some((p) => MATERIAL_BY_ID[p.bahan].nama === n.name.replace(/^\d+ × /, '')),
  )
}
