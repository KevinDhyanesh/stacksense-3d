import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Tick } from './Tick'

export interface ToastMessage { id: number; title: string; detail: string }

const STAY_MS = 5000
const LEAVE_MS = 250

/** A short message over the 3D view that goes away by itself. Give it `key={message.id}`. */
export function Toast({ message, onDone }: { message: ToastMessage; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)
  // Timers, not the end of the animation: with reduced motion that would come at once.
  useEffect(() => {
    const leave = window.setTimeout(() => setLeaving(true), STAY_MS)
    const done = window.setTimeout(onDone, STAY_MS + LEAVE_MS)
    return () => { window.clearTimeout(leave); window.clearTimeout(done) }
  }, [onDone])
  return (
    <div className={cn('toast flex items-center gap-3 rounded-lg border border-[#c79bff66] bg-popover/95 px-4 py-3 shadow-[0_0_28px_#a56bff66]', leaving && 'toast-leave')}>
      <Tick className="size-7" />
      <div>
        <p className="font-semibold">{message.title}</p>
        <p className="text-sm text-foreground/85">{message.detail}</p>
      </div>
    </div>
  )
}
