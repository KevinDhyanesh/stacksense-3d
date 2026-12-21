/**
 * Core data model for the StackSense engine.
 *
 * Units: millimetres (mm) for every length, kilograms (kg) for every weight.
 *
 * Coordinate system for every space (vehicle, pallet, container):
 *   x = length axis. x = 0 is the FRONT wall (cab side); x = length is the door / tailgate.
 *   y = width axis.  y = 0 is the LEFT wall (driver's left when facing forward).
 *   z = height axis. z = 0 is the floor / deck. z grows upward.
 * A placement's (x, y, z) is the corner of the box closest to the origin.
 */

/**
 * Which of the item's own dimensions lies along the space's x, y and z axes.
 * 'LWH' means item length along x, width along y, height along z (the upright default).
 * Any orientation ending in 'H' keeps the item's height vertical ("this side up").
 */
export type Orientation = 'LWH' | 'WLH' | 'LHW' | 'HLW' | 'WHL' | 'HWL'

export const ALL_ORIENTATIONS: readonly Orientation[] = ['LWH', 'WLH', 'LHW', 'HLW', 'WHL', 'HWL']
/** The two orientations that keep the item's height vertical. */
export const UPRIGHT_ORIENTATIONS: readonly Orientation[] = ['LWH', 'WLH']

/** One kind of product, as kept in the warehouse catalog (SKU to attributes). */
export interface ItemType {
  sku: string
  name: string
  length: number
  width: number
  height: number
  weight: number
  /** Fragile items must not carry a non-fragile item directly on top. */
  fragile: boolean
  /** Maximum weight (kg) that may rest on top of this item, from everything above it. */
  crushLimit: number
  allowedOrientations: Orientation[]
  /** True when the dimensions or weight are an estimate the worker has not confirmed. */
  estimated?: boolean
  /** Optional catalog details (brand, category, sources). The engine ignores them. */
  meta?: Record<string, string>
}

/** One physical box placed in the space. */
export interface Placement {
  /** Unique per physical box, e.g. "SKU123#2". */
  id: string
  sku: string
  x: number
  y: number
  z: number
  orientation: Orientation
}

export type SpaceKind = 'vehicle' | 'pallet' | 'container'

export interface BalanceLimits {
  /**
   * Max allowed distance of the load's centre of gravity from the space centre
   * along the length axis, as a fraction of the length (0.1 = within ±10%).
   */
  maxLengthOffset: number
  /** Same, along the width axis, as a fraction of the width. */
  maxWidthOffset: number
}

/** A rectangular loading space: a goods vehicle's cargo deck, a pallet or a container. */
export interface SpacePreset {
  id: string
  name: string
  kind: SpaceKind
  /** Inner usable dimensions (mm). For open-deck vehicles and pallets, height is a load-height cap. */
  length: number
  width: number
  height: number
  maxPayload: number
  /** Balance limits. Omit to skip the balance check (e.g. for a pallet it is optional). */
  balance?: BalanceLimits
  /** Free-text notes, e.g. where the numbers came from. */
  notes: string
  /** False until the dimensions and payload are checked against a manufacturer page. */
  verified: boolean
}

/** Tunable thresholds for the validator. */
export interface ValidationOptions {
  /** Share of a box's base that must rest on the floor or on boxes directly below (0..1). */
  minSupportRatio: number
  /** Tolerance (mm) for touching surfaces and boundaries. */
  epsilon: number
}

export const DEFAULT_VALIDATION_OPTIONS: ValidationOptions = {
  minSupportRatio: 0.7,
  epsilon: 0.5,
}

export type ViolationCode =
  | 'UNKNOWN_SKU'
  | 'DUPLICATE_ID'
  | 'ORIENTATION_NOT_ALLOWED'
  | 'OUT_OF_BOUNDS'
  | 'OVERLAP'
  | 'INSUFFICIENT_SUPPORT'
  | 'OVER_PAYLOAD'
  | 'CRUSH_LIMIT'
  | 'NON_FRAGILE_ON_FRAGILE'
  | 'HEAVY_ON_LIGHT'
  | 'UNBALANCED_LENGTH'
  | 'UNBALANCED_WIDTH'

/**
 * 'error' makes the plan invalid. 'warning' is a soft rule the packer should
 * try to respect but that does not reject the plan (e.g. heavy-on-light).
 */
export type Severity = 'error' | 'warning'

export interface Violation {
  code: ViolationCode
  severity: Severity
  /** Placement ids involved (one or two). */
  ids: string[]
  message: string
}

export interface ValidationResult {
  /** True when there are no 'error' violations. Warnings are allowed. */
  valid: boolean
  violations: Violation[]
  stats: {
    totalWeight: number
    /** Centre of gravity of the load (mm), or null for an empty plan. */
    centreOfGravity: { x: number; y: number; z: number } | null
    /** Used box volume / space volume, 0..1. */
    volumeUtilisation: number
    /** Weight (kg) resting on each box from everything above it. */
    loadOnTop: Record<string, number>
  }
}
