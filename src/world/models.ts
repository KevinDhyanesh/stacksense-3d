import { BoxGeometry, BufferGeometry, CylinderGeometry, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { SpacePreset } from '@/engine'
import { S } from '@/ui/scene'

/**
 * 3D models of the loading spaces, built in code from each preset's own size so the walls always fit the boxes.
 *
 * Metres. x = 0 is the front wall and x = length the door, y = 0 is the loading floor, z runs across.
 * Nothing may enter the loading space itself (see models.test.ts). What is outside it is drawn
 * to look like the real thing and is approximate.
 */
export type Finish = 'paint' | 'trim' | 'glass' | 'metal' | 'headlamp' | 'taillamp' | 'wall' | 'sideNear' | 'sideFar'
/** sideNear is the drop side at z = 0, sideFar the one across. They are apart so the one in front of the load can turn clear. */
export interface Piece { finish: Finish; geometry: BufferGeometry; edges: boolean }
export interface SpaceModel {
  pieces: Piece[]
  /** How far the ground is below the loading floor. */
  ground: number
  /** How far the model reaches in front of the loading space. */
  front: number
  /** How far it reaches behind it, such as open doors. */
  behind: number
}

type P2 = [number, number]

interface TruckSpec {
  /** Loading floor above the ground. */
  deck: number
  wheel: number
  dualRear: boolean
  cab: {
    length: number
    height: number
    width: number
    /** Front axle, measured forward from the back of the cab. */
    axle: number
    /** Outline points going up the front: bumper top, bonnet lip, foot and top of the windscreen, roof. [forward, height] */
    nose: P2
    lip: P2
    cowl: P2
    shield: P2
    roof: P2
  }
  /** Rear axle, as a share of the loading length. */
  rearAxle: number
  sides: number
  /** Posts and a top rail up to the load height. */
  posts: number
}

const TRUCKS: Record<string, TruckSpec> = {
  'tata-ace': {
    deck: 0.7, wheel: 0.27, dualRear: false, rearAxle: 0.62, sides: 0.36, posts: 0,
    cab: { length: 1.27, height: 1.84, width: 1.46, axle: 0.74, nose: [1.28, 0.78], lip: [1.21, 1.0], cowl: [0.98, 1.12], shield: [0.6, 1.72], roof: [0.46, 1.82] },
  },
  'bada-dost': {
    deck: 0.78, wheel: 0.32, dualRear: false, rearAxle: 0.6, sides: 0.42, posts: 0,
    cab: { length: 1.5, height: 2.05, width: 1.68, axle: 0.95, nose: [1.52, 0.86], lip: [1.46, 1.08], cowl: [1.3, 1.2], shield: [0.88, 1.92], roof: [0.7, 2.03] },
  },
  'truck-14ft': {
    deck: 0.96, wheel: 0.39, dualRear: true, rearAxle: 0.66, sides: 0.6, posts: 4,
    cab: { length: 1.6, height: 2.3, width: 1.95, axle: 0.92, nose: [1.63, 1.0], lip: [1.62, 1.22], cowl: [1.58, 1.32], shield: [1.3, 2.12], roof: [1.1, 2.28] },
  },
  'truck-19ft': {
    deck: 1.08, wheel: 0.47, dualRear: true, rearAxle: 0.68, sides: 0.7, posts: 5,
    cab: { length: 1.78, height: 2.68, width: 2.25, axle: 1.02, nose: [1.82, 1.12], lip: [1.81, 1.38], cowl: [1.78, 1.5], shield: [1.52, 2.42], roof: [1.32, 2.64] },
  },
}

/** Gap between the headboard and the cab. */
const GAP = 0.09
const BOARD = 0.04

export function buildModel(space: SpacePreset): SpaceModel {
  const size = { L: space.length * S, W: space.width * S, H: space.height * S }
  if (space.kind === 'container') return buildContainer(size)
  if (space.kind === 'pallet') return buildPallet(size)
  return buildTruck(size, TRUCKS[space.id] ?? TRUCKS['truck-14ft'])
}

interface Size { L: number; W: number; H: number }

class Kit {
  pieces: Piece[] = []
  add(finish: Finish, geometry: BufferGeometry, edges = true) {
    this.pieces.push({ finish, geometry, edges })
  }
  /** A block between two corners. */
  block(finish: Finish, [x0, x1]: P2, [y0, y1]: P2, [z0, z1]: P2, edges = true) {
    this.add(finish, new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), edges)
  }
}

