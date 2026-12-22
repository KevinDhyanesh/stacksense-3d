import type { ItemType } from '@/engine'

/** Boxes at or above this weight count as heavy in the 3D view. */
export const HEAVY_KG = 25

export const COLOURS = {
  fragile: '#ffb547', // amber
  heavy: '#ff4f9a', // magenta
  normal: '#8d7bff', // violet
  highlight: '#3df0b4', // mint: the box to load now
}

export function categoryOf(item: ItemType): 'fragile' | 'heavy' | 'normal' {
  if (item.fragile) return 'fragile'
  if (item.weight >= HEAVY_KG) return 'heavy'
  return 'normal'
}
