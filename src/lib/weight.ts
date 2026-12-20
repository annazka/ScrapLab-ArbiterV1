import type { Kind } from './catalog'
import type { Size } from './measure'

/** Gram per cm² dinding wadah, sudah termasuk tutup yang biasa menyertainya. */
const WALL: Partial<Record<Kind, number>> = {
  'Plastic bottle': 0.037,
  'Plastic container': 0.03,
  'Tin can': 0.16,
  'Bottle cap': 0.12,
  'Glass jar': 0.6,
}

/**
 * Perkiraan berat satu benda kosong dalam gram, dari jenis dan ukurannya (cm).
 * 0 berarti tidak bisa diperkirakan.
 */
export function estimateWeight(kind: Kind, { l, w, h }: Size, name = ''): number {
  if (!(l > 0 && w > 0 && h > 0)) return 0
  const box = 2 * (l * w + l * h + w * h)
  const volume = l * w * h
  const wall = kind === 'Tin can' && name.includes('aluminium') ? 0.045 : WALL[kind]
  let grams = 0
  if (wall) grams = wall * (Math.PI * l * h + ((kind === 'Glass jar' ? 1 : 2) * Math.PI * l * l) / 4)
  // lembaran bergelombang setebal kira-kira 4 mm; kotak punya lidah atas dan bawah yang bertumpuk
  else if (kind === 'Cardboard')
    grams = 0.06 * (h <= 3 ? l * w * Math.max(1, Math.round(h / 0.4)) : box + 2 * l * w)
  else if (kind === 'Carton') grams = 0.045 * box
  else if (kind === 'Paper') grams = 0.7 * volume
  // palet besar isinya kebanyakan rongga
  else if (kind === 'Wood') grams = (volume > 50000 ? 0.16 : 0.5) * volume
  else if (kind === 'Fabric') grams = 0.045 * l * h
  else if (kind === 'Rope') grams = 0.06 * volume
  if (!grams) return 0
  const step = grams < 10 ? 0.1 : grams < 100 ? 1 : 5
  return +Math.min(1e6, Math.max(0.1, Math.round(grams / step) * step)).toFixed(1)
}
