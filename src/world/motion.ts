import { useSyncExternalStore } from 'react'

const query = '(prefers-reduced-motion: reduce)'

/** True when the person has asked their computer for less movement. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', changed)
      return () => list.removeEventListener('change', changed)
    },
    () => window.matchMedia(query).matches,
  )
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3
export const easeInOut = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }
/** Moves `from` toward `to` at the same speed on every screen. */
export const follow = (from: number, to: number, rate: number, delta: number) => from + (to - from) * (1 - Math.exp(-rate * delta))
