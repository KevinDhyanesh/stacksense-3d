import type { ItemType, Orientation, Placement } from './types'

/** Axis-aligned box in space coordinates (mm). */
export interface Box {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
}

/** The item's footprint and height once rotated into the given orientation. */
export function orientedDims(item: Pick<ItemType, 'length' | 'width' | 'height'>, o: Orientation) {
  const { length: L, width: W, height: H } = item
  switch (o) {
    case 'LWH': return { dx: L, dy: W, dz: H }
    case 'WLH': return { dx: W, dy: L, dz: H }
    case 'LHW': return { dx: L, dy: H, dz: W }
    case 'HLW': return { dx: H, dy: L, dz: W }
    case 'WHL': return { dx: W, dy: H, dz: L }
    case 'HWL': return { dx: H, dy: W, dz: L }
  }
}

export function toBox(p: Placement, item: ItemType): Box {
  return { x: p.x, y: p.y, z: p.z, ...orientedDims(item, p.orientation) }
}

/** Length of the overlap of [a0, a1] and [b0, b1]; 0 if they only touch or are apart. */
export function overlap1D(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
}

/** Area (mm²) where the footprints of two boxes overlap, seen from above. */
export function footprintOverlap(a: Box, b: Box): number {
  return overlap1D(a.x, a.x + a.dx, b.x, b.x + b.dx) * overlap1D(a.y, a.y + a.dy, b.y, b.y + b.dy)
}

/** True when the two boxes share interior volume (more than eps in every axis). */
export function boxesIntersect(a: Box, b: Box, eps: number): boolean {
  return (
    overlap1D(a.x, a.x + a.dx, b.x, b.x + b.dx) > eps &&
    overlap1D(a.y, a.y + a.dy, b.y, b.y + b.dy) > eps &&
    overlap1D(a.z, a.z + a.dz, b.z, b.z + b.dz) > eps
  )
}

export const volume = (b: Box) => b.dx * b.dy * b.dz