function buildTruck({ L, W, H }: Size, spec: TruckSpec): SpaceModel {
  const kit = new Kit()
  const { deck, cab, wheel } = spec
  const mid = W / 2
  const back = -BOARD - GAP // the back of the cab
  const bothSides = (add: (side: -1 | 1, edge: number) => void, half = mid) => { add(-1, mid - half); add(1, mid + half) }

  // Loading body: floor, headboard, drop sides and a lowered tailgate.
  kit.block('trim', [-BOARD, L], [-0.07, 0], [-BOARD, W + BOARD])
  kit.block('paint', [-BOARD, 0], [0, spec.sides], [-BOARD, W + BOARD])
  const barTop = Math.max(spec.sides + 0.3, cab.height - deck)
  for (let i = 0; i <= 4; i++) kit.block('metal', [-0.035, -0.005], [spec.sides, barTop], [(W * i) / 4 - 0.015, (W * i) / 4 + 0.015])
  kit.block('metal', [-0.04, 0], [barTop, barTop + 0.04], [-0.03, W + 0.03])
  bothSides((side, z) => {
    const inner: P2 = side < 0 ? [z - BOARD, z] : [z, z + BOARD]
    const outer: P2 = side < 0 ? [z - BOARD - 0.02, z - BOARD] : [z + BOARD, z + BOARD + 0.02]
    const board = side < 0 ? 'sideNear' : 'sideFar'
    kit.block(board, [0, L], [0, spec.sides], inner)
    const ribs = Math.round(L / 0.45)
    for (let i = 0; i <= ribs; i++) kit.block(board, [(L * i) / ribs - 0.02, (L * i) / ribs + 0.02], [0.02, spec.sides - 0.02], outer)
    kit.block('metal', [0, L], [spec.sides, spec.sides + 0.025], inner)
    for (let i = 0; i < spec.posts; i++) {
      const x = (L * i) / (spec.posts - 1)
      kit.block('metal', [Math.max(0, x - 0.03), Math.min(L, x + 0.03)], [spec.sides, H], inner)
    }
    if (spec.posts > 0) {
      kit.block('metal', [0, L], [H, H + 0.04], inner)
      kit.block('metal', [0, L], [(spec.sides + H) / 2, (spec.sides + H) / 2 + 0.03], inner)
    }
    // Rear lamps and mudguards
    kit.block('taillamp', [L, L + 0.03], [-0.2, -0.09], side < 0 ? [z + 0.03, z + 0.22] : [z - 0.22, z - 0.03])
  })
  kit.block('paint', [L, L + BOARD], [-0.08 - spec.sides, -0.02], [0.24, W - 0.24])

  // Frame, axles and wheels, measured from the ground.
  const up = (y: number) => y - deck
  const frontAxle = back - cab.axle
  const rearAxle = L * spec.rearAxle
  const railTop = -0.07
  const railLow = up(Math.max(wheel + 0.06, deck - 0.26))
  for (const z of [mid - W * 0.2, mid + W * 0.2]) kit.block('trim', [back - cab.length * 0.9, L - 0.04], [railLow, railTop], [z - 0.035, z + 0.035])
  for (const x of [L * 0.12, L * 0.36, L * 0.86]) kit.block('trim', [x - 0.03, x + 0.03], [railLow, railTop], [mid - W * 0.2, mid + W * 0.2])
  kit.block('metal', [L * 0.1, L * 0.1 + 0.55], [up(wheel * 0.9), up(wheel * 0.9) + 0.3], [W - 0.34, W - 0.06])
  kit.block('trim', [L * 0.1, L * 0.1 + 0.4], [up(wheel), up(wheel) + 0.24], [0.06, 0.32])
  const tyre = wheel * 0.62
  for (const [x, dual, half] of [[frontAxle, false, cab.width / 2], [rearAxle, spec.dualRear, mid]] as const) {
    kit.add('trim', new CylinderGeometry(0.045, 0.045, half * 2 - 0.2, 10).rotateX(Math.PI / 2).translate(x, up(wheel), mid), false)
    bothSides((side, z) => {
      addWheel(kit, x, up(wheel), z - side * (tyre / 2 + 0.02), side, wheel, tyre)
      if (dual) addWheel(kit, x, up(wheel), z - side * (tyre * 1.5 + 0.05), side, wheel, tyre)
    }, half)
  }
  bothSides((side, z) => {
    kit.block('trim', [rearAxle - wheel * 1.25, rearAxle - wheel * 1.2], [up(wheel * 0.5), -0.07], side < 0 ? [z, z + tyre + 0.05] : [z - tyre - 0.05, z])
    kit.block('trim', [rearAxle + wheel * 1.2, rearAxle + wheel * 1.25], [up(wheel * 0.5), -0.07], side < 0 ? [z, z + tyre + 0.05] : [z - tyre - 0.05, z])
  })

  addCab(kit, spec, back, mid)
  return { pieces: kit.pieces, ground: deck, front: cab.length + GAP + BOARD + 0.1, behind: 0.1 }
}

