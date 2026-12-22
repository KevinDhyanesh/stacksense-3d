import type { SpacePreset } from '@/engine'

/** Metres per engine millimetre. The scene works in metres so the camera and grid stay sane. */
export const S = 0.001

/**
 * Engine point (mm) to three.js point (m): length -> x, height -> y (up), width -> z reversed.
 * The width must be reversed. Swapping two axes alone gives a mirror image, with left and right changed over.
 */
export function toScene(space: Pick<SpacePreset, 'width'>, p: { x: number; y: number; z: number }): [number, number, number] {
  return [p.x * S, p.z * S, (space.width - p.y) * S]
}
