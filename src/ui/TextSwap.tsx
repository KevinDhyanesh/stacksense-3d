import { useState } from 'react'

/** Words that change in place: the old ones lift away and the new ones rise in behind them. */
export function TextSwap({ text }: { text: string }) {
  const [shown, setShown] = useState({ now: text, before: '' })
  if (shown.now !== text) setShown({ now: text, before: shown.now })
  return (
    <span className="swap">
      {shown.before && <span key={`old ${shown.before}`} aria-hidden className="swap-old">{shown.before}</span>}
      <span key={shown.now} className="swap-new">{shown.now}</span>
    </span>
  )
}
