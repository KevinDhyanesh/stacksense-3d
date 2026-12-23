import { LogOut, UserPlus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { addUser, listUsers, removeUser, type User } from '@/auth/client'
import { Button } from '@/components/ui/button'
import { NO_SIGN_IN } from '@/demo'
import { Field } from './StartPage'

/** Who is signed in. A manager can add the rest of the crew here. */
export function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  /** The person about to be removed, until the manager says yes. */
  const [removing, setRemoving] = useState<string | null>(null)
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
    if (busy) return
    setBusy(true)
    const data = new FormData(e.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '')
    try {
      const made = await addUser({ name: text('name'), username: text('username'), password: text('password') })
      setCrew((c) => [...c, made])
      setMessage({ text: `${made.name} can sign in now as ${made.username}.`, bad: false })
      form.current?.reset()
    } catch (problem) {
      fail(problem)
    } finally {
      setBusy(false)
    }
  }
  const remove = async (person: User) => {
    try {
      await removeUser(person.username)
      setCrew((c) => c.filter((u) => u.username !== person.username))
      setMessage({ text: `${person.name} can no longer sign in.`, bad: false })
    } catch (problem) {
      fail(problem)
    }
    setRemoving(null)
  }

  return (
    <div className="ml-auto flex items-center gap-1 sm:gap-2">
      <span className="mr-1 max-w-40 truncate text-sm max-sm:hidden">{user.name}</span>
      {user.role === 'manager' && <Button variant="ghost" onClick={open} aria-label="Add crew"><UserPlus /> <span className="max-sm:hidden">Add crew</span></Button>}
      <Button variant="ghost" onClick={onSignOut} aria-label={NO_SIGN_IN ? 'Exit demo' : 'Sign out'}><LogOut /> <span className="max-sm:hidden">{NO_SIGN_IN ? 'Exit demo' : 'Sign out'}</span></Button>

      <dialog ref={dialog} onClose={() => { form.current?.reset(); setRemoving(null) }} aria-labelledby="crew-title" className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg bg-popover p-6 text-popover-foreground backdrop:bg-black/60">
        <h2 id="crew-title" className="heading text-xl">Add crew</h2>
        <form ref={form} onSubmit={(e) => void add(e)} className="mt-5 space-y-4">
          <Field label="Name" name="name" autoComplete="off" maxLength={60} />
          <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <Field label="First password" name="password" type="text" autoComplete="off" minLength={8} hint="At least 8 characters. Tell it to them in person." />
          {message && <p role="status" className={message.bad ? 'text-danger' : 'text-success'}>{message.text}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>Close</Button>
            <Button type="submit" disabled={busy}>Add to crew</Button>
          </div>
        </form>
        {crew.length > 0 && (
          <div className="mt-5 border-t pt-4 text-sm">
            <h3 className="font-semibold">Can sign in on this computer</h3>
            <ul className="mt-2 space-y-1">
              {crew.map((u) => (
                <li key={u.username} className="flex min-h-9 items-center justify-between gap-3">
                  <span className="min-w-0 break-words text-muted-foreground">{u.name}, {u.username}{u.role === 'manager' && ', manager'}</span>
                  {u.role === 'worker' && (removing === u.username
                    ? <Button size="sm" variant="destructive" onClick={() => void remove(u)}>Yes, remove</Button>
                    : <Button size="sm" variant="ghost" aria-label={`Remove ${u.name}`} onClick={() => setRemoving(u.username)}>Remove</Button>)}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted-foreground">Forgotten password? Remove the person and add them again with a new one.</p>
          </div>
        )}
      </dialog>
    </div>
  )
}
