import { pack, type LoadLine, type PackResult } from './packer'
import { SPACE_PRESETS } from './presets'
import type { SpaceKind, SpacePreset } from './types'
import { validatePlan } from './validator'

export interface Suggestion {
  space: SpacePreset
  result: PackResult
}

/**
 * Smallest space (by inner volume, then payload) that takes every box in a valid plan.
 * Returns null when nothing fits. Limit to one kind (e.g. 'vehicle') with `kind`.
 */
export function suggestSmallestSpace(
  lines: LoadLine[],
  options: { kind?: SpaceKind; presets?: SpacePreset[] } = {},
): Suggestion | null {
  const presets = (options.presets ?? SPACE_PRESETS)
    .filter((p) => !options.kind || p.kind === options.kind)
    .sort((a, b) => a.length * a.width * a.height - b.length * b.width * b.height || a.maxPayload - b.maxPayload)
  const catalog = lines.map((l) => l.item)
  for (const space of presets) {
    const result = pack(lines, space)
    if (result.unplaced.length === 0 && validatePlan(result.placements, catalog, space).valid) {
      return { space, result }
    }
  }
  return null
}