function addWheel(kit: Kit, x: number, y: number, z: number, side: -1 | 1, r: number, width: number) {
  const disc = (radius: number, thick: number, at: number, segments = 28) => new CylinderGeometry(radius, radius, thick, segments).rotateX(Math.PI / 2).translate(x, y, at)
  kit.add('trim', disc(r, width, z))
  const face = z + side * (width / 2)
  kit.add('metal', disc(r * 0.6, 0.02, face))
  kit.add('trim', disc(r * 0.46, 0.012, face + side * 0.012))
  kit.add('metal', disc(r * 0.2, 0.05, face + side * 0.02, 12))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    kit.add('metal', new CylinderGeometry(r * 0.05, r * 0.05, 0.03, 6).rotateX(Math.PI / 2).translate(x + Math.cos(a) * r * 0.33, y + Math.sin(a) * r * 0.33, face + side * 0.02), false)
  }
}

function addCab(kit: Kit, { deck, wheel, cab }: TruckSpec, back: number, mid: number) {
  const { length, height, width, axle, nose, lip, cowl, shield, roof } = cab
  const half = width / 2
  const sill = Math.min(deck - 0.12, wheel * 1.35)
  const arch = wheel * 1.22
  const belt = cowl[1] + 0.02

  /** The cab is a little narrower at the roof. Side windows are bent the same way. */
  const lean = (g: BufferGeometry) => {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - 0.1 * Math.max(0, (p.getY(i) - belt) / (height - belt))))
    g.computeVertexNormals()
    return g
  }
  /** From cab axes (forward, height, across from the middle) to model axes. Turned, not mirrored, so faces keep their outside. */
  const place = (g: BufferGeometry) => g.rotateY(Math.PI).translate(back, -deck, mid)
  const side = (finish: Finish, points: P2[], z0: number, z1: number) => {
    const shape = new Shape()
    points.forEach(([u, v], i) => (i === 0 ? shape.moveTo(u, v) : shape.lineTo(u, v)))
    kit.add(finish, place(lean(new ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0))))
  }

  // Shell, with the wheel arch cut out of its outline.
  const shell = new Shape()
  shell.moveTo(0, sill)
  const reach = Math.sqrt(Math.max(0.001, arch ** 2 - (sill - wheel) ** 2))
  shell.lineTo(axle - reach, sill)
  const from = Math.atan2(sill - wheel, -reach)
  shell.absarc(axle, wheel, arch, from, Math.PI - from, true)
  shell.lineTo(length, sill)
  for (const [u, v] of [nose, lip, cowl, shield, roof, [0.06, height], [0, height - 0.07]] as P2[]) shell.lineTo(u, v)
  shell.closePath()
  kit.add('paint', place(lean(new ExtrudeGeometry(shell, { depth: width, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -half))))

  // Side windows and door lines.
  const along = (v: number) => cowl[0] + ((shield[0] - cowl[0]) * (v - cowl[1])) / (shield[1] - cowl[1])
  const top = height - 0.16
  const doorBack = Math.max(0.1, axle - arch - (length > 1.4 ? 0.36 : 0.5))
  const pillar = 0.13
  for (const s of [-1, 1]) {
    const [z0, z1] = s < 0 ? [-half - 0.008, -half + 0.004] : [half - 0.004, half + 0.008]
    side('glass', [[doorBack + 0.08, belt + 0.05], [along(belt + 0.05) - pillar, belt + 0.05], [along(top) - pillar, top], [doorBack + 0.08, top]], z0, z1)
    side('paint', [[doorBack, sill + 0.06], [axle - arch * 0.75, sill + 0.06], [axle - arch * 0.75, wheel + arch * 0.98], [along(belt) - 0.06, wheel + arch * 1.06], [along(belt) - 0.06, belt], [doorBack, belt]], z0, z1)
    side('metal', [[doorBack + 0.06, belt - 0.12], [doorBack + 0.2, belt - 0.12], [doorBack + 0.2, belt - 0.09], [doorBack + 0.06, belt - 0.09]], s < 0 ? z0 - 0.02 : z0, s < 0 ? z1 : z1 + 0.02)
  }

  /** A panel lying on the front, between two outline points. Shares t run from a to b, z across from the middle. */
  const onFront = (finish: Finish, a: P2, b: P2, [t0, t1]: P2, [z0, z1]: P2, out = 0.012) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n: P2 = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]
    const at = (t: number, o: number): P2 => [a[0] + (b[0] - a[0]) * t + n[0] * o, a[1] + (b[1] - a[1]) * t + n[1] * o]
    side(finish, [at(t0, -0.004), at(t0, out), at(t1, out), at(t1, -0.004)], z0, z1)
  }
  onFront('glass', cowl, shield, [0.07, 0.95], [-half + 0.09, half - 0.09])
  onFront('trim', cowl, shield, [0, 0.05], [-half + 0.09, half - 0.09], 0.03)
  const foot: P2 = [length, sill]
  const share = (v: number) => (v - sill) / (nose[1] - sill)
  const lampLow = share(nose[1] - 0.24)
  for (const s of [-1, 1]) {
    onFront('headlamp', foot, nose, [lampLow, 0.96], s < 0 ? [-half + 0.05, -half + 0.32] : [half - 0.32, half - 0.05], 0.025)
  }
  for (let i = 0; i < 4; i++) onFront('metal', foot, nose, [lampLow + (0.93 - lampLow) * (i / 4), lampLow + (0.93 - lampLow) * (i / 4 + 0.12)], [-half + 0.38, half - 0.38], 0.022)
  onFront('metal', nose, lip, [0.35, 0.65], [-0.1, 0.1], 0.015)

  // Bumper, mirrors and, on the bigger trucks, roof lamps.
  side('trim', [[length - 0.12, sill - 0.1], [length + 0.07, sill - 0.08], [length + 0.08, sill + 0.14], [length - 0.05, sill + 0.14]], -half - 0.01, half + 0.01)
  for (const s of [-1, 1]) {
    const z = s < 0 ? [-half - 0.17, -half - 0.05] : [half + 0.05, half + 0.17]
    side('trim', [[cowl[0] - 0.02, belt + 0.12], [cowl[0] + 0.05, belt + 0.12], [cowl[0] + 0.05, belt + 0.4], [cowl[0] - 0.02, belt + 0.4]], z[0], z[1])
    side('metal', [[cowl[0] - 0.04, belt + 0.2], [cowl[0], belt + 0.2], [cowl[0], belt + 0.23], [cowl[0] - 0.04, belt + 0.23]], s < 0 ? z[0] : half - 0.1, s < 0 ? -half + 0.1 : z[1])
  }
  if (height > 2.2) {
    side('paint', [[shield[0] - 0.02, shield[1] + 0.03], [shield[0] + 0.24, shield[1] - 0.05], [shield[0] + 0.25, shield[1] - 0.02], [shield[0] - 0.02, shield[1] + 0.09]], -half + 0.05, half - 0.05)
    for (const z of [-0.6, -0.3, 0, 0.3, 0.6]) side('headlamp', [[roof[0] - 0.14, height - 0.01], [roof[0] - 0.05, height - 0.01], [roof[0] - 0.05, height + 0.05], [roof[0] - 0.14, height + 0.05]], z * width * 0.7 - 0.05, z * width * 0.7 + 0.05)
  }
}

