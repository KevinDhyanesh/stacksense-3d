import { BoxGeometry, EdgesGeometry, Matrix4, PerspectiveCamera } from 'three'
import { expect, it } from 'vitest'
import { ink, newFrame, render, solid } from './soft'

const size = 60
const camera = new PerspectiveCamera(50, 1, 0.05, 100)
camera.position.set(0, 0, 5)
camera.updateMatrixWorld()
const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
const cube = new BoxGeometry(1, 1, 1)
const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z)
const middle = size * (size / 2) + size / 2

it('shows the nearer box, whichever is drawn first', () => {
  const near = solid(cube, at(0, 0, 1), { color: '#ff0000' }, 2, { id: 1 })
  const far = solid(cube, at(0, 0, -1), { color: '#0000ff' }, 2, { id: 2 })
  for (const order of [[near, far], [far, near]]) {
    const f = newFrame(size, size)
    render(f, view, order, [])
    expect(f.ids[middle]).toBe(1)
    expect(f.ids[0]).toBe(0)
    expect(f.colour[0]).toBe(0)
  }
})

it('puts up at the top and right on the right', () => {
  const f = newFrame(size, size)
  render(f, view, [solid(cube, at(1.2, 1.2, 0), { color: '#fff' }, 2, { id: 3 })], [])
  const seen = [...f.ids.keys()].filter((i) => f.ids[i] === 3)
  expect(seen.length).toBeGreaterThan(20)
  expect(seen.every((i) => i % size > size / 2 && i < middle)).toBe(true)
})

it('lets a box show through a clear side, and still finds the box there', () => {
  const box = solid(cube, at(0, 0, 0), { color: '#fff' }, 2, { id: 4 })
  const f = newFrame(size, size)
  render(f, view, [box], [])
  const plain = f.colour[middle]
  render(f, view, [solid(cube, at(0, 0, 1.5), { color: '#000' }, 2, { opacity: 0.2 }), box], [])
  expect(f.ids[middle]).toBe(4)
  expect(f.colour[middle] & 255).toBeLessThan(plain & 255)
  expect(f.colour[middle] & 255).toBeGreaterThan(100)
})

it('stays whole with the camera inside a shape', () => {
  const f = newFrame(size, size)
  const room = new BoxGeometry(12, 12, 12)
  render(f, view, [solid(room, at(0, 0, 0), { color: '#fff' }, 2, { id: 5, inside: true })], [ink(new EdgesGeometry(room), at(0, 0, 0), '#fff')])
  expect(f.ids.every((id) => id === 5)).toBe(true)
})
