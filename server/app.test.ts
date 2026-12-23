import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError, type AiProvider } from './ai/provider.ts'
import { createApp } from './app.ts'
import type { Auth } from './auth.ts'
import express from 'express'

const signedIn: Auth = { router: express.Router(), requireUser: async (_req, _res, next) => next() }

let server: Server | undefined
afterEach(() => { server?.close() })

async function call(provider: AiProvider | null, path: string, init?: RequestInit, auth: Auth | null = signedIn) {
  server = createApp(provider, auth).listen(0, '127.0.0.1')
  await new Promise((r) => server!.once('listening', r))
  const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, init)
  return { status: res.status, body: (await res.json()) as any } // eslint-disable-line
}
const fake = (over: Partial<AiProvider> = {}): AiProvider => ({
  name: 'fake',
  readBill: async (file, type) => [{ description: `${type} ${file.length}`, quantity: 1 }],
  estimateBoxes: async (d) => ({ [d[0]]: { length: 1, width: 1, height: 1, weight: 1, fragile: false } }),
  ...over,
})
const photo = { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(1000) }
const json = (body: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

describe('local API', () => {
  it('says whether AI is set up', async () => {
    expect((await call(null, '/api/health')).body).toEqual({ ok: true, aiKeyConfigured: false })
    expect((await call(fake(), '/api/health')).body).toEqual({ ok: true, aiKeyConfigured: true })
  })
  it('hands the photo to the provider', async () => {
    expect(await call(fake(), '/api/extract', photo)).toEqual({ status: 200, body: { lines: [{ description: 'image/jpeg 1000', quantity: 1 }] } })
  })
  it('without accounts, reads bills and has no account pages, but still answers only this computer', async () => {
    expect((await call(fake(), '/api/extract', photo, null)).status).toBe(200)
    server?.close()
    expect((await call(fake(), '/api/estimate', json({ descriptions: ['Chair'] }), null)).status).toBe(200)
    server?.close()
    expect((await call(fake(), '/api/auth/users', undefined, null)).status).toBe(404)
    server?.close()
    expect((await call(fake(), '/api/extract', { ...photo, headers: { ...photo.headers, Origin: 'https://example.com' } }, null)).status).toBe(403)
  })
  it('explains a missing key', async () => {
    const r = await call(null, '/api/extract', photo)
    expect(r.status).toBe(503)
    expect(r.body.error).toMatch(/AI_API_KEY/)
  })
  it('refuses other file types and empty files', async () => {
    expect((await call(fake(), '/api/extract', { ...photo, headers: { 'Content-Type': 'text/html' } })).status).toBe(415)
    expect((await call(fake(), '/api/extract', { ...photo, body: new Uint8Array(0) })).status).toBe(400)
  })
  it('refuses a file over 15 MB with a readable message', async () => {
    const r = await call(fake(), '/api/extract', { ...photo, body: new Uint8Array(16 * 1024 * 1024) })
    expect(r.status).toBe(413)
    expect(r.body.error).toMatch(/15 MB/)
  })
  it('passes on a provider message but hides unexpected errors', async () => {
    const limited = fake({ readBill: async () => { throw new AiError('Free limit reached', 429) } })
    expect(await call(limited, '/api/extract', photo)).toEqual({ status: 429, body: { error: 'Free limit reached' } })
    const broken = fake({ readBill: async () => { throw new Error('secret stack') } })
    const r = await call(broken, '/api/extract', photo)
    expect(r.status).toBe(502)
    expect(JSON.stringify(r.body)).not.toContain('secret')
  })
  it('estimates boxes and checks the request', async () => {
    expect((await call(fake(), '/api/estimate', json({ descriptions: ['Chair'] }))).body.estimates.Chair.length).toBe(1)
    for (const bad of [{}, { descriptions: [] }, { descriptions: [3] }, { descriptions: Array(101).fill('x') }]) {
      expect((await call(fake(), '/api/estimate', json(bad))).status).toBe(400)
    }
  })
})
