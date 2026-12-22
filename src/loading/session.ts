import { isItem } from '@/bill/store'
import { ALL_ORIENTATIONS, loadingSequence, notLoaded, replanMissing, skuOf, SPACE_PRESETS, validatePlan, type LoadLine, type PackResult, type MissingInput, type PartLoad, type Placement, type Replan, type SpacePreset } from '@/engine'

/**
 * One truck being loaded. It holds the placements themselves, not only the bill, so nothing the
 * packer does later can move a box that is already in the truck.
 */
export interface LoadingSession {
  loadName: string
  spaceId: string
  lines: LoadLine[]
  placements: Placement[]
  /** Boxes the plan had no room for. */
  unplaced: string[]
  order: string[]
  liftOver: string[]
  /** How many boxes, from the start of `order`, are confirmed and locked. */
  confirmed: number
  /** Boxes on the bill that were not there, by product. */
  missing: { sku: string; count: number }[]
}

export const SESSION_KEY = 'stacksense.loading.v1'
type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function startSession({ loadName, space, lines, plan }: { loadName: string; space: SpacePreset; lines: LoadLine[]; plan: PackResult }): LoadingSession {
  const { placements, unplaced } = plan
  return { loadName, spaceId: space.id, lines, placements, unplaced, ...loadingSequence(placements, lines.map((l) => l.item), space), confirmed: 0, missing: [] }
}

/** The box to load now, or null when every box is in. */
export const nextBox = (s: LoadingSession): string | null => s.order[s.confirmed] ?? null
export const isDone = (s: LoadingSession) => s.confirmed >= s.order.length

/** Locks a box. Only the box being shown can be confirmed, so a stale click changes nothing. */
export const confirmBox = (s: LoadingSession, id: string): LoadingSession => (nextBox(s) === id ? { ...s, confirmed: s.confirmed + 1 } : s)

/** Takes back the last confirmed box. */
export const undoLast = (s: LoadingSession): LoadingSession => (s.confirmed > 0 ? { ...s, confirmed: s.confirmed - 1 } : s)

/** The session as the replanner sees it. */
export const partLoad = ({ placements, order, unplaced, confirmed, lines }: LoadingSession, space: SpacePreset): PartLoad => ({
  placements, order, unplaced, space, confirmed: order.slice(0, confirmed), items: lines.map((l) => l.item),
})

/** What the replanner needs to know when `count` boxes of the product being loaded are missing. */
export const missingInput = (s: LoadingSession, space: SpacePreset, count: number): MissingInput => ({
  ...partLoad(s, space), count, sku: s.placements.find((p) => p.id === nextBox(s))?.sku ?? '',
})

/** How many boxes of the product being loaded are still to come, so could be missing. */
export const mayBeMissing = (s: LoadingSession, space: SpacePreset) => notLoaded(missingInput(s, space, 0))

/** What would change if `count` boxes of the product being loaded are missing. Changes nothing yet. */
export const planWithout = (s: LoadingSession, space: SpacePreset, count: number) => replanMissing(missingInput(s, space, count))

/** Goes on with the new plan. Boxes already confirmed keep their place and stay locked. */
export function applyMissing(s: LoadingSession, sku: string, count: number, { placements, unplaced, order, liftOver }: Replan): LoadingSession {
  const before = s.missing.find((m) => m.sku === sku)?.count ?? 0
  return {
    ...s, placements, unplaced, order, liftOver,
    lines: s.lines.map((l) => (l.item.sku === sku ? { ...l, quantity: l.quantity - count } : l)),
    missing: [...s.missing.filter((m) => m.sku !== sku), { sku, count: before + count }],
  }
}

/** Locks the box being loaded where it really is, and goes on with the plan made around it. */
export const applyMisplaced = (s: LoadingSession, { placements, unplaced, order, liftOver }: Replan): LoadingSession => ({
  ...s, placements, unplaced, order, liftOver, confirmed: s.confirmed + 1,
})

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every((t) => typeof t === 'string')
const isLine = (v: unknown): v is LoadLine => isRecord(v) && isItem(v.item) && Number.isInteger(v.quantity) && (v.quantity as number) >= 0
const isPlacement = (v: unknown): v is Placement =>
  isRecord(v) && typeof v.id === 'string' && typeof v.sku === 'string' && [v.x, v.y, v.z].every(Number.isFinite) && ALL_ORIENTATIONS.some((o) => o === v.orientation)

const isMissing = (v: unknown): v is LoadingSession['missing'][number] => isRecord(v) && typeof v.sku === 'string' && Number.isInteger(v.count) && (v.count as number) > 0

/** The saved session if it can still be trusted: right shape, known vehicle, and a load that passes the validator. */
function check(raw: unknown): LoadingSession | null {
  if (!isRecord(raw) || typeof raw.loadName !== 'string') return null
  const { loadName, lines, placements, unplaced, order, liftOver, confirmed } = raw
  const space = SPACE_PRESETS.find((p) => p.id === raw.spaceId)
  if (!space || !Array.isArray(lines) || !lines.every(isLine) || !Array.isArray(placements) || !placements.every(isPlacement)) return null
  if (!isTexts(unplaced) || !isTexts(order) || !isTexts(liftOver)) return null
  const missing = raw.missing ?? [] // progress saved before missing boxes could be reported
  if (!Array.isArray(missing) || !missing.every(isMissing)) return null
  if (typeof confirmed !== 'number' || !Number.isInteger(confirmed) || confirmed < 0 || confirmed > order.length) return null

  const byId = new Map(placements.map((p) => [p.id, p]))
  if (order.length !== placements.length || new Set(order).size !== order.length || !order.every((id) => byId.has(id))) return null
  const items = lines.map((l) => l.item)
  const everyBox = [...order, ...unplaced]
  if (new Set(everyBox).size !== everyBox.length || !everyBox.every((id) => items.some((i) => i.sku === skuOf(id)))) return null
  if (!placements.every((p) => p.sku === skuOf(p.id))) return null
  const loaded = order.slice(0, confirmed).map((id) => byId.get(id)!)
  if (!validatePlan(placements, items, space).valid || !validatePlan(loaded, items, space).valid) return null
  return { loadName, spaceId: space.id, lines, placements, unplaced, order, liftOver, confirmed, missing }
}

/** Reads saved progress. `lost` is true when there was some but it could not be used. */
export function loadSession(storage?: SessionStorage): { session: LoadingSession | null; lost: boolean } {
  let text: string | null
  try {
    text = (storage ?? localStorage).getItem(SESSION_KEY)
  } catch {
    return { session: null, lost: false }
  }
  if (text === null) return { session: null, lost: false }
  try {
    const session = check(JSON.parse(text))
    return { session, lost: session === null }
  } catch {
    return { session: null, lost: true }
  }
}

/** Saves progress, or clears it with null. Returns false when the browser refuses. */
export function saveSession(session: LoadingSession | null, storage?: SessionStorage): boolean {
  try {
    const store = storage ?? localStorage
    if (session) store.setItem(SESSION_KEY, JSON.stringify(session))
    else store.removeItem(SESSION_KEY)
    return true
  } catch {
    return false
  }
}
