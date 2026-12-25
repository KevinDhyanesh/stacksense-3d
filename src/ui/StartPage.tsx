import { ArrowLeft } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useState, type FormEvent } from 'react'
import { makeFirstAccount, signIn, whoAmI, type User } from '@/auth/client'
import { Button } from '@/components/ui/button'
import { DEMO, DEMO_VISITOR, NO_SIGN_IN } from '@/demo'
import { SceneBoundary } from '@/ui/SceneBoundary'

// The 3D code is most of the download, so the words and the button come first and the truck joins them.
const StartScene = lazy(() => import('@/world/StartScene').then((m) => ({ default: m.StartScene })))

/** The way in: the blueprint builds itself, then the crew signs in. */
export function StartPage({ needsSetup, problem, onSignedIn }: { needsSetup: boolean; problem: string | null; onSignedIn: (user: User) => void }) {
  const [view, setView] = useState<'start' | 'signin'>('start')
  const [cameBack, setCameBack] = useState(false)
  return (
    <div className="world relative h-dvh overflow-hidden">
      {/* fixed size: the 3D view must not resize when a phone keyboard opens */}
      <div className="absolute inset-0"><SceneBoundary fallback={null}><Suspense fallback={null}><StartScene view={view} /></Suspense></SceneBoundary></div>
      {/* on a phone the form sits over the truck, so the truck fades back */}
      {view === 'signin' && <div className="absolute inset-0 bg-background/75 md:hidden" />}
      <div className="pointer-events-none relative flex h-full flex-col overflow-y-auto px-6 py-8 sm:px-12 lg:px-20">
        <main className="pointer-events-auto mt-auto w-full max-w-[26rem] md:my-auto">
          {view === 'start' ? (
            <div key="start" className="enter">
              <img src="/logo.svg" alt="" className="mb-6 size-16 max-md:mb-4 max-md:size-12" />
              <h1 className="title w-max whitespace-nowrap text-[1.7rem] leading-tight sm:text-[2.75rem]">StackSense 3D</h1>
              <p className="mt-4 text-lg leading-relaxed text-foreground/90">From dispatch bill to loaded truck. See where every box goes before you lift it.</p>
              <Button size="xl" className="mt-8 w-full sm:w-auto" autoFocus={cameBack} onClick={() => (NO_SIGN_IN ? onSignedIn(DEMO_VISITOR) : setView('signin'))}>{NO_SIGN_IN ? 'Try the demo' : 'Sign in'}</Button>
              {DEMO && <p className="mt-4 text-sm leading-relaxed text-foreground/85">This is a demo. Your bills stay in this browser. Reading your own photos and crew accounts are in the full app only.</p>}
            </div>
          ) : (
            <SignIn key="signin" needsSetup={needsSetup} problem={problem} onSignedIn={onSignedIn} onBack={() => { setCameBack(true); setView('start') }} />
          )}
        </main>
      </div>
    </div>
  )
}

function SignIn({ needsSetup, problem, onSignedIn, onBack }: { needsSetup: boolean; problem: string | null; onSignedIn: (user: User) => void; onBack: () => void }) {
  const [first, setFirst] = useState(needsSetup)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  // The server may have been started after this page was opened.
  const [noServer, setNoServer] = useState(problem)
  useEffect(() => {
    let current = true
    whoAmI().then((me) => { if (current) { setFirst(me.needsSetup); setNoServer(null) } }, (e: Error) => { if (current) setNoServer(e.message) })
    return () => { current = false }
  }, [])

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '')
    setBusy(true)
    setError(null)
    try {
      onSignedIn(first
        ? await makeFirstAccount({ name: text('name'), username: text('username'), password: text('password') })
        : await signIn(text('username'), text('password')))
    } catch (problem) {
      setError((problem as Error).message)
      setNoServer(null)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="enter space-y-5" aria-labelledby="signin-title">
      <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-2 text-sm text-foreground/80 hover:text-foreground"><ArrowLeft className="size-4" /> Back</button>
      <div>
        <h1 id="signin-title" className="title text-xl sm:text-3xl">{first ? 'Create the manager account' : 'Warehouse sign in'}</h1>
        <p className="mt-3 text-foreground/85">
          {first ? 'You are the first person here. You can add your crew after this. Accounts stay on this computer.' : 'Use the username your manager gave you.'}
        </p>
      </div>
      {first && <Field label="Your name" name="name" autoComplete="name" maxLength={60} autoFocus />}
      <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={!first} />
      <Field label="Password" name="password" type={show ? 'text' : 'password'} autoComplete={first ? 'new-password' : 'current-password'} minLength={first ? 8 : undefined} hint={first ? 'At least 8 characters.' : undefined} />
      <label className="flex min-h-11 w-fit items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
      {(error ?? noServer) && <p className="text-danger" role="alert">{error ?? noServer}</p>}
      <Button type="submit" size="xl" className="w-full" disabled={busy}>{busy ? 'One moment...' : first ? 'Create account' : 'Sign in'}</Button>
    </form>
  )
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & React.ComponentProps<'input'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <input id={id} aria-describedby={hint && `${id}-hint`} required className="h-12 w-full rounded-md border border-input bg-background/70 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40" {...input} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}
