/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEMO_BILLS, demoBillUrl } from './bill/demoBills'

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

test('the local app without sign-in is not the website demo, so it still reads photos', async () => {
  vi.stubEnv('VITE_NO_SIGN_IN', '1')
  const { DEMO, NO_SIGN_IN } = await import('./demo')
  expect([DEMO, NO_SIGN_IN]).toEqual([false, true])
})

test('the demo is off unless the build asks for it', async () => {
  expect((await import('./demo')).DEMO).toBe(false)
})

test('a demo bill gives its saved lines under any file name, says so, and asks no server', async () => {
  const { readBill } = await demo()
  for (const bill of DEMO_BILLS) {
    const { lines, warning } = await readBill(new File([readFileSync(`public${demoBillUrl(bill.id)}`)], 'IMG_2041.jpg'))
    expect(lines).toEqual(bill.lines)
    expect(warning).toMatch(/saved reading/)
  }
  expect(asked).not.toHaveBeenCalled()
})

test('any other photo or PDF is refused with a reason, even one named like a demo bill', async () => {
  const { readBill } = await demo()
  for (const name of ['mine.png', 'mine.pdf', 'grocery.jpg']) {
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
