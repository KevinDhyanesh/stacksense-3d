import { ApiError } from '@google/genai'
import { describe, expect, it, vi } from 'vitest'
import { askFirstFree, createRota } from './gemini.ts'

const fail = (status: number, message = 'x') => new ApiError({ status, message })
const run = (answers: Record<string, string | Error>) => {
  const asked: string[] = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const result = askFirstFree(Object.keys(answers), async (model) => {
    asked.push(model)
    const a = answers[model]
    if (a instanceof Error) throw a
    return a
  })
  return { result, asked }
}

describe('askFirstFree', () => {
  it('stops at the first model that answers', async () => {
    const { result, asked } = run({ a: 'yes', b: 'no' })
    expect(await result).toBe('yes')
    expect(asked).toEqual(['a'])
  })
  it.each([
    ['overloaded', fail(503)],
    ['out of free quota', fail(429)],
    ['withdrawn', fail(404)],
    ['too slow', Object.assign(new Error('aborted'), { name: 'AbortError' })],
  ])('moves to the next model when one is %s', async (_, error) => {
    expect(await run({ a: error, b: 'yes' }).result).toBe('yes')
  })
  it('does not try other models with a refused key', async () => {
    const { result, asked } = run({ a: fail(400, 'API key not valid'), b: 'yes' })
    await expect(result).rejects.toThrow(/did not accept the AI key/)
    expect(asked).toEqual(['a'])
  })
  it('says the service is busy when every model is', async () => {
    await expect(run({ a: fail(503), b: fail(503) }).result).rejects.toThrow(/busy/)
  })
})

describe('createRota', () => {
  it('puts a model that just failed last, and gives it another chance after ten minutes', () => {
    let now = 0
    const rota = createRota(['a', 'b', 'c'], () => now)
    expect(rota.order()).toEqual(['a', 'b', 'c'])
    rota.rest('a')
    expect(rota.order()).toEqual(['b', 'c', 'a'])
    now = 10 * 60_000 + 1
    expect(rota.order()).toEqual(['a', 'b', 'c'])
  })
})
