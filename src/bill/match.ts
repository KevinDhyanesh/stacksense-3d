import type { ItemType } from '@/engine'
import type { BillLine } from './types'

/** matched: safe to use. check: a likely product the loader must confirm. new: nothing in the catalog is close. */
export type MatchStatus = 'matched' | 'check' | 'new'

export interface Match {
  item: ItemType | null
  status: MatchStatus
  /** 0..1, how much of the wording agrees. */
  score: number
}

/** Bill wording (see `aliasKey`) to the SKU the loader chose for it. */
export type Aliases = Record<string, string>

const SURE = 0.6
const POSSIBLE = 0.4

const UNIT_SCALE: Record<string, [string, number]> = {
  kg: ['g', 1000], kgs: ['g', 1000], g: ['g', 1], gm: ['g', 1], gms: ['g', 1], gram: ['g', 1], grams: ['g', 1],
  l: ['ml', 1000], lt: ['ml', 1000], ltr: ['ml', 1000], ltrs: ['ml', 1000], litre: ['ml', 1000], liter: ['ml', 1000],
  ml: ['ml', 1],
  in: ['in', 1], inch: ['in', 1], '"': ['in', 1],
  t: ['ton', 1], ton: ['ton', 1],
}

const SAME_WORD: Record<string, string> = {
  fridge: 'refrigerator', freezer: 'refrigerator', oven: 'microwave', biscuit: 'cookie', yoghurt: 'curd', yogurt: 'curd',
  television: 'tv', aircon: 'ac', haldi: 'turmeric', chocolate: 'chocolate', tetrapack: 'tetra',
}
const FILLER = new Set(['x', 'of', 'and', 'the', 'with', 'per', 'pack', 'packet', 'pkt', 'pc', 'pcs', 'no', 'nos', 'ctn', 'case', 'box', 'carton', 'generic'])

interface Tokens {
  words: Set<string>
  sizes: Set<string>
  packs: Set<string>
}

function tokenise(source: string): Tokens {
  const sizes = new Set<string>()
  const packs = new Set<string>()
  let s = ` ${source.toLowerCase()} `
  s = s.replace(/(\d+(?:\.\d+)?)\s*(kgs?|gms?|grams?|g|ltrs?|litre|liter|lt|l|ml|inch|in|"|ton|t)(?![a-z0-9])/g, (_, n: string, unit: string) => {
    const [base, scale] = UNIT_SCALE[unit]
    sizes.add(`${Math.round(Number(n) * scale * 100) / 100}${base}`)
    return ' ~ '
  })
  // Case packs: "x 30", "1x12", "30 x 500 g" (the size is already a "~" here).
  s = s.replace(/\bx\s*(\d+)\b/g, (_, n: string) => { packs.add(n); return ' ' })
  s = s.replace(/(\d+)\s*x(?=\s*~)/g, (_, n: string) => { packs.add(n); return ' ' })
  s = s.replace(/(\d)x(\d+)\b/g, (_, _a: string, n: string) => { packs.add(n); return ' ' })
  const words = new Set<string>()
  for (const raw of s.match(/[a-z0-9]+/g) ?? []) {
    if (/^\d+$/.test(raw)) continue
    const single = raw.length > 3 && !/\d/.test(raw) ? raw.replace(/s$/, '') : raw
    const word = SAME_WORD[single] ?? single
    if (word.length > 1 && !FILLER.has(word)) words.add(word)
  }
  return { words, sizes, packs }
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}.]+/gu, '')

/**
 * Same wording apart from case, spaces and punctuation gives the same key. The item code is part of
 * it, because one wording ("Samsung Refrigerator") can stand for several models.
 */
export function aliasKey(description: string, code = ''): string {
  return squash(description) + (code && `|${squash(code)}`)
}

/** Edit distance where swapping two neighbouring letters counts as one slip. */
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

const shares = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x))

/** Words that say what the product is, e.g. "ghee" for "Dairy - ghee". Only those its own name uses. */
function kindOf(item: ItemType): string[] {
  const name = tokenise(item.name).words
  return [...tokenise(item.meta?.category ?? '').words].filter((w) => name.has(w))
}

