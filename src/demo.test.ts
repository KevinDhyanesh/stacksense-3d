/// <reference types="node" />
import { statSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const asked = vi.fn()
beforeEach(() => {
  vi.resetModules()
  asked.mockReset().mockRejectedValue(new Error('no server'))
  vi.stubGlobal('fetch', asked)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
const demo = async () => {
  vi.stubEnv('VITE_DEMO', '1')
  return { ...(await import('./demo')), ...(await import('./bill/readFile')) }
}

test('the demo is off unless the build asks for it', async () => {
  expect((await import('./demo')).DEMO).toBe(false)
})

test('the sample photo gives its saved lines, says so, and asks no server', async () => {
  const { readBill, SAMPLE_PHOTO, SAMPLE_PHOTO_LINES } = await demo()
  expect(statSync('public/samples/dispatch-bill.jpg').size).toBe(SAMPLE_PHOTO.size)
  const { lines, warning } = await readBill(new File([new Uint8Array(SAMPLE_PHOTO.size)], SAMPLE_PHOTO.name))
  expect(lines).toEqual(SAMPLE_PHOTO_LINES)
  expect(warning).toMatch(/saved reading/)
  expect(asked).not.toHaveBeenCalled()
})

test('any other photo or PDF is refused with a reason, even one with the sample name', async () => {
  const { readBill } = await demo()
  for (const name of ['mine.png', 'mine.pdf', 'dispatch-bill.jpg']) {
    await expect(readBill(new File(['x'], name))).rejects.toThrow(/demo cannot read photos or PDFs/)
  }
  expect(asked).not.toHaveBeenCalled()
})

test('a CSV bill still works in the demo', async () => {
  const { readBill } = await demo()
  const { lines } = await readBill(new File(['Description,Qty\nGhee 1 L tin x 12,6\n'], 'bill.csv'))
  expect(lines).toMatchObject([{ description: 'Ghee 1 L tin x 12', quantity: 6 }])
})

test('new products need a typed size in the demo', async () => {
  const { estimateBoxes } = await demo()
  await expect(estimateBoxes(['Garden gnome'])).rejects.toThrow(/Type the size/)
  expect(asked).not.toHaveBeenCalled()
})