/** A sheet folded like a container wall, between heights h0 and h1. `at` turns (along, outward, height) into a point. */
function corrugated(length: number, depth: number, h: P2, at: (along: number, out: number, height: number) => [number, number, number], flip: boolean) {
  const waves = Math.max(1, Math.round(length / 0.28))
  const step = length / waves
  const line: P2[] = [[0, 0]]
  for (let i = 0; i < waves; i++) line.push([(i + 0.25) * step, 0], [(i + 0.5) * step, depth], [(i + 0.75) * step, depth], [(i + 1) * step, 0])
  const points: number[] = []
  for (let i = 1; i < line.length; i++) {
    const [a, b] = flip ? [line[i], line[i - 1]] : [line[i - 1], line[i]]
    const q = [at(...a, h[0]), at(...b, h[0]), at(...b, h[1]), at(...a, h[1])]
    for (const k of [0, 1, 2, 0, 2, 3]) points.push(...q[k])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}

function buildContainer({ L, W, H }: Size): SpaceModel {
  const kit = new Kit()
  const wall = 0.044
  const ground = 0.16
  const top = H + 0.05
  // Walls and roof are seen from the inside only, so the side nearest to you never hides the load.
  kit.add('wall', corrugated(L, 0.036, [0, H], (a, o, h) => [a, h, -o], true), false)
  kit.add('wall', corrugated(L, 0.036, [0, H], (a, o, h) => [a, h, W + o], false), false)
  kit.add('wall', corrugated(W, 0.036, [0, H], (a, o, h) => [-o, h, a], false), false)
  kit.add('wall', corrugated(L, 0.03, [0, W], (a, o, z) => [a, H + o, z], true), false)

  kit.block('trim', [-wall, L + wall], [-0.03, 0], [-wall, W + wall])
  const planks = 7
  for (let i = 1; i < planks; i++) kit.block('metal', [0, L], [-0.004, -0.0005], [(W * i) / planks - 0.004, (W * i) / planks + 0.004], false)
  for (let i = 0; i <= Math.round(L / 0.6); i++) {
    const x = (L * i) / Math.round(L / 0.6)
    kit.block('trim', [x - 0.03, x + 0.03], [-0.13, -0.03], [0, W], false)
  }
  for (const [z0, z1] of [[-wall, 0], [W, W + wall]] as P2[]) {
    kit.block('paint', [-wall, L + wall], [-0.15, -0.03], [z0, z1])
    kit.block('paint', [-wall, L + wall], [H, top], [z0, z1])
    for (const [x0, x1] of [[-wall, 0], [L, L + wall]] as P2[]) kit.block('paint', [x0, x1], [-0.03, H], [z0, z1])
  }
  for (const [x0, x1] of [[-wall, 0], [L, L + wall]] as P2[]) {
    kit.block('paint', [x0, x1], [-0.15, -0.03], [0, W])
    kit.block('paint', [x0, x1], [H, top], [0, W])
  }
  // Corner castings: the blocks a crane locks into.
  for (const x of [-wall, L + wall]) for (const z of [-wall, W + wall]) for (const y of [-ground + 0.06, top - 0.05]) {
    const inX: P2 = x < 0 ? [x - 0.012, x + 0.032] : [x - 0.032, x + 0.012]
    const inZ: P2 = z < 0 ? [z - 0.012, z + 0.032] : [z - 0.032, z + 0.012]
    kit.block('metal', inX, [y - 0.06, y + 0.06], inZ)
  }

  // The two doors, folded open, with their locking bars.
  const leaf = W / 2 + 0.02
  for (const side of [-1, 1]) {
    const door = new Kit()
    const z = (a: number, b: number): P2 => (side < 0 ? [a, b] : [-b, -a])
    door.block('paint', [0, 0.045], [0, H], z(0, leaf))
    for (let i = 0; i < 4; i++) door.block('paint', [0.045, 0.06], [0.12 + (i * (H - 0.2)) / 4, (i * (H - 0.2)) / 4 + H / 4 - 0.02], z(0.08, leaf - 0.08))
    for (const at of [0.3, 0.72]) {
      const [a] = z(leaf * at, leaf * at)
      door.add('metal', new CylinderGeometry(0.017, 0.017, H + 0.02, 10).translate(0.09, H / 2, a), false)
      for (const y of [0.1, H * 0.35, H * 0.7, H - 0.1]) door.block('metal', [0.06, 0.11], [y - 0.03, y + 0.03], [a - 0.035, a + 0.035])
      door.block('metal', [0.1, 0.125], [H * 0.42, H * 0.42 + 0.03], z(leaf * at, leaf * at + 0.26))
    }
    for (const p of door.pieces) {
      p.geometry.rotateY(side * -2.3).translate(L + wall + 0.02, 0, side < 0 ? -wall : W + wall)
      kit.pieces.push(p)
    }
  }
  return { pieces: kit.pieces, ground, front: 0.1, behind: leaf * 0.75 }
}

function buildPallet({ L, W }: Size): SpaceModel {
  const kit = new Kit()
  const boards = 7
  const gap = 0.03
  const board = (L - gap * (boards - 1)) / boards
  for (let i = 0; i < boards; i++) kit.block('paint', [i * (board + gap), i * (board + gap) + board], [-0.022, 0], [0, W])
  const runs: P2[] = [[0, 0.1], [W / 2 - 0.05, W / 2 + 0.05], [W - 0.1, W]]
  for (const z of runs) {
    kit.block('metal', [0, L], [-0.044, -0.022], z)
    for (const x of [0, L / 2 - 0.07, L - 0.14]) kit.block('paint', [x, x + 0.14], [-0.122, -0.044], z)
    kit.block('paint', [0, L], [-0.144, -0.122], z)
  }
  return { pieces: kit.pieces, ground: 0.144, front: 0, behind: 0 }
}

const plain = (g: BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g.clone()
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name)
  return out
}

