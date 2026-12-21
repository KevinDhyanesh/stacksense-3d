import type { ItemType } from '@/engine'

/** Boxes at or above this weight count as heavy in the 3D view. */
export const HEAVY_KG = 25

export const COLOURS = {
  fragile: '#f59e0b', // amber
  heavy: '#dc2626', // red
  normal: '#3b82f6', // blue
  highlight: '#22c55e', // green: the box being looked at
}

export function categoryOf(item: ItemType): 'fragile' | 'heavy' | 'normal' {
  if (item.fragile) return 'fragile'
  if (item.weight >= HEAVY_KG) return 'heavy'
  return 'normal'
}
