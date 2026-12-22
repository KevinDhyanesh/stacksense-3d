/**
 * Warehouse user accounts, kept in one file on this computer.
 *
 * Passwords are stored only as salted scrypt hashes, and sessions only as hashes of their tokens,
 * so the file does not let anyone sign in.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import express, { type NextFunction, type Request, type Response } from 'express'
import { AiError as ApiError } from './ai/provider.ts'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export const COOKIE = 'stacksense_session'
/** One long shift. */
const SESSION_MS = 12 * 60 * 60 * 1000
const MAX_TRIES = 5
const LOCK_MS = 30_000
const MIN_PASSWORD = 8

export type Role = 'manager' | 'worker'
export interface PublicUser { name: string; username: string; role: Role }
interface User extends PublicUser { salt: string; hash: string }
interface Session { tokenHash: string; username: string; expires: number }
interface Accounts { users: User[]; sessions: Session[] }

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const shown = ({ name, username, role }: User): PublicUser => ({ name, username, role })
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const hashPassword = async (password: string, salt: string) => (await derive(password, Buffer.from(salt, 'hex'), 32)).toString('hex')

function newUserFields(body: unknown) {
  const { name, username, password } = (body ?? {}) as Record<string, unknown>
  if (typeof name !== 'string' || name.trim() === '' || name.length > 60) throw new ApiError('Enter a name, up to 60 letters.', 400)
  if (typeof username !== 'string' || !/^[a-z0-9._-]{3,30}$/i.test(username.trim())) throw new ApiError('Use 3 to 30 letters, numbers, dots or dashes for the username.', 400)
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) throw new ApiError(`Use a password of at least ${MIN_PASSWORD} characters.`, 400)
  return { name: name.trim(), username: username.trim().toLowerCase(), password }
}

/** Lets an upload finish before it is refused. Otherwise the connection breaks and the reason never arrives. */
async function drain(req: Request) {
  if (req.complete || Number(req.headers['content-length'] ?? 0) > 16_000_000) return
  await new Promise<void>((done) => {
    for (const event of ['end', 'close', 'error']) req.once(event, () => done())
    req.resume()
  })
}

export interface Auth {
  router: express.Router
  requireUser: (req: Request, res: Response, next: NextFunction) => Promise<void>
}

