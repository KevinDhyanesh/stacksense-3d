import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { getPreset } from '@/engine'
import { toScene } from './scene'

it('shows the left wall on the left when facing the cab', () => {
  const space = getPreset('tata-ace')
  const at = (x: number, y: number) => new Vector3(...toScene(space, { x, y, z: 0 }))
  const towardCab = at(0, 0).sub(at(space.length, 0))
  const right = towardCab.cross(new Vector3(0, 1, 0))
  const leftToRight = at(0, space.width).sub(at(0, 0)) // y = 0 is the left wall
  expect(leftToRight.dot(right)).toBeGreaterThan(0)
})
