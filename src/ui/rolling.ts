/** The next number up (1) or down (-1), as text, inside the limits. */
export function stepped(text: string, way: 1 | -1, min: number, max = Infinity): string {
  const next = (Number(text) || 0) + way
  // toFixed: 12.1 + 1 is 13.1, not 13.100000000000001
  return String(Number(Math.min(max, Math.max(min, next)).toFixed(3)))
}

/** Lines up two numbers from the right, and says which digits change. */
export function turning(from: string, to: string) {
  const size = Math.max(from.length, to.length)
  const digit = (text: string, i: number) => text[i - (size - text.length)] ?? ''
  return Array.from({ length: size }, (_, i) => ({ from: digit(from, i), to: digit(to, i), turns: digit(from, i) !== digit(to, i) }))
}
