import { LogOut, UserPlus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { addUser, listUsers, type User } from '@/auth/client'
import { Button } from '@/components/ui/button'
import { Field } from './StartPage'

/** Who is signed in. A manager can add the rest of the crew here. */
export function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [crew, setCrew] = useState<User[]>([])
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null)
  const fail = (e: unknown) => setMessage({ text: (e as Error).message, bad: true })

  const open = () => {
    setMessage(null)
    dialog.current?.showModal()
    listUsers().then(setCrew, fail)
  }
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '')
    try {
      const made = await addUser({ name: text('name'), username: text('username'), password: text('password') })
      setCrew((c) => [...c, made])
      setMessage({ text: `${made.name} can sign in now as ${made.username}.`, bad: false })
      form.reset()
    } catch (problem) {
      fail(problem)
    }
  }

  return (
    <div className="ml-auto flex items-center gap-1 sm:gap-2">
      <span className="mr-1 max-w-40 truncate text-sm max-sm:hidden">{user.name}</span>
      {user.role === 'manager' && <Button variant="ghost" onClick={open} aria-label="Add crew"><UserPlus /> <span className="max-sm:hidden">Add crew</span></Button>}
      <Button variant="ghost" onClick={onSignOut} aria-label="Sign out"><LogOut /> <span className="max-sm:hidden">Sign out</span></Button>

      <dialog ref={dialog} aria-labelledby="crew-title" className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg bg-popover p-6 text-popover-foreground backdrop:bg-black/60">
        <h2 id="crew-title" className="font-display text-xl">Add crew</h2>
        <form onSubmit={(e) => void add(e)} className="mt-5 space-y-4">
          <Field label="Name" name="name" autoComplete="off" maxLength={60} />
          <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <Field label="First password" name="password" type="text" autoComplete="off" minLength={8} hint="At least 8 characters. Tell it to them in person." />
          {message && <p role="status" className={message.bad ? 'text-danger' : 'text-success'}>{message.text}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>Close</Button>
            <Button type="submit">Add to crew</Button>
          </div>
        </form>
        {crew.length > 0 && (
          <div className="mt-5 border-t pt-4 text-sm">
            <h3 className="font-semibold">Can sign in on this computer</h3>
            <ul className="mt-2 space-y-1 text-muted-foreground">{crew.map((u) => <li key={u.username}>{u.name}, {u.username}{u.role === 'manager' && ', manager'}</li>)}</ul>
          </div>
        )}
      </dialog>
    </div>
  )
}
