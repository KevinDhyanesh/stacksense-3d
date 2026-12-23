import { lazy, Suspense, useEffect, useState } from 'react'
import { signOut, whoAmI, type User } from '@/auth/client'
import { NO_SIGN_IN } from '@/demo'
import { StartPage } from '@/ui/StartPage'

// Fetched right away, but the start page does not wait for it.
const loadApp = import('./App')
const App = lazy(() => loadApp)

/** Start page until someone is signed in, then the app. */
export default function Root() {
  const [me, setMe] = useState<{ user: User | null; needsSetup: boolean; problem: string | null } | null>(NO_SIGN_IN ? { user: null, needsSetup: false, problem: null } : null)

  useEffect(() => {
    if (NO_SIGN_IN) return
    let current = true
    whoAmI().then(
      (answer) => { if (current) setMe({ ...answer, problem: null }) },
      (e: Error) => { if (current) setMe({ user: null, needsSetup: false, problem: e.message }) },
    )
    return () => { current = false }
  }, [])

  if (!me) return <div className="world h-dvh" />
  if (!me.user) return <StartPage needsSetup={me.needsSetup} problem={me.problem} onSignedIn={(user) => setMe({ user, needsSetup: false, problem: null })} />
  // Loading progress stays saved in this browser, so the next person on the shift can go on with it.
  const leave = () => (NO_SIGN_IN ? Promise.resolve() : signOut()).then(() => setMe({ user: null, needsSetup: false, problem: null }))
  return <Suspense fallback={<div className="world h-dvh" />}><App user={me.user} onSignOut={leave} /></Suspense>
}
