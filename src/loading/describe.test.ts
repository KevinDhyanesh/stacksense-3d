import { describe, expect, it } from 'vitest'
import { getPreset, type ItemType, type Placement } from '@/engine'
import { describeStep } from './describe'

const carton: ItemType = { sku: 'C', name: 'Biscuits', length: 600, width: 400, height: 300, weight: 8, fragile: false, crushLimit: 100, allowedOrientations: ['LWH', 'WLH', 'LHW', 'WHL', 'HWL'] }
const glass: ItemType = { ...carton, sku: 'G', name: 'Glass jars', weight: 30, fragile: true, estimated: true, allowedOrientations: ['LWH', 'WLH'] }
const at = (id: string, sku: string, x: number, y: number, z: number, orientation: Placement['orientation'] = 'LWH'): Placement => ({ id, sku, x, y, z, orientation })
const say = (ps: Placement[], id: string, spaceId = 'tata-ace', liftOver: string[] = []) =>
  describeStep({ placements: ps, order: ps.map((p) => p.id), liftOver }, [carton, glass], getPreset(spaceId), id)

describe('describeStep', () => {
  it('describes a box in the front left corner', () => {
    expect(say([at('a', 'C', 0, 0, 0)], 'a')).toMatchObject({
      step: 1, name: 'Biscuits', size: '60 × 40 × 30 cm', weight: '8 kg',
      rest: 'On the floor', front: 'Against the cab wall', side: 'Against the left wall',
      turn: '60 cm front to back, 40 cm across, 30 cm high', cautions: [],
    })
  })
  it('gives distances in centimetres', () => {
    expect(say([at('a', 'C', 1204, 255, 0, 'WLH')], 'a')).toMatchObject({
      front: '120 cm from the cab wall', side: '26 cm from the left wall', turn: '40 cm front to back, 60 cm across, 30 cm high',
    })
  })
  it('measures from the right wall when the box is nearer to it', () => {
    expect(say([at('a', 'C', 0, 990, 0)], 'a').side).toBe('10 cm from the right wall')
    expect(say([at('a', 'C', 0, 1090, 0)], 'a').side).toBe('Against the right wall')
  })
  it('names the boxes underneath by step', () => {
    const ps = [at('a', 'C', 0, 0, 0), at('b', 'C', 600, 0, 0), at('c', 'C', 300, 0, 300)]
    expect(say(ps, 'c').rest).toBe('On top of step 1 (Biscuits) and step 2 (Biscuits)')
    expect(say(ps, 'b').rest).toBe('On the floor')
  })
  it('says how to tip a box that does not stand upright', () => {
    expect(say([at('a', 'C', 0, 0, 0, 'LHW')], 'a')).toMatchObject({ turn: '60 cm front to back, 30 cm across, 40 cm high', cautions: ['Lay it on its side.'] })
    expect(say([at('a', 'C', 0, 0, 0, 'WHL')], 'a')).toMatchObject({ turn: '40 cm front to back, 30 cm across, 60 cm high', cautions: ['Stand it on its end.'] })
    expect(say([at('a', 'C', 0, 0, 0, 'HWL')], 'a')).toMatchObject({ turn: '30 cm front to back, 40 cm across, 60 cm high', cautions: ['Stand it on its end.'] })
  })
  it('warns about fragile, heavy, upright-only and estimated boxes', () => {
    expect(say([at('g', 'G', 0, 0, 0)], 'g').cautions).toEqual([
      'Fragile. Only fragile boxes may go on top.', 'Heavy, 30 kg. Get help to lift it.', 'Keep it upright.', 'The size or weight is an estimate. Check that it fits.',
    ])
  })
  it('says when a box has to go over another one', () => {
    expect(say([at('a', 'C', 0, 0, 0)], 'a', 'tata-ace', ['a']).cautions).toEqual(['An earlier box is in the way. Lift this one over it.'])
  })
  it('uses edges for a pallet and an end wall for a container', () => {
    expect(say([at('a', 'C', 0, 0, 0)], 'a', 'pallet-standard')).toMatchObject({ front: 'At the back edge', side: 'At the left edge' })
    expect(say([at('a', 'C', 500, 0, 0)], 'a', 'container-20ft').front).toBe('50 cm from the end wall')
  })
})