/** Prepares the catalog once and returns a function that matches one bill line at a time. */
export function createMatcher(catalog: ItemType[], aliases: Aliases): (line: BillLine) => Match {
  const bySku = new Map(catalog.map((i) => [i.sku.toLowerCase(), i]))
  const entries = catalog.map((item) => ({ item, name: tokenise(item.name), brand: tokenise(item.meta?.brand ?? '').words, kind: kindOf(item) }))

  // A word found in few products says more about which product is meant than a common one.
  const uses = new Map<string, number>()
  for (const e of entries) for (const w of new Set([...e.name.words, ...e.brand])) uses.set(w, (uses.get(w) ?? 0) + 1)
  const weight = (w: string) => Math.log(1 + catalog.length / (uses.get(w) ?? 1))
  const vocabulary = [...uses.keys()]
  const SIZE_WEIGHT = 2
  const PACK_WEIGHT = 1.5

  const isModelNumber = (w: string) => w.length >= 7 && /\d/.test(w) && uses.get(w) === 1

  const correct = (word: string): string | null => {
    if (word.length < 4 || /\d/.test(word)) return null
    const allowed = word.length >= 8 ? 2 : 1
    return vocabulary.find((v) => v.length >= 4 && Math.abs(v.length - word.length) <= allowed && editDistance(v, word) <= allowed) ?? null
  }

  return (line) => {
    const byCode = line.code && bySku.get(line.code.toLowerCase())
    if (byCode) return { item: byCode, status: 'matched', score: 1 }
    const model = squash(line.code ?? '')
    const byModel = isModelNumber(model) && entries.find((e) => e.name.words.has(model))
    if (byModel) return { item: byModel.item, status: 'matched', score: 1 }
    const remembered = bySku.get(aliases[aliasKey(line.description, line.code)]?.toLowerCase())
    if (remembered) return { item: remembered, status: 'matched', score: 1 }

    const query = tokenise(line.description)
    let unfamiliar = false
    const words = new Set<string>()
    for (const w of query.words) {
      if (uses.has(w)) { words.add(w); continue }
      unfamiliar = true
      words.add(correct(w) ?? w)
    }

    const sum = (ws: Iterable<string>) => [...ws].reduce((s, w) => s + weight(w), 0)
    const wanted = sum(words) + (query.sizes.size ? SIZE_WEIGHT : 0) + (query.packs.size ? PACK_WEIGHT : 0)

    const scored = entries.map(({ item, name, brand, kind }) => {
      const common = [...words].filter((w) => name.words.has(w) || brand.has(w))
      if (common.length === 0) return { item, score: 0, agreed: 0, sure: false }
      // A full model number settles it.
      if (common.some(isModelNumber)) return { item, score: 1, agreed: Infinity, sure: true }
      const sizeAgrees = shares(query.sizes, name.sizes)
      const packAgrees = shares(query.packs, name.packs)
      const sizeClash = query.sizes.size > 0 && name.sizes.size > 0 && !sizeAgrees
      const packClash = query.packs.size > 0 && name.packs.size > 0 && !packAgrees
      const agreed = sum(common) + (sizeAgrees ? SIZE_WEIGHT : 0) + (packAgrees ? PACK_WEIGHT : 0)
      const offered = sum(name.words) + (name.sizes.size ? SIZE_WEIGHT : 0) + (name.packs.size ? PACK_WEIGHT : 0)
      const score = Math.min(1, agreed / (0.65 * wanted + 0.35 * offered)) * (sizeClash ? 0.7 : 1) * (packClash ? 0.85 : 1)
      const sizeUnsaid = name.sizes.size > 0 && query.sizes.size === 0
      // Every billed word has to belong to this product, and the bill has to say what it is.
      const sameThing = common.length === words.size && kind.every((w) => words.has(w))
      return { item, score, agreed, sure: sameThing && !sizeClash && !packClash && !sizeUnsaid }
    })
    scored.sort((a, b) => b.score - a.score)
    const [best] = scored
    if (!best || best.score < POSSIBLE) return { item: null, status: 'new', score: best?.score ?? 0 }
    // Another product that agrees with just as much of the wording makes this a choice, not a match.
    const clear = !scored.some((s) => s !== best && s.agreed >= best.agreed - 1e-9)
    const matched = best.sure && clear && (best.score === 1 || (!unfamiliar && best.score >= SURE))
    return { item: best.item, status: matched ? 'matched' : 'check', score: best.score }
  }
}