/** Few big shapes instead of many small ones, so a whole truck draws in a handful of calls. */
export function mergeModel(model: SpaceModel): { faces: { finish: Finish; geometry: BufferGeometry }[]; lines: BufferGeometry } {
  const finishes = [...new Set(model.pieces.map((p) => p.finish))]
  const faces = finishes.map((finish) => ({ finish, geometry: mergeGeometries(model.pieces.filter((p) => p.finish === finish).map((p) => plain(p.geometry))) }))
  // Lines in order from the front to the back, so the drawing can grow along the truck.
  const segments: { x: number; p: number[] }[] = []
  const v = new Vector3()
  for (const piece of model.pieces) {
    if (!piece.edges) continue
    const e = new EdgesGeometry(piece.geometry, 28).getAttribute('position')
    for (let i = 0; i < e.count; i += 2) {
      const p = [...v.fromBufferAttribute(e, i).toArray(), ...v.fromBufferAttribute(e, i + 1).toArray()]
      segments.push({ x: Math.min(p[0], p[3]), p })
    }
  }
  segments.sort((a, b) => a.x - b.x)
  const lines = new BufferGeometry()
  lines.setAttribute('position', new Float32BufferAttribute(segments.flatMap((s) => s.p), 3))
  return { faces, lines }
}
