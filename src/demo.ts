import type { User } from '@/auth/client'

/** True only in the public demo website, which has no server, AI key or accounts. Set when the site is built. */
export const DEMO = import.meta.env.VITE_DEMO === '1'

export const DEMO_VISITOR: User = { name: 'Demo visitor', username: 'demo', role: 'worker' }
