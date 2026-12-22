import { Images } from 'lucide-react'
import { useRef, useState } from 'react'
import { DEMO_BILLS, demoBillUrl } from '@/bill/demoBills'
import { Button } from '@/components/ui/button'

/** A folder of made-up bill pictures, for trying the app without a bill of your own. */
export function DemoBills({ disabled, onPick }: { disabled: boolean; onPick: (url: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // The pictures load only once the folder is opened.
  const [opened, setOpened] = useState(false)
  const open = () => {
    setOpened(true)
    dialog.current?.showModal()
  }
  const pick = (url: string) => {
    dialog.current?.close()
    onPick(url)
  }
  return (
    <>
      <Button size="xl" variant="outline" className="mt-2 w-full" onClick={open} disabled={disabled}><Images /> Pick a demo bill</Button>
      <dialog ref={dialog} aria-labelledby="demo-bills-title" className="m-auto max-h-[90dvh] w-[min(60rem,calc(100vw-2rem))] overflow-y-auto rounded-lg bg-popover p-5 text-popover-foreground backdrop:bg-black/70 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="demo-bills-title" className="font-display text-xl">Demo bills</h2>
            <p className="mt-2 text-sm text-muted-foreground">Made-up bills to play with. Choose one and the app reads the picture.</p>
          </div>
          <Button variant="ghost" onClick={() => dialog.current?.close()}>Close</Button>
        </div>
        {opened && (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_BILLS.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => pick(demoBillUrl(b.id))} className="group block w-full rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                  <img src={demoBillUrl(b.id)} alt="" className="aspect-[3/2] w-full rounded-md border border-input object-cover object-top group-hover:border-ring" />
                  <span className="mt-2 block font-semibold group-hover:underline">{b.title}</span>
                  <span className="block text-sm text-muted-foreground">{b.about}</span>
                </button>
                <a href={demoBillUrl(b.id)} download={`${b.id}-bill.jpg`} aria-label={`Save the ${b.title} picture`} className="mt-1 inline-flex min-h-9 items-center text-sm underline">Save picture</a>
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  )
}
