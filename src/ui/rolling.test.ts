import { expect, test } from 'vitest'
import { stepped, turning } from './rolling'

test('steps a number up and down inside its limits', () => {
  expect(stepped('4', 1, 0, 200)).toBe('5')
  expect(stepped('4', -1, 0, 200)).toBe('3')
  expect(stepped('0', -1, 0, 200)).toBe('0')
  expect(stepped('200', 1, 0, 200)).toBe('200')
  expect(stepped('', 1, 1, 200)).toBe('1')
  expect(stepped('12.1', 1, 0)).toBe('13.1')
})

test('turns only the digits that change', () => {
  expect(turning('14', '15')).toEqual([{ from: '1', to: '1', turns: false }, { from: '4', to: '5', turns: true }])
  // The ones stay on the right when a digit comes or goes.
  expect(turning('9', '10')).toEqual([{ from: '', to: '1', turns: true }, { from: '9', to: '0', turns: true }])
  expect(turning('10', '9')).toEqual([{ from: '1', to: '', turns: true }, { from: '0', to: '9', turns: true }])
})
