import { UPRIGHT_ORIENTATIONS, type ItemType } from '@/engine'
import type { Aliases } from './match'
import type { BoxEstimate } from './types'

/** What the app has learned from loaders, kept in this browser. */
export interface CatalogStore {
  /** Products added from bills, on top of the built-in catalog. */
  items: ItemType[]
  /** Bill wordings the loader has tied to a product. */
  aliases: Aliases
}

export const STORE_KEY = 'stacksense.catalog.v1'
export const EMPTY_STORE: CatalogStore = { items: [], aliases: {} }

type ReadableStorage = Pick<Storage, 'getItem' | 'setItem'>

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A box the packer can use: real sizes and a real weight. Upper limits catch an extra zero. */
export function isUsableBox(b: Partial<BoxEstimate>): boolean {
  const within = (v: unknown, max: number) => typeof v === 'number' && v > 0 && v <= max
  return within(b.length, 6000) && within(b.width, 3000) && within(b.height, 3000) && within(b.weight, 2000)
}

export function isItem(v: unknown): v is ItemType {
  return isRecord(v) && typeof v.sku === 'string' && typeof v.name === 'string' && isUsableBox(v) &&
    typeof v.fragile === 'boolean' && typeof v.crushLimit === 'number' && Array.isArray(v.allowedOrientations) && v.allowedOrientations.length > 0
}

/** Reads the saved catalog. Damaged entries are dropped so a bad save can never stop the app. */
export function loadStore(storage: ReadableStorage = localStorage): CatalogStore {
  try {
    const raw: unknown = JSON.parse(storage.getItem(STORE_KEY) ?? 'null')
    if (!isRecord(raw)) return EMPTY_STORE
    return {
      items: Array.isArray(raw.items) ? raw.items.filter(isItem) : [],
      aliases: isRecord(raw.aliases)
        ? Object.fromEntries(Object.entries(raw.aliases).filter((e): e is [string, string] => typeof e[1] === 'string'))
        : {},
    }
  } catch {
    return EMPTY_STORE
  }
}

/** Returns false when the browser refuses to save (storage full or blocked). */
export function saveStore(store: CatalogStore, storage: ReadableStorage = localStorage): boolean {
  try {
    storage.setItem(STORE_KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

/**
 * Weight (kg) a carton of this footprint can carry: the catalog's McKee box-compression rule with
 * safety factor 4 (docs/catalog.md), for 3-ply board because the real board is unknown.
 */
export function crushLimitFor(length: number, width: number): number {
  const perimeter = (2 * (length + width)) / 1000
  return Math.round((5.87 * 3500 * Math.sqrt(0.003 * perimeter)) / 9.81 / 4)
}

export type NumberSource = 'measured' | 'ai-estimate'

/** Builds a catalog item for a product that came from a bill. Always upright, since nothing says it may be tipped. */
export function makeItem(box: BoxEstimate & { name: string }, source: { dims: NumberSource; weight: NumberSource }, takenSkus: string[], sku?: string): ItemType {
  const slug = box.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32).replace(/-$/, '') || 'ITEM'
  let unique = sku ?? `USR-${slug}`
  for (let n = 2; !sku && takenSkus.includes(unique); n++) unique = `USR-${slug}-${n}`
  return {
    sku: unique,
    name: box.name,
    length: box.length,
    width: box.width,
    height: box.height,
    weight: box.weight,
    fragile: box.fragile,
    crushLimit: crushLimitFor(box.length, box.width),
    allowedOrientations: [...UPRIGHT_ORIENTATIONS],
    estimated: source.dims === 'ai-estimate' || source.weight === 'ai-estimate',
    meta: { category: 'Added from a bill', dims: source.dims, weight: source.weight },
  }
}