export function createAuth(file: string, now: () => number = Date.now): Auth {
  const tries = new Map<string, { count: number; until: number }>()

  async function read(): Promise<Accounts> {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { users: [], sessions: [] }
      throw e
    }
    // A damaged file must never look like "no accounts yet": that would let anyone become manager.
    try {
      const data = JSON.parse(text) as Accounts
      if (Array.isArray(data.users) && Array.isArray(data.sessions)) return data
    } catch { /* reported below */ }
    throw new ApiError(`The accounts file is damaged: ${file}`, 500)
  }

  // One change at a time, and never a half-written file.
  let queue: Promise<unknown> = Promise.resolve()
  function change<T>(edit: (accounts: Accounts) => T): Promise<T> {
    const run = queue.then(async () => {
      const accounts = await read()
      const result = edit(accounts)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(`${file}.tmp`, JSON.stringify(accounts, null, 2), { mode: 0o600 })
      await rename(`${file}.tmp`, file)
      return result
    })
    queue = run.catch(() => undefined)
    return run
  }

  const tokenOf = (req: Request) =>
    (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)

  function userOf(req: Request, accounts: Accounts): User | null {
    const token = tokenOf(req)
    if (!token) return null
    const hash = sha(token)
    const session = accounts.sessions.find((s) => same(s.tokenHash, hash) && s.expires > now())
    return (session && accounts.users.find((u) => u.username === session.username)) ?? null
  }

  function openSession(accounts: Accounts, username: string, res: Response) {
    const token = randomBytes(32).toString('hex')
    accounts.sessions = accounts.sessions.filter((s) => s.expires > now())
    accounts.sessions.push({ tokenHash: sha(token), username, expires: now() + SESSION_MS })
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', path: '/', maxAge: SESSION_MS })
  }

  const makeUser = async (body: unknown, role: Role): Promise<User> => {
    const { password, ...rest } = newUserFields(body)
    const salt = randomBytes(16).toString('hex')
    return { ...rest, role, salt, hash: await hashPassword(password, salt) }
  }

  const requireUser: Auth['requireUser'] = async (req, _res, next) => {
    if (!userOf(req, await read())) {
      await drain(req)
      throw new ApiError('Your sign-in has ended. Sign out, sign in again, and then retry.', 401)
    }
    next()
  }

  async function requireManager(req: Request) {
    const accounts = await read()
    const user = userOf(req, accounts)
    if (!user) throw new ApiError('Your sign-in has ended. Sign in again.', 401)
    if (user.role !== 'manager') throw new ApiError('Only a manager can do this.', 403)
    return accounts
  }

  const router = express.Router()
  router.use(express.json({ limit: '10kb' }))

  router.get('/me', async (req, res) => {
    const accounts = await read()
    const user = userOf(req, accounts)
    res.json({ user: user && shown(user), needsSetup: accounts.users.length === 0 })
  })

  // Only for the very first account. Checked again inside the change, so two at once cannot both win.
  router.post('/setup', async (req, res) => {
    const user = await makeUser(req.body, 'manager')
    await change((a) => {
      if (a.users.length > 0) throw new ApiError('This computer already has accounts. Sign in instead.', 409)
      a.users.push(user)
      openSession(a, user.username, res)
    })
    res.status(201).json({ user: shown(user) })
  })

  router.post('/login', async (req, res) => {
    const { username, password } = (req.body ?? {}) as Record<string, unknown>
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200) throw new ApiError('Enter your username and password.', 400)
    const key = username.trim().toLowerCase()
    const before = tries.get(key)
    if (before && before.count >= MAX_TRIES && before.until > now()) throw new ApiError('Too many tries. Wait 30 seconds, then try again.', 429)
    // Counted before the slow check, so many guesses at once cannot slip past the limit.
    if (tries.size > 1000) tries.clear()
    tries.set(key, { count: before && before.until > now() ? before.count + 1 : 1, until: now() + LOCK_MS })

    const user = (await read()).users.find((u) => u.username === key)
    // An unknown name takes as long as a wrong password, so the time does not give names away.
    const hash = await hashPassword(password, user?.salt ?? '00'.repeat(16))
    if (!user || !same(hash, user.hash)) throw new ApiError('That username and password do not match.', 401)
    tries.delete(key)
    await change((a) => openSession(a, user.username, res))
    res.json({ user: shown(user) })
  })

  router.post('/logout', async (req, res) => {
    const token = tokenOf(req)
    if (token) await change((a) => { a.sessions = a.sessions.filter((s) => s.tokenHash !== sha(token)) })
    res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict', path: '/' })
    res.json({ ok: true })
  })

  router.get('/users', async (req, res) => {
    res.json({ users: (await requireManager(req)).users.map(shown) })
  })

  router.post('/users', async (req, res) => {
    await requireManager(req)
    const user = await makeUser(req.body, 'worker')
    await change((a) => {
      if (a.users.some((u) => u.username === user.username)) throw new ApiError('That username is taken.', 409)
      a.users.push(user)
    })
    res.status(201).json({ user: shown(user) })
  })

  // Also the way to give someone a new password: remove them and add them again.
  router.post('/users/remove', async (req, res) => {
    await requireManager(req)
    const username: unknown = req.body?.username
    await change((a) => {
      const user = a.users.find((u) => u.username === username)
      if (!user) throw new ApiError('That person is not on the list any more.', 404)
      if (user.role === 'manager') throw new ApiError('A manager account cannot be removed here.', 400)
      a.users = a.users.filter((u) => u !== user)
      a.sessions = a.sessions.filter((s) => s.username !== user.username)
    })
    res.json({ ok: true })
  })

  return { router, requireUser }
}
