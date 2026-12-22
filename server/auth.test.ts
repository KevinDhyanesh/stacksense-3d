import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.ts'
import { createAuth } from './auth.ts'

let dir: string
let file: string
let server: Server
let clock: number
let url: string

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'stacksense-'))
  file = path.join(dir, 'data', 'users.json')
  clock = 1_000_000
  server = createApp(null, createAuth(file, () => clock)).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(async () => {
  server.close()
  await rm(dir, { recursive: true })
})

/** A browser: keeps its own cookie. */
function browser() {
  let cookie = ''
  return async (route: string, body?: unknown) => {
    const res = await fetch(url + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, body: (await res.json()) as any, set } // eslint-disable-line
  }
}
const boss = { name: 'Boss', username: 'Boss', password: 'test-password-1' }
const loader = { name: 'Loader', username: 'loader', password: 'test-password-2' }

describe('warehouse accounts', () => {
  it('lets the first person make the manager account, and nobody after that', async () => {
    const a = browser()
    expect((await a('/auth/me')).body).toEqual({ user: null, needsSetup: true })
    const made = await a('/auth/setup', boss)
    expect(made).toMatchObject({ status: 201, body: { user: { name: 'Boss', username: 'boss', role: 'manager' } } })
    expect(made.set).toMatch(/HttpOnly/)
    expect(made.set).toMatch(/SameSite=Strict/)
    expect((await a('/auth/me')).body).toEqual({ user: made.body.user, needsSetup: false })
    expect((await browser()('/auth/setup', loader)).status).toBe(409)
  })
  it('makes one manager when two people set up at the same moment', async () => {
    const got = await Promise.all([browser()('/auth/setup', boss), browser()('/auth/setup', loader)])
    expect(got.map((r) => r.status).sort()).toEqual([201, 409])
    expect(got.find((r) => r.status === 409)!.set).toBeNull()
  })
  it('never stores a password or a session token', async () => {
    const made = await browser()('/auth/setup', boss)
    const text = await readFile(file, 'utf8')
    expect(text).not.toContain(boss.password)
    expect(text).not.toContain(made.set!.split(';')[0].split('=')[1])
  })
  it('signs in and out', async () => {
    await browser()('/auth/setup', boss)
    const a = browser()
    expect((await a('/auth/login', { ...boss, password: 'wrong-password' })).status).toBe(401)
    expect((await a('/auth/login', { username: ' BOSS ', password: boss.password })).status).toBe(200)
    expect((await a('/auth/me')).body.user.username).toBe('boss')
    await a('/auth/logout', {})
    expect((await a('/auth/me')).body.user).toBeNull()
  })
  it('says the same for a wrong name and a wrong password', async () => {
    await browser()('/auth/setup', boss)
    const wrongName = await browser()('/auth/login', { username: 'nobody', password: 'x' })
    const wrongPassword = await browser()('/auth/login', { username: 'boss', password: 'x' })
    expect(wrongName.body).toEqual(wrongPassword.body)
  })
  it('makes a person wait after five wrong passwords', async () => {
    await browser()('/auth/setup', boss)
    const a = browser()
    for (let i = 0; i < 5; i++) expect((await a('/auth/login', { username: 'boss', password: 'x' })).status).toBe(401)
    expect((await a('/auth/login', boss)).status).toBe(429)
    clock += 31_000
    expect((await a('/auth/login', boss)).status).toBe(200)
  })
  it('counts guesses sent at the same time', async () => {
    await browser()('/auth/setup', boss)
    const got = await Promise.all(Array.from({ length: 12 }, () => browser()('/auth/login', { username: 'boss', password: 'x' })))
    expect(got.filter((r) => r.status === 401)).toHaveLength(5)
  })
  it('ends a session after 12 hours', async () => {
    const a = browser()
    await a('/auth/setup', boss)
    clock += 12 * 60 * 60 * 1000 + 1
    expect((await a('/auth/me')).body.user).toBeNull()
  })
  it('lets only a manager add people', async () => {
    const manager = browser()
    await manager('/auth/setup', boss)
    expect((await browser()('/auth/users', loader)).status).toBe(401)
    expect((await manager('/auth/users', { ...loader, role: 'manager' })).body.user.role).toBe('worker')
    expect((await manager('/auth/users', loader)).status).toBe(409)
    const worker = browser()
    await worker('/auth/login', loader)
    expect((await worker('/auth/users', { ...loader, username: 'friend' })).status).toBe(403)
    expect((await worker('/auth/users')).status).toBe(403)
    expect(JSON.stringify((await manager('/auth/users')).body)).not.toMatch(/hash|salt/)
  })
  it('removes a worker and ends their session, but never the manager', async () => {
    const manager = browser()
    await manager('/auth/setup', boss)
    await manager('/auth/users', loader)
    const worker = browser()
    await worker('/auth/login', loader)
    expect((await worker('/auth/users/remove', { username: 'loader' })).status).toBe(403)
    expect((await manager('/auth/users/remove', { username: 'boss' })).status).toBe(400)
    expect((await manager('/auth/users/remove', { username: 'loader' })).status).toBe(200)
    expect((await worker('/auth/me')).body.user).toBeNull()
    expect((await browser()('/auth/login', loader)).status).toBe(401)
    expect((await manager('/auth/users/remove', { username: 'loader' })).status).toBe(404)
  })
  it('answers only pages on this computer', async () => {
    const send = (headers: Record<string, string>) => new Promise<number>((done, fail) => {
      const { port } = server.address() as AddressInfo
      const req = request({ port, host: '127.0.0.1', method: 'POST', path: '/api/auth/setup', headers: { 'Content-Type': 'application/json', ...headers } }, (res) => { res.resume(); done(res.statusCode!) })
      req.on('error', fail)
      req.end(JSON.stringify(boss))
    })
    expect(await send({ Host: 'evil.example:8787' })).toBe(403)
    expect(await send({ Origin: 'http://evil.example' })).toBe(403)
    expect(await send({ Origin: 'null' })).toBe(403)
    expect(await send({ Host: 'localhost:5173', Origin: 'http://localhost:5173' })).toBe(201)
  })
  it('tells a signed-out person the reason even after a big photo', async () => {
    const res = await fetch(`${url}/extract`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(6_000_000) })
    expect(res.status).toBe(401)
    expect((await res.json() as { error: string }).error).toMatch(/sign in again/)
  })
  it('refuses weak or odd input', async () => {
    const a = browser()
    for (const bad of [{ ...boss, password: 'short' }, { ...boss, username: 'a b' }, { ...boss, name: ' ' }, { ...boss, username: 5 }, {}]) {
      expect((await a('/auth/setup', bad)).status).toBe(400)
    }
  })
  it('does not offer set-up when the accounts file is damaged', async () => {
    await browser()('/auth/setup', boss)
    await writeFile(file, '{"users":')
    const a = browser()
    expect((await a('/auth/me')).status).toBe(500)
    expect((await a('/auth/setup', loader)).status).toBe(500)
    expect(await readFile(file, 'utf8')).toBe('{"users":')
  })
  it('keeps the bill reader for people who are signed in', async () => {
    expect((await browser()('/extract', {})).status).toBe(401)
    expect((await browser()('/estimate', { descriptions: ['Soap'] })).status).toBe(401)
    const a = browser()
    await a('/auth/setup', boss)
    expect((await a('/estimate', { descriptions: ['Soap'] })).status).toBe(503) // no AI key here
  })
})
