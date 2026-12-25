import { Vector3 } from 'three'
import type { SpacePreset } from '@/engine'
import type { SpaceModel } from '@/world/models'
import type { Covered } from './useCovered'

/** Metres per engine millimetre. The scene works in metres so the camera and grid stay sane. */
export const S = 0.001

/**
 * Engine point (mm) to three.js point (m): length -> x, height -> y (up), width -> z reversed.
 * The width must be reversed. Swapping two axes alone gives a mirror image, with left and right changed over.
 */
export function toScene(space: Pick<SpacePreset, 'width'>, p: { x: number; y: number; z: number }): [number, number, number] {
  return [p.x * S, p.z * S, (space.width - p.y) * S]
}

/** The direction the camera looks from at first. */
export const FROM = new Vector3(0.52, 0.5, 1).normalize()

/** The view that shows a whole space in the part of the window with no menu or bar on top. */
export function wholeView({ L, W, H }: { L: number; W: number; H: number }, model: SpaceModel, size: { width: number; height: number }, covered: Covered) {
  const openHeight = Math.max(1, size.height - covered.top - covered.bottom)
  /** How much further back the camera stands, so the space fits the open part of the view. */
  const back = (size.height / openHeight) * Math.max(1, 1.35 / (Math.max(1, size.width - covered.left - covered.right) / openHeight))
  return {
    distance: Math.max(L + model.front + model.behind, H * 2.05, W * 1.6) * 1.28 * 1.05 * back,
    target: new Vector3((model.behind - model.front) * 0.42, H * 0.3 - model.ground * 0.25, 0),
  }
}
