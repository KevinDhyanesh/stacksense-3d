import type { User } from '@/auth/client'

/** True only in the public demo website, which has no server, AI key or accounts. Set when the site is built. */
export const DEMO = import.meta.env.VITE_DEMO === '1'

/** Nobody signs in: the demo website, and the local app started with `npm run dev`. */
export const NO_SIGN_IN = DEMO || import.meta.env.VITE_NO_SIGN_IN === '1'

export const DEMO_VISITOR: User = { name: 'Demo visitor', username: 'demo', role: 'worker' }
