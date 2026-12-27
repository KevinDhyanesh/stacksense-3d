import { expect, test } from 'vitest'
import { billStatus, movedText } from './words'

test('says how many boxes a replan moved', () => {
  expect(movedText(0)).toBe('No other box had to move.')
  expect(movedText(1)).toBe('1 box moved in the plan.')
  expect(movedText(3)).toBe('3 boxes moved in the plan.')
})

test('follows a bill from reading to a plan, and never calls a bad plan ready', () => {
  expect(billStatus(null, true)).toBeNull()
  expect(billStatus('reading', true)?.text).toBe('Reading bill…')
  expect(billStatus('matching', true)?.text).toBe('Matching items…')
  expect(billStatus('built', true)).toEqual({ text: 'Plan ready', state: 'ready' })
  expect(billStatus('built', false)?.state).toBe('problem')
})
