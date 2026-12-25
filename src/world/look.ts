import type { Finish } from './models'

const PAINT = { color: '#8038e8', metalness: 0.2, roughness: 0.4, emissive: '#2a0d5e' }

/** The colours and materials of the models. */
export const LOOK: Record<Finish, { color: string; metalness?: number; roughness?: number; emissive?: string; opacity?: number }> = {
  paint: PAINT,
  sideNear: PAINT,
  sideFar: PAINT,
  trim: { color: '#22143f', metalness: 0.2, roughness: 0.7 },
  glass: { color: '#3d5c9e', metalness: 0.3, roughness: 0.15, emissive: '#122c55', opacity: 0.92 },
  metal: { color: '#b7a8ea', metalness: 0.4, roughness: 0.38 },
  headlamp: { color: '#fff6dc', emissive: '#ffe9b0' },
  taillamp: { color: '#ff3d74', emissive: '#e0124f' },
  wall: { color: '#6a34c4', metalness: 0.2, roughness: 0.55, emissive: '#1c0b42' },
}
