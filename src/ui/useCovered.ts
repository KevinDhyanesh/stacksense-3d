import { useLayoutEffect, useRef, useState } from 'react'

export interface Covered { left: number; right: number; top: number; bottom: number }

/** Measures how much of `root` lies outside `open`, the part with no menu or bar on top. Follows every change of size. */
export function useCovered() {
  const root = useRef<HTMLDivElement>(null)
  const open = useRef<HTMLDivElement>(null)
  const [covered, setCovered] = useState<Covered>({ left: 0, right: 0, top: 0, bottom: 0 })
  useLayoutEffect(() => {
    if (!root.current || !open.current) return
    const [whole, part] = [root.current, open.current]
    const measure = () => {
      const [a, b] = [whole.getBoundingClientRect(), part.getBoundingClientRect()]
      const next = { left: b.left - a.left, right: a.right - b.right, top: b.top - a.top, bottom: a.bottom - b.bottom }
      setCovered((was) => (Object.keys(next) as (keyof Covered)[]).every((k) => was[k] === next[k]) ? was : next)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(whole)
    watch.observe(part)
    return () => watch.disconnect()
  }, [])
  return { root, open, covered }
}
