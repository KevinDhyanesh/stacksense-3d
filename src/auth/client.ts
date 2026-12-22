export interface User { name: string; username: string; role: 'manager' | 'worker' }
export interface NewUser { name: string; username: string; password: string }

const NO_SERVER = 'The StackSense server is not answering. In the terminal, stop it with Ctrl+C and run "npm run dev" again.'

async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response
  let data: unknown
  try {
    response = await fetch(`/api/auth/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    data = await response.json()
  } catch {
    throw new Error(NO_SERVER)
  }
  if (!response.ok) throw new Error((data as { error?: string } | null)?.error ?? NO_SERVER)
  return data as T
}

/** Who is signed in, and whether this computer still needs its first account. */
export const whoAmI = () => call<{ user: User | null; needsSetup: boolean }>('me')
export const signIn = async (username: string, password: string) => (await call<{ user: User }>('login', { username, password })).user
export const makeFirstAccount = async (user: NewUser) => (await call<{ user: User }>('setup', user)).user
export const signOut = () => call('logout', {})
export const listUsers = async () => (await call<{ users: User[] }>('users')).users
export const removeUser = (username: string) => call('users/remove', { username })
export const addUser = async (user: NewUser) => (await call<{ user: User }>('users', user)).user
